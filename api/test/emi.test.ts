/**
 * Enrolment status (cancelled and refunded, absconded), in-house EMI schedule, payments, collections, reminders, reports.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { checkEmis } from "../src/routes/emi.js";
import { addMonthsYmd, dueAt, istYmd } from "../src/lib/emi.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const FOUNDER = "founder@digifine.test", MGR = "manager.mumbai@digifine.test", LEAD = "lead.mumbai@digifine.test", EXEC = "exec1.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const uniq = String(Date.now()).slice(-7);
let meta: any;
const refused = (code: number) => code === 400 || code === 422;
const today = () => istYmd(new Date());

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });
const course = (name: string) => meta.courses.find((c: any) => c.name === name).id;
const setPerms = (email: string, permissions: Record<string, boolean>) => call(FOUNDER, "PATCH", `/admin/users/${S[email].userId}`, { permissions });

async function enrol(n: string, extra: Record<string, unknown> = {}) {
  const phone = `96${uniq}${n}`;
  const add = (await call(EXEC, "POST", "/enquiries", { name: `Emi Student ${n}`, phone, courseId: course("Graphic Design") })).json();
  const r = await call(EXEC, "POST", `/enquiries/${add.id}/registration`, {
    firstName: "Emi", lastName: `Student ${n}`, email: `emi${n}@example.com`, phone, courseId: course("Graphic Design"),
    salesRepId: S[EXEC].userId, enrolmentOfficerId: S[EXEC].userId, fees: 40000, registrationAmount: 10000, emiMonths: 3, emiThrough: "IN_HOUSE", ...extra,
  });
  return { r, enquiryId: add.id as string };
}
const convOf = (enquiryId: string) => prisma.conversion.findUniqueOrThrow({ where: { enquiryId }, include: { installments: { orderBy: { dueDate: "asc" }, include: { changes: true } } } });

before(async () => {
  app = await buildApp();
  for (const e of [FOUNDER, MGR, LEAD, EXEC]) await login(e);
  meta = (await call(EXEC, "GET", "/meta")).json();
  await setPerms(EXEC, { canRecordEmi: false, canMarkCancellations: false });
  await setPerms(LEAD, { canRecordEmi: true, canMarkCancellations: true });
});
after(async () => { await app.close(); await prisma.$disconnect(); });

test("registration: EMIs pre-filled one a month after enrolment, or set by hand; they must add up to the balance", async () => {
  const { r, enquiryId } = await enrol("1", { enrolmentDate: "2026-01-31" });
  assert.equal(r.statusCode, 201, r.body);
  const c = await convOf(enquiryId);
  assert.deepEqual(c.installments.map((i) => istYmd(i.dueDate)), ["2026-02-28", "2026-03-31", "2026-04-30"], "same day each month, end of month kept");
  assert.equal(c.installments.reduce((s, i) => s + i.amount, 0), 3_000_000);

  const bad = await enrol("2", { emiSchedule: [{ dueDate: "2027-01-10", amount: 10000 }, { dueDate: "2027-02-10", amount: 10000 }] });
  assert.ok(refused(bad.r.statusCode));
  assert.match(bad.r.json().message, /add up to ₹20,000.*₹30,000/);
  const ok = await enrol("3", { emiSchedule: [{ dueDate: "2027-02-05", amount: 20000 }, { dueDate: "2027-01-20", amount: 10000 }] });
  assert.equal(ok.r.statusCode, 201, ok.r.body);
  const c3 = await convOf(ok.enquiryId);
  assert.deepEqual(c3.installments.map((i) => [istYmd(i.dueDate), i.amount]), [["2027-01-20", 1_000_000], ["2027-02-05", 2_000_000]]);
  assert.equal(c3.emiCount, 2, "the count follows the schedule");
});

test("EMI schedule: change dates and amounts with history; paid EMIs stay; permission needed", async () => {
  const { enquiryId } = await enrol("4");
  const c = await convOf(enquiryId);
  const items = c.installments.map((i) => ({ id: i.id, dueDate: istYmd(i.dueDate), amount: i.amount / 100 }));
  assert.equal((await call(EXEC, "PUT", `/conversions/${c.id}/schedule`, { items })).statusCode, 403, "counsellor without the switch");
  // pay the first EMI
  const pay = await call(LEAD, "POST", `/installments/${c.installments[0].id}/payment`, { amount: 10000, date: today(), mode: "upi" });
  assert.equal(pay.statusCode, 200, pay.body);
  // reschedule the rest: move one, split the other in two
  const next = [
    { id: c.installments[1].id, dueDate: istYmd(new Date(c.installments[1].dueDate.getTime() + 5 * 86_400_000)), amount: 10000 },
    { id: c.installments[2].id, dueDate: addMonthsYmd(today(), 3), amount: 5000 },
    { dueDate: addMonthsYmd(today(), 4), amount: 5000 },
  ];
  const r = await call(LEAD, "PUT", `/conversions/${c.id}/schedule`, { items: next, reason: "Student asked for more time" });
  assert.equal(r.statusCode, 200, r.body);
  const after = await convOf(enquiryId);
  assert.equal(after.installments.length, 4);
  assert.equal(after.installments[0].status, "paid", "paid EMI untouched");
  const moved = after.installments.find((i) => i.id === c.installments[1].id)!;
  assert.equal(moved.changes.length, 1);
  assert.equal(istYmd(moved.changes[0].fromDate!), istYmd(c.installments[1].dueDate));
  assert.equal(moved.changes[0].reason, "Student asked for more time");
  // totals must match what is left
  const wrong = await call(LEAD, "PUT", `/conversions/${c.id}/schedule`, { items: next.slice(0, 2) });
  assert.ok(refused(wrong.statusCode));
  // a paid EMI cannot be sent as an edit
  const paidEdit = await call(LEAD, "PUT", `/conversions/${c.id}/schedule`, { items: [{ id: c.installments[0].id, dueDate: today(), amount: 20000 }] });
  assert.ok(refused(paidEdit.statusCode));
  const lead = (await call(LEAD, "GET", `/enquiries/${enquiryId}`)).json();
  assert.equal(lead.conversionMoney.collected, 2_000_000, "registration + first EMI");
  assert.ok(lead.conversion.installments.some((i: any) => i.changes.length), "history on the lead screen");
});

test("payments: part payments, too much or future dates refused", async () => {
  const { enquiryId } = await enrol("5");
  const c = await convOf(enquiryId);
  const id = c.installments[0].id;
  assert.ok(refused((await call(LEAD, "POST", `/installments/${id}/payment`, { amount: 20000, date: today(), mode: "cash" })).statusCode), "more than the EMI");
  assert.ok(refused((await call(LEAD, "POST", `/installments/${id}/payment`, { amount: 100, date: addMonthsYmd(today(), 1), mode: "cash" })).statusCode), "future date");
  assert.equal((await call(LEAD, "POST", `/installments/${id}/payment`, { amount: 4000, date: today(), mode: "cash" })).json().status, "part_paid");
  assert.equal((await call(LEAD, "POST", `/installments/${id}/payment`, { amount: 6000, date: today(), mode: "upi" })).json().status, "paid");
  assert.ok(refused((await call(LEAD, "POST", `/installments/${id}/payment`, { amount: 1, date: today(), mode: "upi" })).statusCode), "already paid");
  assert.ok(await prisma.auditLog.findFirst({ where: { action: "emi_payment_recorded", entityId: enquiryId } }));
});

test("collections: overdue, due this week, collected this month; reminders 2 days before and once when overdue", async () => {
  const { enquiryId } = await enrol("6");
  const c = await convOf(enquiryId);
  const yesterday = istYmd(new Date(Date.now() - 86_400_000)), tomorrow = istYmd(new Date(Date.now() + 86_400_000));
  await prisma.installment.update({ where: { id: c.installments[0].id }, data: { dueDate: dueAt(yesterday) } });
  await prisma.installment.update({ where: { id: c.installments[1].id }, data: { dueDate: dueAt(tomorrow) } });
  const col = (await call(EXEC, "GET", "/collections")).json();
  const late = col.overdue.find((i: any) => i.id === c.installments[0].id);
  assert.ok(late, "overdue listed");
  assert.equal(late.daysLate, 1);
  assert.ok(col.dueThisWeek.some((i: any) => i.id === c.installments[1].id));
  assert.ok(col.totals.collectedThisMonth > 0);

  const before = { exec: await prisma.notification.count({ where: { userId: S[EXEC].userId, type: { in: ["emi_due", "emi_overdue"] } } }), lead: await prisma.notification.count({ where: { userId: S[LEAD].userId, type: "emi_overdue" } }) };
  await checkEmis();
  await checkEmis(); // nothing twice
  const due = await prisma.notification.findMany({ where: { userId: S[EXEC].userId, type: { in: ["emi_due", "emi_overdue"] } }, orderBy: { createdAt: "desc" } });
  assert.equal(due.length - before.exec, 2, "one 'due soon' and one 'overdue' for the counsellor");
  assert.ok(await prisma.notification.count({ where: { userId: S[LEAD].userId, type: "emi_overdue" } }) > before.lead, "the team lead hears about overdue EMIs");
  const i0 = await prisma.installment.findUniqueOrThrow({ where: { id: c.installments[0].id } });
  assert.ok(i0.overdueAlertAt);
});

test("cancelled and refunded, absconded: reasons, revenue lost, EMIs stopped; net sales in reports; can be undone", async () => {
  const a = await enrol("7");
  const ca = await convOf(a.enquiryId);
  assert.equal((await call(EXEC, "POST", `/conversions/${ca.id}/status`, { status: "CANCELLED", date: today(), reason: "Financial" })).statusCode, 403);
  assert.ok(refused((await call(LEAD, "POST", `/conversions/${ca.id}/status`, { status: "CANCELLED", date: today() })).statusCode), "reason needed");
  assert.ok(refused((await call(LEAD, "POST", `/conversions/${ca.id}/status`, { status: "CANCELLED", date: today(), reason: "Financial", refundAmount: 20000, refundDate: today() })).statusCode), "refund above what was collected");
  const r = await call(LEAD, "POST", `/conversions/${ca.id}/status`, { status: "CANCELLED", date: today(), reason: "Financial", note: "Lost job", refundAmount: 4000, refundDate: today() });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().collected, 1_000_000);
  assert.equal(r.json().lost, 3_400_000, "40,000 fee − (10,000 collected − 4,000 refunded)");
  assert.ok((await convOf(a.enquiryId)).installments.every((i) => i.status === "cancelled"));

  const b = await enrol("8");
  const cb = await convOf(b.enquiryId);
  await call(LEAD, "POST", `/installments/${cb.installments[0].id}/payment`, { amount: 10000, date: today(), mode: "upi" });
  const ab = await call(LEAD, "POST", `/conversions/${cb.id}/status`, { status: "ABSCONDED", date: today(), reason: "Unreachable" });
  assert.equal(ab.json().lost, 2_000_000);
  assert.equal((await convOf(b.enquiryId)).installments[0].status, "paid", "paid EMI stays paid");

  const d = (await call(MGR, "GET", "/dashboard?days=1")).json();
  assert.ok(d.sales.cancelled >= 1 && d.sales.absconded >= 1);
  assert.equal(d.sales.netRevenuePaise, d.sales.grossRevenuePaise - d.sales.lostRevenuePaise);
  assert.ok(d.exitReasons.some((x: any) => x.status === "CANCELLED" && x.reason === "Financial"));
  const me = d.perCounsellor.find((p: any) => p.id === S[EXEC].userId);
  assert.ok(me.cancelled >= 1 && me.absconded >= 1 && me.exitRate > 0);

  // undo: EMIs come back
  assert.equal((await call(LEAD, "POST", `/conversions/${ca.id}/status`, { status: "ACTIVE" })).statusCode, 200);
  const back = await convOf(a.enquiryId);
  assert.equal(back.status, "ACTIVE");
  assert.ok(back.installments.every((i) => i.status === "due"));
  // EMIs of a student who left cannot be rescheduled or paid
  assert.ok(refused((await call(LEAD, "POST", `/installments/${cb.installments[1].id}/payment`, { amount: 100, date: today(), mode: "upi" })).statusCode));
});

test("finance partner: loan status can be updated; its EMIs are not scheduled in the CRM", async () => {
  const { r, enquiryId } = await enrol("9", { emiMonths: 6, emiThrough: "FINANCE_PARTNER", financePartner: "Propelld", loanStatus: "applied" });
  assert.equal(r.statusCode, 201, r.body);
  const c = await convOf(enquiryId);
  assert.equal(c.installments.length, 0);
  assert.equal((await call(LEAD, "PATCH", `/conversions/${c.id}/loan`, { loanStatus: "disbursed" })).statusCode, 200);
  assert.equal((await convOf(enquiryId)).loanStatus, "disbursed");
  assert.ok(refused((await call(LEAD, "PUT", `/conversions/${c.id}/schedule`, { items: [{ dueDate: today(), amount: 30000 }] })).statusCode));
});
