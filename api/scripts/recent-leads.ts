/**
 * The newest leads in the database, in every organization, with source and owner.
 *   npx tsx scripts/recent-leads.ts [how many, default 15] [source, e.g. website]
 */
import { prisma } from "../src/db.js";

const [n, source] = process.argv.slice(2);
const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

async function main() {
  const leads = await prisma.enquiry.findMany({
    where: { deletedAt: null, ...(source ? { source } : {}) },
    orderBy: { createdAt: "desc" }, take: Math.min(Number(n) || 15, 100),
    include: { contact: { select: { name: true, phone: true } }, course: { select: { name: true } }, owner: { select: { name: true } }, organization: { select: { code: true } } },
  });
  console.table(leads.map((e) => ({
    came_in: when(e.createdAt), org: e.organization.code, name: e.contact.name, phone: e.contact.phone,
    source: e.source, course: e.course?.name ?? "-", owner: e.owner?.name ?? "UNASSIGNED", stage: e.stage,
    landing_page: (e.landingPage ?? "").slice(0, 50),
  })));
}
main().catch((e) => { console.error(e?.message ?? e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
