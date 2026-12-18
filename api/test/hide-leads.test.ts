/**
 * Hiding old or test leads: nothing is deleted, hidden leads leave every list and queue, a hidden person
 * who enquires again comes in fresh under the name they typed, and --undo brings everything back.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { hiddenLeadCounts, hideLeadsBefore, unhideLeads } from "../src/lib/hide-leads.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const FOUNDER = "founder@digifine.test", EXEC = "exec1.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const uniq = String(Date.now()).slice(-7);
const OLD = `96${uniq}1`, NEW = `96${uniq}2`;

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });
const find = async (phone: string) => (await call(FOUNDER, "GET", `/enquiries?q=${phone}`)).json().items as any[];

before(async () => {
  app = await buildApp();
  await login(FOUNDER); await login(EXEC);
});
after(async () => { await unhideLeads(); await app.close(); await prisma.$disconnect(); });

let oldId = "", newId = "";

test("old leads are hidden everywhere but kept in the database", async () => {
  oldId = (await call(FOUNDER, "POST", "/enquiries", { name: "Test Fake", phone: OLD, ownerId: S[EXEC].userId })).json().id;
  await prisma.enquiry.update({ where: { id: oldId }, data: { createdAt: new Date("2026-01-05T10:00:00+05:30") } });
  newId = (await call(FOUNDER, "POST", "/enquiries", { name: "Real Person", phone: NEW, ownerId: S[EXEC].userId })).json().id;
  const cutoff = new Date(Date.now() - 1000);
  await prisma.enquiry.update({ where: { id: newId }, data: { createdAt: new Date(Date.now() + 1000) } });

  const counts = await hiddenLeadCounts(cutoff);
  assert.ok(counts.leads >= 1 && counts.openTasks >= 1, JSON.stringify(counts));
  assert.equal((await prisma.enquiry.findUnique({ where: { id: oldId } }))!.deletedAt, null, "counting changes nothing");

  await hideLeadsBefore(cutoff);
  const row = await prisma.enquiry.findUnique({ where: { id: oldId } });
  assert.ok(row?.archivedAt && row.deletedAt, "still in the database, marked hidden");
  assert.equal((await find(OLD)).length, 0);
  assert.equal((await find(NEW)).length, 1, "a lead after the cutoff stays");
  assert.equal((await call(FOUNDER, "GET", `/enquiries/${oldId}`)).statusCode, 404);

  const today = (await call(EXEC, "GET", "/today")).json();
  assert.ok(!today.tasks.some((t: any) => t.enquiryId === oldId), "its follow-up is not in the queue");
  assert.ok(today.tasks.some((t: any) => t.enquiryId === newId));
  const reminders = (await call(EXEC, "GET", "/reminders")).json();
  assert.ok(!JSON.stringify(reminders).includes(oldId), "no phone reminder for it");
});

test("a hidden person who enquires again comes in fresh, under the name they type", async () => {
  const r = (await call(FOUNDER, "POST", "/enquiries", { name: "Priya Real", phone: OLD })).json();
  assert.notEqual(r.id, oldId);
  const lead = await prisma.enquiry.findUnique({ where: { id: r.id }, include: { contact: true, notes: true } });
  assert.equal(lead!.contact.name, "Priya Real");
  assert.ok(!lead!.notes.some((n) => n.body.includes("already in the CRM")), "no 'already in the CRM' note for a hidden contact");
  const found = await find(OLD);
  assert.deepEqual(found.map((e: any) => e.id), [r.id]);
});

test("undo brings hidden leads back", async () => {
  const r = await unhideLeads();
  assert.ok(r.leads >= 1);
  const row = await prisma.enquiry.findUnique({ where: { id: oldId } });
  assert.equal(row!.deletedAt, null);
  assert.equal(row!.archivedAt, null);
  assert.equal((await find(OLD)).length, 2);
});
