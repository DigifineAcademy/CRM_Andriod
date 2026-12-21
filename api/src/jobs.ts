import { prisma } from "./db.js";
import { config } from "./config.js";
import { addMinutes, isWorkingHours } from "./lib/time.js";
import { createTask, logActivity, pickCounsellor, refreshEnquiry } from "./lib/enquiry-service.js";
import { managersOf, notify, workingWindow } from "./lib/activity.js";
import { checkEmis } from "./routes/emi.js";
import { sendMorningBriefings } from "./routes/briefing.js";

const INACTIVE_AFTER_MIN = Number(process.env.INACTIVE_AFTER_MINUTES ?? 30);
const hhmm = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

/**
 * Inactivity: a sales lead, executive or intern who has not used the app for 30+ minutes inside their
 * working hours (default 09:00–22:00 IST, or what their manager set for the day). One alert per spell.
 */
export async function checkInactivity(now = new Date()) {
  const people = await prisma.user.findMany({
    where: { active: true, deletedAt: null, role: { in: ["SALES_LEAD", "SALES_EXECUTIVE", "SALES_INTERN"] } },
    select: { id: true, name: true, lastActiveAt: true, workStart: true, workEnd: true },
  });
  for (const u of people) {
    const win = await workingWindow(u, now);
    const open = await prisma.inactivityEvent.findFirst({ where: { userId: u.id, endedAt: null } });
    const inside = !!win && now >= win.start && now <= win.end;
    if (!inside) {
      // working day over (or day off): close the spell at the end of working hours
      if (open) {
        const endAt = win && now > win.end ? win.end : now;
        const stop = endAt > open.inactiveSince ? endAt : open.inactiveSince;
        await prisma.inactivityEvent.update({ where: { id: open.id }, data: { endedAt: stop, minutes: Math.round((stop.getTime() - open.inactiveSince.getTime()) / 60000) } });
      }
      continue;
    }
    if (open) continue;
    const since = u.lastActiveAt && u.lastActiveAt > win!.start ? u.lastActiveAt : win!.start;
    if (now.getTime() - since.getTime() < INACTIVE_AFTER_MIN * 60_000) continue;
    await prisma.inactivityEvent.create({ data: { userId: u.id, inactiveSince: since, detectedAt: now } });
    await notify(await managersOf(u.id), {
      type: "inactivity", subjectUserId: u.id, title: `${u.name} inactive for ${INACTIVE_AFTER_MIN}+ min`,
      body: u.lastActiveAt && u.lastActiveAt > win!.start
        ? `Last used the CRM at ${hhmm(u.lastActiveAt)}. Working hours ${hhmm(win!.start)}–${hhmm(win!.end)}.`
        : `Has not opened the CRM since working hours started at ${hhmm(win!.start)}.`,
    });
  }
}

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
      const c = await prisma.contact.findUnique({ where: { id: t.enquiry.contactId }, select: { name: true } });
      await notify([next], { type: "new_lead", title: "New lead: call now", body: `${c?.name ?? "A lead"} was not called in time and is now yours`, enquiryId: t.enquiryId });
      await notify(await managersOf(t.assigneeId), { type: "sla_reassign", title: "Lead not called in time", body: `${c?.name ?? "A lead"} was moved to another counsellor after ${config.reassignAfterMinutes} min`, enquiryId: t.enquiryId });
    }
  }

  // 2. A visit or demo 2 hours past its time and never checked in becomes a no-show with a recovery task.
  const missed = await prisma.session.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lt: addMinutes(now, -120) }, enquiry: { deletedAt: null } },
    include: { enquiry: true }, take: 100,
  });
  for (const s of missed) {
    await prisma.session.update({ where: { id: s.id }, data: { status: "NO_SHOW" } });
    await prisma.task.updateMany({ where: { enquiryId: s.enquiryId, status: "OPEN", type: { in: ["VISIT_REMINDER", "DEMO_REMINDER"] } }, data: { status: "CANCELLED", completedAt: now } });
    await createTask(s.enquiry, "NO_SHOW_RECOVERY", addMinutes(now, 30), { templateKey: s.type === "DEMO_CLASS" ? "missed_demo" : "missed_visit" });
    await logActivity(s.enquiryId, null, "session", "Not checked in: marked no-show");
    await refreshEnquiry(s.enquiryId);
  }

  // 3. Inactivity alerts for managers
  await checkInactivity(now);

  // 4. EMI reminders (2 days before) and overdue alerts, in working hours
  if (isWorkingHours(now)) await checkEmis(now);

  // 5. My day: one briefing per person at the start of their working hours
  await sendMorningBriefings(now);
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
