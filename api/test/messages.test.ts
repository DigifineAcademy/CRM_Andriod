/** WhatsApp messages (menu, wording, visit and demo details) and the lead date on a lead added later. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { CENTRES, DEFAULT_TEMPLATES } from "../src/lib/templates.js";
import { addDays, istTime, istYmd, leadDateTime } from "../src/lib/time.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const EXEC = "exec1.mumbai@digifine.test";
let auth: Record<string, string>;
let n = 0;
const phone = () => `97${String(Date.now()).slice(-6)}${String(10 + n++)}`;
const call = (method: string, url: string, payload?: unknown) => app.inject({ method: method as any, url, payload: payload as any, headers: auth });
const send = async (id: string, templateKey: string) => {
  const r = await call("POST", `/enquiries/${id}/whatsapp`, { templateKey });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().body as string;
};
let meta: any;
const add = async (extra: object = {}) => {
  const r = await call("POST", "/enquiries", { name: "Riya Shah", phone: phone(), source: "whatsapp", ...extra });
  assert.equal(r.statusCode, 201, r.body);
  return r.json().id as string;
};

before(async () => {
  app = await buildApp();
  const b = (await app.inject({ method: "POST", url: "/auth/login", payload: { email: EXEC, password: PASSWORD } })).json();
  auth = { authorization: `Bearer ${b.token}`, "x-org-id": b.organizations.find((o: any) => o.code === "MUM-NM").id };
  meta = (await call("GET", "/meta")).json();
});
after(async () => { await app.close(); await prisma.$disconnect(); });

test("the database holds the approved wording for every organization", async () => {
  for (const org of await prisma.organization.findMany()) {
    const rows = new Map((await prisma.template.findMany({ where: { organizationId: org.id } })).map((t) => [t.key, t]));
    for (const t of DEFAULT_TEMPLATES) assert.equal(rows.get(t.key)?.body, t.body, `${org.code} ${t.key}`);
  }
  for (const b of await prisma.branch.findMany({ where: { name: { in: Object.keys(CENTRES) } } })) assert.equal(b.address, CENTRES[b.name].address);
});

test("menu: three centres, six brochures, not picked up, visit, demo; older apps keep their short list", () => {
  const sizes = Object.fromEntries(meta.templateMenu.map((m: any) => [m.name, m.items?.length ?? 0]));
  assert.deepEqual(sizes, { "Centre address": 3, Brochure: 6, "Not picked up": 2, Visit: 5, Demo: 5, "Intro after enquiry": 0, "Fee and start dates": 0, "Referral ask": 0 });
  assert.equal(meta.templates.length, 8);
});

test("every message renders without gaps, with and without a course, branch or booking", async () => {
  const full = await add({ courseId: meta.courses.find((c: any) => c.name === "Full Stack Development").id, branchId: meta.branches.find((b: any) => b.name === "Vashi").id });
  const bare = await add();
  for (const id of [full, bare]) for (const key of [...DEFAULT_TEMPLATES.map((t) => t.key), "no_show", "thank_you", "address"]) {
    const m = await send(id, key);
    assert.doesNotMatch(m, /[{}]|undefined|null| {2}| [,.]|\bthe course at\b/, `${key}: ${m}`);
    assert.doesNotMatch(m, /assured/i);
  }
  assert.match(await send(bare, "intro"), /enquiry about our courses at Digifine\. I am Asha/);
  assert.match(await send(full, "intro"), /about the Full Stack Development course at/);
  assert.match(await send(full, "address"), /Vashi Infotech Park/);
  assert.match(await send(full, "fee_followup"), /Fee: \[add fee\]\nNext batch starts: \[add date\]/);
});

test("visit and demo messages use the right booking, and the right day", async () => {
  const id = await add({ branchId: meta.branches.find((b: any) => b.name === "Mumbai").id });
  for (const item of ["BROCHURE", "ADDRESS"]) await call("POST", `/enquiries/${id}/details-shared`, { item });
  const y = istYmd(addDays(new Date(), 1)).split("-").map(Number);
  const tomorrow4 = istTime(y[0], y[1] - 1, y[2], 16, 30);
  const demoAt = addDays(tomorrow4, 3);
  const v = (await call("POST", `/enquiries/${id}/sessions`, { type: "CAMPUS_VISIT", scheduledAt: tomorrow4.toISOString() })).json();
  await call("POST", `/enquiries/${id}/sessions`, { type: "DEMO_CLASS", mode: "ONLINE", scheduledAt: demoAt.toISOString(), meetingLink: "https://meet.google.com/abc" });
  const visit = await send(id, "visit_reminder");
  assert.match(visit, /visit to our Mumbai centre is tomorrow, \w{3}, \d{1,2} \w+, at 4:30 pm\./i);
  assert.match(visit, /Location: https:\/\/maps\.app\.goo\.gl\/Sk8H52YxuVNZiW4u5/);
  assert.match(visit, /if tomorrow does not work/);
  const demo = await send(id, "demo_reminder");
  assert.match(demo, /demo session is on \w{3}, \d{1,2} \w+, at 4:30 pm/i);
  assert.match(demo, /Where: https:\/\/meet\.google\.com\/abc/);
  assert.match(await send(id, "visit_booked"), /Centre: A-303, Vertex Vikas.*\nhttps:\/\/maps/);
  const keys = (await prisma.task.findMany({ where: { enquiryId: id, type: { in: ["VISIT_REMINDER", "DEMO_REMINDER"] } } })).map((t) => t.templateKey).sort();
  assert.ok(keys.includes("visit_reminder_today") && keys.includes("demo_reminder") && keys.includes("demo_reminder_today"));
  // came yesterday, thanked today
  await prisma.session.update({ where: { id: v.id }, data: { status: "COMPLETED", scheduledAt: addDays(new Date(), -1) } });
  assert.match(await send(id, "thank_you_visit"), /visiting our Mumbai centre yesterday\./);
});

test("a call not picked up offers the matching message", async () => {
  const id = await add();
  const key = async () => (await prisma.task.findFirstOrThrow({ where: { enquiryId: id, status: "OPEN", title: "Try calling again" }, orderBy: { createdAt: "desc" } })).templateKey;
  await call("POST", `/enquiries/${id}/calls`, { outcome: "NO_ANSWER" });
  assert.equal(await key(), "no_answer_first");
  await call("POST", `/enquiries/${id}/calls`, { outcome: "CONNECTED", note: "Will decide" });
  await call("POST", `/enquiries/${id}/calls`, { outcome: "NO_ANSWER" });
  assert.equal(await key(), "no_answer_followup");
});

test("lead date: a lead added later is dated the day it came in", async () => {
  const day = istYmd(addDays(new Date(), -1));
  const id = await add({ leadDate: day });
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id }, include: { tasks: true, activities: true } });
  assert.equal(istYmd(e.createdAt), day);
  assert.ok(e.tasks[0].dueAt > new Date(), "the first call is still due now, not yesterday");
  assert.ok(e.activities.some((a) => a.summary.includes(`lead date ${day.split("-").reverse().join("/")}`)), "the timeline says it was added later");
  const ids = async (d: string) => (await call("GET", `/enquiries?from=${d}&to=${d}&pageSize=100`)).json().items.map((i: any) => i.id);
  assert.ok((await ids(day)).includes(id), "it counts on its lead date");
  assert.ok(!(await ids(istYmd(new Date()))).includes(id), "and not on today");
  // no date, or today: now
  for (const x of [{}, { leadDate: null }, { leadDate: istYmd(new Date()) }]) {
    const t = await prisma.enquiry.findUniqueOrThrow({ where: { id: await add(x) } });
    assert.ok(Math.abs(Date.now() - t.createdAt.getTime()) < 10_000);
  }
  for (const bad of [istYmd(addDays(new Date(), 1)), "2026-02-30", "yesterday"]) {
    const r = await call("POST", "/enquiries", { name: "X", phone: phone(), source: "phone", leadDate: bad });
    assert.equal(r.statusCode, 422, r.body);
  }
});

test("lead date follows the India day around midnight", () => {
  const justAfterMidnight = istTime(2026, 11, 21, 0, 10); // 20 Dec, 18:40 UTC
  assert.equal(leadDateTime("2026-12-21", justAfterMidnight), justAfterMidnight);
  assert.equal(istYmd(leadDateTime("2026-12-20", justAfterMidnight)!), "2026-12-20");
  assert.equal(leadDateTime("2026-12-22", justAfterMidnight), null);
});
