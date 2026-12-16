/**
 * Show every lead matching a name or phone, in every organization, with its stage and enrolment.
 *   npx tsx scripts/find-lead.ts <part of name or phone>
 */
import { prisma } from "../src/db.js";

const q = process.argv.slice(2).join(" ").trim();
const day = (d: Date | null | undefined) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "-");

async function main() {
  if (!q) { console.log("Use: npx tsx scripts/find-lead.ts <part of name or phone>"); return; }
  const digits = q.replace(/\D/g, "");
  const leads = await prisma.enquiry.findMany({
    where: { contact: { OR: [{ name: { contains: q } }, ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-10) } }] : [])] } },
    include: {
      contact: { select: { name: true, phone: true } }, course: { select: { name: true } }, owner: { select: { name: true } },
      organization: { select: { code: true } },
      conversion: { select: { courseLabel: true, approvedAt: true, status: true, createdAt: true, closedById: true } },
    },
    orderBy: [{ contactId: "asc" }, { createdAt: "asc" }],
    take: 50,
  });
  if (!leads.length) { console.log(`No lead matches "${q}".`); return; }
  console.table(leads.map((e) => ({
    person: e.contact.name, phone: e.contact.phone, org: e.organization.code, course: e.course?.name ?? "-",
    stage: e.stage, came_in: day(e.createdAt), enrolled_at: day(e.enrolledAt),
    enrolment: e.conversion ? `${e.conversion.courseLabel ?? "same course"} · ${e.conversion.approvedAt ? "approved" : "waiting approval"} · saved ${day(e.conversion.createdAt)}` : "-",
    deleted: e.deletedAt ? "yes" : "", owner: e.owner?.name ?? "-",
  })));
}
main().catch((e) => { console.error(e?.message ?? e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
