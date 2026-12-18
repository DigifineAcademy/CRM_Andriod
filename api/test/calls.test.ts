/**
 * Daily call lists: blocks, preview, permission, duplicates warning, calling queue, logged calls, carry-over,
 * progress and date bar, reassign / split, bulk reassign, calls report.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";
const FOUNDER = "founder@digifine.test", MGR = "manager.mumbai@digifine.test", LEAD = "lead.mumbai@digifine.test";
const EXEC = "exec1.mumbai@digifine.test", EXEC2 = "exec2.mumbai@digifine.test";
const S: Record<string, { token: string; orgId: string; userId: string }> = {};
const uniq = String(Date.now()).slice(-7);
const SRC = `t${uniq}`; // a source only this run's leads have, so other tests' leads never match
let meta: any;
const ist = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const today = () => ist(new Date());
const yesterday = () => ist(new Date(Date.now() - 86_400_000));

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  assert.equal(r.statusCode, 200, r.body);
  const b = r.json();
  S[email] = { token: b.token, orgId: b.organizations.find((o: any) => o.code === "MUM-NM").id, userId: b.user.id };
}
const call = (email: string, method: string, url: string, payload?: unknown) =>
  app.inject({ method: method as any, url, payload: payload as any, headers: { authorization: `Bearer ${S[email].token}`, "x-org-id": S[email].orgId } });
const course = (name: string) => meta.courses.find((c: any) => c.name === name).id;

/** A lead that came in on `day` (India date) for `courseName`, owned by EXEC. */
async function lead(n: string, courseName: string, day: string, extra: Record<string, unknown> = {}) {
  const r = (await call(FOUNDER, "POST", "/enquiries", { name: `Call Lead ${n}`, phone: `95${uniq}${n}`, courseId: course(courseName), ownerId: S[EXEC].userId })).json();
  await prisma.enquiry.update({ where: { id: r.id }, data: { createdAt: new Date(`${day}T10:00:00+05:30`), source: SRC, ...extra } });
  return r.id as string;
}
const blocks = () => [
  { courseIds: [course("Graphic Design")], sources: [SRC], from: "2024-11-01", to: "2024-12-10" },
  { courseIds: [course("Digital Marketing")], sources: [SRC], from: "2024-12-01", to: "2024-12-07" },
];
const L: Record<string, string> = {};

before(async () => {
  app = await buildApp();
  for (const e of [FOUNDER, MGR, LEAD, EXEC, EXEC2]) await login(e);
  meta = (await call(EXEC, "GET", "/meta")).json();
  await call(FOUNDER, "PATCH", `/admin/users/${S[EXEC].userId}`, { permissions: { canAssignCalls: false } });
  await call(FOUNDER, "PATCH", `/admin/users/${S[LEAD].userId}`, { permissions: { canAssignCalls: true, canAssignLeads: true } });
  L.gd1 = await lead("01", "Graphic Design", "2024-11-01");
  L.gd2 = await lead("02", "Graphic Design", "2024-11-20");
  L.gd3 = await lead("03", "Graphic Design", "2024-12-10");
  L.gdOut = await lead("04", "Graphic Design", "2024-12-11"); // after the range
  L.gdLost = await lead("05", "Graphic Design", "2024-11-21", { stage: "LOST", lostReason: "Fees" });
  L.dm1 = await lead("06", "Digital Marketing", "2024-12-03");
  L.dm2 = await lead("07", "Digital Marketing", "2024-12-07");
  L.dmOut = await lead("08", "Digital Marketing", "2024-11-30"); // before its block's range
  await prisma.enquiry.update({ where: { id: L.gd2 }, data: { score: 90 } });
});
after(async () => { await app.close(); await prisma.$disconnect(); });

let listId = "";
test("preview: each block counts its own courses and dates; closed and out-of-range leads are left out", async () => {
  const r = await call(LEAD, "POST", "/call-lists/preview", { assigneeId: S[EXEC].userId, date: today(), blocks: blocks() });
  assert.equal(r.statusCode, 200, r.body);
  const p = r.json();
  assert.deepEqual(p.blocks.map((b: any) => b.count), [3, 2]);
  assert.equal(p.total, 5);
  assert.equal(p.alreadyListedCount, 0);
  assert.equal(await prisma.callList.count({ where: { assigneeId: S[EXEC].userId, date: new Date(`${today()}T00:00:00Z`), items: { some: { enquiryId: L.gd1 } } } }), 0, "preview saves nothing");
});

test("who can assign: the founder's switch; only to people in your team", async () => {
  assert.equal((await call(EXEC, "POST", "/call-lists/preview", { assigneeId: S[EXEC].userId, date: today(), blocks: blocks() })).statusCode, 403);
  assert.equal((await call(LEAD, "POST", "/call-lists/preview", { assigneeId: S[MGR].userId, date: today(), blocks: blocks() })).statusCode, 403, "not above you");
  const bad = await call(LEAD, "POST", "/call-lists/preview", { assigneeId: S[EXEC].userId, date: today(), blocks: [{ ...blocks()[0], from: "2024-12-10", to: "2024-11-01" }] });
  assert.equal(bad.statusCode, 400);
});

test("making a list: the counsellor is told; owners stay the same; a second list the same day warns about repeats", async () => {
  const r = await call(LEAD, "POST", "/call-lists", { assigneeId: S[EXEC].userId, date: today(), order: "hottest", blocks: blocks(), note: "Follow up on brochure" });
  assert.equal(r.statusCode, 201, r.body);
  listId = r.json().id;
  assert.equal(r.json().count, 5);
  const list = await prisma.callList.findUniqueOrThrow({ where: { id: listId } });
  assert.equal(list.assignedById, S[LEAD].userId, "records who assigned it");
  assert.ok(await prisma.notification.findFirst({ where: { userId: S[EXEC].userId, type: "call_list" } }));
  assert.equal((await prisma.enquiry.findUniqueOrThrow({ where: { id: L.gd1 } })).ownerId, S[EXEC].userId, "owner unchanged");
  const again = (await call(LEAD, "POST", "/call-lists/preview", { assigneeId: S[EXEC2].userId, date: today(), blocks: [blocks()[1]] })).json();
  assert.equal(again.alreadyListedCount, 2);
  assert.equal(again.alreadyListed[0].assignee, "Asha (Counsellor)");
});

test("calling queue: in the chosen order; only a logged call ticks a lead off", async () => {
  const q = (await call(EXEC, "GET", "/call-lists/mine")).json();
  const mine = q.queue.filter((i: any) => Object.values(L).includes(i.id));
  assert.equal(mine.length, 5);
  assert.equal(mine[0].id, L.gd2, "hottest first");
  // opening the lead or WhatsApp does not count
  await call(EXEC, "GET", `/enquiries/${L.gd1}`);
  await call(EXEC, "POST", `/enquiries/${L.gd1}/whatsapp`, { body: "Hi" });
  assert.equal((await prisma.callListItem.findFirstOrThrow({ where: { callListId: listId, enquiryId: L.gd1 } })).status, "pending");
  assert.equal((await call(EXEC, "POST", `/enquiries/${L.gd1}/calls`, { outcome: "CONNECTED", note: "Interested, wants weekend batch" })).statusCode, 200);
  assert.equal((await call(EXEC, "POST", `/enquiries/${L.dm1}/calls`, { outcome: "NO_ANSWER" })).statusCode, 200);
  const i1 = await prisma.callListItem.findFirstOrThrow({ where: { callListId: listId, enquiryId: L.gd1 } });
  const i2 = await prisma.callListItem.findFirstOrThrow({ where: { callListId: listId, enquiryId: L.dm1 } });
  assert.equal(i1.status, "called"); assert.equal(i1.connected, true);
  assert.equal(i2.status, "called"); assert.equal(i2.connected, false);
  // someone else's call does not tick it off Asha's list
  await call(EXEC2, "POST", `/enquiries/${L.gd3}/calls`, { outcome: "NO_ANSWER" }).catch(() => {});
  assert.equal((await prisma.callListItem.findFirstOrThrow({ where: { callListId: listId, enquiryId: L.gd3 } })).status, "pending");
  const after = (await call(EXEC, "GET", "/call-lists/mine")).json();
  assert.equal(after.queue.filter((i: any) => Object.values(L).includes(i.id)).length, 3);
  assert.ok(after.calledToday >= 2);
});

test("progress per list and block, with the lead-date bar", async () => {
  const d = (await call(LEAD, "GET", `/call-lists/${listId}`)).json();
  assert.equal(d.total, 5); assert.equal(d.called, 2); assert.equal(d.connected, 1); assert.equal(d.pending, 3);
  assert.equal(d.blocks[0].courses[0], "Graphic Design");
  assert.deepEqual(d.blocks[0].byDate, [{ date: "2024-11-01", total: 1, called: 1 }, { date: "2024-11-20", total: 1, called: 0 }, { date: "2024-12-10", total: 1, called: 0 }]);
  assert.equal(d.assignedBy, "Mumbai Team Lead");
  const day = (await call(LEAD, "GET", `/call-lists?date=${today()}`)).json();
  assert.ok(day.lists.some((l: any) => l.id === listId && l.pending === 3));
  assert.equal((await call(EXEC2, "GET", `/call-lists/${listId}`)).statusCode, 404, "a colleague cannot open someone else's list");
});

test("pending leads carry over to the next days", async () => {
  const r = await call(LEAD, "POST", "/call-lists", { assigneeId: S[EXEC2].userId, date: yesterday(), blocks: [{ courseIds: [course("Digital Marketing")], sources: [SRC], from: "2024-11-30", to: "2024-11-30" }] });
  assert.equal(r.statusCode, 201, r.body);
  const q = (await call(EXEC2, "GET", "/call-lists/mine")).json();
  const item = q.queue.find((i: any) => i.id === L.dmOut);
  assert.ok(item, "yesterday's pending lead is in today's queue");
  assert.equal(item.listDate, yesterday());
  assert.ok(q.carriedOver >= 1);
});

test("a counsellor can open and call leads on their call list that someone else owns", async () => {
  // L.gd3 belongs to Asha; Rahul (own leads only) cannot see it until it is on his list
  assert.equal((await call(EXEC2, "GET", `/enquiries/${L.gd3}`)).statusCode, 404);
  const r = await call(LEAD, "POST", "/call-lists", { assigneeId: S[EXEC2].userId, date: today(), blocks: [{ courseIds: [course("Graphic Design")], sources: [SRC], from: "2024-12-10", to: "2024-12-10" }] });
  assert.equal(r.statusCode, 201, r.body);
  assert.equal((await call(EXEC2, "GET", `/enquiries/${L.gd3}`)).statusCode, 200);
  assert.equal((await call(EXEC2, "POST", `/enquiries/${L.gd3}/calls`, { outcome: "NO_ANSWER" })).statusCode, 200);
  assert.equal((await prisma.callListItem.findFirstOrThrow({ where: { callListId: r.json().id, enquiryId: L.gd3 } })).status, "called");
  assert.equal((await prisma.enquiry.findUniqueOrThrow({ where: { id: L.gd3 } })).ownerId, S[EXEC].userId, "owner unchanged");
  // cancelled lists stop giving access
  await call(LEAD, "DELETE", `/call-lists/${r.json().id}`);
  assert.equal((await call(EXEC2, "GET", `/enquiries/${L.gd3}`)).statusCode, 404);
});

test("reassign pending leads: a date range, split equally between two people", async () => {
  const r = await call(LEAD, "POST", `/call-lists/${listId}/reassign`, { toUserIds: [S[EXEC2].userId, S[LEAD].userId], from: "2024-11-15", to: "2024-12-31" });
  assert.equal(r.statusCode, 200, r.body);
  const out = r.json();
  assert.equal(out.moved, 3, "gd2, gd3, dm2 are pending in that range");
  assert.deepEqual(out.lists.map((l: any) => l.count), [2, 1]);
  const d = (await call(LEAD, "GET", `/call-lists/${listId}`)).json();
  assert.equal(d.pending, 0); assert.equal(d.moved, 3); assert.equal(d.total, 2);
  const q = (await call(EXEC2, "GET", "/call-lists/mine")).json();
  assert.ok(q.queue.some((i: any) => i.id === L.gd2));
  assert.equal((await call(LEAD, "POST", `/call-lists/${listId}/reassign`, { toUserIds: [S[EXEC2].userId] })).statusCode, 422, "nothing pending");
});

test("bulk reassign in the Leads list changes the owner and moves open steps", async () => {
  assert.equal((await call(EXEC, "POST", "/enquiries/bulk-assign", { enquiryIds: [L.gdOut], ownerId: S[EXEC2].userId })).statusCode, 403);
  assert.equal((await call(MGR, "POST", "/enquiries/bulk-assign", { enquiryIds: [L.gdOut], ownerId: S[EXEC2].userId })).statusCode, 403, "only people switched on for assigning leads");
  const r = await call(LEAD, "POST", "/enquiries/bulk-assign", { enquiryIds: [L.gdOut, L.dmOut], ownerId: S[EXEC2].userId });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().moved, 2);
  const n = await prisma.notification.findFirstOrThrow({ where: { userId: S[EXEC2].userId, type: "new_lead" }, orderBy: { createdAt: "desc" } });
  assert.equal(n.title, "2 leads assigned to you");
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: L.gdOut }, include: { tasks: { where: { status: "OPEN" } } } });
  assert.equal(e.ownerId, S[EXEC2].userId);
  assert.ok(e.tasks.every((t) => t.assigneeId === S[EXEC2].userId));
});

test("calls report: assigned, called, connected and pending per counsellor and per day", async () => {
  const r = await call(MGR, "GET", "/reports/calls?days=2");
  assert.equal(r.statusCode, 200, r.body);
  const rep = r.json();
  const asha = rep.byDay.find((x: any) => x.date === today() && x.userId === S[EXEC].userId);
  assert.ok(asha.assigned >= 2 && asha.called >= 2 && asha.connected >= 1);
  assert.ok(asha.allCalls >= 2);
  assert.ok(rep.byPerson.some((p: any) => p.userId === S[EXEC2].userId && p.pending >= 1));
  // a counsellor sees only their own row
  const own = (await call(EXEC, "GET", "/reports/calls")).json();
  assert.ok(own.byPerson.every((p: any) => p.userId === S[EXEC].userId));
});

test("a list in the other organization or for a later day is shown, not an empty queue (Sumeet's case)", async () => {
  const CSO = "cso@digifine.test";
  await login(CSO);
  const hyd = (await call(CSO, "GET", "/me")).json().organizations.find((o: any) => o.code === "HYD").id;
  const r = await call(FOUNDER, "POST", "/call-lists", { assigneeId: S[CSO].userId, date: today(), blocks: [{ courseIds: [course("Graphic Design")], sources: [SRC], from: "2024-11-01", to: "2024-12-10" }] });
  assert.equal(r.statusCode, 201, r.body);
  const n = await prisma.notification.findFirstOrThrow({ where: { userId: S[CSO].userId, type: "call_list" }, orderBy: { createdAt: "desc" } });
  assert.equal(n.organizationId, S[FOUNDER].orgId, "the notification knows its organization");
  // the app is open on Hyderabad: the queue there is empty, but it says where the calls are
  const q = (await app.inject({ method: "GET", url: "/call-lists/mine", headers: { authorization: `Bearer ${S[CSO].token}`, "x-org-id": hyd } })).json();
  assert.equal(q.queue.length, 0);
  const other = q.elsewhere.find((x: any) => x.organizationId === S[FOUNDER].orgId);
  assert.ok(other && other.pending >= 1, "calls waiting in Mumbai are named");
  assert.match(other.name, /Mumbai/);
  // a list for a later day
  const tomorrow = ist(new Date(Date.now() + 86_400_000));
  await call(FOUNDER, "POST", "/call-lists", { assigneeId: S[CSO].userId, date: tomorrow, blocks: [{ courseIds: [course("Digital Marketing")], sources: [SRC], from: "2024-12-01", to: "2024-12-07" }] });
  const q2 = (await call(CSO, "GET", "/call-lists/mine")).json();
  assert.ok(q2.later.some((x: any) => x.date === tomorrow && x.count >= 1));
});

test("someone leaves early: their open leads move to one person or are split equally, with a notification each", async () => {
  // Rahul (EXEC2) owns some leads from earlier tests; give him three more open ones and one enrolled
  const ids: string[] = [];
  for (const n of ["91", "92", "93"]) {
    const r = (await call(FOUNDER, "POST", "/enquiries", { name: `Move Lead ${n}`, phone: `95${uniq}${n}`, courseId: course("Data Analytics"), ownerId: S[EXEC2].userId })).json();
    ids.push(r.id);
  }
  assert.equal((await call(MGR, "POST", "/enquiries/move-owner", { fromUserId: S[EXEC2].userId, toUserIds: [S[EXEC].userId] })).statusCode, 403, "needs the assign-leads switch");
  const preview = (await call(LEAD, "POST", "/enquiries/move-owner", { fromUserId: S[EXEC2].userId, preview: true, courseIds: [course("Data Analytics")] })).json();
  assert.ok(preview.count >= 3);
  const before = await prisma.enquiry.count({ where: { ownerId: S[EXEC2].userId, stage: { notIn: ["ENROLLED", "LOST"] }, courseId: course("Data Analytics") } });
  const r = await call(LEAD, "POST", "/enquiries/move-owner", { fromUserId: S[EXEC2].userId, toUserIds: [S[EXEC].userId, S[LEAD].userId], courseIds: [course("Data Analytics")] });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(r.json().moved, before);
  assert.equal(await prisma.enquiry.count({ where: { ownerId: S[EXEC2].userId, stage: { notIn: ["ENROLLED", "LOST"] }, courseId: course("Data Analytics") } }), 0);
  const counts = r.json().to.map((t: any) => t.count);
  assert.ok(Math.abs(counts[0] - (counts[1] ?? 0)) <= 1, "split equally");
  const n = await prisma.notification.findFirstOrThrow({ where: { userId: S[EXEC].userId, type: "new_lead" }, orderBy: { createdAt: "desc" } });
  assert.match(n.title, /assigned to you/);
  const act = await prisma.activity.findFirstOrThrow({ where: { enquiryId: ids[0], type: "assignment" }, orderBy: { createdAt: "desc" } });
  assert.match(act.summary, /Moved from Rahul/);
});

test("call duration: kept with the call, shown on the lead, and added up as talk time in the calls report", async () => {
  const id = await lead("71", "Data Analytics", today());
  const r = await call(EXEC, "POST", `/enquiries/${id}/calls`, { outcome: "CONNECTED", note: "Wants the weekend batch", durationSeconds: 192, durationSource: "phone", startedAt: new Date(Date.now() - 300_000).toISOString() });
  assert.equal(r.statusCode, 200, r.body);
  const c = await prisma.call.findFirstOrThrow({ where: { enquiryId: id } });
  assert.equal(c.durationSeconds, 192);
  assert.equal(c.durationSource, "phone");
  const act = await prisma.activity.findFirstOrThrow({ where: { enquiryId: id, type: "call" }, orderBy: { createdAt: "desc" } });
  assert.match(act.summary, /CONNECTED · 3 min 12 s$/);
  await call(EXEC, "POST", `/enquiries/${id}/calls`, { outcome: "NO_ANSWER" });
  assert.equal((await prisma.call.count({ where: { enquiryId: id } })), 2, "calls without a length are kept too");
  assert.equal((await call(EXEC, "POST", `/enquiries/${id}/calls`, { outcome: "NO_ANSWER", durationSeconds: -5 })).statusCode, 400);
  const rep = (await call(MGR, "GET", "/reports/calls?days=1")).json();
  const asha = rep.byPerson.find((p: any) => p.userId === S[EXEC].userId);
  assert.ok(asha.talkSeconds >= 192 && asha.timedCalls >= 1);
});
