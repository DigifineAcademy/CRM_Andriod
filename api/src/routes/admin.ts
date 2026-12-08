import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { DEFAULT_ACCESS, type AuthUser } from "../lib/access.js";
import { badRequest, forbidden } from "../lib/errors.js";

const ROLES = ["SUPER_ADMIN", "ADMIN", "SALES_MANAGER", "SALES_LEAD", "SALES_EXECUTIVE", "SALES_INTERN"] as const;
const ACCESS = ["ALL", "ORGANIZATION", "TEAM", "SELF"] as const;

/** Only the founder (super admin role) manages people and who sees what. */
function requireFounder(u: AuthUser) {
  if (u.role !== "SUPER_ADMIN") throw forbidden("Only a super admin can manage users and access");
}

const userSelect = {
  id: true, name: true, email: true, phone: true, role: true, accessLevel: true, managerId: true, active: true,
  lastActiveAt: true, workStart: true, workEnd: true, organizations: { select: { organizationId: true } },
} as const;

/** A manager must not end up reporting to someone who reports to them. */
async function assertNoCycle(userId: string, managerId: string | null | undefined) {
  let cur = managerId;
  for (let i = 0; cur && i < 20; i++) {
    if (cur === userId) throw badRequest("MANAGER_CYCLE", "That would make this person report to someone in their own team");
    cur = (await prisma.user.findUnique({ where: { id: cur }, select: { managerId: true } }))?.managerId;
  }
}

export async function adminRoutes(app: FastifyInstance) {
  app.get("/admin/users", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    requireFounder(user);
    const [users, organizations] = await Promise.all([
      prisma.user.findMany({ where: { deletedAt: null }, select: userSelect, orderBy: [{ active: "desc" }, { name: "asc" }] }),
      prisma.organization.findMany({ select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
    ]);
    return { users: users.map((u) => ({ ...u, organizationIds: u.organizations.map((o) => o.organizationId), organizations: undefined })), organizations };
  });

  const body = z.object({
    name: z.string().trim().min(1).max(120), email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(20).optional().nullable(), role: z.enum(ROLES), accessLevel: z.enum(ACCESS).optional(),
    managerId: z.string().uuid().nullable().optional(), organizationIds: z.array(z.string().uuid()).min(1, "Pick at least one organization"),
    active: z.boolean().optional(), password: z.string().min(8, "Password must be at least 8 characters").max(100).optional(),
  });

  app.post("/admin/users", async (req, reply) => {
    const { user } = await ctxOf(req, { org: false });
    requireFounder(user);
    const b = body.extend({ password: z.string().min(8, "Password must be at least 8 characters").max(100) }).parse(req.body);
    if (await prisma.user.findUnique({ where: { email: b.email } })) throw badRequest("EMAIL_TAKEN", "Someone already uses this email");
    const u = await prisma.user.create({
      data: {
        name: b.name, email: b.email, phone: b.phone || null, role: b.role, accessLevel: b.accessLevel ?? DEFAULT_ACCESS[b.role],
        managerId: b.managerId ?? null, passwordHash: await bcrypt.hash(b.password, 10),
        organizations: { create: b.organizationIds.map((organizationId) => ({ organizationId })) },
      },
      select: { id: true },
    });
    await prisma.auditLog.create({ data: { userId: user.id, action: "user_created", entity: "user", entityId: u.id, ip: req.ip } });
    reply.status(201);
    return u;
  });

  app.patch("/admin/users/:id", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    requireFounder(user);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = body.partial().parse(req.body);
    if (id === user.id) {
      if (b.active === false) throw badRequest("SELF", "You cannot deactivate your own account");
      if ((b.role && b.role !== "SUPER_ADMIN") || (b.accessLevel && b.accessLevel !== "ALL")) {
        throw badRequest("SELF", "You cannot remove your own super admin access");
      }
    }
    if (b.managerId !== undefined) await assertNoCycle(id, b.managerId);
    if (b.email) {
      const other = await prisma.user.findUnique({ where: { email: b.email } });
      if (other && other.id !== id) throw badRequest("EMAIL_TAKEN", "Someone already uses this email");
    }
    await prisma.user.update({
      where: { id },
      data: {
        name: b.name, email: b.email, phone: b.phone === undefined ? undefined : b.phone || null, role: b.role, accessLevel: b.accessLevel,
        managerId: b.managerId, active: b.active, passwordHash: b.password ? await bcrypt.hash(b.password, 10) : undefined,
      },
    });
    if (b.organizationIds) {
      await prisma.userOrganization.deleteMany({ where: { userId: id, organizationId: { notIn: b.organizationIds } } });
      for (const organizationId of b.organizationIds) {
        await prisma.userOrganization.upsert({
          where: { userId_organizationId: { userId: id, organizationId } }, create: { userId: id, organizationId }, update: {},
        });
      }
    }
    // A deactivated person's leads stay visible to managers; open steps move to their manager.
    if (b.active === false) {
      const u = await prisma.user.findUniqueOrThrow({ where: { id }, select: { managerId: true } });
      if (u.managerId) await prisma.task.updateMany({ where: { assigneeId: id, status: "OPEN" }, data: { assigneeId: u.managerId } });
    }
    await prisma.auditLog.create({ data: { userId: user.id, action: b.password ? "user_updated_password" : "user_updated", entity: "user", entityId: id, ip: req.ip } });
    return { ok: true };
  });
}
