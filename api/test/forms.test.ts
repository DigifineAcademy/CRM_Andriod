/**
 * Visitor form (staff, visitor's own phone, link / QR), registration form with confirmation email, audience report.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { outbox } from "../src/lib/mail.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const MGR = "manager.mumbai@digifine.test", EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test", INTERN = "intern.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const uniq = String(Date.now()).slice(-7);
let meta: any;

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });
const course = (name: string) => meta.courses.find((c: any) => c.name === name).id;
/** Refused as invalid input (400 from field checks, 422 from business rules). */
const refused = (code: number) => code === 400 || code === 422;
const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

before(async () => {
  app = await buildApp();
  for (const e of [MGR, EXEC, EXEC2, INTERN]) await login(e);
  meta = (await call(EXEC, "GET", "/meta")).json();
});
after(async () => { await app.close(); await prisma.$disconnect(); });

let visitorPhone = "";
test("visitor form for a new person with two courses: one person, two leads, both Visited", async () => {
  visitorPhone = `97${uniq}1`;
  const r = await call(EXEC, "POST", "/visitor-forms", {
    firstName: "Priya", lastName: "Shah", email: "priya@example.com", phone: visitorPhone, altPhone: `97${uniq}9`,
    place: "  vashi ", qualification: "Bachelor's (pursuing)", college: "DY Patil", dateOfBirth: "2004-05-10",
    courseIds: [course("Graphic Design"), course("Digital Marketing")], salesRepId: S[EXEC2].userId, counsellorId: S[EXEC].userId,
    channel: "CENTRE", branchId: meta.branches[0].id,
  });
  assert.equal(r.statusCode, 201, r.body);
  const { enquiryIds } = r.json();
  assert.equal(enquiryIds.length, 2);
  const es = await prisma.enquiry.findMany({ where: { id: { in: enquiryIds } }, include: { contact: true, tasks: { where: { status: "OPEN" } } } });
  assert.ok(es.every((e) => e.stage === "VISITED" && e.source === "walk_in" && e.ownerId === S[EXEC].userId));
  assert.equal(es[0].contactId, es[1].contactId);
  const c = es[0].contact;
  assert.equal(c.name, "Priya Shah");
  assert.equal(c.college, "DY Patil");
  assert.equal(c.qualification, "Bachelor's (pursuing)");
  assert.equal(c.dateOfBirth?.toISOString().slice(0, 10), "2004-05-10");
  assert.equal(c.altPhone, `+9197${uniq}9`);
  assert.ok(!es.some((e) => e.tasks.some((t) => t.type === "FIRST_CALL")), "no first call for someone already in the centre");
  assert.ok(es.every((e) => e.tasks.some((t) => t.type === "CALLBACK")), "a follow-up call after the visit");
  const detail = (await call(EXEC, "GET", `/enquiries/${enquiryIds[0]}`)).json();
  assert.equal(detail.visits.length, 1);
  assert.equal(detail.visits[0].channel, "CENTRE");
  assert.ok(detail.userNames[S[EXEC2].userId], "names the sales representative");
});

test("an existing lead visits: the same lead moves to Visited and today's booked visit is completed", async () => {
  const phone = `97${uniq}2`;
  const add = (await call(EXEC, "POST", "/enquiries", { name: "Rohan Old", phone, courseId: course("Data Analytics") })).json();
  for (const item of ["BROCHURE", "ADDRESS"]) await call(EXEC, "POST", `/enquiries/${add.id}/details-shared`, { item });
  const at = new Date(Date.now() + 30 * 60_000);
  const booked = await call(EXEC, "POST", `/enquiries/${add.id}/sessions`, { type: "CAMPUS_VISIT", scheduledAt: at.toISOString(), branchId: meta.branches[0].id });
  assert.ok(booked.statusCode < 300, booked.body);
  const r = await call(EXEC, "POST", "/visitor-forms", {
    firstName: "Rohan", lastName: "Mehra", phone: `+91 ${phone}`, courseIds: [course("Data Analytics")], counsellorId: S[EXEC].userId, filledBy: "VISITOR_PHONE",
  });
  assert.equal(r.statusCode, 201, r.body);
  assert.deepEqual(r.json().enquiryIds, [add.id]);
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: add.id }, include: { contact: true, sessions: true } });
  assert.equal(e.stage, "VISITED");
  assert.equal(e.contact.name, "Rohan Mehra", "name corrected from the form");
  if (new Date(at.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10) === today()) assert.equal(e.sessions[0].status, "COMPLETED");
  const f = await prisma.visitorForm.findFirstOrThrow({ where: { enquiryIds: { array_contains: add.id } as any } });
  assert.equal(f.filledBy, "VISITOR_PHONE");
});

test("visitor form checks its fields", async () => {
  const bad = (p: any) => call(EXEC, "POST", "/visitor-forms", { firstName: "A", lastName: "B", phone: `97${uniq}3`, ...p });
  assert.ok(refused((await bad({ phone: "123" })).statusCode));
  assert.ok(refused((await bad({ email: "not-an-email" })).statusCode));
  assert.ok(refused((await bad({ dateOfBirth: "2030-01-01" })).statusCode));
  assert.ok(refused((await bad({ qualification: "PhD" })).statusCode));
  assert.ok(refused((await bad({ firstName: "" })).statusCode));
  assert.ok(refused((await bad({ altPhone: "Kurla" })).statusCode));
});

test("visitor fills the form on their own phone through a link or QR code", async () => {
  const link = await call(EXEC, "POST", "/visitor-links", { kind: "mine", channel: "GOOGLE_MEET" });
  assert.equal(link.statusCode, 200, link.body);
  const u = new URL(link.json().url);
  assert.equal(u.pathname, "/app/visit");
  const t = u.searchParams.get("t")!;
  const form = (await app.inject({ method: "GET", url: `/public/visitor-form?t=${encodeURIComponent(t)}` })).json();
  assert.equal(form.channel, "GOOGLE_MEET");
  assert.equal(form.staffId, S[EXEC].userId);
  assert.ok(form.courses.length >= 8);
  assert.ok(!form.staff.some((s: any) => s.name === "Founder"), "the founder is not listed");
  const before = await prisma.notification.count({ where: { userId: S[EXEC].userId, type: "visitor_form" } });
  const phone = `97${uniq}4`;
  const r = await app.inject({
    method: "POST", url: `/public/visitor-form?t=${encodeURIComponent(t)}`,
    payload: { firstName: "Meet", lastName: "Visitor", phone, email: "meet@example.com", courseIds: [course("Video Editing")], dateOfBirth: "1999-01-02", qualification: "Bachelor's" },
  });
  assert.equal(r.statusCode, 201, r.body);
  const e = await prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+91${phone}` } } });
  assert.equal(e.source, "google_meet");
  assert.equal(e.ownerId, S[EXEC].userId, "a personal link names its counsellor");
  assert.equal(e.stage, "VISITED");
  assert.equal(await prisma.notification.count({ where: { userId: S[EXEC].userId, type: "visitor_form" } }), before + 1);
  // the QR code is a picture of the link
  const qr = await app.inject({ method: "GET", url: `/public/visitor-form/qr.png?t=${encodeURIComponent(t)}` });
  assert.equal(qr.statusCode, 200);
  assert.equal(qr.headers["content-type"], "image/png");
  // a form link is not a sign-in, and a bad link is refused
  assert.equal((await app.inject({ method: "GET", url: "/me", headers: { authorization: `Bearer ${t}` } })).statusCode, 401);
  assert.equal((await app.inject({ method: "GET", url: "/public/visitor-form?t=not-a-real-link-token" })).statusCode, 410);
  // reception links name nobody; the visitor may pick a counsellor
  const rec = new URL((await call(EXEC, "POST", "/visitor-links", { kind: "reception", branchId: meta.branches[1].id })).json().url).searchParams.get("t")!;
  const rf = (await app.inject({ method: "GET", url: `/public/visitor-form?t=${encodeURIComponent(rec)}` })).json();
  assert.equal(rf.staffId, null);
  assert.equal(rf.branch.id, meta.branches[1].id);
});

let enquiryForReg = "";
test("registration form: sale to the sales representative, in-house EMIs, confirmation email to the student", async () => {
  const phone = `97${uniq}5`;
  const add = (await call(EXEC, "POST", "/enquiries", { name: "Kavya Iyer", phone, courseId: course("Full Stack Development") })).json();
  enquiryForReg = add.id;
  const base = {
    firstName: "Kavya", lastName: "Iyer", phone, place: "Thane", qualification: "Bachelor's", college: "VJTI", dateOfBirth: "2002-08-15",
    courseId: course("Full Stack Development"), salesRepId: S[EXEC2].userId, enrolmentOfficerId: S[EXEC].userId, enrolmentDate: today(),
    fees: 60000, discount: 5000, registrationAmount: 10000, registrationMode: "upi", emiMonths: 3, emiThrough: "IN_HOUSE",
  };
  const noEmail = await call(EXEC, "POST", `/enquiries/${add.id}/registration`, base);
  assert.ok(refused(noEmail.statusCode));
  assert.match(noEmail.json().message, /email/i);
  const tooMuch = await call(EXEC, "POST", `/enquiries/${add.id}/registration`, { ...base, email: "kavya@example.com", registrationAmount: 56000 });
  assert.ok(refused(tooMuch.statusCode));
  const sentBefore = outbox.length;
  const r = await call(EXEC, "POST", `/enquiries/${add.id}/registration`, { ...base, email: "kavya@example.com" });
  assert.equal(r.statusCode, 201, r.body);
  const out = r.json();
  assert.equal(out.pendingApproval, false);
  assert.equal(out.email.to, "kavya@example.com");
  assert.equal(out.email.status, "not_set_up", "no mailbox in tests: recorded, not lost");
  const conv = await prisma.conversion.findUniqueOrThrow({ where: { enquiryId: add.id }, include: { installments: { orderBy: { dueDate: "asc" } } } });
  assert.equal(conv.closedById, S[EXEC2].userId, "the sale goes to the sales representative");
  assert.equal(conv.enrolmentOfficerId, S[EXEC].userId);
  assert.equal(conv.finalFee, 5_500_000);
  assert.equal(conv.installments.length, 3);
  assert.equal(conv.installments.reduce((s, i) => s + i.amount, 0), 4_500_000, "EMIs add up to the balance");
  const mail = outbox[outbox.length - 1];
  assert.equal(outbox.length, sentBefore + 1);
  assert.equal(mail.to, "kavya@example.com");
  assert.match(mail.subject, /Enrolment confirmed: Full Stack Development/);
  assert.match(mail.text, /Net fees: Rs 55,000/);
  assert.match(mail.text, /Registration amount paid: Rs 10,000/);
  assert.match(mail.text, /Balance: Rs 45,000/);
  assert.match(mail.text, /EMI 3: Rs 15,000 due/);
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: add.id }, include: { contact: true } });
  assert.equal(e.stage, "ENROLLED");
  assert.equal(e.contact.email, "kavya@example.com");
  assert.equal(e.contact.college, "VJTI");
  // sending again
  const again = await call(EXEC, "POST", `/conversions/${conv.id}/resend-email`);
  assert.equal(again.statusCode, 200);
  assert.equal(outbox.length, sentBefore + 2);
  // reports credit the sales representative
  const dash = (await call(MGR, "GET", "/dashboard?days=1")).json();
  const rep = JSON.stringify(dash);
  assert.ok(rep.includes("Rahul"), "sales representative appears in the sales report");
});

test("registration: a combo or a custom course; a note that can be kept out of the email", async () => {
  const phone = `97${uniq}7`;
  const add = (await call(EXEC, "POST", "/enquiries", { name: "Combo Student", phone, courseId: course("Graphic Design") })).json();
  const base = {
    firstName: "Combo", lastName: "Student", email: "combo@example.com", phone, salesRepId: S[EXEC].userId, enrolmentOfficerId: S[EXEC].userId,
    fees: 120000, registrationAmount: 20000, emiMonths: 0,
  };
  assert.ok(refused((await call(EXEC, "POST", `/enquiries/${add.id}/registration`, base)).statusCode), "a course is needed");
  const r = await call(EXEC, "POST", `/enquiries/${add.id}/registration`, {
    ...base, courseIds: [course("Graphic Design Graduate Program"), course("UI/UX Designing Graduate Program")],
    note: "Laptop to be arranged by the student.\nWeekend batch preferred.", noteInEmail: true,
  });
  assert.equal(r.statusCode, 201, r.body);
  const conv = await prisma.conversion.findUniqueOrThrow({ where: { enquiryId: add.id } });
  assert.equal(conv.courseLabel, "Graphic Design Graduate Program + UI/UX Designing Graduate Program");
  assert.equal((conv.courseIds as string[]).length, 2);
  const mail = outbox[outbox.length - 1];
  assert.match(mail.subject, /Graphic Design Graduate Program \+ UI\/UX Designing Graduate Program/);
  assert.match(mail.text, /Note: Laptop to be arranged/);
  assert.match(mail.html ?? "", /Weekend batch preferred/);
  const notes = await prisma.note.findMany({ where: { enquiryId: add.id } });
  assert.ok(notes.some((n) => n.body.startsWith("Registration note (in the student's email)")));

  const phone2 = `97${uniq}8`;
  const add2 = (await call(EXEC, "POST", "/enquiries", { name: "Custom Student", phone: phone2 })).json();
  const r2 = await call(EXEC, "POST", `/enquiries/${add2.id}/registration`, {
    ...base, firstName: "Custom", phone: phone2, email: "custom@example.com", customCourse: "Photoshop and Illustrator (8 weeks, custom)",
    note: "Discount approved by Siddharth: do not mention to others", noteInEmail: false,
  });
  assert.equal(r2.statusCode, 201, r2.body);
  const c2 = await prisma.conversion.findUniqueOrThrow({ where: { enquiryId: add2.id } });
  assert.equal(c2.courseId, null);
  assert.equal(c2.courseLabel, "Photoshop and Illustrator (8 weeks, custom)");
  const m2 = outbox[outbox.length - 1];
  assert.match(m2.text, /Course: Photoshop and Illustrator \(8 weeks, custom\)/);
  assert.doesNotMatch(m2.text, /Discount approved/, "a note kept out of the email");
  assert.doesNotMatch(m2.html ?? "", /Discount approved/);
  assert.ok((await prisma.note.findFirst({ where: { enquiryId: add2.id, body: { contains: "not in the email" } } })), "still on the lead");
});

test("registration with a finance partner: partner and loan status recorded, no in-house EMIs; interns need approval", async () => {
  const phone = `97${uniq}6`;
  const add = (await call(INTERN, "POST", "/enquiries", { name: "Arjun Rao", phone, courseId: course("Data Science with Ai") })).json();
  const body = {
    firstName: "Arjun", lastName: "Rao", email: "arjun@example.com", phone, courseId: course("Data Science with Ai"),
    salesRepId: S[INTERN].userId, enrolmentOfficerId: S[INTERN].userId, fees: 90000, registrationAmount: 5000, emiMonths: 12, emiThrough: "FINANCE_PARTNER",
  };
  assert.ok(refused((await call(INTERN, "POST", `/enquiries/${add.id}/registration`, body)).statusCode), "partner name needed");
  const r = await call(INTERN, "POST", `/enquiries/${add.id}/registration`, { ...body, financePartner: "Propelld", loanStatus: "applied" });
  assert.equal(r.statusCode, 201, r.body);
  assert.equal(r.json().pendingApproval, true);
  const conv = await prisma.conversion.findUniqueOrThrow({ where: { enquiryId: add.id }, include: { installments: true } });
  assert.equal(conv.financePartner, "Propelld");
  assert.equal(conv.loanStatus, "applied");
  assert.equal(conv.installments.length, 0);
  assert.match(outbox[outbox.length - 1].text, /12 months EMI through Propelld/);
});

test("audience report: visitors by age, education, course, place, college, branch; visit-to-enrolment rate", async () => {
  // the enrolled student also visited
  await call(EXEC, "POST", "/visitor-forms", {
    firstName: "Kavya", lastName: "Iyer", phone: `97${uniq}5`, dateOfBirth: "2002-08-15", qualification: "Bachelor's", college: "VJTI", place: "Thane",
    courseIds: [course("Full Stack Development")], counsellorId: S[EXEC].userId,
  });
  const r = await call(MGR, "GET", "/reports/audience?days=1");
  assert.equal(r.statusCode, 200, r.body);
  const a = r.json();
  assert.ok(a.totals.visitors >= 4);
  assert.ok(a.totals.enrolled >= 1);
  const g = (k: string) => a.groups.find((x: any) => x.key === k);
  assert.deepEqual(g("age").rows.map((x: any) => x.value).filter((v: string) => v !== "Not given").every((v: string) => ["Under 18", "18 to 21", "22 to 25", "26 to 30", "31 to 40", "Over 40"].includes(v)), true);
  const fs = g("course").rows.find((x: any) => x.value === "Full Stack Development");
  assert.ok(fs.enrolled >= 1 && fs.rate > 0);
  assert.ok(g("place").rows.some((x: any) => x.value === "Vashi"), "places are tidied");
  assert.equal((await call(EXEC, "GET", "/reports/audience")).statusCode, 403, "counsellors see their own numbers, not the audience report");
});

test("the founder adds their own fields to the visitor form; answers are checked and kept with their label", async () => {
  const FOUNDER = "founder@digifine.test";
  await login(FOUNDER);
  const add = (body: any) => call(FOUNDER, "POST", "/admin/form-fields", body);
  assert.equal((await call(EXEC, "POST", "/admin/form-fields", { form: "visitor", label: "X", type: "text" })).statusCode, 403, "founder only");
  assert.ok(refused((await add({ form: "visitor", label: "How did you hear about us?", type: "choice", options: ["Instagram"] })).statusCode), "a dropdown needs 2+ choices");
  const heard = (await add({ form: "visitor", label: `How did you hear about us? ${uniq}`, type: "choice", options: ["Instagram", "Friend", "Google"], required: true })).json();
  const laptop = (await add({ form: "visitor", label: `Has a laptop ${uniq}`, type: "yes_no" })).json();
  const budget = (await add({ form: "visitor", label: `Budget (₹) ${uniq}`, type: "number" })).json();
  const fields = (await call(EXEC, "GET", "/form-fields?form=visitor")).json();
  assert.ok([heard.id, laptop.id, budget.id].every((id) => fields.some((f: any) => f.id === id)));
  // move the budget field up
  assert.equal((await call(FOUNDER, "POST", `/admin/form-fields/${budget.id}/move`, { direction: "up" })).statusCode, 200);
  const order = (await call(EXEC, "GET", "/form-fields?form=visitor")).json().map((f: any) => f.id);
  assert.ok(order.indexOf(budget.id) < order.indexOf(laptop.id));

  const base = { firstName: "Field", lastName: "Test", phone: `97${uniq}9`, courseIds: [course("Data Analytics")], counsellorId: S[EXEC].userId };
  const missing = await call(EXEC, "POST", "/visitor-forms", base);
  assert.ok(refused(missing.statusCode));
  assert.match(missing.json().message, /How did you hear about us/);
  assert.ok(refused((await call(EXEC, "POST", "/visitor-forms", { ...base, extra: { [heard.id]: "Newspaper" } })).statusCode), "not one of the choices");
  const ok = await call(EXEC, "POST", "/visitor-forms", { ...base, extra: { [heard.id]: "Friend", [laptop.id]: true, [budget.id]: "60,000" } });
  assert.equal(ok.statusCode, 201, ok.body);
  const form = await prisma.visitorForm.findUniqueOrThrow({ where: { id: ok.json().id } });
  const extra = form.extra as any[];
  assert.deepEqual(extra.find((x) => x.fieldId === budget.id).value, 60000);
  assert.equal(extra.find((x) => x.fieldId === heard.id).label, `How did you hear about us? ${uniq}`);
  // the public link page shows the fields too
  const t = new URL((await call(EXEC, "POST", "/visitor-links", { kind: "mine" })).json().url).searchParams.get("t")!;
  const pub = (await app.inject({ method: "GET", url: `/public/visitor-form?t=${encodeURIComponent(t)}` })).json();
  assert.ok(pub.fields.some((f: any) => f.id === heard.id));
  // hiding a field: no longer asked, old answers stay
  for (const f of [heard, laptop, budget]) assert.equal((await call(FOUNDER, "PATCH", `/admin/form-fields/${f.id}`, { active: false })).statusCode, 200);
  assert.equal((await call(EXEC, "POST", "/visitor-forms", { ...base, phone: `97${uniq}0` })).statusCode, 201);
  assert.ok(((await prisma.visitorForm.findUniqueOrThrow({ where: { id: ok.json().id } })).extra as any[]).length === 3);
});

test("one person, three courses: enrolling in one course enrols only that lead (Chetan's case)", async () => {
  const phone = `93${uniq}1`; // a number no other test uses
  const ids: string[] = [];
  for (const c of ["Digital Marketing Graduate Program", "Full Stack Development", "Data Science, Machine Learning Program & Ai"]) {
    const r = (await call(EXEC, "POST", "/enquiries", { name: "Chetan Same Person", phone, courseId: course(c) })).json();
    ids.push(r.id);
  }
  const contactIds = new Set((await prisma.enquiry.findMany({ where: { id: { in: ids } }, select: { contactId: true } })).map((e) => e.contactId));
  assert.equal(contactIds.size, 1, "one person, three leads");
  const r = await call(EXEC, "POST", `/enquiries/${ids[1]}/registration`, {
    firstName: "Chetan", lastName: "Same Person", email: "chetan.same@example.com", phone, courseId: course("Full Stack Development"),
    salesRepId: S[EXEC].userId, enrolmentOfficerId: S[EXEC].userId, fees: 80000, registrationAmount: 10000, emiMonths: 0,
  });
  assert.equal(r.statusCode, 201, r.body);
  const after = await prisma.enquiry.findMany({ where: { id: { in: ids } }, select: { id: true, stage: true } });
  assert.equal(after.find((e) => e.id === ids[1])!.stage, "ENROLLED");
  assert.ok(after.filter((e) => e.id !== ids[1]).every((e) => e.stage !== "ENROLLED"), "the other two stay open");
  const enrolled = (await call(EXEC, "GET", `/enquiries?stage=ENROLLED&q=${encodeURIComponent("Chetan Same Person")}`)).json();
  assert.equal(enrolled.total, 1, "Enrolled shows him once");
});
