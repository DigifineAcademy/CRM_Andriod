/**
 * Hide (never delete) every lead that came in before the cutoff: old, test and fake leads.
 *   npx tsx scripts/hide-old-leads.ts                 shows what would be hidden, changes nothing
 *   npx tsx scripts/hide-old-leads.ts --yes           hides them
 *   npx tsx scripts/hide-old-leads.ts --undo          brings every hidden lead back
 * Another cutoff: --before 2026-12-18T22:10:00+05:30
 */
import { prisma } from "../src/db.js";
import { hiddenLeadCounts, hideLeadsBefore, unhideLeads } from "../src/lib/hide-leads.js";

const args = process.argv.slice(2);
const at = args.indexOf("--before");
const cutoff = new Date(at >= 0 ? args[at + 1] : "2026-12-18T22:10:00+05:30");
const ist = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

async function main() {
  if (Number.isNaN(cutoff.getTime())) throw new Error("The --before date is not a date, e.g. 2026-12-18T22:10:00+05:30");
  if (args.includes("--undo")) {
    const r = await unhideLeads();
    console.log(`Brought back ${r.leads} leads and ${r.visitorForms} visitor forms.`);
    return;
  }
  const c = await hiddenLeadCounts(cutoff);
  console.log(`Leads that came in before ${ist(cutoff)} (India time):`);
  console.table({ ...c.byStage });
  console.log(`  ${c.leads} leads in all, ${c.enrolled} with an enrolment form, ${c.openTasks} open follow-ups, ${c.scheduledVisitsAndDemos} booked visits or demos,`);
  console.log(`  ${c.pendingCallListItems} still waiting on call lists, ${c.visitorForms} visitor forms.`);
  if (!args.includes("--yes")) {
    console.log("\nNothing changed. Run again with --yes to hide them (nothing is deleted; --undo brings them back).");
    return;
  }
  const r = await hideLeadsBefore(cutoff);
  console.log(`\nHidden: ${r.leads} leads and ${r.visitorForms} visitor forms; ${r.alertsMarkedRead} alerts about them marked read.`);
}
main().catch((e) => { console.error(e?.message ?? e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
