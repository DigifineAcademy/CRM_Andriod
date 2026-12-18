import { prisma } from "../db.js";

/**
 * Hide old or test leads without deleting them. A hidden lead gets archivedAt and deletedAt (the same
 * moment), so every list, queue, report, export and search leaves it out. Its notes, calls and history stay
 * in the database. Visitor forms from before the cutoff are hidden too, and alerts about hidden leads are
 * marked read. unhideLeads brings back everything this hid.
 */
export async function hiddenLeadCounts(cutoff: Date) {
  const where = { createdAt: { lt: cutoff }, deletedAt: null };
  const [leads, byStage, enrolled, openTasks, visits, callItems, visitorForms] = await Promise.all([
    prisma.enquiry.count({ where }),
    prisma.enquiry.groupBy({ by: ["stage"], where, _count: { _all: true } }),
    prisma.conversion.count({ where: { enquiry: where } }),
    prisma.task.count({ where: { status: "OPEN", enquiry: where } }),
    prisma.session.count({ where: { status: "SCHEDULED", enquiry: where } }),
    prisma.callListItem.count({ where: { status: "pending", enquiry: where } }),
    prisma.visitorForm.count({ where: { createdAt: { lt: cutoff }, archivedAt: null } }),
  ]);
  return {
    leads, enrolled, openTasks, scheduledVisitsAndDemos: visits, pendingCallListItems: callItems, visitorForms,
    byStage: Object.fromEntries(byStage.map((s) => [s.stage, s._count._all])),
  };
}

export async function hideLeadsBefore(cutoff: Date, at = new Date()) {
  const ids = (await prisma.enquiry.findMany({ where: { createdAt: { lt: cutoff }, deletedAt: null }, select: { id: true } })).map((e) => e.id);
  const leads = await prisma.enquiry.updateMany({ where: { id: { in: ids } }, data: { archivedAt: at, deletedAt: at } });
  const forms = await prisma.visitorForm.updateMany({ where: { createdAt: { lt: cutoff }, archivedAt: null }, data: { archivedAt: at } });
  const alerts = await prisma.notification.updateMany({ where: { enquiryId: { in: ids }, readAt: null }, data: { readAt: at } });
  await prisma.auditLog.create({
    data: { action: "leads.hide_old", summary: `Hid ${leads.count} leads that came in before ${cutoff.toISOString()}`, detail: { cutoff: cutoff.toISOString(), at: at.toISOString(), leads: leads.count, visitorForms: forms.count } },
  });
  return { leads: leads.count, visitorForms: forms.count, alertsMarkedRead: alerts.count };
}

export async function unhideLeads() {
  // only leads this hid: a lead deleted on its own (deletedAt different from archivedAt) stays deleted
  const leads = await prisma.$executeRaw`UPDATE Enquiry SET deletedAt = NULL, archivedAt = NULL WHERE archivedAt IS NOT NULL AND deletedAt = archivedAt`;
  const forms = await prisma.visitorForm.updateMany({ where: { archivedAt: { not: null } }, data: { archivedAt: null } });
  await prisma.auditLog.create({ data: { action: "leads.unhide_old", summary: `Brought back ${leads} hidden leads`, detail: { leads, visitorForms: forms.count } } });
  return { leads, visitorForms: forms.count };
}
