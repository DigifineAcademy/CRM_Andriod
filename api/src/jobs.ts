import { prisma } from "./db.js";
import { config } from "./config.js";
import { addMinutes, isWorkingHours } from "./lib/time.js";
import { createTask, logActivity, pickCounsellor, refreshEnquiry } from "./lib/enquiry-service.js";

/**
 * Background rules, run every minute in the API process. At Digifine's scale an in-process loop
 * is enough; move to a queue (Redis + BullMQ) when there is more than one API instance.
 */
export async function runJobsOnce(now = new Date()) {
  // 1. Speed-to-lead breach: a new lead untouched after N minutes in working hours goes to the next counsellor (once).
  if (isWorkingHours(now)) {
    const stale = await prisma.task.findMany({
      where: {
        type: "FIRST_CALL", status: "OPEN", dueAt: { lt: addMinutes(now, -(config.reassignAfterMinutes - config.firstCallSlaMinutes)) },
        enquiry: { firstCalledAt: null, stage: "NEW", deletedAt: null, activities: { none: { type: "sla_reassign" } } },
      },
      include: { enquiry: true },
      take: 50,
    });
    for (const t of stale) {
      const next = await pickCounsellor(t.enquiry.organizationId, t.enquiry.courseId, [t.assigneeId]);
      if (!next) continue;
      await prisma.enquiry.update({ where: { id: t.enquiryId }, data: { ownerId: next } });
      await prisma.task.update({ where: { id: t.id }, data: { assigneeId: next, dueAt: addMinutes(now, config.firstCallSlaMinutes) } });
      await logActivity(t.enquiryId, null, "sla_reassign", `Not called within ${config.reassignAfterMinutes} min: reassigned`, { ownerId: t.assigneeId }, { ownerId: next });
    }
  }

  // 2. A visit or demo 2 hours past its time and never checked in becomes a no-show with a recovery task.
  const missed = await prisma.session.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lt: addMinutes(now, -120) } },
    include: { enquiry: true }, take: 100,
  });
  for (const s of missed) {
    await prisma.session.update({ where: { id: s.id }, data: { status: "NO_SHOW" } });
    await prisma.task.updateMany({ where: { enquiryId: s.enquiryId, status: "OPEN", type: { in: ["VISIT_REMINDER", "DEMO_REMINDER"] } }, data: { status: "CANCELLED", completedAt: now } });
    await createTask(s.enquiry, "NO_SHOW_RECOVERY", addMinutes(now, 30), { templateKey: "no_show" });
    await logActivity(s.enquiryId, null, "session", "Not checked in: marked no-show");
    await refreshEnquiry(s.enquiryId);
  }
}

/** Hourly: re-score open enquiries so inactivity decay shows up without anyone touching the lead. */
export async function rescoreOpen() {
  const open = await prisma.enquiry.findMany({ where: { stage: { notIn: ["ENROLLED", "LOST"] }, deletedAt: null }, select: { id: true } });
  for (const e of open) await refreshEnquiry(e.id);
}

export function startJobs(log: (msg: string, err?: unknown) => void) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try { await runJobsOnce(); } catch (err) { log("jobs failed", err); } finally { busy = false; }
  };
  setInterval(tick, 60_000).unref();
  setInterval(() => rescoreOpen().catch((err) => log("rescore failed", err)), 3_600_000).unref();
  void tick();
}
