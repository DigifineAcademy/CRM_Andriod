/**
 * End-to-end sales flow against a real database (DATABASE_URL must point at a disposable test DB).
 * Run: npm test
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { runJobsOnce } from "../src/jobs.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const sessions: Record<string, { token: string; orgId: string; userId: string }> = {};

async function login(email: string, orgCode = "MUM-NM") {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  const org = b.organizations.find((o: any) => o.code === orgCode);
  sessions[email] = { token: b.token, orgId: org.id, userId: b.user.id };
  return sessions[email];
}
function call(email: string, method: string, url: string, payload?: unknown) {
  const s = sessions[email];
  return app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${s.token}`, "x-org-id": s.orgId } });
}

const EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test", INTERN = "intern.mumbai@digifine.test";
const MGR = "manager.mumbai@digifine.test", HYD = "exec1.hyd@digifine.test", FOUNDER = "founder@digifine.test", CSO = "cso@digifine.test";
const phone = `98${String(Date.now()).slice(-8)}`;

before(async () => {
  app = await buildApp();
  for (const e of [EXEC, EXEC2, INTERN, MGR, FOUNDER, CSO]) await login(e);
  await login(HYD, "HYD");
});
after(async () => { await app.close(); await prisma.$disconnect(); });

test("wrong password is rejected", async () => {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: EXEC, password: "nope" } });
  assert.equal(r.statusCode, 401);
});

let enquiryId = "";
test("website lead is captured unassigned, waits for the founder or CSO, then is assigned with a first call", async () => {
  const meta = (await call(EXEC, "GET", "/meta")).json();
  assert.equal(meta.courses.length, 28, "23 programs + 5 general enquiry names");
  const payload = { org: "MUM-NM", name: "Test Student", phone, course: "Data Analytics", gclid: "test-gclid", utm_source: "google", consent: true };
  const bad = await app.inject({ method: "POST", url: "/public/leads", payload, headers: { "x-api-key": "wrong" } });
  assert.equal(bad.statusCode, 401);
  const r = await app.inject({ method: "POST", url: "/public/leads", payload, headers: { "x-api-key": process.env.LEAD_API_KEY! } });
  assert.equal(r.statusCode, 201, r.body);
  const e0 = await prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+91${phone}` } }, include: { tasks: true } });
  enquiryId = e0.id;
  assert.equal(e0.ownerId, null, "new leads stay unassigned");
  assert.equal(e0.tasks.length, 0, "no first call until someone owns it");
  assert.ok(await prisma.notification.findFirst({ where: { userId: sessions[FOUNDER].userId, type: "new_lead", enquiryId: e0.id } }), "the founder is told a lead is waiting");
  // counsellors and managers without the switch cannot see it, nor assign it
  assert.equal((await call(EXEC, "GET", `/enquiries/${e0.id}`)).statusCode, 404);
  assert.equal((await call(MGR, "GET", `/enquiries/${e0.id}`)).statusCode, 404);
  const unassigned = (await call(FOUNDER, "GET", "/enquiries?unassigned=1&pageSize=100")).json();
  assert.ok(unassigned.items.some((i: any) => i.id === e0.id), "the founder sees it under Unassigned");
  // the CSO and CFO (Admin role) see fresh leads too, and are told
  const cso = (await call(CSO, "GET", "/enquiries?unassigned=1&pageSize=100")).json();
  assert.ok(cso.items.some((i: any) => i.id === e0.id), "the CSO sees it under Unassigned");
  assert.ok(await prisma.notification.findFirst({ where: { userId: sessions[CSO].userId, type: "new_lead", enquiryId: e0.id } }), "the CSO is told a lead is waiting");
  // the founder assigns it to Asha: she is told, and gets the first call
  const a = await call(FOUNDER, "POST", `/enquiries/${e0.id}/assign`, { ownerId: sessions[EXEC].userId });
  assert.equal(a.statusCode, 200, a.body);
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: e0.id }, include: { tasks: true } });
  assert.equal(e.ownerId, sessions[EXEC].userId);
  assert.equal(e.tasks[0].type, "FIRST_CALL");
  assert.equal(e.tasks[0].assigneeId, sessions[EXEC].userId);
  assert.ok(await prisma.notification.findFirst({ where: { userId: sessions[EXEC].userId, type: "new_lead", enquiryId: e0.id, title: "Lead assigned to you" } }));
  assert.equal((await call(EXEC, "GET", `/enquiries/${e0.id}`)).statusCode, 200, "now Asha sees it");
  assert.equal(await prisma.adConversionEvent.count({ where: { enquiryId: e.id, platform: "GOOGLE", eventName: "lead" } }), 1);
  // same person again → no new enquiry
  const again = await app.inject({ method: "POST", url: "/public/leads", payload: { ...payload, phone: `+91 ${phone}` }, headers: { "x-api-key": process.env.LEAD_API_KEY! } });
  assert.equal(again.json().duplicate, true);
  assert.equal(await prisma.enquiry.count({ where: { contact: { phone: `+91${phone}` } } }), 1);
  // make exec1 the owner for the rest of the flow
  await call(MGR, "POST", `/enquiries/${e.id}/assign`, { ownerId: sessions[EXEC].userId });
});

test("other counsellors and other organizations cannot see the lead", async () => {
  assert.equal((await call(EXEC2, "GET", `/enquiries/${enquiryId}`)).statusCode, 404);
  assert.equal((await call(HYD, "GET", `/enquiries/${enquiryId}`)).statusCode, 404);
  const s = sessions[HYD];
  const cross = await app.inject({ method: "GET", url: `/enquiries/${enquiryId}`, headers: { authorization: `Bearer ${s.token}`, "x-org-id": sessions[EXEC].orgId } });
  assert.equal(cross.statusCode, 403, "Hyderabad user cannot switch to the Mumbai organization");
  assert.equal((await call(MGR, "GET", `/enquiries/${enquiryId}`)).statusCode, 200);
});

test("Today queue shows the first call", async () => {
  const t = (await call(EXEC, "GET", "/today")).json();
  assert.ok(t.tasks.some((x: any) => x.enquiryId === enquiryId && x.type === "FIRST_CALL"));
});

test("connected call needs a note, then moves to Contacted", async () => {
  assert.equal((await call(EXEC, "POST", `/enquiries/${enquiryId}/calls`, { outcome: "CONNECTED" })).statusCode, 422);
  const r = await call(EXEC, "POST", `/enquiries/${enquiryId}/calls`, { outcome: "CONNECTED", note: "Interested, asked about fees and EMI" });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().stage, "CONTACTED");
  assert.ok(r.json().score >= 20);
});

test("visit needs brochure + address shared first", async () => {
  const when = new Date(Date.now() + 2 * 86_400_000).toISOString();
  const blocked = await call(EXEC, "POST", `/enquiries/${enquiryId}/sessions`, { type: "CAMPUS_VISIT", scheduledAt: when });
  assert.equal(blocked.json().error, "DETAILS_REQUIRED");
  await call(EXEC, "POST", `/enquiries/${enquiryId}/details-shared`, { item: "BROCHURE" });
  await call(EXEC, "POST", `/enquiries/${enquiryId}/details-shared`, { item: "ADDRESS" });
  const ok = await call(EXEC, "POST", `/enquiries/${enquiryId}/sessions`, { type: "CAMPUS_VISIT", scheduledAt: when });
  assert.equal(ok.statusCode, 200, ok.body);
  const d = (await call(EXEC, "GET", `/enquiries/${enquiryId}`)).json();
  assert.equal(d.stage, "VISIT_SCHEDULED");
  assert.ok(d.tasks.some((t: any) => t.type === "VISIT_REMINDER"));
  const visit = d.sessions[0];
  const done = await call(EXEC, "PATCH", `/sessions/${visit.id}`, { status: "COMPLETED", feedback: "Liked the lab" });
  assert.equal(done.statusCode, 200, done.body);
});

test("demo scheduled → completed, WhatsApp link renders", async () => {
  const when = new Date(Date.now() + 3 * 86_400_000).toISOString();
  const s = await call(EXEC, "POST", `/enquiries/${enquiryId}/sessions`, { type: "DEMO_CLASS", mode: "ONLINE", scheduledAt: when });
  assert.equal(s.statusCode, 200, s.body);
  const wa = (await call(EXEC, "POST", `/enquiries/${enquiryId}/whatsapp`, { templateKey: "demo_reminder" })).json();
  assert.match(wa.url, /^https:\/\/wa\.me\/91\d{10}\?text=/);
  assert.match(wa.body, /Test/);
  assert.match(wa.body, /Data Analytics/);
  await call(EXEC, "PATCH", `/sessions/${s.json().id}`, { status: "COMPLETED" });
  const d = (await call(EXEC, "GET", `/enquiries/${enquiryId}`)).json();
  assert.equal(d.stage, "DEMO_COMPLETED");
  assert.ok(d.visitedAt && d.demoCompletedAt);
  assert.ok(d.tasks.some((t: any) => t.type === "DECISION_CALL"));
});

test("lost needs a reason", async () => {
  const r = await call(EXEC, "POST", `/enquiries/${enquiryId}/stage`, { stage: "LOST" });
  assert.equal(r.json().error, "LOST_REASON_REQUIRED");
});

test("intern conversion waits for manager approval, then enrols and queues the ad event", async () => {
  assert.equal((await call(MGR, "POST", `/enquiries/${enquiryId}/assign`, { ownerId: sessions[INTERN].userId })).statusCode, 403, "managers cannot reassign without the switch");
  assert.equal((await call(FOUNDER, "POST", `/enquiries/${enquiryId}/assign`, { ownerId: sessions[INTERN].userId })).statusCode, 200);
  const course = (await call(INTERN, "GET", "/meta")).json().courses.find((c: any) => c.name === "Data Analytics");
  const r = await call(INTERN, "POST", `/enquiries/${enquiryId}/conversion`, {
    courseId: course.id, feeAgreed: 60000, discount: 5000, paymentMode: "EMI", emiCount: 3, emiType: "IN_HOUSE", registrationAmount: 10000,
    batchStartDate: "2027-01-15", followupById: sessions[EXEC].userId,
  });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().pendingApproval, true);
  assert.notEqual((await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId } })).stage, "ENROLLED");
  const ap = await call(MGR, "POST", `/conversions/${r.json().conversionId}/approve`);
  assert.equal(ap.statusCode, 200, ap.body);
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId }, include: { conversion: { include: { installments: true } } } });
  assert.equal(e.stage, "ENROLLED");
  assert.equal(e.conversion!.finalFee, 5_500_000);
  assert.equal(e.conversion!.installments.length, 3);
  assert.equal(e.conversion!.installments.reduce((a, i) => a + i.amount, 0), 4_500_000);
  const ev = await prisma.adConversionEvent.findFirstOrThrow({ where: { enquiryId, eventName: "enrolled" } });
  assert.equal(ev.valuePaise, 5_500_000);
});

test("dashboard funnel counts the enrolment", async () => {
  const d = (await call(MGR, "GET", "/dashboard?days=7")).json();
  const enrolled = d.funnel.find((f: any) => f.stage === "Enrolled");
  assert.ok(enrolled.count >= 1);
});

test("missed visit becomes a no-show with a recovery task", async () => {
  const r = await call(EXEC2, "POST", "/enquiries", { name: "Walk In", phone: `97${String(Date.now()).slice(-8)}`, source: "walk_in" });
  assert.equal(r.statusCode, 201, r.body);
  const id = r.json().id;
  await prisma.session.create({ data: { enquiryId: id, type: "DEMO_CLASS", scheduledAt: new Date(Date.now() - 3 * 3600_000) } });
  await runJobsOnce();
  const s = await prisma.session.findFirstOrThrow({ where: { enquiryId: id } });
  assert.equal(s.status, "NO_SHOW");
  assert.equal(await prisma.task.count({ where: { enquiryId: id, type: "NO_SHOW_RECOVERY", status: "OPEN" } }), 1);
});
