import { prisma, Role } from "../db.js";
import { forbidden, notFound } from "./errors.js";

export const RANK: Record<Role, number> = {
  SUPER_ADMIN: 6, ADMIN: 5, SALES_MANAGER: 4, SALES_LEAD: 3, SALES_EXECUTIVE: 2, SALES_INTERN: 1,
};

export interface AuthUser { id: string; role: Role; name: string }
export interface Ctx { user: AuthUser; orgId: string }

export const atLeast = (u: AuthUser, role: Role) => RANK[u.role] >= RANK[role];

/** Ids of the user and everyone reporting to them, at any depth. */
export async function teamIds(userId: string): Promise<string[]> {
  const ids = new Set([userId]);
  let frontier = [userId];
  while (frontier.length) {
    const rows = await prisma.user.findMany({ where: { managerId: { in: frontier } }, select: { id: true } });
    frontier = rows.map((r) => r.id).filter((id) => !ids.has(id));
    frontier.forEach((id) => ids.add(id));
  }
  return [...ids];
}

/** Prisma filter limiting enquiries to what this user may see in this organization. */
export async function enquiryScope(ctx: Ctx) {
  const base = { organizationId: ctx.orgId, deletedAt: null };
  if (atLeast(ctx.user, "SALES_MANAGER")) return base;
  if (ctx.user.role === "SALES_LEAD") return { ...base, ownerId: { in: await teamIds(ctx.user.id) } };
  return { ...base, ownerId: ctx.user.id };
}

export async function loadEnquiryForUser(ctx: Ctx, id: string) {
  const enquiry = await prisma.enquiry.findFirst({ where: { id, ...(await enquiryScope(ctx)) } });
  if (!enquiry) throw notFound("Enquiry");
  return enquiry;
}

export async function assertOrgMember(user: AuthUser, orgId: string) {
  if (user.role === "SUPER_ADMIN") {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw notFound("Organization");
    return;
  }
  const m = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId: user.id, organizationId: orgId } } });
  if (!m) throw forbidden("You are not a member of this organization");
}
