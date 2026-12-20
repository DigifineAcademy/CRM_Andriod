import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { atLeast, seesOthers, visibleUserIds } from "../lib/access.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { stepHandedOver, stepTaker } from "../lib/handover.js";
import { refreshEnquiry, logActivity } from "../lib/enquiry-service.js";
import { endOfIstDay, startOfIstDay } from "../lib/time.js";

const taskInclude = {
  enquiry: {
    select: {
      id: true, ownerId: true, stage: true, temperature: true, score: true, scoreReason: true, source: true,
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
      if (!seesOthers(ctx.user)) throw forbidden("Team view is for leads, managers and admins");
      assignees = await visibleUserIds(ctx);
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
        ? prisma.conversion.count({ where: { approvedAt: null, enquiry: { organizationId: ctx.orgId, deletedAt: null } } })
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
    const b = z.object({
      status: z.enum(["DONE", "CANCELLED"]).optional(), outcome: z.string().max(500).optional(), dueAt: z.coerce.date().optional(),
      assigneeId: z.string().uuid().optional(), // hand just this call to someone else; the lead keeps its owner
    }).parse(req.body);
    const task = await prisma.task.findFirst({ where: { id, enquiry: { organizationId: ctx.orgId } }, include: { enquiry: { select: { ownerId: true } } } });
    if (!task) throw notFound("Task");
    if (task.assigneeId !== ctx.user.id && task.enquiry.ownerId !== ctx.user.id && !atLeast(ctx.user, "SALES_LEAD")) throw forbidden();
    if (b.assigneeId) {
      if (task.status !== "OPEN") throw badRequest("CLOSED", "This step is already done");
      const to = await stepTaker(ctx, b.assigneeId);
      if (to.id === task.assigneeId) return { ok: true };
      const moved = await prisma.task.update({ where: { id }, data: { assigneeId: to.id, ...(b.dueAt ? { dueAt: b.dueAt } : {}) } });
      await stepHandedOver(ctx, moved, task.enquiry.ownerId);
      return { ok: true };
    }
    await prisma.task.update({
      where: { id },
      data: { status: b.status, outcome: b.outcome, dueAt: b.dueAt, completedAt: b.status ? new Date() : undefined },
    });
    await logActivity(task.enquiryId, ctx.user.id, "task", `${task.title}: ${b.status ? b.status.toLowerCase() : "moved"}`);
    await refreshEnquiry(task.enquiryId);
    return { ok: true };
  });
}
