import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { assertCanSeeUser, seesOthers, visibleMembers } from "../lib/access.js";
import { forbidden } from "../lib/errors.js";
import { notify, workingWindow } from "../lib/activity.js";

/**
 * My day: a free, rule-based briefing (no AI). What is on today, what is slipping, and an order to call in.
 */
const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const istStart = (s: string) => new Date(`${s}T00:00:00+05:30`);
const istEnd = (s: string) => new Date(`${s}T23:59:59.999+05:30`);
const CALL_TASKS = ["FIRST_CALL", "CALLBACK", "DECISION_CALL", "NO_SHOW_RECOVERY", "FEE_DISCUSSION", "CONFIRM_PAYMENT_MODE"] as const;
const LIMIT = 20;

type Lead = { id: string; name: string; phone: string; course: string | null; stage: string; temperature: string };
const leadSelect = { id: true, stage: true, temperature: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } } } as const;
const toLead = (e: { id: string; stage: string; temperature: string; contact: { name: string; phone: string }; course: { name: string } | null }): Lead =>
  ({ id: e.id, name: e.contact.name, phone: e.contact.phone, course: e.course?.name ?? null, stage: e.stage, temperature: e.temperature });

export async function buildBriefing(userId: string, orgId: string | null, now = new Date()) {
  const today = istYmd(now);
  const dayStart = istStart(today), dayEnd = istEnd(today);
  const org: Prisma.EnquiryWhereInput = { deletedAt: null, ...(orgId ? { organizationId: orgId } : {}) };
  const open: Prisma.EnquiryWhereInput = { ...org, stage: { notIn: ["ENROLLED", "LOST"] } };
  const threeDaysAgo = new Date(now.getTime() - 3 * 86_400_000);

  const [overdueTasks, dueToday, sessionsToday, demosSoon, hotQuiet, noShows, noNext, listItems, emisToday] = await Promise.all([
    // calls that should already have happened
    prisma.task.findMany({
      where: { assigneeId: userId, status: "OPEN", dueAt: { lt: now }, type: { in: [...CALL_TASKS] }, enquiry: open },
      select: { id: true, type: true, title: true, dueAt: true, enquiry: { select: leadSelect } }, orderBy: { dueAt: "asc" }, take: 200,
    }),
    prisma.task.findMany({
      where: { assigneeId: userId, status: "OPEN", dueAt: { gte: now, lte: dayEnd }, enquiry: org },
      select: { id: true, type: true, title: true, dueAt: true, enquiry: { select: leadSelect } }, orderBy: { dueAt: "asc" }, take: 200,
    }),
    prisma.session.findMany({
      where: { status: "SCHEDULED", scheduledAt: { gte: dayStart, lte: dayEnd }, enquiry: { ...org, ownerId: userId } },
      select: { id: true, type: true, scheduledAt: true, enquiry: { select: leadSelect } }, orderBy: { scheduledAt: "asc" },
    }),
    // demos in the next 2 days with no call or WhatsApp since they were booked
    prisma.session.findMany({
      where: { type: "DEMO_CLASS", status: "SCHEDULED", scheduledAt: { gte: now, lte: new Date(now.getTime() + 2 * 86_400_000) }, enquiry: { ...open, ownerId: userId } },
      select: { id: true, scheduledAt: true, createdAt: true, enquiryId: true, enquiry: { select: leadSelect } }, orderBy: { scheduledAt: "asc" },
    }),
    // hot leads with no call for 3 days
    prisma.enquiry.findMany({
      where: { ...open, ownerId: userId, temperature: "HOT", createdAt: { lt: threeDaysAgo }, activities: { none: { type: "call", createdAt: { gte: threeDaysAgo } } } },
      select: { ...leadSelect, lastContactedAt: true, score: true }, orderBy: { score: "desc" }, take: 100,
    }),
    // no-shows in the last 14 days that were not booked again
    prisma.session.findMany({
      where: { status: "NO_SHOW", scheduledAt: { gte: new Date(now.getTime() - 14 * 86_400_000) }, enquiry: { ...open, ownerId: userId } },
      select: { id: true, type: true, scheduledAt: true, enquiryId: true, enquiry: { select: { ...leadSelect, sessions: { select: { status: true, scheduledAt: true } } } } },
      orderBy: { scheduledAt: "desc" }, take: 100,
    }),
    prisma.enquiry.findMany({ where: { ...open, ownerId: userId, nextActionAt: null }, select: { ...leadSelect, createdAt: true }, orderBy: { createdAt: "asc" }, take: 200 }),
    // my call lists: today's and anything carried over
    prisma.callListItem.findMany({
      where: { status: "pending", enquiry: { deletedAt: null }, callList: { assigneeId: userId, cancelledAt: null, date: { lte: new Date(`${today}T00:00:00Z`) }, ...(orgId ? { organizationId: orgId } : {}) } },
      select: { enquiryId: true }, take: 3000,
    }),
    prisma.installment.count({
      where: { status: { in: ["due", "part_paid"] }, dueDate: { gte: dayStart, lte: dayEnd }, conversion: { status: "ACTIVE", emiType: "IN_HOUSE", approvedAt: { not: null }, enquiry: { ...org, ownerId: userId } } },
    }),
  ]);

  const unconfirmed = [];
  for (const s of demosSoon) {
    const touched = await prisma.activity.count({ where: { enquiryId: s.enquiryId, type: { in: ["call", "whatsapp"] }, createdAt: { gt: s.createdAt } } });
    if (!touched) unconfirmed.push(s);
  }
  const notRebooked = noShows.filter((s) => !s.enquiry.sessions.some((x) => x.scheduledAt > s.scheduledAt || x.status === "SCHEDULED"));
  const seenNoShow = new Set<string>();
  const noShowList = notRebooked.filter((s) => !seenNoShow.has(s.enquiryId) && seenNoShow.add(s.enquiryId));
  const listLeads = new Set(listItems.map((i) => i.enquiryId));

  const missing = [
    { key: "overdue", label: "Overdue calls", hint: "Call them first; they were promised a call.",
      count: overdueTasks.length, items: overdueTasks.slice(0, LIMIT).map((t) => ({ ...toLead(t.enquiry), detail: t.title, at: t.dueAt })) },
    { key: "demos", label: "Demos not confirmed", hint: "A demo in the next 2 days with no call or WhatsApp since booking.",
      count: unconfirmed.length, items: unconfirmed.slice(0, LIMIT).map((s) => ({ ...toLead(s.enquiry), detail: "Demo", at: s.scheduledAt })) },
    { key: "hot", label: "Hot leads not called for 3+ days", hint: "Hot leads go cold quickly.",
      count: hotQuiet.length, items: hotQuiet.slice(0, LIMIT).map((e) => ({ ...toLead(e), detail: e.lastContactedAt ? "Last spoke" : "Never reached", at: e.lastContactedAt })) },
    { key: "noshows", label: "No-shows not booked again", hint: "Rebook while they still remember us.",
      count: noShowList.length, items: noShowList.slice(0, LIMIT).map((s) => ({ ...toLead(s.enquiry), detail: s.type === "DEMO_CLASS" ? "Missed demo" : "Missed visit", at: s.scheduledAt })) },
    { key: "nonext", label: "Leads with no next step", hint: "Add a next step so they are not forgotten.",
      count: noNext.length, items: noNext.slice(0, LIMIT).map((e) => ({ ...toLead(e), detail: "Came in", at: e.createdAt })) },
  ];

  // Suggested calling order: promised calls, then demos to confirm, today's calls by time, hot leads, no-shows, call list, no next step.
  const order: { lead: Lead; why: string }[] = [];
  const taken = new Set<string>();
  const add = (lead: Lead, why: string) => { if (!taken.has(lead.id) && order.length < 40) { taken.add(lead.id); order.push({ lead, why }); } };
  overdueTasks.forEach((t) => add(toLead(t.enquiry), "Overdue call"));
  unconfirmed.forEach((s) => add(toLead(s.enquiry), "Confirm demo"));
  dueToday.filter((t) => (CALL_TASKS as readonly string[]).includes(t.type)).forEach((t) => add(toLead(t.enquiry), `Due ${t.dueAt.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}`));
  hotQuiet.forEach((e) => add(toLead(e), "Hot, not called for 3+ days"));
  noShowList.forEach((s) => add(toLead(s.enquiry), "Rebook no-show"));
  if (listLeads.size && order.length < 40) {
    const rest = await prisma.enquiry.findMany({ where: { id: { in: [...listLeads].filter((id) => !taken.has(id)) }, ...open }, select: { ...leadSelect, score: true, createdAt: true }, orderBy: [{ score: "desc" }, { createdAt: "asc" }], take: 40 });
    rest.forEach((e) => add(toLead(e), "On your call list"));
  }
  noNext.forEach((e) => add(toLead(e), "No next step"));

  return {
    date: today,
    counts: {
      callList: listLeads.size, followUpsToday: dueToday.length,
      demosToday: sessionsToday.filter((s) => s.type === "DEMO_CLASS").length, visitsToday: sessionsToday.filter((s) => s.type !== "DEMO_CLASS").length,
      emisDueToday: emisToday, missing: missing.reduce((s, m) => s + m.count, 0),
    },
    today: sessionsToday.map((s) => ({ ...toLead(s.enquiry), detail: s.type === "DEMO_CLASS" ? "Demo" : s.type === "CAMPUS_VISIT" ? "Visit" : "Counselling call", at: s.scheduledAt })),
    missing,
    callingOrder: order.map((o, i) => ({ rank: i + 1, ...o.lead, why: o.why })),
  };
}

export async function briefingRoutes(app: FastifyInstance) {
  app.get("/my-day", async (req) => {
    const ctx = await ctxOf(req);
    const { userId } = z.object({ userId: z.string().uuid().optional() }).parse(req.query);
    const who = userId ?? ctx.user.id;
    if (who !== ctx.user.id) {
      if (!seesOthers(ctx.user)) throw forbidden("You can see only your own day");
      await assertCanSeeUser(ctx, who);
    }
    const u = await prisma.user.findUniqueOrThrow({ where: { id: who }, select: { name: true } });
    return { person: u.name, userId: who, ...(await buildBriefing(who, ctx.orgId)) };
  });

  /** Managers: each person's day at a glance. */
  app.get("/my-day/team", async (req) => {
    const ctx = await ctxOf(req);
    if (!seesOthers(ctx.user)) throw forbidden("Team view is for leads, managers and admins");
    const people = (await visibleMembers(ctx)).filter((m) => m.active && m.id !== ctx.user.id);
    const rows = [];
    for (const p of people) {
      const b = await buildBriefing(p.id, ctx.orgId);
      rows.push({ userId: p.id, name: p.name, ...b.counts, byKind: Object.fromEntries(b.missing.map((m) => [m.key, m.count])) });
    }
    return { people: rows.sort((a, b) => b.missing - a.missing || a.name.localeCompare(b.name)) };
  });
}

/** At the start of each person's working hours, one notification with their day. */
export async function sendMorningBriefings(now = new Date()) {
  const today = istYmd(now);
  const people = await prisma.user.findMany({
    where: { active: true, deletedAt: null, role: { in: ["SALES_MANAGER", "SALES_LEAD", "SALES_EXECUTIVE", "SALES_INTERN"] }, OR: [{ briefingSentOn: null }, { briefingSentOn: { not: today } }] },
    select: { id: true, name: true, workStart: true, workEnd: true },
  });
  for (const u of people) {
    const win = await workingWindow(u, now);
    if (!win || now < win.start || now > new Date(win.start.getTime() + 3 * 3_600_000)) continue;
    const b = await buildBriefing(u.id, null, now);
    await prisma.user.update({ where: { id: u.id }, data: { briefingSentOn: today } });
    const c = b.counts;
    const parts = [
      c.callList ? `${c.callList} on your call list` : "", c.followUpsToday ? `${c.followUpsToday} follow-up${c.followUpsToday === 1 ? "" : "s"}` : "",
      c.demosToday ? `${c.demosToday} demo${c.demosToday === 1 ? "" : "s"}` : "", c.visitsToday ? `${c.visitsToday} visit${c.visitsToday === 1 ? "" : "s"}` : "",
      c.emisDueToday ? `${c.emisDueToday} EMI${c.emisDueToday === 1 ? "" : "s"} due` : "",
    ].filter(Boolean);
    if (!parts.length && !c.missing) continue;
    await notify([u.id], {
      type: "my_day", title: `Good morning, ${u.name.split(/[\s(]/)[0]}: your day`,
      body: `${parts.length ? parts.join(", ") : "Nothing booked yet"}.${c.missing ? ` ${c.missing} thing${c.missing === 1 ? "" : "s"} you're missing.` : ""} Tap for your calling order.`,
    });
  }
}
