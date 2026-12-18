/**
 * Website course wording → the CRM's course names; a known number keeps its person but records what was typed.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { matchCourse } from "../src/lib/course-match.js";

process.env.NODE_ENV = "test";
let app: Awaited<ReturnType<typeof buildApp>>;
let org = "";
const uniq = String(Date.now()).slice(-7);
before(async () => { app = await buildApp(); org = (await prisma.organization.findUniqueOrThrow({ where: { code: "MUM-NM" } })).id; });
after(async () => { await app.close(); await prisma.$disconnect(); });

test("course names written differently on the website still find the right course", async () => {
  const cases: [string, string | null][] = [
    ["Graduate Program in Graphic Design", "Graphic Design Graduate Program"],
    ["graphic design graduate program", "Graphic Design Graduate Program"],
    ["Masters in Graphic Design", "Graphic Design Master's Program"],
    ["MBA Level AI Powered Marketing and Data Analytics Program", "MBA Level Ai Powered Marketing & Analytics Program"],
    ["AI Powered PG in Digital Marketing", "Ai Powered Digital Marketing Post Graduate Program"],
    ["Data Analytics", "Data Analytics"],
    ["Full Stack Development with Python", "Full Stack Development with Python"],
    ["UI UX Designing Graduate Program", "UI/UX Designing Graduate Program"],
    ["Video Editing Masters Program", "Video Editing Master's Program"],
    ["AI", null], // too vague: left for a person
    ["", null],
  ];
  for (const [text, want] of cases) {
    const got = await matchCourse(org, text);
    assert.equal(got?.name ?? null, want, `"${text}"`);
  }
});

async function post(payload: Record<string, unknown>) {
  const r = await app.inject({ method: "POST", url: "/public/leads", payload: { org: "MUM-NM", ...payload }, headers: { "x-api-key": process.env.LEAD_API_KEY! } });
  assert.ok(r.statusCode < 300, r.body);
  return prisma.enquiry.findFirstOrThrow({ where: { contact: { phone: `+91${payload.phone}` } }, orderBy: { createdAt: "desc" }, include: { course: true, contact: true, notes: true, activities: true } });
}

test("the course chosen on the form wins; the MBA program is no longer read as the Post Graduate one", async () => {
  const pooja = await post({ name: "Pooja Test", phone: `92${uniq}1`, email: "pooja@example.com", course: "Graduate Program in Graphic Design", landing_page: "https://digifine.in/" });
  assert.equal(pooja.course?.name, "Graphic Design Graduate Program");
  const mba = await post({ name: "MBA Test", phone: `92${uniq}2`, course: "MBA Level Program AI Powered Marketing Data Analytics Program", landing_page: "https://digifine.in/" });
  assert.equal(mba.course?.name, "MBA Level Ai Powered Marketing & Analytics Program");
  // chosen on a landing page for another course: the choice wins
  const chose = await post({ name: "Chose Test", phone: `92${uniq}3`, course: "Data Analytics", landing_page: "https://digifine.in/ai-powered-pg-in-digital-marketing-in-mumbai" });
  assert.equal(chose.course?.name, "Data Analytics");
  // no course on the form: the landing page decides
  const page = await post({ name: "Page Test", phone: `92${uniq}4`, landing_page: "https://digifine.in/multimedia-graphic-design-course-in-mumbai" });
  assert.equal(page.course?.name, "Multi-Media Program in Graphic Design");
  // a course the CRM does not have: kept as a note
  const unknown = await post({ name: "Unknown Test", phone: `92${uniq}5`, course: "Photography Basics" });
  assert.equal(unknown.course, null);
  assert.ok(unknown.notes.some((n) => n.body.includes("Course asked: Photography Basics")));
});

test("a number already in the CRM under another name: the person stays, and the name and email typed are recorded", async () => {
  const phone = `92${uniq}6`;
  await post({ name: "Kritika Test", phone, email: "kritika@example.com", course: "Data Analytics" });
  const again = await post({ name: "test", phone, email: "test@test.com", course: "MBA Level Program AI Powered Marketing Data Analytics Program" });
  assert.equal(again.contact.name, "Kritika Test");
  const said = [...again.notes.map((n) => n.body), ...again.activities.map((a) => a.summary)].join("\n");
  assert.match(said, /already in the CRM as Kritika Test; this time they gave name "test" and email test@test.com/);
  assert.equal(again.course?.name, "MBA Level Ai Powered Marketing & Analytics Program", "a different course is a new lead for the same person");
});
