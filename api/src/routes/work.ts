import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { atLeast, teamIds } from "../lib/access.js";
import { forbidden, notFound } from "../lib/errors.js";
import { refreshEnquiry, logActivity } from "../lib/enquiry-service.js";
import { endOfIstDay, startOfIstDay } from "../lib/time.js";

const taskInclude = {
  enquiry: {
    select: {
      id: true, stage: true, temperature: true, score: true, scoreReason: true, source: true,
      contact: { select: { name: true, phone: true } }, course: { select: { name: true } }, owner: { select: { name: true } },
    },
  },
} satisfies Prisma.TaskInclude;

/** Priority inside a group: first calls first (speed-to-lead), then hottest lead. */
const TYPE_PRIORITY: Record<string, number> = { FIRST_CALL: 0, NO_SHOW_RECOVERY: 1, DECISION_CALL: 2, VISIT_REMINDER: 3, DEMO_REMINDER: 3 };

export async function workRoutes(app: FastifyInstance) {
  /** The counsellor's day: one ranked queue. scope=team for leads and managers. */
  app.get("/today", async (req) => {
    const ctx = await ctxOf(req);
    const { scope } = z.object({ scope: z.enum(["me", "team"]).default("me") }).parse(req.query);
    let assignees: string[] | undefined = [ctx.user.id];
    if (scope === "team") {
      if (atLeast(ctx.user, "SALES_MANAGER")) assignees = undefined;
      else if (ctx.user.role === "SALES_LEAD") assignees = await teamIds(ctx.user.id);
      else throw forbidden("Team view is for sales leads and managers");
    }
    const now = new Date();
    const eod = endOfIstDay(now);
    const baseTask: Prisma.TaskWhereInput = {
      status: "OPEN", ...(assignees ? { assigneeId: { in: assignees } } : {}),
      enquiry: { organizationId: ctx.orgId, deletedAt: null },
    };
    const [tasks, sessions, noNextAction, pendingApprovals] = await Promise.all([
      prisma.task.findMany({ where: { ...baseTask, dueAt: { lte: eod } }, include: taskInclude, orderBy: { dueAt: "asc" }, take: 300 }),
      prisma.session.findMany({
        where: {
          scheduledAt: { gte: startOfIstDay(now), lte: eod }, status: "SCHEDULED",
          enquiry: { organizationId: ctx.orgId, deletedAt: null, ...(assignees ? { ownerId: { in: assignees } } : {}) },
        },
        include: { enquiry: { select: { id: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } }, owner: { select: { name: true } } } }, branch: { select: { name: true } } },
        orderBy: { scheduledAt: "asc" },
      }),
      prisma.enquiry.findMany({
        where: {
          organizationId: ctx.orgId, deletedAt: null, stage: { notIn: ["ENROLLED", "LOST"] }, nextActionAt: null,
          ...(assignees ? { ownerId: { in: assignees } } : {}),
        },
        select: { id: true, stage: true, temperature: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } } },
        orderBy: { score: "desc" }, take: 50,
      }),
      atLeast(ctx.user, "SALES_MANAGER")
        ? prisma.conversion.count({ where: { approvedAt: null, enquiry: { organizationId: ctx.orgId } } })
        : Promise.resolve(0),
    ]);
    const rank = (t: (typeof tasks)[number]) => [t.dueAt < now ? 0 : 1, TYPE_PRIORITY[t.type] ?? 5, -t.enquiry.score, t.dueAt.getTime()];
    const sorted = [...tasks].sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
      return 0;
    });
    return {
      now,
      counts: {
        overdue: tasks.filter((t) => t.dueAt < now).length, dueToday: tasks.filter((t) => t.dueAt >= now).length,
        sessionsToday: sessions.length, noNextAction: noNextAction.length, pendingApprovals,
      },
      tasks: sorted.map((t) => ({ ...t, overdue: t.dueAt < now })),
      sessions,
      noNextAction,
    };
  });

  app.get("/tasks/upcoming", async (req) => {
    const ctx = await ctxOf(req);
    return prisma.task.findMany({
      where: { status: "OPEN", assigneeId: ctx.user.id, dueAt: { gt: endOfIstDay(new Date()) }, enquiry: { organizationId: ctx.orgId } },
      include: taskInclude, orderBy: { dueAt: "asc" }, take: 100,
    });
  });

  app.patch("/tasks/:id", async (req) => {
    const ctx = await ctxOf(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ status: z.enum(["DONE", "CANCELLED"]).optional(), outcome: z.string().max(500).optional(), dueAt: z.coerce.date().optional() }).parse(req.body);
    const task = await prisma.task.findFirst({ where: { id, enquiry: { organizationId: ctx.orgId } } });
    if (!task) throw notFound("Task");
    if (task.assigneeId !== ctx.user.id && !atLeast(ctx.user, "SALES_LEAD")) throw forbidden();
    await prisma.task.update({
      where: { id },
      data: { status: b.status, outcome: b.outcome, dueAt: b.dueAt, completedAt: b.status ? new Date() : undefined },
    });
    await logActivity(task.enquiryId, ctx.user.id, "task", `${task.title}: ${b.status ? b.status.toLowerCase() : "moved"}`);
    await refreshEnquiry(task.enquiryId);
    return { ok: true };
  });
}
