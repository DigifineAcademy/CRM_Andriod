import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { enquiryScope, loadEnquiryForUser, requirePermission, type Ctx } from "../lib/access.js";
import { badRequest, notFound } from "../lib/errors.js";
import { logActivity } from "../lib/enquiry-service.js";
import { audit } from "../lib/audit.js";
import { checkSchedule, dueAt, emiState, EXIT_REASONS, istYmd, money, PAY_MODES, scheduleItem, ymdRe } from "../lib/emi.js";
import { managersOf, notify } from "../lib/activity.js";

const uuid = z.string().uuid();
const ymd = z.string().regex(ymdRe, "Pick a date");
const r = (p: number) => `₹${(p / 100).toLocaleString("en-IN")}`;
const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

async function loadConversion(ctx: Ctx, id: string) {
  const conv = await prisma.conversion.findUnique({ where: { id }, include: { installments: { orderBy: { dueDate: "asc" } } } });
  if (!conv) throw notFound("Enrolment");
  await loadEnquiryForUser(ctx, conv.enquiryId);
  return conv;
}

export async function emiRoutes(app: FastifyInstance) {
  // ---------------------------------------------------------------- enrolment status
  app.post("/conversions/:id/status", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canMarkCancellations");
    const { id } = z.object({ id: uuid }).parse(req.params);
    const conv = await loadConversion(ctx, id);
    const b = z.object({
      status: z.enum(["ACTIVE", "CANCELLED", "ABSCONDED"]), date: ymd.optional(),
      reason: z.enum(EXIT_REASONS).optional().nullable(), note: z.string().trim().max(2000).optional().nullable(),
      refundAmount: z.number().min(0).optional().nullable(), refundDate: ymd.optional().nullable(),
    }).parse(req.body);
    if (!conv.approvedAt) throw badRequest("NOT_APPROVED", "This enrolment is still waiting for approval");
    if (b.status === conv.status) throw badRequest("SAME", "The enrolment already has this status");
    if (b.status !== "ACTIVE" && !b.reason) throw badRequest("REASON", "Pick a reason");
    if (b.status !== "ACTIVE" && !b.date) throw badRequest("DATE", "Pick the date");
    const m = money({ ...conv, status: "ACTIVE", refundAmount: 0 });
    const refund = b.status === "CANCELLED" ? Math.round((b.refundAmount ?? 0) * 100) : 0;
    if (refund > m.collected) throw badRequest("REFUND", `The refund cannot be more than what was collected (${r(m.collected)})`);
    if (b.status === "CANCELLED" && refund > 0 && !b.refundDate) throw badRequest("REFUND_DATE", "Pick the refund date");

    await prisma.conversion.update({
      where: { id },
      data: b.status === "ACTIVE"
        ? { status: "ACTIVE", statusDate: null, statusReason: null, statusNote: null, refundAmount: null, refundDate: null, statusById: ctx.user.id, statusAt: new Date() }
        : {
          status: b.status, statusDate: new Date(`${b.date}T00:00:00Z`), statusReason: b.reason, statusNote: b.note || null,
          refundAmount: b.status === "CANCELLED" ? refund : null, refundDate: b.status === "CANCELLED" && b.refundDate ? new Date(`${b.refundDate}T00:00:00Z`) : null,
          statusById: ctx.user.id, statusAt: new Date(),
        },
    });
    // EMIs not yet paid stop when the student leaves, and come back if the enrolment is made active again
    if (b.status === "ACTIVE") await prisma.installment.updateMany({ where: { conversionId: id, status: "cancelled" }, data: { status: "due" } });
    else await prisma.installment.updateMany({ where: { conversionId: id, status: { in: ["due", "part_paid"] } }, data: { status: "cancelled" } });
    const after = await prisma.conversion.findUniqueOrThrow({ where: { id }, include: { installments: true } });
    const am = money(after);
    const label = b.status === "ACTIVE" ? "Enrolment made active again" : b.status === "CANCELLED" ? "Cancelled and refunded" : "Absconded";
    const summary = b.status === "ACTIVE" ? label : `${label}: ${b.reason}. Collected ${r(am.collected)}${refund ? `, refunded ${r(refund)}` : ""}, revenue lost ${r(am.lost)}`;
    await logActivity(conv.enquiryId, ctx.user.id, "enrolment_status", summary, { status: conv.status }, { status: b.status, reason: b.reason ?? null });
    await audit(req, { action: "enrolment_status_changed", entity: "enquiry", entityId: conv.enquiryId, summary, detail: { from: conv.status, to: b.status, reason: b.reason ?? null, refund: refund / 100 } });
    return { status: b.status, ...am };
  });

  // ---------------------------------------------------------------- finance partner loan status
  app.patch("/conversions/:id/loan", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canRecordEmi");
    const { id } = z.object({ id: uuid }).parse(req.params);
    const conv = await loadConversion(ctx, id);
    const b = z.object({ loanStatus: z.enum(["applied", "approved", "disbursed", "rejected"]), financePartner: z.string().trim().min(1).max(120).optional() }).parse(req.body);
    if (conv.emiType !== "FINANCE_PARTNER") throw badRequest("NOT_PARTNER", "This enrolment is not on a finance partner");
    await prisma.conversion.update({ where: { id }, data: { loanStatus: b.loanStatus, ...(b.financePartner ? { financePartner: b.financePartner } : {}) } });
    await logActivity(conv.enquiryId, ctx.user.id, "emi", `Loan ${b.loanStatus}${b.financePartner ? ` (${b.financePartner})` : ""}`);
    await audit(req, { action: "loan_status_changed", entity: "enquiry", entityId: conv.enquiryId, summary: `Loan: ${conv.loanStatus ?? "none"} → ${b.loanStatus}` });
    return { ok: true };
  });

  // ---------------------------------------------------------------- EMI schedule
  /**
   * Replaces the unpaid in-house EMIs. Paid and part-paid EMIs stay as they are; together they must add up
   * to the balance. Every changed date or amount is kept in the EMI's history.
   */
  app.put("/conversions/:id/schedule", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canRecordEmi");
    const { id } = z.object({ id: uuid }).parse(req.params);
    const conv = await loadConversion(ctx, id);
    const b = z.object({ items: z.array(scheduleItem).max(12), reason: z.string().trim().max(500).optional() }).parse(req.body);
    if (conv.status !== "ACTIVE") throw badRequest("NOT_ACTIVE", "This student has left; the EMIs are closed");
    const isInHouse = conv.paymentMode === "EMI" && conv.emiType === "IN_HOUSE";
    const isFull = conv.paymentMode === "FULL" || conv.paymentMode === "NOT_DECIDED";
    if (!isInHouse && !isFull) throw badRequest("NOT_IN_HOUSE", "Finance-partner EMIs are managed by the partner");
    const fixed = conv.installments.filter((i) => i.status === "paid" || i.status === "part_paid");
    const editable = conv.installments.filter((i) => i.status === "due");
    const fixedTotal = fixed.reduce((s, i) => s + i.amount, 0);
    const balance = conv.finalFee - conv.registrationAmount;
    const plan = checkSchedule(b.items, balance - fixedTotal, fixed.length ? "the balance still to be scheduled" : "the balance");
    if (plan.some((i) => i.id && !editable.some((e) => e.id === i.id))) throw badRequest("SCHEDULE", "A paid EMI cannot be changed here");
    if (fixed.length + plan.length > 12) throw badRequest("SCHEDULE", "At most 12 EMIs");

    const changes: string[] = [];
    for (const p of plan) {
      const old = p.id ? editable.find((e) => e.id === p.id)! : null;
      if (old) {
        const moved = istYmd(old.dueDate) !== p.dueDate, resized = old.amount !== p.amount;
        if (!moved && !resized) continue;
        await prisma.installment.update({ where: { id: old.id }, data: { dueDate: dueAt(p.dueDate), amount: p.amount, reminderSentAt: moved ? null : undefined, overdueAlertAt: moved ? null : undefined } });
        await prisma.installmentChange.create({
          data: { installmentId: old.id, fromDate: old.dueDate, toDate: dueAt(p.dueDate), fromAmount: old.amount, toAmount: p.amount, reason: b.reason || null, byId: ctx.user.id },
        });
        changes.push(`${r(old.amount)} ${day(old.dueDate)} → ${r(p.amount)} ${day(dueAt(p.dueDate))}`);
      } else {
        const created = await prisma.installment.create({ data: { conversionId: id, dueDate: dueAt(p.dueDate), amount: p.amount } });
        await prisma.installmentChange.create({ data: { installmentId: created.id, toDate: created.dueDate, toAmount: p.amount, reason: b.reason || null, byId: ctx.user.id } });
        changes.push(`added ${r(p.amount)} ${day(created.dueDate)}`);
      }
    }
    for (const old of editable.filter((e) => !plan.some((p) => p.id === e.id))) {
      await prisma.installmentChange.deleteMany({ where: { installmentId: old.id } });
      await prisma.installment.delete({ where: { id: old.id } });
      changes.push(`removed ${r(old.amount)} ${day(old.dueDate)}`);
    }
    const count = fixed.length + plan.length;
    await prisma.conversion.update({ where: { id }, data: { paymentMode: "EMI", emiType: "IN_HOUSE", emiCount: count } });
    if (changes.length) {
      const summary = `EMI schedule changed${b.reason ? ` (${b.reason})` : ""}: ${changes.join("; ")}`;
      await logActivity(conv.enquiryId, ctx.user.id, "emi", summary.slice(0, 2000));
      await audit(req, { action: "emi_schedule_changed", entity: "enquiry", entityId: conv.enquiryId, summary, detail: { changes, reason: b.reason ?? null } });
    }
    return { ok: true, changes: changes.length };
  });

  /** Records a payment against an EMI (it can be part of it). */
  app.post("/installments/:id/payment", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canRecordEmi");
    const { id } = z.object({ id: uuid }).parse(req.params);
    const inst = await prisma.installment.findUnique({ where: { id }, include: { conversion: true } });
    if (!inst) throw notFound("EMI");
    await loadEnquiryForUser(ctx, inst.conversion.enquiryId);
    const b = z.object({ amount: z.number().positive("Enter the amount paid"), date: ymd, mode: z.enum(PAY_MODES) }).parse(req.body);
    if (inst.status === "paid") throw badRequest("PAID", "This EMI is already paid");
    if (inst.status === "cancelled") throw badRequest("CANCELLED", "This EMI was stopped when the student left");
    const amount = Math.round(b.amount * 100);
    const left = inst.amount - inst.paidAmount;
    if (amount > left) throw badRequest("TOO_MUCH", `Only ${r(left)} is left on this EMI`);
    if (b.date > istYmd(new Date())) throw badRequest("FUTURE", "The payment date cannot be in the future");
    const paidAmount = inst.paidAmount + amount;
    await prisma.installment.update({
      where: { id },
      data: { paidAmount, paidAt: dueAt(b.date), paidMode: b.mode, paidById: ctx.user.id, status: paidAmount >= inst.amount ? "paid" : "part_paid" },
    });
    const n = (await prisma.installment.findMany({ where: { conversionId: inst.conversionId }, orderBy: { dueDate: "asc" }, select: { id: true } })).findIndex((x) => x.id === id) + 1;
    const summary = `EMI ${n}: ${r(amount)} received by ${b.mode.replace("_", " ")} on ${day(dueAt(b.date))}${paidAmount < inst.amount ? ` (${r(inst.amount - paidAmount)} still due)` : ""}`;
    await logActivity(inst.conversion.enquiryId, ctx.user.id, "emi", summary);
    await audit(req, { action: "emi_payment_recorded", entity: "enquiry", entityId: inst.conversion.enquiryId, summary, detail: { installmentId: id, amount: b.amount, date: b.date, mode: b.mode } });
    return { status: paidAmount >= inst.amount ? "paid" : "part_paid", paidAmount };
  });

  // ---------------------------------------------------------------- collections
  app.get("/collections", async (req) => {
    const ctx = await ctxOf(req);
    const scope = await enquiryScope(ctx);
    const now = new Date();
    const today = istYmd(now);
    const weekEnd = dueAt(istYmd(new Date(now.getTime() + 7 * 86_400_000)));
    const monthStart = new Date(`${today.slice(0, 8)}01T00:00:00+05:30`);
    const conv: Prisma.ConversionWhereInput = { status: "ACTIVE", approvedAt: { not: null }, emiType: "IN_HOUSE", enquiry: scope };
    const select = {
      id: true, dueDate: true, amount: true, paidAmount: true, paidAt: true, paidMode: true, status: true,
      conversion: { select: { id: true, enquiry: { select: { id: true, owner: { select: { name: true } }, contact: { select: { name: true, phone: true } }, course: { select: { name: true } } } } } },
    } as const;
    const [open, paid] = await Promise.all([
      prisma.installment.findMany({ where: { status: { in: ["due", "part_paid"] }, dueDate: { lte: weekEnd }, conversion: conv }, select, orderBy: { dueDate: "asc" }, take: 500 }),
      prisma.installment.findMany({ where: { paidAt: { gte: monthStart }, paidAmount: { gt: 0 }, conversion: { approvedAt: { not: null }, enquiry: scope } }, select, orderBy: { paidAt: "desc" }, take: 500 }),
    ]);
    const row = (i: (typeof open)[number]) => ({
      id: i.id, dueDate: i.dueDate, amount: i.amount, paidAmount: i.paidAmount, left: i.amount - i.paidAmount, paidAt: i.paidAt, paidMode: i.paidMode,
      state: emiState(i, now), daysLate: Math.max(0, Math.round((dueAt(today).getTime() - dueAt(istYmd(i.dueDate)).getTime()) / 86_400_000)),
      enquiryId: i.conversion.enquiry.id, conversionId: i.conversion.id, student: i.conversion.enquiry.contact.name, phone: i.conversion.enquiry.contact.phone,
      course: i.conversion.enquiry.course?.name ?? "", counsellor: i.conversion.enquiry.owner?.name ?? "",
    });
    const overdue = open.filter((i) => istYmd(i.dueDate) < today).map(row);
    const dueThisWeek = open.filter((i) => istYmd(i.dueDate) >= today).map(row);
    const collected = paid.map(row);
    const sum = (xs: { left: number }[]) => xs.reduce((s, x) => s + x.left, 0);
    return {
      overdue, dueThisWeek, collectedThisMonth: collected,
      totals: { overdue: sum(overdue), dueThisWeek: sum(dueThisWeek), collectedThisMonth: collected.reduce((s, x) => s + x.paidAmount, 0) },
    };
  });
}

/**
 * EMI reminders, during working hours: the counsellor hears 2 days before an EMI is due, and the counsellor
 * and their managers hear once when it becomes overdue. One notification per person per run.
 */
export async function checkEmis(now = new Date()) {
  const base: Prisma.InstallmentWhereInput = {
    status: { in: ["due", "part_paid"] },
    conversion: { status: "ACTIVE", approvedAt: { not: null }, emiType: "IN_HOUSE", enquiry: { deletedAt: null } },
  };
  const include = { conversion: { select: { enquiry: { select: { id: true, ownerId: true, contact: { select: { name: true } } } } } } } as const;
  const soon = await prisma.installment.findMany({
    where: { ...base, reminderSentAt: null, dueDate: { gte: dueAt(istYmd(now)), lte: dueAt(istYmd(new Date(now.getTime() + 2 * 86_400_000))) } },
    include, take: 500,
  });
  const late = await prisma.installment.findMany({ where: { ...base, overdueAlertAt: null, dueDate: { lt: dueAt(istYmd(now)) } }, include, take: 500 });

  const send = async (items: typeof soon, kind: "due" | "overdue") => {
    const byPerson = new Map<string, typeof soon>();
    for (const i of items) {
      const owner = i.conversion.enquiry.ownerId;
      if (!owner) continue;
      const to = kind === "due" ? [owner] : [owner, ...(await managersOf(owner))];
      for (const u of to) byPerson.set(u, [...(byPerson.get(u) ?? []), i]);
    }
    for (const [userId, list] of byPerson) {
      const first = list[0];
      const who = (i: (typeof list)[number]) => `${i.conversion.enquiry.contact.name} ${r(i.amount - i.paidAmount)} (${day(i.dueDate)})`;
      await notify([userId], {
        type: kind === "due" ? "emi_due" : "emi_overdue",
        title: kind === "due" ? (list.length === 1 ? "EMI due soon" : `${list.length} EMIs due soon`) : (list.length === 1 ? "EMI overdue" : `${list.length} EMIs overdue`),
        body: list.length === 1 ? `${who(first)}. Remind the student.` : `${list.slice(0, 3).map(who).join(", ")}${list.length > 3 ? ` and ${list.length - 3} more` : ""}. See EMI collections.`,
        enquiryId: list.length === 1 ? first.conversion.enquiry.id : undefined,
      });
    }
    await prisma.installment.updateMany({ where: { id: { in: items.map((i) => i.id) } }, data: kind === "due" ? { reminderSentAt: now } : { overdueAlertAt: now } });
  };
  if (soon.length) await send(soon, "due");
  if (late.length) await send(late, "overdue");
}
