/** The founder deletes test or wrong leads; they leave every list and can be brought back. Nobody else can delete. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const FOUNDER = "founder@digifine.test", CSO = "cso@digifine.test", EXEC = "exec1.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string }> = {};
const uniq = String(Date.now()).slice(-7);

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });
const find = async (phone: string) => (await call(FOUNDER, "GET", `/enquiries?q=${phone}`)).json().items as any[];

before(async () => { app = await buildApp(); for (const e of [FOUNDER, CSO, EXEC]) await login(e); });
after(async () => { await app.close(); await prisma.$disconnect(); });

test("only the founder can delete leads", async () => {
  const id = (await call(FOUNDER, "POST", "/enquiries", { name: "Keep Me", phone: `97${uniq}1`, source: "phone" })).json().id;
  for (const who of [CSO, EXEC]) assert.equal((await call(who, "POST", "/enquiries/delete", { enquiryIds: [id] })).statusCode, 403);
  assert.equal((await find(`97${uniq}1`)).length, 1);
});

test("the founder deletes test leads, finds them under Deleted leads and can bring one back", async () => {
  const a = (await call(FOUNDER, "POST", "/enquiries", { name: "Test Lead A", phone: `97${uniq}2`, source: "phone" })).json().id;
  const b = (await call(FOUNDER, "POST", "/enquiries", { name: "Test Lead B", phone: `97${uniq}3`, source: "phone" })).json().id;
  const r = await call(FOUNDER, "POST", "/enquiries/delete", { enquiryIds: [a, b] });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().deleted, 2);
  assert.equal((await find(`97${uniq}2`)).length, 0);
  assert.equal((await call(FOUNDER, "GET", `/enquiries/${a}`)).statusCode, 404);
  assert.ok(await prisma.enquiry.findUnique({ where: { id: a } }), "still in the database");
  assert.ok(await prisma.auditLog.findFirst({ where: { action: "leads_deleted", summary: { contains: "Test Lead A" } } }), "user history records it");

  const deleted = (await call(FOUNDER, "GET", "/enquiries/deleted")).json();
  assert.ok(deleted.some((d: any) => d.id === a) && deleted.some((d: any) => d.id === b));
  assert.equal((await call(FOUNDER, "POST", "/enquiries/restore", { enquiryIds: [a] })).json().restored, 1);
  assert.equal((await find(`97${uniq}2`)).length, 1, "brought back");
  assert.equal((await find(`97${uniq}3`)).length, 0, "the other stays deleted");
});
