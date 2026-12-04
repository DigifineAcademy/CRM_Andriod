import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { enquiryScope } from "../lib/access.js";
import { addDays } from "../lib/time.js";

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export async function reportRoutes(app: FastifyInstance) {
  /** Funnel and team numbers for enquiries created in the last N days, limited to what the user can see. */
  app.get("/dashboard", async (req) => {
    const ctx = await ctxOf(req);
    const { days } = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query);
    const since = addDays(new Date(), -days);
    const rows = await prisma.enquiry.findMany({
      where: { ...(await enquiryScope(ctx)), createdAt: { gte: since } },
      select: {
        source: true, stage: true, ownerId: true, lostReason: true, createdAt: true, firstCalledAt: true,
        contactedAt: true, visitScheduledAt: true, visitedAt: true, demoScheduledAt: true, demoCompletedAt: true, enrolledAt: true,
        course: { select: { name: true } }, owner: { select: { name: true } }, conversion: { select: { finalFee: true, approvedAt: true } },
      },
    });
    const reached = (k: keyof (typeof rows)[number]) => rows.filter((r) => r[k] != null).length;
    const funnel = [
      { stage: "Enquiries", count: rows.length },
      { stage: "Contacted", count: reached("contactedAt") },
      { stage: "Visit scheduled", count: reached("visitScheduledAt") },
      { stage: "Visited", count: reached("visitedAt") },
      { stage: "Demo scheduled", count: reached("demoScheduledAt") },
      { stage: "Demo completed", count: reached("demoCompletedAt") },
      { stage: "Enrolled", count: reached("enrolledAt") },
    ];
    const tally = (key: (r: (typeof rows)[number]) => string | null | undefined) => {
      const m = new Map<string, { total: number; enrolled: number }>();
      for (const r of rows) {
        const k = key(r) ?? "Unassigned";
        const v = m.get(k) ?? { total: 0, enrolled: 0 };
        v.total++; if (r.enrolledAt) v.enrolled++;
        m.set(k, v);
      }
      return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total);
    };
    const perOwner = new Map<string, { name: string; assigned: number; contacted: number; visited: number; demos: number; enrolled: number; revenue: number }>();
    for (const r of rows) {
      const k = r.ownerId ?? "none";
      const v = perOwner.get(k) ?? { name: r.owner?.name ?? "Unassigned", assigned: 0, contacted: 0, visited: 0, demos: 0, enrolled: 0, revenue: 0 };
      v.assigned++; if (r.contactedAt) v.contacted++; if (r.visitedAt) v.visited++; if (r.demoCompletedAt) v.demos++;
      if (r.enrolledAt) { v.enrolled++; v.revenue += r.conversion?.finalFee ?? 0; }
      perOwner.set(k, v);
    }
    const stl = rows.filter((r) => r.firstCalledAt).map((r) => (r.firstCalledAt!.getTime() - r.createdAt.getTime()) / 60000);
    const lost = rows.filter((r) => r.stage === "LOST");
    const revenuePaise = rows.reduce((a, r) => a + (r.conversion?.approvedAt ? r.conversion.finalFee : 0), 0);
    const overdueTasks = await prisma.task.count({
      where: { status: "OPEN", dueAt: { lt: new Date() }, enquiry: await enquiryScope(ctx) },
    });
    return {
      days, total: rows.length, funnel,
      speedToLeadMedianMin: median(stl) == null ? null : Math.round(median(stl)! * 10) / 10,
      overdueTasks, revenuePaise,
      bySource: tally((r) => r.source), byCourse: tally((r) => r.course?.name),
      perCounsellor: [...perOwner.values()].sort((a, b) => b.enrolled - a.enrolled || b.assigned - a.assigned),
      lostReasons: tally((r) => (r.stage === "LOST" ? r.lostReason : undefined)).filter((x) => x.name !== "Unassigned"),
      lostTotal: lost.length,
    };
  });
}
