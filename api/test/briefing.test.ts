/**
 * My day: counts, what is being missed, the calling order, the manager's view and the morning notification.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { sendMorningBriefings } from "../src/routes/briefing.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const MGR = "manager.mumbai@digifine.test", EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test";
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
const myDay = async (email = EXEC) => (await call(email, "GET", "/my-day")).json();
const missing = (d: any, key: string) => d.missing.find((m: any) => m.key === key);
const has = (d: any, key: string, id: string) => missing(d, key).items.some((i: any) => i.id === id) || missing(d, key).count > 20;
async function lead(n: string) {
  const r = (await call(EXEC, "POST", "/enquiries", { name: `Day Lead ${n}`, phone: `94${uniq}${n}`, courseId: meta.courses[0].id })).json();
  return r.id as string;
}
const L: Record<string, string> = {};

before(async () => {
  app = await buildApp();
  for (const e of [MGR, EXEC, EXEC2]) await login(e);
  meta = (await call(EXEC, "GET", "/meta")).json();
  L.overdue = await lead("1");
  await prisma.task.updateMany({ where: { enquiryId: L.overdue, status: "OPEN" }, data: { dueAt: new Date(Date.now() - 3 * 3_600_000) } });
  L.hot = await lead("2");
  L.demo = await lead("3");
  L.noshow = await lead("4");
  L.nonext = await lead("5");
});
after(async () => { await app.close(); await prisma.$disconnect(); });

test("overdue calls come first in the calling order", async () => {
  const d = await myDay();
  assert.ok(has(d, "overdue", L.overdue));
  const first = d.callingOrder.findIndex((x: any) => x.why === "Overdue call");
  assert.equal(first, 0, "the calling order starts with overdue calls");
  // the order holds up to 40 calls, oldest promise first; older test runs may fill it
  if (d.callingOrder.length < 40) assert.ok(d.callingOrder.some((x: any) => x.id === L.overdue && x.why === "Overdue call"));
  assert.equal(new Set(d.callingOrder.map((x: any) => x.id)).size, d.callingOrder.length, "each lead once");
});

test("hot leads not called for 3 days; a call takes them off", async () => {
  await prisma.enquiry.update({ where: { id: L.hot }, data: { temperature: "HOT", score: 85, createdAt: new Date(Date.now() - 5 * 86_400_000) } });
  await prisma.activity.updateMany({ where: { enquiryId: L.hot }, data: { createdAt: new Date(Date.now() - 5 * 86_400_000) } });
  assert.ok(has(await myDay(), "hot", L.hot));
  await call(EXEC, "POST", `/enquiries/${L.hot}/calls`, { outcome: "NO_ANSWER" });
  await prisma.enquiry.update({ where: { id: L.hot }, data: { temperature: "HOT" } });
  assert.ok(!missing(await myDay(), "hot").items.some((i: any) => i.id === L.hot));
});

test("a demo in the next 2 days is unconfirmed until a call or WhatsApp", async () => {
  for (const item of ["BROCHURE", "ADDRESS"]) await call(EXEC, "POST", `/enquiries/${L.demo}/details-shared`, { item });
  const at = new Date(Date.now() + 26 * 3_600_000);
  const r = await call(EXEC, "POST", `/enquiries/${L.demo}/sessions`, { type: "DEMO_CLASS", scheduledAt: at.toISOString(), mode: "ONLINE", meetingLink: "https://meet.google.com/abc-defg-hij" });
  assert.ok(r.statusCode < 300, r.body);
  assert.ok(has(await myDay(), "demos", L.demo));
  await call(EXEC, "POST", `/enquiries/${L.demo}/whatsapp`, { body: "See you tomorrow for the demo" });
  assert.ok(!missing(await myDay(), "demos").items.some((i: any) => i.id === L.demo));
});

test("no-shows not booked again", async () => {
  await prisma.session.create({ data: { enquiryId: L.noshow, type: "CAMPUS_VISIT", scheduledAt: new Date(Date.now() - 2 * 86_400_000), status: "NO_SHOW" } });
  assert.ok(has(await myDay(), "noshows", L.noshow));
  await prisma.session.create({ data: { enquiryId: L.noshow, type: "CAMPUS_VISIT", scheduledAt: new Date(Date.now() + 86_400_000), status: "SCHEDULED" } });
  assert.ok(!missing(await myDay(), "noshows").items.some((i: any) => i.id === L.noshow));
});

test("leads with no next step; today's counts", async () => {
  await prisma.task.updateMany({ where: { enquiryId: L.nonext }, data: { status: "CANCELLED" } });
  await prisma.enquiry.update({ where: { id: L.nonext }, data: { nextActionAt: null, nextActionType: null } });
  const d = await myDay();
  assert.ok(has(d, "nonext", L.nonext));
  for (const k of ["callList", "followUpsToday", "demosToday", "visitsToday", "emisDueToday", "missing"]) assert.equal(typeof d.counts[k], "number", k);
  assert.equal(d.counts.missing, d.missing.reduce((s: number, m: any) => s + m.count, 0));
});

test("managers see their team's day; counsellors only their own", async () => {
  const m = await call(MGR, "GET", `/my-day?userId=${S[EXEC].userId}`);
  assert.equal(m.statusCode, 200, m.body);
  assert.equal(m.json().person, "Asha (Counsellor)");
  assert.equal((await call(EXEC2, "GET", `/my-day?userId=${S[EXEC].userId}`)).statusCode, 403);
  const team = (await call(MGR, "GET", "/my-day/team")).json();
  const asha = team.people.find((p: any) => p.userId === S[EXEC].userId);
  assert.ok(asha.missing >= 1 && asha.byKind.overdue >= 1);
});

test("morning notification at the start of working hours, once a day", async () => {
  const ist = new Date(Date.now() + 5.5 * 3_600_000);
  const hm = (d: Date) => `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const start = new Date(ist.getTime() - 10 * 60_000), end = new Date(ist.getTime() + 60 * 60_000);
  if (start.getUTCDate() !== ist.getUTCDate() || end.getUTCDate() !== ist.getUTCDate()) return; // too close to midnight to test
  await prisma.workSchedule.deleteMany({ where: { userId: S[EXEC].userId } });
  await prisma.user.update({ where: { id: S[EXEC].userId }, data: { workStart: hm(start), workEnd: hm(end), briefingSentOn: null } });
  const before = await prisma.notification.count({ where: { userId: S[EXEC].userId, type: "my_day" } });
  await sendMorningBriefings();
  await sendMorningBriefings();
  const n = await prisma.notification.findMany({ where: { userId: S[EXEC].userId, type: "my_day" }, orderBy: { createdAt: "desc" } });
  assert.equal(n.length - before, 1);
  assert.match(n[0].body, /you're missing/);
  await prisma.user.update({ where: { id: S[EXEC].userId }, data: { workStart: "09:00", workEnd: "22:00" } });
});
