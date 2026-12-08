import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { ctxOf } from "../app.js";
import { RANK } from "../lib/access.js";
import { LOST_REASONS, SALES_SOURCES } from "../lib/enquiry-service.js";

async function orgsFor(userId: string, accessLevel: string) {
  if (accessLevel === "ALL") return prisma.organization.findMany({ select: { id: true, name: true, code: true }, orderBy: { name: "asc" } });
  const rows = await prisma.userOrganization.findMany({ where: { userId }, include: { organization: { select: { id: true, name: true, code: true } } } });
  return rows.map((r) => r.organization).sort((a, b) => a.name.localeCompare(b.name));
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/login", async (req) => {
    const body = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }).parse(req.body);
    const user = await prisma.user.findFirst({ where: { email: body.email, active: true, deletedAt: null } });
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      await prisma.auditLog.create({ data: { action: "login_failed", entity: "user", entityId: body.email, ip: req.ip } });
      throw new HttpError(401, "BAD_CREDENTIALS", "Wrong email or password");
    }
    await prisma.auditLog.create({ data: { userId: user.id, action: "login", ip: req.ip } });
    const token = app.jwt.sign({ sub: user.id });
    return {
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, rank: RANK[user.role], accessLevel: user.accessLevel },
      organizations: await orgsFor(user.id, user.accessLevel),
    };
  });

  app.get("/me", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return {
      user: { id: u.id, name: u.name, email: u.email, role: u.role, rank: RANK[u.role], accessLevel: u.accessLevel },
      organizations: await orgsFor(u.id, u.accessLevel),
    };
  });

  app.post("/me/push-token", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const { token } = z.object({ token: z.string().min(10).max(300) }).parse(req.body);
    await prisma.user.update({ where: { id: user.id }, data: { pushToken: token } });
    return { ok: true };
  });

  /** The app calls this every couple of minutes while it is open on screen. */
  app.post("/me/heartbeat", async (req) => {
    await ctxOf(req, { org: false });
    return { ok: true };
  });

  /** Notifications for this user. `since` returns only newer ones (the app polls). */
  app.get("/notifications", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const { since, limit } = z.object({ since: z.coerce.date().optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }).parse(req.query);
    const items = await prisma.notification.findMany({
      where: { userId: user.id, ...(since ? { createdAt: { gt: since } } : {}) }, orderBy: { createdAt: "desc" }, take: limit,
    });
    const unread = await prisma.notification.count({ where: { userId: user.id, readAt: null } });
    return { items, unread };
  });

  app.post("/notifications/read", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const { ids } = z.object({ ids: z.array(z.string().uuid()).optional() }).parse(req.body ?? {});
    await prisma.notification.updateMany({ where: { userId: user.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
    return { ok: true };
  });

  /** My open steps and visits/demos for the next 3 days, so the phone can ring at the right times. */
  app.get("/reminders", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const until = new Date(Date.now() + 3 * 86_400_000);
    const [tasks, sessions] = await Promise.all([
      prisma.task.findMany({
        where: { assigneeId: user.id, status: "OPEN", dueAt: { lte: until }, enquiry: { deletedAt: null } },
        select: { id: true, title: true, type: true, dueAt: true, enquiryId: true, enquiry: { select: { contact: { select: { name: true } }, course: { select: { name: true } } } } },
        orderBy: { dueAt: "asc" }, take: 200,
      }),
      prisma.session.findMany({
        where: { counsellorId: user.id, status: "SCHEDULED", scheduledAt: { gte: new Date(), lte: until } },
        select: { id: true, type: true, mode: true, scheduledAt: true, enquiryId: true, enquiry: { select: { contact: { select: { name: true } } } }, branch: { select: { name: true } } },
        orderBy: { scheduledAt: "asc" }, take: 100,
      }),
    ]);
    return { tasks, sessions };
  });

  /** Everything the app needs for dropdowns in the selected organization. */
  app.get("/meta", async (req) => {
    const ctx = await ctxOf(req);
    const [courses, branches, team, templates] = await Promise.all([
      prisma.course.findMany({ where: { organizationId: ctx.orgId, active: true }, orderBy: [{ group: "asc" }, { name: "asc" }] }),
      prisma.branch.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
      prisma.user.findMany({
        where: { active: true, deletedAt: null, organizations: { some: { organizationId: ctx.orgId } } },
        select: { id: true, name: true, role: true, managerId: true, accessLevel: true }, orderBy: { name: "asc" },
      }),
      prisma.template.findMany({ where: { organizationId: ctx.orgId, active: true }, select: { key: true, name: true, body: true, channel: true }, orderBy: { name: "asc" } }),
    ]);
    return { courses, branches, team, templates, lostReasons: LOST_REASONS, sources: SALES_SOURCES };
  });
}
