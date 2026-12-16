import { z } from "zod";
import { badRequest } from "./errors.js";

export const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
/** EMIs fall due at noon India time on their day, so the date reads the same everywhere. */
export const dueAt = (ymd: string) => new Date(`${ymd}T12:00:00+05:30`);
export const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** The same day `n` months later (31 Jan + 1 month = 28/29 Feb). */
export function addMonthsYmd(ymd: string, n: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** Balance split evenly (whole rupees, the last EMI takes the remainder), one a month after enrolment. */
export function evenSchedule(balancePaise: number, n: number, startYmd: string) {
  const each = Math.floor(balancePaise / n / 100) * 100;
  return Array.from({ length: n }, (_, i) => ({ dueDate: addMonthsYmd(startYmd, i + 1), amount: i === n - 1 ? balancePaise - each * (n - 1) : each }));
}

export const scheduleItem = z.object({ id: z.string().uuid().optional(), dueDate: z.string().regex(ymdRe, "Pick a due date"), amount: z.number().positive("Each EMI needs an amount") });
export type ScheduleItem = z.infer<typeof scheduleItem>;

/** Amounts arrive in rupees; returns paise. The EMIs must add up to `targetPaise` exactly. */
export function checkSchedule(items: ScheduleItem[], targetPaise: number, what = "the balance") {
  if (!items.length) throw badRequest("SCHEDULE", "Add at least one EMI");
  if (items.length > 12) throw badRequest("SCHEDULE", "At most 12 EMIs");
  const paise = items.map((i) => ({ ...i, amount: Math.round(i.amount * 100) }));
  const total = paise.reduce((s, i) => s + i.amount, 0);
  if (total !== targetPaise) {
    const r = (p: number) => `₹${(p / 100).toLocaleString("en-IN")}`;
    throw badRequest("SCHEDULE_TOTAL", `The EMIs add up to ${r(total)}, but ${what} is ${r(targetPaise)}. Make them match.`);
  }
  return paise.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** What an instalment looks like today. */
export function emiState(i: { status: string; dueDate: Date; amount: number; paidAmount: number }, now = new Date()) {
  if (i.status === "cancelled" || i.status === "paid") return i.status;
  if (istYmd(i.dueDate) < istYmd(now)) return "overdue";
  return i.status === "part_paid" ? "part_paid" : "due";
}

export const EXIT_REASONS = ["Financial", "Job or time", "Relocated", "Not satisfied", "Health", "Personal or family", "Unreachable", "Joined elsewhere", "Other"] as const;
export const PAY_MODES = ["cash", "upi", "card", "bank_transfer", "cheque"] as const;

/** Money on an enrolment: collected so far, refunded, kept, and revenue lost if the student left. */
export function money(c: { finalFee: number; registrationAmount: number; status: string; refundAmount: number | null; installments: { paidAmount: number }[] }) {
  const collected = c.registrationAmount + c.installments.reduce((s, i) => s + i.paidAmount, 0);
  const refunded = c.status === "CANCELLED" ? c.refundAmount ?? 0 : 0;
  const kept = collected - refunded;
  const lost = c.status === "ACTIVE" ? 0 : Math.max(0, c.finalFee - kept);
  return { collected, refunded, kept, lost, outstanding: c.status === "ACTIVE" ? Math.max(0, c.finalFee - collected) : 0 };
}
