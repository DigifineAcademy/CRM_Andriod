/**
 * Access levels, team activity, follow-up sales, inactivity alerts, working hours, admin.
 * Run after the seed against a disposable database: npm test
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { checkInactivity } from "../src/jobs.js";
import { istTime, istParts } from "../src/lib/time.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const FOUNDER = "founder@digifine.test", CSO = "cso@digifine.test", MGR = "manager.mumbai@digifine.test", LEAD = "lead.mumbai@digifine.test";
const EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test", HMGR = "manager.hyd@digifine.test";

async function login(email: string, orgCode = "MUM-NM") {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === orgCode).id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId, ...headers } });

before(async () => {
  app = await buildApp();
  for (const e of [FOUNDER, CSO, MGR, LEAD, EXEC, EXEC2]) await login(e);
  await login(HMGR, "HYD");
  const r = await call(FOUNDER, "PATCH", `/admin/users/${S[MGR].userId}`, { permissions: { canInactivityReport: true } });
  assert.equal(r.statusCode, 200, r.body);
  await call(FOUNDER, "PATCH", `/admin/users/${S[LEAD].userId}`, { permissions: { canInactivityReport: false } });
});
after(async () => { await app.close(); await prisma.$disconnect(); });

test("hierarchy: a counsellor sees only their own leads; the manager sees the team; Hyderabad sees none", async () => {
  const phone = `91${String(Date.now()).slice(-8)}`;
  const r = await call(EXEC, "POST", "/enquiries", { name: "Scope Test", phone, source: "phone" });
  assert.equal(r.statusCode, 201, r.body);
  const id = r.json().id;
  assert.equal((await call(EXEC2, "GET", `/enquiries/${id}`)).statusCode, 404);
  assert.equal((await call(LEAD, "GET", `/enquiries/${id}`)).statusCode, 200);
  assert.equal((await call(MGR, "GET", `/enquiries/${id}`)).statusCode, 200);
  assert.equal((await call(CSO, "GET", `/enquiries/${id}`)).statusCode, 200);
  const team = (await call(EXEC, "GET", "/team")).json();
  assert.deepEqual(team.members.map((m: any) => m.id), [S[EXEC].userId], "counsellors see only themselves, no team");
});

test("team view shows each junior's calls, WhatsApp, follow-ups, visits and demos", async () => {
  const phone = `92${String(Date.now()).slice(-8)}`;
  const id = (await call(EXEC2, "POST", "/enquiries", { name: "Team Stats", phone, source: "whatsapp" })).json().id;
  await call(EXEC2, "POST", `/enquiries/${id}/calls`, { outcome: "CONNECTED", note: "Interested" });
  await call(EXEC2, "POST", `/enquiries/${id}/calls`, { outcome: "NO_ANSWER" });
  await call(EXEC2, "POST", `/enquiries/${id}/whatsapp`, { templateKey: "intro" });
  await call(EXEC2, "POST", `/enquiries/${id}/tasks`, { type: "CALLBACK", dueAt: new Date(Date.now() + 86_400_000).toISOString() });
  await call(EXEC2, "POST", `/enquiries/${id}/sessions`, { type: "DEMO_CLASS", mode: "ONLINE", scheduledAt: new Date(Date.now() + 2 * 86_400_000).toISOString() });
  const t = await call(MGR, "GET", "/team");
  assert.equal(t.statusCode, 200, t.body);
  const me = t.json().members.find((m: any) => m.id === S[EXEC2].userId);
  assert.ok(me, "manager sees the counsellor");
  assert.ok(me.stats.calls >= 2 && me.stats.connectedCalls >= 1, JSON.stringify(me.stats));
  assert.ok(me.stats.whatsappSent >= 1 && me.stats.followUpsScheduled >= 1 && me.stats.demosScheduled >= 1);
  assert.ok(!t.json().members.some((m: any) => m.id === S[CSO].userId), "manager does not see the CSO");
  const detail = await call(MGR, "GET", `/team/${S[EXEC2].userId}`);
  assert.equal(detail.statusCode, 200, detail.body);
  assert.ok(detail.json().tasks.length >= 1 && detail.json().sessions.length >= 1);
  assert.equal((await call(MGR, "GET", `/team/${S[CSO].userId}`)).statusCode, 403);
});

test("dashboard separates main sales from follow-up sales and names whose follow-up it was", async () => {
  const d = (await call(FOUNDER, "GET", "/dashboard?days=1")).json();
  const exec = d.perCounsellor.find((p: any) => p.id === S[EXEC].userId);
  assert.ok(exec && exec.followUpSales >= 1, "exec1 got follow-up credit in the flow test");
  assert.ok(d.followUpCredits.some((f: any) => f.followUpBy && f.closedBy && f.student));
  const custom = await call(FOUNDER, "GET", "/dashboard?from=2026-01-01&to=2026-12-31");
  assert.equal(custom.statusCode, 200, custom.body);
});

test("drill-down list: enquiries in range that reached a stage", async () => {
  const r = await call(FOUNDER, "GET", "/enquiries?days=1&reached=enrolled");
  assert.equal(r.statusCode, 200, r.body);
  assert.ok(r.json().items.every((i: any) => i.stage === "ENROLLED"));
});

test("inactivity: 30+ min idle in working hours alerts the manager chain once; report downloads as CSV", async () => {
  const p = istParts(new Date());
  const noon = istTime(p.y, p.m, p.day, 12, 0);
  await prisma.inactivityEvent.deleteMany({ where: { userId: S[EXEC2].userId } });
  await prisma.user.update({ where: { id: S[EXEC2].userId }, data: { lastActiveAt: istTime(p.y, p.m, p.day, 11, 10), workStart: "09:00", workEnd: "22:00" } });
  await prisma.workSchedule.deleteMany({ where: { userId: S[EXEC2].userId } });
  await checkInactivity(noon);
  await checkInactivity(new Date(noon.getTime() + 60_000));
  assert.equal(await prisma.inactivityEvent.count({ where: { userId: S[EXEC2].userId, endedAt: null } }), 1);
  const n = (await call(LEAD, "GET", "/notifications", undefined, { "x-background": "1" })).json();
  assert.ok(n.items.some((x: any) => x.type === "inactivity" && x.subjectUserId === S[EXEC2].userId), "team lead notified");
  const csv = await call(MGR, "GET", "/reports/inactivity?days=1&format=csv");
  assert.equal(csv.statusCode, 200);
  assert.match(csv.body, /Person,Date,Inactive from/);
  assert.match(csv.body, /Rahul/);
  // using the app again closes the spell
  await call(EXEC2, "POST", "/me/heartbeat");
  assert.equal(await prisma.inactivityEvent.count({ where: { userId: S[EXEC2].userId, endedAt: null } }), 0);
});

test("manager sets working hours; a day off means no alert", async () => {
  const p = istParts(new Date());
  const date = `${p.y}-${String(p.m + 1).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  assert.equal((await call(EXEC, "PUT", `/team/${S[EXEC2].userId}/hours`, { start: "10:00", end: "18:00" })).statusCode, 403);
  const r = await call(LEAD, "PUT", `/team/${S[EXEC2].userId}/hours`, { date, start: "10:00", end: "18:00", off: true });
  assert.equal(r.statusCode, 200, r.body);
  await prisma.inactivityEvent.deleteMany({ where: { userId: S[EXEC2].userId } });
  await prisma.user.update({ where: { id: S[EXEC2].userId }, data: { lastActiveAt: null } });
  await checkInactivity(istTime(p.y, p.m, p.day, 12, 0));
  assert.equal(await prisma.inactivityEvent.count({ where: { userId: S[EXEC2].userId } }), 0);
  await prisma.workSchedule.deleteMany({ where: { userId: S[EXEC2].userId } });
});

test("founder grants a manager 'everything' access; only the founder can manage access", async () => {
  assert.equal((await call(MGR, "GET", "/admin/users")).statusCode, 403);
  const list = (await call(FOUNDER, "GET", "/admin/users")).json();
  assert.ok(list.users.length >= 9 && list.organizations.length === 2);
  assert.equal((await call(FOUNDER, "PATCH", `/admin/users/${S[FOUNDER].userId}`, { accessLevel: "TEAM" })).statusCode, 422);
  const before = (await call(MGR, "GET", "/team")).json().members.some((m: any) => m.id === S[CSO].userId);
  assert.equal(before, false);
  assert.equal((await call(FOUNDER, "PATCH", `/admin/users/${S[MGR].userId}`, { accessLevel: "ALL" })).statusCode, 200);
  const after = (await call(MGR, "GET", "/team")).json().members.some((m: any) => m.id === S[CSO].userId);
  assert.equal(after, true, "with everything access the manager sees the CSO");
  await call(FOUNDER, "PATCH", `/admin/users/${S[MGR].userId}`, { accessLevel: "TEAM" });
  const created = await call(FOUNDER, "POST", "/admin/users", {
    name: "New Counsellor", email: `new${Date.now()}@digifine.test`, password: "Welcome@123", role: "SALES_EXECUTIVE",
    managerId: S[LEAD].userId, organizationIds: [S[MGR].orgId],
  });
  assert.equal(created.statusCode, 201, created.body);
  const cyc = await call(FOUNDER, "PATCH", `/admin/users/${S[MGR].userId}`, { managerId: S[EXEC].userId });
  assert.equal(cyc.json().error, "MANAGER_CYCLE");
});

test("reminders feed lists my open steps for the phone", async () => {
  const r = await call(EXEC2, "GET", "/reminders");
  assert.equal(r.statusCode, 200);
  assert.ok(r.json().tasks.length >= 1);
});

test("inactivity report downloads through a short-lived browser link", async () => {
  const r = await call(MGR, "POST", "/reports/inactivity/link", { days: "7" });
  assert.equal(r.statusCode, 200, r.body);
  const url = new URL(r.json().url);
  const dl = await app.inject({ method: "GET", url: `${url.pathname}${url.search}` });
  assert.equal(dl.statusCode, 200, dl.body);
  assert.match(dl.headers["content-type"] as string, /text\/csv/);
  assert.match(dl.body, /Person,Date,Inactive from/);
  assert.equal((await app.inject({ method: "GET", url: "/reports/inactivity/download?t=not-a-real-token" })).statusCode, 403);
  assert.equal((await call(EXEC, "POST", "/reports/inactivity/link", {})).statusCode, 403);
  // a team lead sees the report in the app but needs the founder's permission to download it
  assert.equal((await call(LEAD, "GET", "/reports/inactivity?days=7")).statusCode, 200);
  assert.equal((await call(LEAD, "POST", "/reports/inactivity/link", {})).statusCode, 403);
});

test("everyone sees their own report: first in the team list for managers, and on its own for counsellors", async () => {
  const f = (await call(FOUNDER, "GET", "/team")).json();
  assert.equal(f.members[0].id, S[FOUNDER].userId, "the founder is in their own team list");
  assert.equal(f.members[0].me, true);
  assert.ok(f.members.length > 1, "and still sees everyone else");
  const e = await call(EXEC, "GET", "/team");
  assert.equal(e.statusCode, 200, e.body);
  assert.deepEqual(e.json().members.map((m: any) => m.id), [S[EXEC].userId], "a counsellor sees only themself");
  assert.equal((await call(EXEC, "GET", `/team/${S[EXEC].userId}`)).statusCode, 200, "a counsellor opens their own report");
  assert.equal((await call(EXEC, "GET", `/team/${S[EXEC2].userId}`)).statusCode, 403, "but not a colleague's");
  const lead = (await call(FOUNDER, "POST", "/enquiries", { name: "Founder Call", phone: `92${String(Date.now()).slice(-8)}`, source: "phone" })).json();
  const logged = await call(FOUNDER, "POST", `/enquiries/${lead.id}/calls`, { outcome: "CONNECTED", durationSeconds: 95, note: "Spoke about the course" });
  assert.equal(logged.statusCode, 200, logged.body);
  const mine = (await call(FOUNDER, "GET", "/team")).json().members[0];
  assert.ok(mine.stats.calls >= 1, "the founder's own call counts in their row");
  const calls = (await call(FOUNDER, "GET", "/reports/calls?days=1")).json();
  assert.ok(JSON.stringify(calls).includes(S[FOUNDER].userId), "the founder is in the calls report too");
});
