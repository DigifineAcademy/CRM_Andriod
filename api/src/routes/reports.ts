import type { FastifyInstance } from "fastify";
import { prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { enquiryScope, visibleUserIds } from "../lib/access.js";
import { rangeQuery, resolveRange } from "../lib/range.js";
import { money } from "../lib/emi.js";

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export async function reportRoutes(app: FastifyInstance) {
  /**
   * Funnel: enquiries received in the range and how far they got (a cohort, so stage-to-stage % is meaningful).
   * Sales: enrolments approved in the range, split into main sales (closer) and follow-up sales (follow-up credit).
   * Query: from/to (YYYY-MM-DD, inclusive, IST) or days.
   */
  app.get("/dashboard", async (req) => {
    const ctx = await ctxOf(req);
    const q = rangeQuery.parse(req.query);
    const { start, end } = resolveRange(q, 30);
    const scope = await enquiryScope(ctx);
    const rows = await prisma.enquiry.findMany({
      where: { ...scope, createdAt: { gte: start, lte: end } },
      select: {
        source: true, stage: true, ownerId: true, lostReason: true, createdAt: true, firstCalledAt: true,
        contactedAt: true, visitScheduledAt: true, visitedAt: true, demoScheduledAt: true, demoCompletedAt: true, enrolledAt: true,
        course: { select: { name: true } }, owner: { select: { name: true } },
      },
    });
    const reached = (k: keyof (typeof rows)[number]) => rows.filter((r) => r[k] != null).length;
    const funnel = [
      { key: "all", stage: "Enquiries", count: rows.length },
      { key: "contacted", stage: "Contacted", count: reached("contactedAt") },
      { key: "visitScheduled", stage: "Visit scheduled", count: reached("visitScheduledAt") },
      { key: "visited", stage: "Visited", count: reached("visitedAt") },
      { key: "demoScheduled", stage: "Demo scheduled", count: reached("demoScheduledAt") },
      { key: "demoCompleted", stage: "Demo completed", count: reached("demoCompletedAt") },
      { key: "enrolled", stage: "Enrolled", count: reached("enrolledAt") },
    ];
    const tally = (key: (r: (typeof rows)[number]) => string | null | undefined) => {
      const m = new Map<string, { total: number; enrolled: number }>();
      for (const r of rows) {
        const k = key(r);
        if (k == null) continue;
        const v = m.get(k) ?? { total: 0, enrolled: 0 };
        v.total++; if (r.enrolledAt) v.enrolled++;
        m.set(k, v);
      }
      return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total);
    };

    // Sales approved in the range, limited to what this user can see
    const visible = await visibleUserIds(ctx);
    const conversions = await prisma.conversion.findMany({
      where: { approvedAt: { gte: start, lte: end }, enquiry: { organizationId: ctx.orgId, deletedAt: null } },
      select: {
        finalFee: true, approvedAt: true, closedById: true, followupById: true,
        registrationAmount: true, status: true, statusReason: true, refundAmount: true, installments: { select: { paidAmount: true } },
        enquiry: { select: { id: true, ownerId: true, contact: { select: { name: true } }, course: { select: { name: true } } } },
      },
      orderBy: { approvedAt: "desc" },
    });
    const sees = (id: string | null | undefined) => !visible || (!!id && visible.includes(id));
    const mine = conversions.filter((c) => sees(c.closedById) || sees(c.followupById) || sees(c.enquiry.ownerId));
    const userIds = [...new Set(mine.flatMap((c) => [c.closedById, c.followupById]).concat(rows.map((r) => r.ownerId)).filter(Boolean) as string[])];
    const names = new Map((await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

    type Row = {
      id: string; name: string; assigned: number; contacted: number; visited: number; demos: number; mainSales: number; followUpSales: number;
      revenue: number; netRevenue: number; cancelled: number; absconded: number; exitRate: number;
    };
    const people = new Map<string, Row>();
    const person = (id: string) => {
      let p = people.get(id);
      if (!p) { p = { id, name: names.get(id) ?? "Unknown", assigned: 0, contacted: 0, visited: 0, demos: 0, mainSales: 0, followUpSales: 0, revenue: 0, netRevenue: 0, cancelled: 0, absconded: 0, exitRate: 0 }; people.set(id, p); }
      return p;
    };
    for (const r of rows) {
      if (!r.ownerId) continue;
      const p = person(r.ownerId);
      p.assigned++; if (r.contactedAt) p.contacted++; if (r.visitedAt) p.visited++; if (r.demoCompletedAt) p.demos++;
    }
    for (const c of mine) {
      if (sees(c.closedById)) {
        const p = person(c.closedById);
        p.mainSales++; p.revenue += c.finalFee; p.netRevenue += c.finalFee - money(c).lost;
        if (c.status === "CANCELLED") p.cancelled++;
        if (c.status === "ABSCONDED") p.absconded++;
      }
      if (c.followupById && sees(c.followupById)) person(c.followupById).followUpSales++;
    }
    const followUpCredits = mine.filter((c) => c.followupById).map((c) => ({
      enquiryId: c.enquiry.id, followUpBy: names.get(c.followupById!) ?? "", closedBy: names.get(c.closedById) ?? "",
      student: c.enquiry.contact.name, course: c.enquiry.course?.name ?? "", fee: c.finalFee, date: c.approvedAt,
    }));

    for (const p of people.values()) p.exitRate = p.mainSales ? Math.round(((p.cancelled + p.absconded) / p.mainSales) * 100) : 0;
    // students who left: counted against the month they enrolled in
    const gone = mine.filter((c) => c.status !== "ACTIVE");
    const lostPaise = gone.reduce((a, c) => a + money(c).lost, 0);
    const exitReasons = [...gone.reduce((m, c) => {
      const k = `${c.status}|${c.statusReason ?? "Other"}`;
      const v = m.get(k) ?? { status: c.status, reason: c.statusReason ?? "Other", count: 0, lostPaise: 0 };
      v.count++; v.lostPaise += money(c).lost; m.set(k, v);
      return m;
    }, new Map<string, { status: string; reason: string; count: number; lostPaise: number }>()).values()].sort((a, b) => b.count - a.count);

    const stl = rows.filter((r) => r.firstCalledAt).map((r) => (r.firstCalledAt!.getTime() - r.createdAt.getTime()) / 60000);
    const overdueTasks = await prisma.task.count({ where: { status: "OPEN", dueAt: { lt: new Date() }, enquiry: scope } });
    const md = median(stl);
    return {
      from: start, to: end, total: rows.length, funnel,
      speedToLeadMedianMin: md == null ? null : Math.round(md * 10) / 10,
      overdueTasks,
      sales: {
        enrolments: mine.length, mainSales: mine.filter((c) => sees(c.closedById)).length,
        followUpSales: followUpCredits.length, revenuePaise: mine.reduce((a, c) => a + c.finalFee, 0),
        // gross = fees of every enrolment; net = gross minus revenue lost to cancellations and absconding
        grossRevenuePaise: mine.reduce((a, c) => a + c.finalFee, 0),
        netRevenuePaise: mine.reduce((a, c) => a + c.finalFee, 0) - lostPaise, lostRevenuePaise: lostPaise,
        cancelled: gone.filter((c) => c.status === "CANCELLED").length, absconded: gone.filter((c) => c.status === "ABSCONDED").length,
        refundedPaise: gone.reduce((a, c) => a + money(c).refunded, 0),
      },
      exitReasons,
      revenuePaise: mine.reduce((a, c) => a + c.finalFee, 0),
      bySource: tally((r) => r.source), byCourse: tally((r) => r.course?.name ?? "Not set"),
      perCounsellor: [...people.values()].sort((a, b) => b.mainSales - a.mainSales || b.followUpSales - a.followUpSales || b.assigned - a.assigned),
      followUpCredits,
      lostReasons: tally((r) => (r.stage === "LOST" ? r.lostReason ?? "Other" : null)),
      lostTotal: rows.filter((r) => r.stage === "LOST").length,
    };
  });
}
