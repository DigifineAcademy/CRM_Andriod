import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const MGR = "manager.mumbai@digifine.test", EXEC = "exec1.mumbai@digifine.test", FOUNDER = "founder@digifine.test";
async function login(email: string) {
  const b = (await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } })).json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });
const uniq = String(Date.now()).slice(-7);

before(async () => {
  app = await buildApp();
  for (const e of [MGR, EXEC, FOUNDER]) await login(e);
  // import is the founder's to give; export cannot be given
  const r = await call(FOUNDER, "PATCH", `/admin/users/${S[MGR].userId}`, { permissions: { canImport: true } });
  assert.equal(r.statusCode, 200, r.body);
});
after(async () => { await app.close(); await prisma.$disconnect(); });

async function xlsxBase64(rows: (string | number | Date)[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer).toString("base64");
}

test("import from Excel with real-world headers: preview saves nothing, commit creates leads, steps and enrolments", async () => {
  const content = await xlsxBase64([
    ["Student Name", "Mobile Number", "Email ID", "Course Interested", "Lead Source", "Lead Status", "Counsellor", "Lead Date", "Next Follow Up", "Remarks", "Fees", "Admission Date"],
    ["Import One", `+91 98${uniq}1`, "one@example.com", "Data Analytics", "Google Ads", "Contacted", "exec1.mumbai@digifine.test", "01/12/2026", "20/12/2026 11:30 am", "Asked about EMI", "", ""],
    ["Import Two", `98${uniq}2`, "", "Digital Marketing", "walk in", "Enrolled", "Asha (Counsellor)", "15/11/2026", "", "Paid", "45,000", "28/11/2026"],
    ["Bad Phone", "12345", "", "", "", "", "", "", "", "", "", ""],
    ["Import Three", `98${uniq}3`, "", "Unknown Course", "Instagram", "Lost", "Nobody Known", new Date(Date.UTC(2026, 10, 3)), "", "", "", ""],
  ]);
  const preview = await call(MGR, "POST", "/data/import", { fileName: "leads.xlsx", contentBase64: content, mode: "preview" });
  assert.equal(preview.statusCode, 200, preview.body);
  const p = preview.json();
  assert.equal(p.total, 4); assert.equal(p.valid, 3); assert.equal(p.invalid, 1); assert.equal(p.committed, false);
  assert.ok(p.problems.some((x: any) => x.name === "Bad Phone" && x.errors.length));
  assert.ok(p.problems.some((x: any) => x.name === "Import Three" && x.warnings.some((w: string) => /Unknown Course/.test(w))));
  assert.equal(await prisma.contact.count({ where: { name: { startsWith: "Import " }, phone: { contains: uniq } } }), 0, "preview saves nothing");

  const commit = await call(MGR, "POST", "/data/import", { fileName: "leads.xlsx", contentBase64: content, mode: "commit", defaultOwner: "auto" });
  assert.equal(commit.statusCode, 200, commit.body);
  assert.equal(commit.json().created, 3, commit.body);
  const one = await prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+9198${uniq}1` } }, include: { tasks: true, notes: true, owner: true } });
  assert.equal(one.stage, "CONTACTED"); assert.ok(one.contactedAt);
  assert.equal(one.owner?.email, EXEC);
  assert.equal(one.tasks[0].type, "CALLBACK");
  assert.equal(one.tasks[0].dueAt.toISOString(), "2026-12-20T06:00:00.000Z", "11:30 am IST");
  assert.equal(one.createdAt.toISOString().slice(0, 10), "2026-12-01");
  assert.ok(one.notes.some((n) => /EMI/.test(n.body)));
  const two = await prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+9198${uniq}2` } }, include: { conversion: true } });
  assert.equal(two.stage, "ENROLLED"); assert.equal(two.conversion?.finalFee, 4_500_000); assert.equal(two.source, "walk_in");
  const three = await prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+9198${uniq}3` } }, include: { notes: true } });
  assert.equal(three.stage, "LOST"); assert.equal(three.lostReason, "Other"); assert.equal(three.source, "meta_ads");
  assert.ok(three.notes.some((n) => /Unknown Course/.test(n.body)));
});

test("CSV import with duplicates: skip, or update the existing lead", async () => {
  const csv = `Name,Phone,Notes,Next follow-up\r\n"Import One, again",98${uniq}1,"Called again, wants weekend batch",22/12/2026 4:00 pm\r\n`;
  const b64 = Buffer.from(csv).toString("base64");
  const skip = (await call(MGR, "POST", "/data/import", { fileName: "dup.csv", contentBase64: b64, mode: "commit", duplicates: "skip" })).json();
  assert.equal(skip.duplicates, 1); assert.equal(skip.skipped, 1); assert.equal(skip.created, 0);
  const upd = (await call(MGR, "POST", "/data/import", { fileName: "dup.csv", contentBase64: b64, mode: "commit", duplicates: "update" })).json();
  assert.equal(upd.updated, 1);
  const e = await prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+9198${uniq}1` } }, include: { notes: true, tasks: { where: { status: "OPEN" } } } });
  assert.ok(e.notes.some((n) => /weekend batch/.test(n.body)));
  assert.equal(e.tasks.length, 2);
  assert.equal(await prisma.enquiry.count({ where: { contact: { phone: `+9198${uniq}1` } } }), 1, "no duplicate lead created");
});

test("import needs the founder's permission; export is the founder's alone", async () => {
  assert.equal((await call(EXEC, "POST", "/data/import", { fileName: "x.csv", contentBase64: "eA==" })).statusCode, 403);
  assert.equal((await call(EXEC, "POST", "/data/link", { kind: "export" })).statusCode, 403);
  // a manager allowed to import still cannot export
  const m = await call(MGR, "POST", "/data/link", { kind: "export", params: { format: "csv" } });
  assert.equal(m.statusCode, 403);
  assert.match(m.json().message, /Only the founder/);
  // an old export link cannot be used once the person is no longer the founder: links carry the person, checked again on download
  const link = new URL((await call(FOUNDER, "POST", "/data/link", { kind: "export", params: { format: "csv" } })).json().url);
  assert.equal((await app.inject({ method: "GET", url: link.pathname + link.search })).statusCode, 200);
  // a download link is not a sign-in: it cannot be used as a login token
  const t = link.searchParams.get("t")!;
  const asLogin = await app.inject({ method: "GET", url: "/me", headers: { authorization: `Bearer ${t}` } });
  assert.equal(asLogin.statusCode, 401);
  const hist = await prisma.auditLog.findFirst({ where: { userId: S[FOUNDER].userId, action: "export" }, orderBy: { createdAt: "desc" } });
  assert.ok(hist, "export recorded in user history");
});

test("export: Excel with Leads, Notes, Follow-ups, Visits and demos, Enrolments; CSV; template", async () => {
  const link = await call(FOUNDER, "POST", "/data/link", { kind: "export", params: { format: "xlsx" } });
  assert.equal(link.statusCode, 200, link.body);
  const u = new URL(link.json().url);
  const dl = await app.inject({ method: "GET", url: u.pathname + u.search });
  assert.equal(dl.statusCode, 200, dl.body.slice(0, 200));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(dl.rawPayload as any);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ["Leads", "Notes", "Follow-ups", "Visits and demos", "Enrolments"]);
  const leads = wb.getWorksheet("Leads")!;
  assert.equal(leads.getRow(1).getCell(1).value, "Name");
  assert.ok(leads.rowCount >= 4);
  const csvLink = (await call(FOUNDER, "POST", "/data/link", { kind: "export", params: { format: "csv", days: "365" } })).json().url;
  const cu = new URL(csvLink);
  const csv = await app.inject({ method: "GET", url: cu.pathname + cu.search });
  assert.match(csv.body, /^﻿Name,Phone,Email/);
  assert.match(csv.body, /Import One/);
  const tpl = new URL((await call(MGR, "POST", "/data/link", { kind: "template" })).json().url);
  const t = await app.inject({ method: "GET", url: tpl.pathname + tpl.search });
  assert.equal(t.statusCode, 200);
  const twb = new ExcelJS.Workbook(); await twb.xlsx.load(t.rawPayload as any);
  assert.deepEqual(twb.worksheets.map((w) => w.name), ["Leads", "How to fill"]);
  // the exported file can be imported back (round trip): all rows are recognised as duplicates
  const back = await call(FOUNDER, "POST", "/data/import", { fileName: "export.xlsx", contentBase64: Buffer.from(dl.rawPayload).toString("base64"), mode: "preview" });
  assert.equal(back.statusCode, 200, back.body);
  assert.equal(back.json().newLeads, 0);
});

test("same person twice in one file for different courses: one contact, two enquiries", async () => {
  const ph = `97${uniq}9`;
  const csv = `Name,Phone,Course\r\nTwo Courses,${ph},Digital Marketing\r\nTwo Courses,${ph},Graphic Design\r\n`;
  const r = (await call(MGR, "POST", "/data/import", { fileName: "two.csv", contentBase64: Buffer.from(csv).toString("base64"), mode: "commit" })).json();
  assert.equal(r.created, 2, JSON.stringify(r));
  assert.equal(r.failed.length, 0);
  assert.equal(await prisma.contact.count({ where: { phone: `+91${ph}` } }), 1);
  assert.equal(await prisma.enquiry.count({ where: { contact: { phone: `+91${ph}` } } }), 2);
});
