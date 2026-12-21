/**
 * Read-only: every active person, their role, access level and organizations, and so which organizations'
 * data they can open. Changes nothing.
 *   npx tsx scripts/who-sees-what.ts
 */
import { prisma } from "../src/db.js";

async function main() {
  const orgs = await prisma.organization.findMany({ select: { id: true, name: true } });
  const short = (n: string) => n.replace(/^Digifine\s+/i, "");
  const users = await prisma.user.findMany({
    where: { active: true, deletedAt: null },
    select: { name: true, email: true, role: true, accessLevel: true, organizations: { select: { organization: { select: { name: true } } } } },
    orderBy: { name: "asc" },
  });
  console.table(users.map((u) => ({
    name: u.name, email: u.email, role: u.role, access: u.accessLevel,
    member_of: u.organizations.map((o) => short(o.organization.name)).join(" + ") || "none",
    can_open: u.accessLevel === "ALL" ? `ALL (${orgs.map((o) => short(o.name)).join(" + ")})` : u.organizations.map((o) => short(o.organization.name)).join(" + "),
  })));
}
main().catch((e) => { console.error(e?.message ?? e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
