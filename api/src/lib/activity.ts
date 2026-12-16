import { prisma } from "../db.js";
import { istParts, istTime } from "./time.js";

/** Any authenticated request or app heartbeat counts as activity. Writes at most once a minute. */
export async function markActive(userId: string, last: Date | null) {
  const now = new Date();
  const since = last ? now.getTime() - last.getTime() : Infinity;
  if (since >= 0 && since < 60_000) return;
  await prisma.user.update({ where: { id: userId }, data: { lastActiveAt: now } });
  // close an open inactivity spell
  const open = await prisma.inactivityEvent.findFirst({ where: { userId, endedAt: null } });
  if (open) {
    await prisma.inactivityEvent.update({
      where: { id: open.id },
      data: { endedAt: now, minutes: Math.round((now.getTime() - open.inactiveSince.getTime()) / 60000) },
    });
  }
}

export const istDateKey = (d: Date) => {
  const p = istParts(d);
  return `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
};

const hm = (s: string) => { const [h, m] = s.split(":").map(Number); return { h, m }; };

/** Working window (UTC instants) for a user on the IST date containing `at`, or null if off. */
export async function workingWindow(user: { id: string; workStart: string; workEnd: string }, at: Date) {
  const key = istDateKey(at);
  const sched = await prisma.workSchedule.findUnique({ where: { userId_date: { userId: user.id, date: key } } });
  if (sched?.off) return null;
  const start = hm(sched?.start ?? user.workStart), end = hm(sched?.end ?? user.workEnd);
  const p = istParts(at);
  return { start: istTime(p.y, p.m, p.day, start.h, start.m), end: istTime(p.y, p.m, p.day, end.h, end.m), custom: !!sched };
}

/** Managers up the chain who should hear about this person (stops at the first sales manager or above). */
export async function managersOf(userId: string): Promise<string[]> {
  const out: string[] = [];
  let cur = await prisma.user.findUnique({ where: { id: userId }, select: { managerId: true } });
  while (cur?.managerId && out.length < 6) {
    const m = await prisma.user.findUnique({ where: { id: cur.managerId }, select: { id: true, role: true, managerId: true, active: true } });
    if (!m) break;
    if (m.active) out.push(m.id);
    if (["SALES_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(m.role)) break;
    cur = m;
  }
  return out;
}

export async function notify(userIds: string[], n: { type: string; title: string; body: string; enquiryId?: string; subjectUserId?: string; organizationId?: string }) {
  if (!userIds.length) return;
  // a notification about a lead opens in that lead's organization
  const organizationId = n.organizationId ?? (n.enquiryId ? (await prisma.enquiry.findUnique({ where: { id: n.enquiryId }, select: { organizationId: true } }))?.organizationId : undefined);
  await prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, ...n, organizationId })) });
}
