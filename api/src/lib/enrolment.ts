import { prisma, type Conversion, type Enquiry } from "../db.js";
import type { Ctx } from "./access.js";
import { badRequest } from "./errors.js";
import { addDays } from "./time.js";
import { cancelOpenTasks, createTask, logActivity, moveStage, queueAdEvents } from "./enquiry-service.js";
import { managersOf, notify } from "./activity.js";
import { esc, layout, sendMail } from "./mail.js";
import { mailConfig } from "../config.js";
import { checkSchedule, dueAt, evenSchedule, istYmd, type ScheduleItem } from "./emi.js";

export interface ConversionInput {
  /** One course; for a combo the first of `courseIds`; empty for a custom course (then `courseLabel` names it). */
  courseId: string | null; courseIds?: string[] | null; courseLabel?: string | null;
  registrationNote?: string | null; noteInEmail?: boolean; batchOrStart?: string | null; batchStartDate?: Date | null;
  feeRupees: number; discountRupees: number; registrationRupees: number; registeredAt?: Date | null;
  paymentMode: "FULL" | "EMI" | "NOT_DECIDED"; emiCount?: number | null; emiType?: "IN_HOUSE" | "FINANCE_PARTNER" | null;
  closedById: string; followupById?: string | null; creditSplitPct?: number | null;
  salesRepId?: string | null; enrolmentOfficerId?: string | null; registrationMode?: string | null;
  financePartner?: string | null; loanStatus?: string | null;
  /** In-house EMIs set by hand (rupees, YYYY-MM-DD); when absent the balance is split evenly. */
  emiSchedule?: ScheduleItem[] | null;
}

const paise = (r: number) => Math.round(r * 100);

/** Creates the enrolment record and its EMI schedule. Interns' enrolments wait for a manager's approval. */
export async function createConversion(ctx: Ctx, e: Enquiry, b: ConversionInput) {
  if (e.stage === "ENROLLED") throw badRequest("ALREADY_ENROLLED", "Already enrolled");
  if (await prisma.conversion.findUnique({ where: { enquiryId: e.id } })) throw badRequest("PENDING_APPROVAL", "A conversion is already waiting for approval");
  if (b.discountRupees > b.feeRupees) throw badRequest("DISCOUNT", "Discount cannot exceed the fee");
  const finalFee = paise(b.feeRupees - b.discountRupees);
  const registration = paise(b.registrationRupees);
  if (registration > finalFee) throw badRequest("REGISTRATION", "Registration amount cannot be more than the net fees");
  if (b.paymentMode === "EMI" && !b.emiCount) throw badRequest("EMI_COUNT", "Choose the number of EMIs (1 to 12)");
  if (b.paymentMode === "EMI" && !b.emiType) throw badRequest("EMI_TYPE", "Choose in-house EMI or finance partner");
  const needsApproval = ctx.user.role === "SALES_INTERN";
  const emi = b.paymentMode === "EMI";
  const conv = await prisma.conversion.create({
    data: {
      enquiryId: e.id, courseId: b.courseId, courseIds: b.courseIds?.length ? b.courseIds : undefined, courseLabel: b.courseLabel || null,
      registrationNote: b.registrationNote || null, noteInEmail: b.noteInEmail ?? true, batchOrStart: b.batchOrStart || null, batchStartDate: b.batchStartDate ?? null,
      feeAgreed: paise(b.feeRupees), discount: paise(b.discountRupees), finalFee,
      paymentMode: b.paymentMode, emiCount: emi ? b.emiCount : null, emiType: emi ? b.emiType : null,
      registrationAmount: registration, registeredAt: b.registeredAt ?? new Date(),
      closedById: b.closedById, followupById: b.followupById ?? null, creditSplitPct: b.creditSplitPct ?? null,
      salesRepId: b.salesRepId ?? null, enrolmentOfficerId: b.enrolmentOfficerId ?? null, registrationMode: b.registrationMode ?? null,
      financePartner: emi && b.emiType === "FINANCE_PARTNER" ? b.financePartner || null : null,
      loanStatus: emi && b.emiType === "FINANCE_PARTNER" ? b.loanStatus || null : null,
      approvedById: needsApproval ? null : ctx.user.id, approvedAt: needsApproval ? null : new Date(),
    },
  });
  // In-house EMIs: as set on the form, or the balance split evenly, one a month after enrolment.
  // (Finance-partner EMIs are the partner's.)
  if (emi && b.emiType === "IN_HOUSE" && b.emiCount) {
    const balance = finalFee - registration;
    const plan = b.emiSchedule?.length
      ? checkSchedule(b.emiSchedule, balance)
      : evenSchedule(balance, b.emiCount, istYmd(conv.registeredAt ?? new Date()));
    for (const i of plan) await prisma.installment.create({ data: { conversionId: conv.id, dueDate: dueAt(i.dueDate), amount: i.amount } });
    if (plan.length !== b.emiCount) await prisma.conversion.update({ where: { id: conv.id }, data: { emiCount: plan.length } });
  }
  await logActivity(e.id, ctx.user.id, "conversion", needsApproval ? "Enrolment submitted for manager approval" : "Enrolled");
  if (needsApproval) {
    const name = (await prisma.contact.findUnique({ where: { id: e.contactId }, select: { name: true } }))?.name ?? "A student";
    await notify(await managersOf(ctx.user.id), { type: "approval", title: "Enrolment to approve", body: `${ctx.user.name} enrolled ${name}. Tap to approve.`, enquiryId: e.id });
  } else {
    await completeEnrolment(e.id, ctx.user.id);
  }
  return { conv, needsApproval };
}

/** Enrolled: stage, ad-platform event with the fee, referral ask at day 30, close remaining sales tasks. */
export async function completeEnrolment(enquiryId: string, userId: string) {
  let e = await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });
  const conv = await prisma.conversion.findUniqueOrThrow({ where: { enquiryId } });
  await cancelOpenTasks(enquiryId);
  e = await moveStage(e, "ENROLLED", userId, { force: true });
  await queueAdEvents(e, "enrolled", conv.finalFee);
  await createTask(e, "REFERRAL_ASK", addDays(new Date(), 30), { templateKey: "referral_ask" });
  if (conv.paymentMode === "NOT_DECIDED") await createTask(e, "CONFIRM_PAYMENT_MODE", addDays(new Date(), 3));
  const next = await prisma.task.findFirst({ where: { enquiryId, status: "OPEN" }, orderBy: { dueAt: "asc" } });
  await prisma.enquiry.update({ where: { id: enquiryId }, data: { score: 100, temperature: "HOT", scoreReason: "Enrolled", nextActionType: next?.type ?? null, nextActionAt: next?.dueAt ?? null } });
}

const inr = (p: number) => `Rs ${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

/** Builds the enrolment confirmation for a student. */
export async function confirmationEmail(conversionId: string) {
  const c = await prisma.conversion.findUniqueOrThrow({
    where: { id: conversionId },
    include: { installments: { orderBy: { dueDate: "asc" } }, enquiry: { include: { contact: true, branch: true, organization: true } } },
  });
  const course = c.courseLabel ? { name: c.courseLabel } : c.courseId ? await prisma.course.findUnique({ where: { id: c.courseId }, select: { name: true } }) : null;
  const student = c.enquiry.contact;
  const first = student.name.split(/\s+/)[0];
  const paid = c.registrationAmount, balance = c.finalFee - c.registrationAmount;
  const plan = c.paymentMode === "FULL" ? "Full payment"
    : c.paymentMode === "EMI" ? `${c.emiCount} month${c.emiCount === 1 ? "" : "s"} EMI${c.emiType === "FINANCE_PARTNER" ? ` through ${c.financePartner || "our finance partner"}` : " (in-house)"}`
    : "To be confirmed";
  const lines: [string, string][] = [
    ["Student", student.name], ["Course", course?.name ?? ""], ...(c.enquiry.branch ? [["Branch", c.enquiry.branch.name] as [string, string]] : []),
    ["Enrolment date", day(c.registeredAt ?? c.createdAt)],
    ...(c.batchStartDate ? [["Batch starts", day(c.batchStartDate)] as [string, string]] : []),
    ["Fees", inr(c.feeAgreed)], ...(c.discount ? [["Discount", inr(c.discount)] as [string, string]] : []),
    ["Net fees", inr(c.finalFee)], ["Registration amount paid", inr(paid)], ["Balance", inr(balance)], ["Payment plan", plan],
  ];
  const emis = c.emiType === "IN_HOUSE" ? c.installments.map((i, n) => `EMI ${n + 1}: ${inr(i.amount)} due ${day(i.dueDate)}`) : [];
  const text = [
    `Dear ${first},`, "",
    `Welcome to Digifine Academy. Your enrolment is confirmed.`, "",
    ...lines.map(([k, v]) => `${k}: ${v}`),
    ...(emis.length ? ["", "Your EMI dates:", ...emis] : []),
    ...(c.enquiry.branch?.address ? ["", `Address: ${c.enquiry.branch.address}`] : []),
    ...(c.registrationNote && c.noteInEmail ? ["", `Note: ${c.registrationNote}`] : []),
    "", "Please keep this email for your records. Reply to it if anything above is not correct.", "", "Digifine Academy",
  ].join("\n");
  const table = `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:15px;margin:0 0 16px">${lines
    .map(([k, v]) => `<tr><td style="color:#5b5b70;border-bottom:1px solid #eee">${esc(k)}</td><td style="font-weight:bold;border-bottom:1px solid #eee;text-align:right">${esc(v)}</td></tr>`).join("")}</table>`;
  const emiTable = emis.length ? `<p style="font-size:15px;margin:0 0 8px;font-weight:bold">Your EMI dates</p><ul style="font-size:15px;margin:0 0 16px;padding-left:18px">${emis.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  const html = layout("Your enrolment is confirmed", [`Dear ${first}, welcome to Digifine Academy.`], undefined,
    `${table}${emiTable}${c.registrationNote && c.noteInEmail ? `<p style="font-size:15px;line-height:22px;background:#f0f0f5;border-radius:6px;padding:10px 12px;white-space:pre-line"><b>Note:</b> ${esc(c.registrationNote)}</p>` : ""}${c.enquiry.branch?.address ? `<p style="font-size:15px">Address: ${esc(c.enquiry.branch.address)}</p>` : ""}<p style="font-size:15px;line-height:22px">Please keep this email for your records. Reply to it if anything above is not correct.</p>`);
  return { to: student.email, subject: `Enrolment confirmed: ${course?.name ?? "your course"} at Digifine Academy`, text, html };
}

/** Emails the confirmation to the student and records the result on the enrolment. Never throws. */
export async function sendConfirmation(conversionId: string): Promise<Conversion> {
  let status = "sent";
  let to: string | null = null;
  try {
    const m = await confirmationEmail(conversionId);
    to = m.to;
    if (!m.to) status = "no_email";
    else {
      const r = await sendMail({ to: m.to, subject: m.subject, text: m.text, html: m.html });
      if (!r.delivered) status = mailConfig().configured ? "failed" : "not_set_up";
    }
  } catch {
    status = "failed";
  }
  return prisma.conversion.update({
    where: { id: conversionId },
    data: { confirmationEmailTo: to, confirmationEmailStatus: status, confirmationEmailAt: status === "sent" ? new Date() : undefined },
  });
}
