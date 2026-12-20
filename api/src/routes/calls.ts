import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { enquiryScope, isFounder, requirePermission, seesOthers, visibleUserIds, type Ctx } from "../lib/access.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { assignLeads, logActivity } from "../lib/enquiry-service.js";
import { notify } from "../lib/activity.js";
import { audit } from "../lib/audit.js";
import { addDays } from "../lib/time.js";

const uuid = z.string().uuid();
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const MAX_LEADS = 1000;
/** India date of an instant, and the instants that start and end an India date. */
export const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const istStart = (s: string) => new Date(`${s}T00:00:00+05:30`);
const istEnd = (s: string) => new Date(`${s}T23:59:59.999+05:30`);
const dateOnly = (s: string) => new Date(`${s}T00:00:00Z`);
const plain = (d: Date) => d.toISOString().slice(0, 10); // a @db.Date value as YYYY-MM-DD
const niceDay = (s: string) => new Date(`${s}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

const block = z.object({
  courseIds: z.array(uuid).max(20).default([]), branchId: uuid.optional().nullable(),
  sources: z.array(z.string().max(40)).max(20).default([]), from: ymd, to: ymd,
}).refine((b) => b.from <= b.to, { message: "The start date must be before the end date" });
const listBody = z.object({
  assigneeId: uuid, date: ymd, order: z.enum(["oldest", "newest", "hottest"]).default("oldest"),
  note: z.string().trim().max(500).optional().nullable(), blocks: z.array(block).min(1, "Add at least one block").max(10),
});
type Block = z.infer<typeof block>;

const ORDER: Record<string, Prisma.EnquiryOrderByWithRelationInput[]> = {
  oldest: [{ createdAt: "asc" }, { id: "asc" }], newest: [{ createdAt: "desc" }, { id: "asc" }], hottest: [{ score: "desc" }, { createdAt: "asc" }],
};

/** Someone this person may give calling duty to: themselves, or a person they can see in this organization. */
async function assertCanAssignTo(ctx: Ctx, userId: string) {
  const m = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId, organizationId: ctx.orgId } }, include: { user: { select: { active: true } } } });
  if (!m || !m.user.active) throw badRequest("ASSIGNEE", "Pick an active team member of this organization");
  const ids = await visibleUserIds(ctx);
  if (ids && !ids.includes(userId)) throw forbidden("You can only assign calls to people in your team");
}

/** Open leads the assigner can see that match each block. A lead matching two blocks goes to the first. */
async function leadsFor(ctx: Ctx, blocks: Block[]) {
  const scope = await enquiryScope(ctx);
  const seen = new Set<string>();
  const out: { block: Block; leads: { id: string; createdAt: Date; contact: { name: string } }[] }[] = [];
  for (const b of blocks) {
    const where: Prisma.EnquiryWhereInput = {
      ...scope, stage: { notIn: ["ENROLLED", "LOST"] }, createdAt: { gte: istStart(b.from), lte: istEnd(b.to) },
      ...(b.courseIds.length ? { courseId: { in: b.courseIds } } : {}),
      ...(b.branchId ? { branchId: b.branchId } : {}),
      ...(b.sources.length ? { source: { in: b.sources } } : {}),
    };
    const rows = await prisma.enquiry.findMany({ where, select: { id: true, createdAt: true, contact: { select: { name: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: MAX_LEADS + 1 });
    out.push({ block: b, leads: rows.filter((r) => !seen.has(r.id) && seen.add(r.id)) });
  }
  return out;
}

/** Leads already on someone's list for that calling day. */
async function alreadyListed(orgId: string, date: string, enquiryIds: string[], exceptListId?: string) {
  if (!enquiryIds.length) return [];
  const items = await prisma.callListItem.findMany({
    where: { enquiryId: { in: enquiryIds }, status: { not: "moved" }, callList: { organizationId: orgId, date: dateOnly(date), cancelledAt: null, ...(exceptListId ? { id: { not: exceptListId } } : {}) } },
    select: { enquiryId: true, callList: { select: { assigneeId: true } } },
  });
  const names = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(items.map((i) => i.callList.assigneeId))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const leadNames = new Map((await prisma.enquiry.findMany({ where: { id: { in: items.map((i) => i.enquiryId) } }, select: { id: true, contact: { select: { name: true } } } })).map((e) => [e.id, e.contact.name]));
  return items.map((i) => ({ enquiryId: i.enquiryId, lead: leadNames.get(i.enquiryId) ?? "", assignee: names.get(i.callList.assigneeId) ?? "" }));
}

/** Lists this person may open: their own, ones they made, and their team's. */
async function listScope(ctx: Ctx): Promise<Prisma.CallListWhereInput> {
  const base = { organizationId: ctx.orgId };
  if (isFounder(ctx.user)) return base;
  const ids = seesOthers(ctx.user) ? await visibleUserIds(ctx) : [ctx.user.id];
  if (!ids) return base; // whole organization
  return { ...base, OR: [{ assigneeId: { in: ids } }, { assignedById: ctx.user.id }] };
}
async function loadList(ctx: Ctx, id: string) {
  const l = await prisma.callList.findFirst({ where: { id, ...(await listScope(ctx)) } });
  if (!l) throw notFound("Call list");
  return l;
}

/** Progress of a set of items: totals and, per lead date, how many are called. */
function progress(items: { status: string; connected: boolean; leadDate: Date }[]) {
  const live = items.filter((i) => i.status !== "moved");
  const byDate = new Map<string, { date: string; total: number; called: number }>();
  for (const i of live) {
    const k = plain(i.leadDate);
    const v = byDate.get(k) ?? { date: k, total: 0, called: 0 };
    v.total++; if (i.status === "called") v.called++;
    byDate.set(k, v);
  }
  return {
    total: live.length, called: live.filter((i) => i.status === "called").length, connected: live.filter((i) => i.connected).length,
    pending: live.filter((i) => i.status === "pending").length, moved: items.length - live.length,
    byDate: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Creates a list with its blocks and items. */
async function createList(ctx: Ctx, input: { assigneeId: string; date: string; order: string; note?: string | null; fromListId?: string | null; blocks: { block: Block; leadIds: { id: string; createdAt: Date }[] }[] }) {
  const list = await prisma.callList.create({
    data: { organizationId: ctx.orgId, assigneeId: input.assigneeId, assignedById: ctx.user.id, date: dateOnly(input.date), order: input.order, note: input.note || null, fromListId: input.fromListId ?? null },
  });
  let n = 0;
  for (const [pos, b] of input.blocks.entries()) {
    if (!b.leadIds.length) continue;
    const blk = await prisma.callListBlock.create({
      data: { callListId: list.id, courseIds: b.block.courseIds, branchId: b.block.branchId ?? null, sources: b.block.sources, fromDate: dateOnly(b.block.from), toDate: dateOnly(b.block.to), position: pos },
    });
    await prisma.callListItem.createMany({ data: b.leadIds.map((l) => ({ callListId: list.id, blockId: blk.id, enquiryId: l.id, leadDate: dateOnly(istYmd(l.createdAt)) })), skipDuplicates: true });
    n += b.leadIds.length;
  }
  return { list, count: n };
}

export async function callRoutes(app: FastifyInstance) {
  /** How many leads each block would give, and which are already on a list that day. Nothing is saved. */
  app.post("/call-lists/preview", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignCalls");
    const b = listBody.parse(req.body);
    await assertCanAssignTo(ctx, b.assigneeId);
    const found = await leadsFor(ctx, b.blocks);
    const all = found.flatMap((f) => f.leads);
    const dup = await alreadyListed(ctx.orgId, b.date, all.map((l) => l.id));
    return {
      total: all.length, tooMany: all.length > MAX_LEADS, max: MAX_LEADS,
      blocks: found.map((f) => ({ count: f.leads.length, sample: f.leads.slice(0, 3).map((l) => l.contact.name) })),
      alreadyListed: dup.slice(0, 50), alreadyListedCount: dup.length,
    };
  });

  app.post("/call-lists", async (req, reply) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignCalls");
    const b = listBody.parse(req.body);
    await assertCanAssignTo(ctx, b.assigneeId);
    const found = await leadsFor(ctx, b.blocks);
    const total = found.reduce((s, f) => s + f.leads.length, 0);
    if (!total) throw badRequest("EMPTY", "No open leads match these blocks");
    if (total > MAX_LEADS) throw badRequest("TOO_MANY", `That is ${total} leads; one list can hold ${MAX_LEADS}. Narrow the dates or split it between people.`);
    const { list, count } = await createList(ctx, { ...b, blocks: found.map((f) => ({ block: f.block, leadIds: f.leads })) });
    if (b.assigneeId !== ctx.user.id) {
      await notify([b.assigneeId], { type: "call_list", organizationId: ctx.orgId, title: `Call list for ${niceDay(b.date)}`, body: `${ctx.user.name} gave you ${count} lead${count === 1 ? "" : "s"} to call.` });
    }
    await audit(req, { action: "call_list_created", entity: "call_list", entityId: list.id, summary: `${count} leads for ${b.date}`, detail: { assigneeId: b.assigneeId, date: b.date, blocks: b.blocks.length, leads: count } });
    reply.status(201);
    return { id: list.id, count };
  });

  /** Lists for a calling day (default today), with progress. */
  app.get("/call-lists", async (req) => {
    const ctx = await ctxOf(req);
    const q = z.object({ date: ymd.optional(), assigneeId: uuid.optional() }).parse(req.query);
    const date = q.date ?? istYmd(new Date());
    const lists = await prisma.callList.findMany({
      where: { ...(await listScope(ctx)), date: dateOnly(date), cancelledAt: null, ...(q.assigneeId ? { assigneeId: q.assigneeId } : {}) },
      include: { items: { select: { status: true, connected: true, leadDate: true, enquiry: { select: { deletedAt: true } } } } }, orderBy: { createdAt: "asc" },
    }).then((ls) => ls
      // leads hidden as old or test data do not count, and a list made only of them is not shown
      .map((l) => ({ ...l, all: l.items.length, items: l.items.filter((i) => !i.enquiry.deletedAt) }))
      .filter((l) => !l.all || l.items.length));
    const names = new Map((await prisma.user.findMany({ where: { id: { in: [...new Set(lists.flatMap((l) => [l.assigneeId, l.assignedById]))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    return {
      date,
      lists: lists.map((l) => {
        const p = progress(l.items);
        return { id: l.id, date: plain(l.date), assigneeId: l.assigneeId, assignee: names.get(l.assigneeId) ?? "", assignedBy: names.get(l.assignedById) ?? "", order: l.order, note: l.note, total: p.total, called: p.called, connected: p.connected, pending: p.pending, moved: p.moved };
      }),
    };
  });

  /** My calling queue: today's list plus anything still pending from earlier days, in the order chosen. */
  app.get("/call-lists/mine", async (req) => {
    const ctx = await ctxOf(req);
    const today = istYmd(new Date());
    const lists = await prisma.callList.findMany({
      where: { organizationId: ctx.orgId, assigneeId: ctx.user.id, cancelledAt: null, date: { lte: dateOnly(today) } },
      select: { id: true, date: true, order: true, assignedById: true, note: true }, orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    });
    const listIds = lists.map((l) => l.id);
    const [pending, todaysItems, calledToday] = await Promise.all([
      prisma.callListItem.findMany({
        where: { callListId: { in: listIds }, status: "pending", enquiry: { deletedAt: null } },
        select: {
          id: true, callListId: true, leadDate: true, enquiryId: true,
        }, take: 3000,
      }),
      prisma.callListItem.count({ where: { callList: { assigneeId: ctx.user.id, organizationId: ctx.orgId, cancelledAt: null, date: dateOnly(today) }, status: { not: "moved" }, enquiry: { deletedAt: null } } }),
      prisma.callListItem.count({ where: { callList: { assigneeId: ctx.user.id, organizationId: ctx.orgId }, status: "called", calledAt: { gte: istStart(today) } } }),
    ]);
    const leads = await prisma.enquiry.findMany({
      where: { id: { in: [...new Set(pending.map((p) => p.enquiryId))] }, deletedAt: null },
      select: { id: true, stage: true, temperature: true, score: true, source: true, createdAt: true, lastContactedAt: true, nextActionAt: true, nextActionType: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } } },
    });
    const lead = new Map(leads.map((l) => [l.id, l]));
    const listInfo = new Map(lists.map((l, i) => [l.id, { ...l, rank: i }]));
    const sorter = (a: (typeof pending)[number], b: (typeof pending)[number]) => {
      const la = listInfo.get(a.callListId)!, lb = listInfo.get(b.callListId)!;
      if (la.rank !== lb.rank) return la.rank - lb.rank;
      const ea = lead.get(a.enquiryId)!, eb = lead.get(b.enquiryId)!;
      if (la.order === "hottest") return eb.score - ea.score || ea.createdAt.getTime() - eb.createdAt.getTime();
      const d = ea.createdAt.getTime() - eb.createdAt.getTime();
      return la.order === "newest" ? -d : d;
    };
    // a lead on two of my lists is called once
    const seen = new Set<string>();
    const queue = pending.filter((p) => lead.has(p.enquiryId)).sort(sorter).filter((p) => !seen.has(p.enquiryId) && seen.add(p.enquiryId));
    // lists waiting in my other organization, and lists for later days, so the queue is never empty by surprise
    const [otherLists, laterItems] = await Promise.all([
      prisma.callList.findMany({
        where: { assigneeId: ctx.user.id, cancelledAt: null, organizationId: { not: ctx.orgId }, date: { lte: dateOnly(today) }, items: { some: { status: "pending", enquiry: { deletedAt: null } } } },
        select: { organizationId: true, _count: { select: { items: { where: { status: "pending", enquiry: { deletedAt: null } } } } } },
      }),
      prisma.callListItem.findMany({
        where: { status: "pending", enquiry: { deletedAt: null }, callList: { assigneeId: ctx.user.id, organizationId: ctx.orgId, cancelledAt: null, date: { gt: dateOnly(today) } } },
        select: { callList: { select: { date: true } } },
      }),
    ]);
    const orgNames = new Map((await prisma.organization.findMany({ where: { id: { in: otherLists.map((l) => l.organizationId) } }, select: { id: true, name: true } })).map((o) => [o.id, o.name]));
    const elsewhere = [...otherLists.reduce((m, l) => m.set(l.organizationId, (m.get(l.organizationId) ?? 0) + l._count.items), new Map<string, number>())]
      .map(([organizationId, pending]) => ({ organizationId, name: orgNames.get(organizationId) ?? "", pending }));
    const later = [...laterItems.reduce((m, i) => m.set(plain(i.callList.date), (m.get(plain(i.callList.date)) ?? 0) + 1), new Map<string, number>())]
      .map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));
    return {
      today, assignedToday: todaysItems, calledToday, elsewhere, later,
      carriedOver: queue.filter((p) => plain(listInfo.get(p.callListId)!.date) < today).length,
      queue: queue.map((p) => ({ itemId: p.id, listDate: plain(listInfo.get(p.callListId)!.date), ...lead.get(p.enquiryId)! })),
    };
  });

  /** One list: blocks with progress and date bar, and its leads. */
  app.get("/call-lists/:id", async (req) => {
    const ctx = await ctxOf(req);
    const { id } = z.object({ id: uuid }).parse(req.params);
    const l = await loadList(ctx, id);
    const [blocks, items] = await Promise.all([
      prisma.callListBlock.findMany({ where: { callListId: id }, orderBy: { position: "asc" } }),
      prisma.callListItem.findMany({ where: { callListId: id, enquiry: { deletedAt: null } }, orderBy: [{ leadDate: "asc" }, { createdAt: "asc" }] }),
    ]);
    const enq = new Map((await prisma.enquiry.findMany({
      where: { id: { in: items.map((i) => i.enquiryId) } },
      select: { id: true, stage: true, temperature: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } } },
    })).map((e) => [e.id, e]));
    const [courses, branches, people] = await Promise.all([
      prisma.course.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true } }),
      prisma.branch.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true } }),
      prisma.user.findMany({ where: { id: { in: [l.assigneeId, l.assignedById] } }, select: { id: true, name: true } }),
    ]);
    const cn = new Map(courses.map((c) => [c.id, c.name])), bn = new Map(branches.map((b) => [b.id, b.name])), pn = new Map(people.map((p) => [p.id, p.name]));
    return {
      id: l.id, date: plain(l.date), order: l.order, note: l.note, assigneeId: l.assigneeId, assignee: pn.get(l.assigneeId) ?? "", assignedBy: pn.get(l.assignedById) ?? "",
      cancelled: !!l.cancelledAt, ...progress(items),
      blocks: blocks.map((b) => ({
        id: b.id, from: plain(b.fromDate), to: plain(b.toDate), branch: b.branchId ? bn.get(b.branchId) ?? "" : null,
        courses: (b.courseIds as string[]).map((c) => cn.get(c) ?? "").filter(Boolean), sources: b.sources as string[],
        ...progress(items.filter((i) => i.blockId === b.id)),
      })),
      items: items.map((i) => ({ id: i.id, blockId: i.blockId, enquiryId: i.enquiryId, leadDate: plain(i.leadDate), status: i.status, connected: i.connected, outcome: i.outcome, calledAt: i.calledAt, lead: enq.get(i.enquiryId) ?? null })),
    };
  });

  /** Moves pending leads (all, one block, or a range of lead dates) to one person or split equally among several. */
  app.post("/call-lists/:id/reassign", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignCalls");
    const { id } = z.object({ id: uuid }).parse(req.params);
    const l = await loadList(ctx, id);
    const b = z.object({
      toUserIds: z.array(uuid).min(1, "Pick at least one person").max(20), date: ymd.optional(),
      blockId: uuid.optional().nullable(), from: ymd.optional().nullable(), to: ymd.optional().nullable(),
    }).parse(req.body);
    for (const u of b.toUserIds) await assertCanAssignTo(ctx, u);
    const items = await prisma.callListItem.findMany({
      where: {
        callListId: id, status: "pending", enquiry: { deletedAt: null }, ...(b.blockId ? { blockId: b.blockId } : {}),
        ...(b.from || b.to ? { leadDate: { ...(b.from ? { gte: dateOnly(b.from) } : {}), ...(b.to ? { lte: dateOnly(b.to) } : {}) } } : {}),
      },
      include: { block: true }, orderBy: [{ leadDate: "asc" }, { createdAt: "asc" }],
    });
    if (!items.length) throw badRequest("NOTHING", "No pending leads to move");
    const date = b.date ?? istYmd(new Date());
    const created: { assigneeId: string; listId: string; count: number }[] = [];
    // split equally: first lead to the first person, second to the second, and so on
    for (const [k, to] of b.toUserIds.entries()) {
      const mine = items.filter((_, i) => i % b.toUserIds.length === k);
      if (!mine.length) continue;
      const byBlock = new Map<string, typeof mine>();
      for (const it of mine) byBlock.set(it.blockId, [...(byBlock.get(it.blockId) ?? []), it]);
      const { list } = await createList(ctx, {
        assigneeId: to, date, order: l.order, note: l.note, fromListId: l.id,
        blocks: [...byBlock.values()].map((its) => ({
          block: { courseIds: its[0].block.courseIds as string[], branchId: its[0].block.branchId, sources: its[0].block.sources as string[], from: plain(its[0].block.fromDate), to: plain(its[0].block.toDate) },
          leadIds: its.map((it) => ({ id: it.enquiryId, createdAt: new Date(`${plain(it.leadDate)}T12:00:00+05:30`) })),
        })),
      });
      await prisma.callListItem.updateMany({ where: { id: { in: mine.map((m) => m.id) } }, data: { status: "moved", movedToListId: list.id } });
      created.push({ assigneeId: to, listId: list.id, count: mine.length });
      if (to !== ctx.user.id) await notify([to], { type: "call_list", organizationId: ctx.orgId, title: `Call list for ${niceDay(date)}`, body: `${ctx.user.name} gave you ${mine.length} lead${mine.length === 1 ? "" : "s"} to call.` });
    }
    await audit(req, { action: "call_list_reassigned", entity: "call_list", entityId: id, summary: `${items.length} pending leads moved to ${created.length} ${created.length === 1 ? "person" : "people"}`, detail: { created, date } });
    return { moved: items.length, lists: created };
  });

  app.delete("/call-lists/:id", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignCalls");
    const { id } = z.object({ id: uuid }).parse(req.params);
    const l = await loadList(ctx, id);
    if (l.assignedById !== ctx.user.id && !isFounder(ctx.user)) throw forbidden("Only the person who made the list (or the founder) can cancel it");
    await prisma.callList.update({ where: { id }, data: { cancelledAt: new Date() } });
    await audit(req, { action: "call_list_cancelled", entity: "call_list", entityId: id });
    return { ok: true };
  });

  // ---------------------------------------------------------------- bulk reassign (owner changes)
  app.post("/enquiries/bulk-assign", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignLeads");
    const b = z.object({ enquiryIds: z.array(uuid).min(1).max(500), ownerId: uuid }).parse(req.body);
    await assertCanAssignTo(ctx, b.ownerId);
    const leads = await prisma.enquiry.findMany({ where: { id: { in: b.enquiryIds }, ...(await enquiryScope(ctx)) }, select: { id: true } });
    if (leads.length !== new Set(b.enquiryIds).size) throw forbidden("Some of these leads are not yours to reassign");
    const r = await assignLeads(b.enquiryIds, b.ownerId, ctx.user, ctx.orgId);
    await audit(req, { action: "leads_bulk_assigned", entity: "user", entityId: b.ownerId, summary: `${r.moved} leads assigned`, detail: { count: r.moved } });
    return r;
  });

  /**
   * Move someone's leads (e.g. they left early): their open leads, optionally only some courses or lead dates,
   * to one person or split equally among several. Each person is notified once.
   * With `preview` nothing changes; the count comes back.
   */
  app.post("/enquiries/move-owner", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignLeads");
    const b = z.object({
      fromUserId: uuid, toUserIds: z.array(uuid).max(20).default([]), preview: z.boolean().default(false),
      scope: z.enum(["open", "all"]).default("open"), courseIds: z.array(uuid).max(30).default([]),
      from: ymd.optional().nullable(), to: ymd.optional().nullable(),
    }).parse(req.body);
    const where: Prisma.EnquiryWhereInput = {
      ...(await enquiryScope(ctx)), ownerId: b.fromUserId,
      ...(b.scope === "open" ? { stage: { notIn: ["ENROLLED", "LOST"] } } : {}),
      ...(b.courseIds.length ? { courseId: { in: b.courseIds } } : {}),
      ...(b.from || b.to ? { createdAt: { ...(b.from ? { gte: istStart(b.from) } : {}), ...(b.to ? { lte: istEnd(b.to) } : {}) } } : {}),
    };
    const leads = await prisma.enquiry.findMany({ where, select: { id: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 5000 });
    if (b.preview) return { count: leads.length };
    const targets = [...new Set(b.toUserIds)].filter((id) => id !== b.fromUserId);
    if (!targets.length) throw badRequest("TO", "Pick who gets the leads");
    for (const u of targets) await assertCanAssignTo(ctx, u);
    if (!leads.length) throw badRequest("NOTHING", "No leads match");
    const from = await prisma.user.findUnique({ where: { id: b.fromUserId }, select: { name: true } });
    const out: { userId: string; count: number }[] = [];
    // split equally: first lead to the first person, the second to the next, and so on
    for (const [k, to] of targets.entries()) {
      const mine = leads.filter((_, i) => i % targets.length === k).map((l) => l.id);
      if (!mine.length) continue;
      await assignLeads(mine, to, ctx.user, ctx.orgId, `Moved from ${from?.name ?? "another counsellor"}`);
      out.push({ userId: to, count: mine.length });
    }
    // the moved leads leave the person's call lists; the new owners have them in their Leads and next steps
    await prisma.callListItem.updateMany({
      where: { enquiryId: { in: leads.map((l) => l.id) }, status: "pending", callList: { assigneeId: b.fromUserId } },
      data: { status: "moved" },
    });
    await audit(req, { action: "leads_moved", entity: "user", entityId: b.fromUserId, summary: `${leads.length} leads moved from ${from?.name ?? ""} to ${out.length} ${out.length === 1 ? "person" : "people"}`, detail: { scope: b.scope, courseIds: b.courseIds, from: b.from ?? null, to: b.to ?? null, out } });
    return { moved: leads.length, to: out };
  });

  // ---------------------------------------------------------------- calls report
  app.get("/reports/calls", async (req) => {
    const ctx = await ctxOf(req);
    const q = z.object({ from: ymd.optional(), to: ymd.optional(), days: z.coerce.number().int().min(1).max(366).optional() }).parse(req.query);
    const to = q.to ?? istYmd(new Date());
    const from = q.from ?? istYmd(addDays(istStart(to), -((q.days ?? 7) - 1)));
    const ids = seesOthers(ctx.user) ? await visibleUserIds(ctx) : [ctx.user.id];
    const people = await prisma.user.findMany({
      // the people this user can see in the organization, and always the user themself
      where: { deletedAt: null, OR: [{ id: ctx.user.id }, { organizations: { some: { organizationId: ctx.orgId } }, ...(ids ? { id: { in: ids } } : {}) }] },
      select: { id: true, name: true },
    });
    const pid = people.map((p) => p.id);
    const [items, calls] = await Promise.all([
      prisma.callListItem.findMany({
        where: { status: { not: "moved" }, enquiry: { deletedAt: null }, callList: { organizationId: ctx.orgId, cancelledAt: null, assigneeId: { in: pid }, date: { gte: dateOnly(from), lte: dateOnly(to) } } },
        select: { status: true, connected: true, calledAt: true, callList: { select: { assigneeId: true, date: true } } },
      }),
      prisma.call.findMany({
        where: { userId: { in: pid }, createdAt: { gte: istStart(from), lte: istEnd(to) }, enquiry: { organizationId: ctx.orgId, deletedAt: null } },
        select: { userId: true, createdAt: true, durationSeconds: true },
      }),
    ]);
    type Row = { date: string; userId: string; person: string; assigned: number; called: number; connected: number; pending: number; allCalls: number; talkSeconds: number; timedCalls: number };
    const rows = new Map<string, Row>();
    const name = new Map(people.map((p) => [p.id, p.name]));
    const row = (date: string, userId: string) => {
      const k = `${date}|${userId}`;
      let r = rows.get(k);
      if (!r) { r = { date, userId, person: name.get(userId) ?? "", assigned: 0, called: 0, connected: 0, pending: 0, allCalls: 0, talkSeconds: 0, timedCalls: 0 }; rows.set(k, r); }
      return r;
    };
    for (const i of items) {
      const r = row(plain(i.callList.date), i.callList.assigneeId);
      r.assigned++;
      if (i.status === "called") r.called++; else r.pending++;
      if (i.connected) r.connected++;
    }
    for (const c of calls) {
      const r = row(istYmd(c.createdAt), c.userId);
      r.allCalls++;
      if (c.durationSeconds != null) { r.talkSeconds += c.durationSeconds; r.timedCalls++; }
    }
    const list = [...rows.values()].sort((a, b) => b.date.localeCompare(a.date) || a.person.localeCompare(b.person));
    const byPerson = people.map((p) => {
      const mine = list.filter((r) => r.userId === p.id);
      const sum = (k: keyof Row) => mine.reduce((s, r) => s + (r[k] as number), 0);
      return { userId: p.id, person: p.name, assigned: sum("assigned"), called: sum("called"), connected: sum("connected"), pending: sum("pending"), allCalls: sum("allCalls"), talkSeconds: sum("talkSeconds"), timedCalls: sum("timedCalls") };
    }).filter((p) => p.assigned || p.allCalls).sort((a, b) => b.assigned - a.assigned || b.allCalls - a.allCalls);
    return { from, to, byPerson, byDay: list };
  });
}

/** A logged call ticks the lead off the caller's call lists (today's and earlier days'). */
export async function markCalled(enquiryId: string, userId: string, outcome: string) {
  const today = istYmd(new Date());
  await prisma.callListItem.updateMany({
    where: { enquiryId, status: "pending", callList: { assigneeId: userId, cancelledAt: null, date: { lte: dateOnly(today) } } },
    data: { status: "called", calledAt: new Date(), connected: outcome === "CONNECTED", outcome },
  });
}
