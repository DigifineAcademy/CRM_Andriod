import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { assertCanSeeUser, atLeast, authUserOf, requirePermission, seesOthers, visibleMembers, type Ctx } from "../lib/access.js";
import { audit } from "../lib/audit.js";
import { forbidden } from "../lib/errors.js";
import { rangeQuery, resolveRange } from "../lib/range.js";
import { istDateKey, workingWindow } from "../lib/activity.js";
import { formatIst } from "../lib/templates.js";

const FOLLOW_UP_TYPES = ["CALLBACK", "FEE_DISCUSSION", "SEND_DETAILS", "OTHER"] as const;
const ACTIVE_WINDOW_MS = 30 * 60_000;

/** Activity numbers for one person in a date range (their work in this organization). */
async function memberStats(orgId: string, userId: string, start: Date, end: Date) {
  const inRange = { gte: start, lte: end };
  const org = { organizationId: orgId, deletedAt: null };
  const now = new Date();
  const [calls, connected, waMsgs, assigned, followUps, sessionsBooked, sessionsDone, openFollowUps, overdue, upcoming, mainSales, followSales, inactivity] =
    await Promise.all([
      prisma.activity.count({ where: { type: "call", userId, createdAt: inRange, enquiry: org } }),
      prisma.activity.count({ where: { type: "call", userId, createdAt: inRange, enquiry: org, summary: { endsWith: ": CONNECTED" } } }),
      prisma.message.findMany({ where: { channel: "whatsapp_click", userId, openedAt: inRange, contact: org }, select: { enquiryId: true } }),
      prisma.enquiry.findMany({ where: { ...org, ownerId: userId, deletedAt: null, createdAt: inRange }, select: { id: true } }),
      prisma.task.count({ where: { createdBy: userId, createdAt: inRange, type: { in: [...FOLLOW_UP_TYPES] }, enquiry: org } }),
      prisma.session.groupBy({ by: ["type"], where: { counsellorId: userId, createdAt: inRange, enquiry: org }, _count: { _all: true } }),
      prisma.session.groupBy({ by: ["type"], where: { counsellorId: userId, status: "COMPLETED", checkedInAt: inRange, enquiry: org }, _count: { _all: true } }),
      prisma.task.count({ where: { assigneeId: userId, status: "OPEN", type: { in: [...FOLLOW_UP_TYPES] }, enquiry: org } }),
      prisma.task.count({ where: { assigneeId: userId, status: "OPEN", dueAt: { lt: now }, enquiry: org } }),
      prisma.session.groupBy({ by: ["type"], where: { counsellorId: userId, status: "SCHEDULED", scheduledAt: { gte: now }, enquiry: org }, _count: { _all: true } }),
      prisma.conversion.findMany({ where: { closedById: userId, approvedAt: inRange, enquiry: org }, select: { finalFee: true } }),
      prisma.conversion.count({ where: { followupById: userId, approvedAt: inRange, enquiry: org } }),
      prisma.inactivityEvent.findMany({ where: { userId, inactiveSince: { lte: end }, OR: [{ endedAt: null }, { endedAt: { gte: start } }] } }),
    ]);
  const by = (rows: { type: string; _count: { _all: number } }[], demo: boolean) =>
    rows.filter((r) => (r.type === "DEMO_CLASS") === demo).reduce((a, r) => a + r._count._all, 0);
  const assignedIds = new Set(assigned.map((a) => a.id));
  const messagedAssigned = new Set(waMsgs.map((m) => m.enquiryId).filter((id) => id && assignedIds.has(id)));
  const inactiveMinutes = inactivity.reduce((a, e) => {
    const s = Math.max(e.inactiveSince.getTime(), start.getTime());
    const t = Math.min((e.endedAt ?? now).getTime(), end.getTime());
    return a + Math.max(0, Math.round((t - s) / 60000));
  }, 0);
  return {
    calls, connectedCalls: connected,
    whatsappSent: waMsgs.length, leadsAssigned: assigned.length,
    whatsappPct: assigned.length ? Math.round((messagedAssigned.size / assigned.length) * 100) : null,
    followUpsScheduled: followUps, visitsScheduled: by(sessionsBooked, false), demosScheduled: by(sessionsBooked, true),
    visitsDone: by(sessionsDone, false), demosDone: by(sessionsDone, true),
    openFollowUps, overdue, upcomingVisits: by(upcoming, false), upcomingDemos: by(upcoming, true),
    mainSales: mainSales.length, followUpSales: followSales, revenuePaise: mainSales.reduce((a, c) => a + c.finalFee, 0),
    inactiveSpells: inactivity.length, inactiveMinutes,
  };
}

function requireTeamView(ctx: Ctx) {
  if (!seesOthers(ctx.user)) throw forbidden("Team view is for leads, managers and admins");
}

export async function teamRoutes(app: FastifyInstance) {
  /** Everyone the user can see, with activity numbers for the range. */
  app.get("/team", async (req) => {
    const ctx = await ctxOf(req);
    const { start, end } = resolveRange(rangeQuery.parse(req.query), 1);
    // everyone sees their own numbers first; leads, managers and admins also see the people under them
    const others = seesOthers(ctx.user) ? (await visibleMembers(ctx)).filter((m) => m.active && m.id !== ctx.user.id) : [];
    const self = await prisma.user.findUniqueOrThrow({
      where: { id: ctx.user.id },
      select: { id: true, name: true, role: true, managerId: true, active: true, lastActiveAt: true, workStart: true, workEnd: true },
    });
    const members = [self, ...others];
    const now = Date.now();
    const rows = await Promise.all(members.map(async (m) => {
      const win = await workingWindow(m, new Date());
      const working = !!win && now >= win.start.getTime() && now <= win.end.getTime();
      return {
        id: m.id, name: m.name, role: m.role, managerId: m.managerId, lastActiveAt: m.lastActiveAt, me: m.id === ctx.user.id,
        activeNow: !!m.lastActiveAt && now - m.lastActiveAt.getTime() < ACTIVE_WINDOW_MS,
        workingNow: working, hoursToday: win ? `${formatHm(win.start)}–${formatHm(win.end)}` : "Off today",
        stats: await memberStats(ctx.orgId, m.id, start, end),
      };
    }));
    return { from: start, to: end, members: rows };
  });

  /** One person's numbers, open steps and upcoming visits/demos. */
  app.get("/team/:id", async (req) => {
    const ctx = await ctxOf(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    if (id !== ctx.user.id) { requireTeamView(ctx); await assertCanSeeUser(ctx, id); } // anyone may open their own report
    const { start, end } = resolveRange(rangeQuery.parse(req.query), 1);
    const u = await prisma.user.findUniqueOrThrow({
      where: { id }, select: { id: true, name: true, role: true, email: true, phone: true, lastActiveAt: true, workStart: true, workEnd: true, managerId: true },
    });
    const org = { organizationId: ctx.orgId, deletedAt: null };
    const [tasks, sessions, schedules] = await Promise.all([
      prisma.task.findMany({
        where: { assigneeId: id, status: "OPEN", enquiry: org },
        include: { enquiry: { select: { id: true, stage: true, temperature: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } } } } },
        orderBy: { dueAt: "asc" }, take: 200,
      }),
      prisma.session.findMany({
        where: { counsellorId: id, status: "SCHEDULED", enquiry: org },
        include: { enquiry: { select: { id: true, contact: { select: { name: true } }, course: { select: { name: true } } } }, branch: { select: { name: true } } },
        orderBy: { scheduledAt: "asc" }, take: 100,
      }),
      prisma.workSchedule.findMany({ where: { userId: id, date: { gte: istDateKey(new Date()) } }, orderBy: { date: "asc" }, take: 14 }),
    ]);
    const win = await workingWindow(u, new Date());
    return {
      user: u, hoursToday: win ? { start: formatHm(win.start), end: formatHm(win.end), custom: win.custom } : { off: true },
      schedules, stats: await memberStats(ctx.orgId, id, start, end), tasks, sessions,
      canEditHours: canSetHours(ctx, id, u.managerId),
    };
  });

  /** Manager sets working hours: for one date (`date`) or as the default (no date). */
  app.put("/team/:id/hours", async (req) => {
    const ctx = await ctxOf(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await assertCanSeeUser(ctx, id);
    const target = await prisma.user.findUniqueOrThrow({ where: { id }, select: { managerId: true } });
    if (!canSetHours(ctx, id, target.managerId)) throw forbidden("Only their manager can set working hours");
    const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
    const b = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), start: hm, end: hm, off: z.boolean().default(false) })
      .refine((v) => v.off || v.start < v.end, "End time must be after start time").parse(req.body);
    if (b.date) {
      await prisma.workSchedule.upsert({
        where: { userId_date: { userId: id, date: b.date } },
        create: { userId: id, date: b.date, start: b.start, end: b.end, off: b.off, setById: ctx.user.id },
        update: { start: b.start, end: b.end, off: b.off, setById: ctx.user.id },
      });
    } else {
      await prisma.user.update({ where: { id }, data: { workStart: b.start, workEnd: b.end } });
    }
    return { ok: true };
  });

  /** Inactivity report as JSON (for the app). */
  app.get("/reports/inactivity", async (req, reply) => {
    const ctx = await ctxOf(req);
    requireTeamView(ctx);
    const q = reportQuery.parse(req.query);
    if (q.format === "csv") requirePermission(ctx.user, "canInactivityReport");
    const r = await inactivityRows(ctx, q);
    if (q.format === "csv") {
      await audit(req, { action: "inactivity_report_downloaded", summary: `Inactivity report, ${r.rows.length} rows`, detail: q as any });
      return sendCsv(reply, r);
    }
    return r;
  });

  /**
   * A 10-minute download link for the CSV, so the phone's browser can download it
   * (no file-sharing library needed in the app).
   */
  app.post("/reports/inactivity/link", async (req) => {
    const ctx = await ctxOf(req);
    requireTeamView(ctx);
    requirePermission(ctx.user, "canInactivityReport");
    const q = reportQuery.parse(req.body ?? {});
    const token = app.jwt.sign({ sub: ctx.user.id, org: ctx.orgId, purpose: "inactivity_csv", q } as any, { expiresIn: "10m" });
    const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol;
    return { url: `${proto}://${req.headers.host}/reports/inactivity/download?t=${encodeURIComponent(token)}` };
  });

  app.get("/reports/inactivity/download", async (req, reply) => {
    const { t } = z.object({ t: z.string().min(10) }).parse(req.query);
    let p: any;
    try { p = app.jwt.verify(t); } catch { throw forbidden("This download link has expired. Tap Download again in the app."); }
    if (p.purpose !== "inactivity_csv") throw forbidden("Invalid download link");
    const u = await prisma.user.findFirst({ where: { id: p.sub, active: true, deletedAt: null } });
    if (!u) throw forbidden("Account is inactive");
    const ctx: Ctx = { user: authUserOf(u), orgId: p.org };
    requireTeamView(ctx);
    requirePermission(ctx.user, "canInactivityReport");
    const q = reportQuery.parse(p.q ?? {});
    const r = await inactivityRows(ctx, q);
    req.audit = { userId: u.id, orgId: p.org };
    await audit(req, { action: "inactivity_report_downloaded", summary: `Inactivity report, ${r.rows.length} rows`, detail: q as any });
    return sendCsv(reply, r);
  });
}

const reportQuery = rangeQuery.extend({ format: z.enum(["json", "csv"]).default("json"), userId: z.string().uuid().optional() });

async function inactivityRows(ctx: Ctx, q: z.infer<typeof reportQuery>) {
  const { start, end } = resolveRange(q, 7);
  const members = (await visibleMembers(ctx)).filter((m) => m.id !== ctx.user.id && (!q.userId || m.id === q.userId));
  const names = new Map(members.map((m) => [m.id, m.name]));
  const events = await prisma.inactivityEvent.findMany({
    where: { userId: { in: [...names.keys()] }, inactiveSince: { gte: start, lte: end } },
    orderBy: [{ inactiveSince: "desc" }],
  });
  const now = Date.now();
  const rows = events.map((e) => ({
    person: names.get(e.userId) ?? "", date: istDateKey(e.inactiveSince),
    inactiveFrom: formatIst(e.inactiveSince), backAt: e.endedAt ? formatIst(e.endedAt) : "Still inactive",
    minutes: e.minutes ?? Math.round((now - e.inactiveSince.getTime()) / 60000),
  }));
  return { from: start, to: end, rows };
}

function sendCsv(reply: FastifyReply, r: Awaited<ReturnType<typeof inactivityRows>>) {
  const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = ["Person,Date,Inactive from,Back at,Minutes inactive", ...r.rows.map((x) => [x.person, x.date, x.inactiveFrom, x.backAt, x.minutes].map(esc).join(","))].join("\n");
  reply.header("content-type", "text/csv; charset=utf-8")
    .header("content-disposition", `attachment; filename="inactivity-${istDateKey(r.from)}-to-${istDateKey(r.to)}.csv"`);
  return "\ufeff" + csv;
}
/** The person's own manager, anyone above them with team access, and admins may set their hours. */
function canSetHours(ctx: Ctx, targetId: string, targetManagerId: string | null) {
  if (targetId === ctx.user.id) return atLeast(ctx.user, "SALES_MANAGER");
  return targetManagerId === ctx.user.id || atLeast(ctx.user, "SALES_LEAD");
}

function formatHm(d: Date) {
  return d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });
}
