import { prisma, Role, AccessLevel, type Prisma } from "../db.js";
import { forbidden, notFound } from "./errors.js";

export const RANK: Record<Role, number> = {
  SUPER_ADMIN: 6, ADMIN: 5, SALES_MANAGER: 4, SALES_LEAD: 3, SALES_EXECUTIVE: 2, SALES_INTERN: 1,
};

/** Access a role gets by default; the founder can change it per person. */
export const DEFAULT_ACCESS: Record<Role, AccessLevel> = {
  SUPER_ADMIN: "ALL", ADMIN: "ALL", SALES_MANAGER: "TEAM", SALES_LEAD: "TEAM", SALES_EXECUTIVE: "SELF", SALES_INTERN: "SELF",
};

/** Switches the founder turns on per person in Users and access. The founder has all of them. */
export const PERMISSIONS = [
  "canAssignCalls", "canAssignLeads", "canMarkCancellations", "canRecordEmi", "canImport", "canInactivityReport", "canViewHistory",
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Permissions = Record<Permission, boolean>;

/** Switches a new person starts with, by role. */
export function defaultPermissions(role: Role): Permissions {
  const p = Object.fromEntries(PERMISSIONS.map((k) => [k, false])) as Permissions;
  p.canAssignCalls = ["SUPER_ADMIN", "ADMIN", "SALES_MANAGER", "SALES_LEAD"].includes(role);
  // the CSO and CFO (Admin role) see fresh, unassigned leads and assign them
  p.canAssignLeads = role === "SUPER_ADMIN" || role === "ADMIN";
  return p;
}

export interface AuthUser { id: string; role: Role; name: string; accessLevel: AccessLevel; perms: Permissions; sessionId?: string }
export interface Ctx { user: AuthUser; orgId: string }

type UserRow = { id: string; role: Role; name: string; accessLevel: AccessLevel } & Permissions;
export function authUserOf(u: UserRow, sessionId?: string): AuthUser {
  return {
    id: u.id, role: u.role, name: u.name, accessLevel: u.accessLevel, sessionId,
    perms: Object.fromEntries(PERMISSIONS.map((k) => [k, u.role === "SUPER_ADMIN" || !!u[k]])) as Permissions,
  };
}

export const isFounder = (u: AuthUser) => u.role === "SUPER_ADMIN";

const PERMISSION_TEXT: Record<Permission, string> = {
  canAssignCalls: "assign calls", canAssignLeads: "assign or reassign leads", canMarkCancellations: "mark cancellations and absconding", canRecordEmi: "record EMI payments",
  canImport: "import leads", canInactivityReport: "download the inactivity report", canViewHistory: "view user history",
};

export function requirePermission(u: AuthUser, p: Permission) {
  if (!u.perms[p]) throw forbidden(`You do not have permission to ${PERMISSION_TEXT[p]}. Ask the founder.`);
}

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

/**
 * Prisma filter limiting enquiries to what this user may see in this organization:
 * - leads owned by the people their access level covers;
 * - unassigned (new) leads only for the founder and people with "assign leads";
 * - any lead on one of their own call lists, while it is there;
 * - any lead with a step (a call) handed to them, while that step is open.
 */
export async function enquiryScope(ctx: Ctx): Promise<Prisma.EnquiryWhereInput> {
  const base = { organizationId: ctx.orgId, deletedAt: null };
  const ids = await visibleUserIds(ctx);
  const assigner = ctx.user.perms.canAssignLeads;
  if (!ids && assigner) return base;
  const owned: Prisma.EnquiryWhereInput = ids ? { ownerId: { in: ids } } : { ownerId: { not: null } };
  return {
    ...base,
    AND: [{
      OR: [
        owned,
        ...(assigner ? [{ ownerId: null }] : []),
        { callListItems: { some: { status: { not: "moved" }, callList: { assigneeId: ctx.user.id, cancelledAt: null } } } },
        // a call handed to them on someone else's lead, until it is done
        { tasks: { some: { assigneeId: ctx.user.id, status: "OPEN" } } },
      ],
    }],
  };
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
