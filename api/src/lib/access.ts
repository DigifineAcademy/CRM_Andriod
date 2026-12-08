import { prisma, Role, AccessLevel } from "../db.js";
import { forbidden, notFound } from "./errors.js";

export const RANK: Record<Role, number> = {
  SUPER_ADMIN: 6, ADMIN: 5, SALES_MANAGER: 4, SALES_LEAD: 3, SALES_EXECUTIVE: 2, SALES_INTERN: 1,
};

/** Access a role gets by default; the founder can change it per person. */
export const DEFAULT_ACCESS: Record<Role, AccessLevel> = {
  SUPER_ADMIN: "ALL", ADMIN: "ALL", SALES_MANAGER: "TEAM", SALES_LEAD: "TEAM", SALES_EXECUTIVE: "SELF", SALES_INTERN: "SELF",
};

export interface AuthUser { id: string; role: Role; name: string; accessLevel: AccessLevel }
export interface Ctx { user: AuthUser; orgId: string }

/** Role-based capabilities (approve, reassign). Visibility is separate: see visibleUserIds. */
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

/**
 * Users whose data this user may see in this organization.
 * `undefined` means "everyone, including unassigned leads".
 */
export async function visibleUserIds(ctx: Ctx): Promise<string[] | undefined> {
  switch (ctx.user.accessLevel) {
    case "ALL":
    case "ORGANIZATION":
      return undefined;
    case "TEAM":
      return teamIds(ctx.user.id);
    default:
      return [ctx.user.id];
  }
}

/** Can this user see more than their own work? (Team screen, team views.) */
export const seesOthers = (u: AuthUser) => u.accessLevel !== "SELF";

/** Prisma filter limiting enquiries to what this user may see in this organization. */
export async function enquiryScope(ctx: Ctx) {
  const base = { organizationId: ctx.orgId, deletedAt: null };
  const ids = await visibleUserIds(ctx);
  return ids ? { ...base, ownerId: { in: ids } } : base;
}

/** Members of this organization the user may see (for team reports). */
export async function visibleMembers(ctx: Ctx) {
  const ids = await visibleUserIds(ctx);
  return prisma.user.findMany({
    where: {
      deletedAt: null, organizations: { some: { organizationId: ctx.orgId } },
      ...(ids ? { id: { in: ids } } : {}),
    },
    select: { id: true, name: true, role: true, managerId: true, active: true, lastActiveAt: true, workStart: true, workEnd: true },
    orderBy: { name: "asc" },
  });
}

export async function assertCanSeeUser(ctx: Ctx, userId: string) {
  const ids = await visibleUserIds(ctx);
  if (ids && !ids.includes(userId)) throw forbidden("This person is not in your team");
  const m = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId, organizationId: ctx.orgId } } });
  if (!m) throw notFound("Team member");
}

export async function loadEnquiryForUser(ctx: Ctx, id: string) {
  const enquiry = await prisma.enquiry.findFirst({ where: { id, ...(await enquiryScope(ctx)) } });
  if (!enquiry) throw notFound("Enquiry");
  return enquiry;
}

export async function assertOrgMember(user: AuthUser, orgId: string) {
  if (user.accessLevel === "ALL") {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw notFound("Organization");
    return;
  }
  const m = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId: user.id, organizationId: orgId } } });
  if (!m) throw forbidden("You are not a member of this organization");
}
