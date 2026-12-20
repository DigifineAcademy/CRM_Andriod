/**
 * Handing one call (step) to a colleague: they see and can call the lead until the step is done,
 * and the lead never leaves its owner.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test", HYD = "exec1.hyd@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const uniq = String(Date.now()).slice(-7);

async function login(email: string, code = "MUM-NM") {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: (b.organizations.find((o: any) => o.code === code) ?? b.organizations[0]).id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });

before(async () => { app = await buildApp(); await login(EXEC); await login(EXEC2); await login(HYD, "HYD"); });
after(async () => { await app.close(); await prisma.$disconnect(); });

let lead = "";

test("the owner hands today's 2 pm call to a colleague; the lead stays theirs", async () => {
  lead = (await call(EXEC, "POST", "/enquiries", { name: "Handover Lead", phone: `94${uniq}1`, source: "phone" })).json().id;
  assert.equal((await call(EXEC2, "GET", `/enquiries/${lead}`)).statusCode, 404, "a colleague cannot see it yet");
  const at = new Date(Date.now() + 60 * 60_000).toISOString();
  const step = await call(EXEC, "POST", `/enquiries/${lead}/tasks`, { type: "CALLBACK", dueAt: at });
  assert.equal(step.statusCode, 200, step.body);

  const r = await call(EXEC, "PATCH", `/tasks/${step.json().id}`, { assigneeId: S[EXEC2].userId });
  assert.equal(r.statusCode, 200, r.body);
  const t = await prisma.task.findUnique({ where: { id: step.json().id } });
  assert.equal(t!.assigneeId, S[EXEC2].userId);
  assert.equal((await prisma.enquiry.findUnique({ where: { id: lead } }))!.ownerId, S[EXEC].userId, "the lead is still the owner's");

  assert.equal((await call(EXEC2, "GET", `/enquiries/${lead}`)).statusCode, 200, "the colleague can open it to call");
  const today = (await call(EXEC2, "GET", "/today")).json();
  assert.ok(today.tasks.some((x: any) => x.id === step.json().id), "it is in the colleague's queue");
  const n = await prisma.notification.findFirst({ where: { userId: S[EXEC2].userId, enquiryId: lead, type: "step_handed" } });
  assert.ok(n, "the colleague is told");
  assert.ok((await prisma.activity.findFirst({ where: { enquiryId: lead, summary: { contains: "given to" } } })), "the lead's history says so");
});

test("the colleague makes the call; the step closes and the lead goes back out of their view", async () => {
  const r = await call(EXEC2, "POST", `/enquiries/${lead}/calls`, { outcome: "CONNECTED", note: "Called for Asha, interested" });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(await prisma.task.count({ where: { enquiryId: lead, status: "OPEN", assigneeId: S[EXEC2].userId } }), 0);
  assert.equal((await prisma.enquiry.findUnique({ where: { id: lead } }))!.ownerId, S[EXEC].userId);
  assert.equal((await call(EXEC2, "GET", `/enquiries/${lead}`)).statusCode, 404);
});

test("a step can be given to someone when it is added, or from the call's next step", async () => {
  const at = new Date(Date.now() + 3 * 3_600_000).toISOString();
  const s = (await call(EXEC, "POST", `/enquiries/${lead}/tasks`, { type: "CALLBACK", dueAt: at, assigneeId: S[EXEC2].userId })).json();
  assert.equal(s.assigneeId, S[EXEC2].userId);
  const c = await call(EXEC, "POST", `/enquiries/${lead}/calls`, { outcome: "CONNECTED", note: "Wants a call tomorrow", next: { type: "CALLBACK", dueAt: new Date(Date.now() + 86_400_000).toISOString(), assigneeId: S[EXEC2].userId } });
  assert.equal(c.statusCode, 200, c.body);
  assert.equal(await prisma.task.count({ where: { enquiryId: lead, status: "OPEN", assigneeId: S[EXEC2].userId } }), 2);
});

test("only people of the same organization can take a call, and only the owner or assignee (or a lead and above) can hand it over", async () => {
  const t = await prisma.task.findFirstOrThrow({ where: { enquiryId: lead, status: "OPEN" } });
  assert.equal((await call(EXEC, "PATCH", `/tasks/${t.id}`, { assigneeId: S[HYD].userId })).statusCode, 422);
  const other = (await call(EXEC2, "POST", "/enquiries", { name: "Not Yours", phone: `94${uniq}2`, source: "phone" })).json().id;
  const own = await prisma.task.findFirstOrThrow({ where: { enquiryId: other, status: "OPEN" } });
  const steal = await call(EXEC, "PATCH", `/tasks/${own.id}`, { assigneeId: S[EXEC].userId });
  assert.equal(steal.statusCode, 403, steal.body);
});
