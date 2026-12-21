/** Adding a lead by hand: the person who adds it can always open it, or is told whose lead the number already is. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const MGR = "manager.mumbai@digifine.test", EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const uniq = String(Date.now()).slice(-7);

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });

before(async () => { app = await buildApp(); for (const e of [MGR, EXEC, EXEC2]) await login(e); });
after(async () => { await app.close(); await prisma.$disconnect(); });

test("a manager who adds a lead owns it and can open it", async () => {
  const r = await call(MGR, "POST", "/enquiries", { name: "Manager Added", phone: `98${uniq}1`, source: "phone" });
  assert.equal(r.statusCode, 201, r.body);
  assert.equal(r.json().visible, true);
  assert.equal(r.json().ownerId, S[MGR].userId);
  assert.equal((await call(MGR, "GET", `/enquiries/${r.json().id}`)).statusCode, 200);
});

test("a number that is already a colleague's lead: told whose it is, not sent to a lead they cannot open", async () => {
  await call(EXEC2, "POST", "/enquiries", { name: "Already Taken", phone: `98${uniq}2`, source: "phone" });
  const r = (await call(EXEC, "POST", "/enquiries", { name: "Already Taken", phone: `98${uniq}2`, source: "walk_in" })).json();
  assert.equal(r.duplicate, true);
  assert.equal(r.visible, false);
  assert.ok(r.ownerName, "names the owner");
});
