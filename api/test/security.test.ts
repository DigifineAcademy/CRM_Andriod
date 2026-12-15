/**
 * Email code at sign-in, sign-out after 24 hours idle, user history, permission switches, leads newest first.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { outbox } from "../src/lib/mail.js";

process.env.NODE_ENV = "test";
process.env.LOGIN_CODE = "on";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const FOUNDER = "founder@digifine.test", MGR = "manager.mumbai@digifine.test", LEAD = "lead.mumbai@digifine.test";
const EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const DEVICE = { "x-device": "Android 14 · test phone" };

const lastCodeFor = (email: string) => {
  const m = [...outbox].reverse().find((x) => x.to === email);
  return m ? /\b(\d{6})\b/.exec(m.subject)![1] : "";
};
async function startLogin(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD }, headers: DEVICE });
  assert.equal(r.statusCode, 200, r.body);
  return r.json();
}
async function login(email: string) {
  const start = await startLogin(email);
  assert.equal(start.codeRequired, true);
  const r = await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: start.challengeId, code: lastCodeFor(email) }, headers: DEVICE });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
  return b;
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId, ...DEVICE } });

before(async () => {
  app = await buildApp();
  // the 6-codes-per-15-minutes limit would trip on back-to-back test runs
  await prisma.loginChallenge.deleteMany({ where: { user: { email: { endsWith: "@digifine.test" } } } });
});
after(async () => { delete process.env.LOGIN_CODE; await app.close(); await prisma.$disconnect(); });

test("sign-in needs the password and then the 6-digit code emailed to the person", async () => {
  const start = await startLogin(EXEC);
  assert.equal(start.codeRequired, true);
  assert.equal(start.token, undefined, "no session before the code");
  assert.match(start.sentTo, /^ex\*+@digifine\.test$/);
  const mail = outbox[outbox.length - 1];
  assert.equal(mail.to, EXEC);
  assert.match(mail.text, /expires in 10 minutes/);
  assert.match(mail.html ?? "", /Digifine Academy/);
  const b = await login(EXEC);
  assert.ok(b.token);
  assert.equal(b.user.emailVerified, true);
  assert.equal(b.user.permissions.canViewHistory, false);
  const me = await call(EXEC, "GET", "/me");
  assert.equal(me.statusCode, 200);
  const hist = await prisma.auditLog.findMany({ where: { userId: S[EXEC].userId }, orderBy: { createdAt: "desc" }, take: 3 });
  assert.deepEqual(hist.map((h) => h.action).slice(0, 2), ["signed_in", "sign_in_code_sent"]);
  assert.equal(hist[0].device, "Android 14 · test phone");
});

test("wrong codes: 5 tries, then the sign-in is blocked; the code cannot be reused", async () => {
  const start = await startLogin(EXEC2);
  const code = lastCodeFor(EXEC2);
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 1; i <= 4; i++) {
    const r = await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: start.challengeId, code: wrong } });
    assert.equal(r.statusCode, 400);
    assert.match(r.json().message, new RegExp(`${5 - i} tr(y|ies) left`));
  }
  const fifth = await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: start.challengeId, code: wrong } });
  assert.equal(fifth.json().error, "CODE_LOCKED");
  // even the right code no longer works on this sign-in
  const right = await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: start.challengeId, code } });
  assert.equal(right.json().error, "CODE_LOCKED");
  assert.ok(await prisma.auditLog.findFirst({ where: { userId: (await prisma.user.findUniqueOrThrow({ where: { email: EXEC2 } })).id, action: "sign_in_code_locked" } }));

  // a fresh sign-in works, and its code works once only
  const again = await startLogin(EXEC2);
  const c2 = lastCodeFor(EXEC2);
  assert.equal((await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: again.challengeId, code: c2 } })).statusCode, 200);
  assert.equal((await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: again.challengeId, code: c2 } })).statusCode, 400);
});

test("resend waits 30 seconds, replaces the old code; codes expire after 10 minutes", async () => {
  const start = await startLogin(LEAD);
  const first = lastCodeFor(LEAD);
  const soon = await app.inject({ method: "POST", url: "/auth/resend", payload: { challengeId: start.challengeId } });
  assert.equal(soon.statusCode, 429);
  assert.match(soon.json().message, /in \d+ seconds/);
  await prisma.loginChallenge.update({ where: { id: start.challengeId }, data: { lastSentAt: new Date(Date.now() - 31_000) } });
  const re = await app.inject({ method: "POST", url: "/auth/resend", payload: { challengeId: start.challengeId } });
  assert.equal(re.statusCode, 200, re.body);
  const second = lastCodeFor(LEAD);
  if (first !== second) {
    const old = await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: start.challengeId, code: first } });
    assert.equal(old.json().error, "CODE_WRONG");
  }
  await prisma.loginChallenge.update({ where: { id: start.challengeId }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const late = await app.inject({ method: "POST", url: "/auth/verify", payload: { challengeId: start.challengeId, code: second } });
  assert.equal(late.json().error, "CODE_EXPIRED");
});

test("wrong password never sends a code and is recorded", async () => {
  const before = outbox.length;
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email: MGR, password: "wrong-password" } });
  assert.equal(r.statusCode, 401);
  assert.equal(outbox.length, before);
  assert.ok(await prisma.auditLog.findFirst({ where: { action: "sign_in_failed", entityId: MGR } }));
});

test("signed out after 24 hours without activity; background checks do not keep a session alive", async () => {
  await login(EXEC);
  const sid = (await prisma.loginSession.findFirstOrThrow({ where: { userId: S[EXEC].userId }, orderBy: { createdAt: "desc" } })).id;
  // 23 hours idle: still signed in, and a background check does not reset the clock
  await prisma.loginSession.update({ where: { id: sid }, data: { lastSeenAt: new Date(Date.now() - 23 * 3_600_000) } });
  const bg = await app.inject({ method: "GET", url: "/notifications", headers: { authorization: `Bearer ${S[EXEC].token}`, "x-background": "1" } });
  assert.equal(bg.statusCode, 200);
  const s1 = await prisma.loginSession.findUniqueOrThrow({ where: { id: sid } });
  assert.ok(Date.now() - s1.lastSeenAt.getTime() > 22 * 3_600_000, "background check did not count as activity");
  // 25 hours idle: signed out, for good
  await prisma.loginSession.update({ where: { id: sid }, data: { lastSeenAt: new Date(Date.now() - 25 * 3_600_000) } });
  const r = await call(EXEC, "GET", "/me");
  assert.equal(r.statusCode, 401);
  assert.equal(r.json().error, "SIGNED_OUT_IDLE");
  await prisma.loginSession.update({ where: { id: sid }, data: { lastSeenAt: new Date() } });
  assert.equal((await call(EXEC, "GET", "/me")).statusCode, 401, "an ended session stays ended");
  assert.ok(await prisma.auditLog.findFirst({ where: { sessionId: sid, action: "signed_out_idle" } }));
});

test("sign-out ends this device's session; deactivating a person signs them out everywhere", async () => {
  await login(EXEC);
  assert.equal((await call(EXEC, "POST", "/auth/logout")).statusCode, 200);
  assert.equal((await call(EXEC, "GET", "/me")).statusCode, 401);

  await login(FOUNDER);
  await login(EXEC2);
  assert.equal((await call(FOUNDER, "PATCH", `/admin/users/${S[EXEC2].userId}`, { active: false })).statusCode, 200);
  assert.equal(await prisma.loginSession.count({ where: { userId: S[EXEC2].userId, endedAt: null } }), 0);
  assert.equal((await call(EXEC2, "GET", "/me")).statusCode, 401);
  assert.equal((await call(FOUNDER, "PATCH", `/admin/users/${S[EXEC2].userId}`, { active: true })).statusCode, 200);
});

test("founder switches permissions per person; changes are recorded with before and after", async () => {
  await login(FOUNDER);
  const leadId = (await prisma.user.findUniqueOrThrow({ where: { email: LEAD } })).id;
  await call(FOUNDER, "PATCH", `/admin/users/${leadId}`, { permissions: { canViewHistory: false } });
  const users = (await call(FOUNDER, "GET", "/admin/users")).json().users;
  const lead = users.find((u: any) => u.email === LEAD);
  assert.equal(lead.permissions.canAssignCalls, true, "sales leads assign calls by default");
  assert.equal(lead.permissions.canViewHistory, false);
  const r = await call(FOUNDER, "PATCH", `/admin/users/${lead.id}`, { permissions: { canViewHistory: true } });
  assert.equal(r.statusCode, 200, r.body);
  const row = await prisma.auditLog.findFirstOrThrow({ where: { action: "access_changed", entityId: lead.id }, orderBy: { createdAt: "desc" } });
  assert.deepEqual((row.detail as any).canViewHistory, { from: false, to: true });
  // new people get the defaults for their role
  const email = `new.${Date.now()}@digifine.test`;
  const created = await call(FOUNDER, "POST", "/admin/users", { name: "New Counsellor", email, role: "SALES_EXECUTIVE", organizationIds: [S[FOUNDER].orgId], password: "Password123" });
  assert.equal(created.statusCode, 201, created.body);
  const nu = await prisma.user.findUniqueOrThrow({ where: { email } });
  assert.equal(nu.canAssignCalls, false);
  // only the founder manages people
  await login(MGR);
  assert.equal((await call(MGR, "PATCH", `/admin/users/${lead.id}`, { permissions: { canImport: true } })).statusCode, 403);
});

test("user history: who did what, visible to the founder and people the founder allows, never editable", async () => {
  await login(EXEC);
  await login(LEAD);
  await login(FOUNDER);
  const list = (await call(EXEC, "GET", "/enquiries?pageSize=1")).json();
  const eid = list.items[0].id;
  assert.equal((await call(EXEC, "GET", `/enquiries/${eid}`)).statusCode, 200);
  assert.equal((await call(EXEC, "POST", `/enquiries/${eid}/notes`, { body: "History test note" })).statusCode < 300, true);

  assert.equal((await call(EXEC, "GET", "/history")).statusCode, 403, "counsellors cannot see history");
  const h = await call(FOUNDER, "GET", `/history?userId=${S[EXEC].userId}&limit=10`);
  assert.equal(h.statusCode, 200, h.body);
  const items = h.json().items;
  const viewed = items.find((i: any) => i.action === "lead_viewed" && i.enquiryId === eid);
  assert.ok(viewed, "lead view recorded");
  assert.equal(viewed.label, "Opened a lead");
  assert.ok(viewed.about, "names the lead");
  assert.equal(viewed.device, "Android 14 · test phone");
  assert.ok(items.some((i: any) => i.action === "note_added"));
  assert.ok(items.some((i: any) => i.action === "signed_in"));

  // a team lead with the permission sees their team, not the founder
  const lh = (await call(LEAD, "GET", "/history")).json();
  assert.ok(lh.people.some((p: any) => p.id === S[EXEC].userId));
  assert.ok(!lh.people.some((p: any) => p.id === S[FOUNDER].userId));
  assert.equal((await call(LEAD, "GET", `/history?userId=${S[FOUNDER].userId}`)).json().items.length, 0);

  // paging
  const p1 = (await call(FOUNDER, "GET", `/history?userId=${S[EXEC].userId}&limit=2`)).json();
  const p2 = (await call(FOUNDER, "GET", `/history?userId=${S[EXEC].userId}&limit=2&before=${encodeURIComponent(p1.next)}`)).json();
  assert.equal(p2.items.length, 2);
  assert.ok(!p2.items.some((i: any) => p1.items.some((j: any) => j.id === i.id)));

  // the database refuses changes and deletions
  await assert.rejects(prisma.auditLog.update({ where: { id: viewed.id }, data: { action: "x" } }));
  await assert.rejects(prisma.auditLog.delete({ where: { id: viewed.id } }));
});

test("leads list: newest first by default, with sort options", async () => {
  await login(MGR);
  const r = (await call(MGR, "GET", "/enquiries?pageSize=20")).json();
  const t = r.items.map((i: any) => new Date(i.createdAt).getTime());
  assert.deepEqual(t, [...t].sort((a, b) => b - a));
  const o = (await call(MGR, "GET", "/enquiries?pageSize=20&sort=oldest")).json().items.map((i: any) => new Date(i.createdAt).getTime());
  assert.deepEqual(o, [...o].sort((a, b) => a - b));
  const hot = (await call(MGR, "GET", "/enquiries?pageSize=20&sort=hot")).json().items.map((i: any) => i.score);
  assert.deepEqual(hot, [...hot].sort((a, b) => b - a));
  assert.equal((await call(MGR, "GET", "/enquiries?sort=random")).statusCode, 400);
});

test("10 wrong passwords pause sign-in from that network; a correct sign-in resets the count", async () => {
  // a throwaway person, so the pause does not affect other tests
  const email = `lockout.${Date.now()}@digifine.test`;
  const org = await prisma.organization.findUniqueOrThrow({ where: { code: "MUM-NM" } });
  await prisma.user.create({
    data: { email, name: "Lockout Test", role: "SALES_EXECUTIVE", accessLevel: "SELF", passwordHash: (await prisma.user.findUniqueOrThrow({ where: { email: EXEC } })).passwordHash, organizations: { create: { organizationId: org.id } } },
  });
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 9; i++) {
      assert.equal((await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: "nope" } })).statusCode, 401);
    }
    // 9 wrong, then right: allowed, and the count starts again
    await login(email);
  }
  for (let i = 0; i < 10; i++) await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: "nope" } });
  const blocked = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(blocked.statusCode, 429);
  // someone on another network is not blocked
  const other = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD }, remoteAddress: "10.9.8.7" });
  assert.equal(other.statusCode, 200, other.body);
});
