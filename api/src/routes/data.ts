/**
 * Bulk import (Excel .xlsx or CSV) and export (Excel with several sheets, or CSV).
 * Import: preview first (nothing saved), then commit. Duplicates are matched on mobile number.
 * Export: everything the user may see, optionally filtered; downloads through a 10-minute link
 * so a browser or phone can save the file directly.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import ExcelJS from "exceljs";
import { z } from "zod";
import { prisma, type Prisma, type Stage, type TaskType, type SubStatus } from "../db.js";
import { ctxOf } from "../app.js";
import { authUserOf, enquiryScope, isFounder, requirePermission, type Ctx } from "../lib/access.js";
import { audit } from "../lib/audit.js";
import { badRequest, forbidden } from "../lib/errors.js";
import { normalisePhone } from "../lib/phone.js";
import { STAGE_ORDER, LOST_REASONS, logActivity, pickCounsellor, refreshEnquiry } from "../lib/enquiry-service.js";
import { autoAssignLeads } from "../config.js";
import { rangeQuery, resolveRange } from "../lib/range.js";
import { addDays, istTime } from "../lib/time.js";
import { formatIst } from "../lib/templates.js";

const MAX_ROWS = 5000;

// ----------------------------------------------------------------------------- columns
/** Template / export column order. Import accepts these headers and the aliases below (any case). */
const COLUMNS = [
  "Name", "Phone", "Email", "Alternate phone", "City", "Course", "Branch", "Mode", "Source", "Campaign",
  "Stage", "Status", "Owner", "Enquiry date", "Last contacted", "Next follow-up", "Follow-up type",
  "Notes", "Lost reason", "Final fee", "Registration amount", "Enrolled date", "Referred by phone",
  "Qualification", "Occupation", "Wants to start",
] as const;
type Col = (typeof COLUMNS)[number];

const ALIASES: Record<string, Col> = {
  "name": "Name", "full name": "Name", "student name": "Name", "lead name": "Name", "customer name": "Name",
  "phone": "Phone", "mobile": "Phone", "mobile number": "Phone", "phone number": "Phone", "contact": "Phone", "contact number": "Phone", "whatsapp": "Phone", "number": "Phone",
  "email": "Email", "email id": "Email", "email address": "Email", "e-mail": "Email",
  "alternate phone": "Alternate phone", "alt phone": "Alternate phone", "alternate number": "Alternate phone",
  "city": "City", "location": "City", "area": "City",
  "course": "Course", "course interested": "Course", "interested course": "Course", "program": "Course", "programme": "Course",
  "branch": "Branch", "centre": "Branch", "center": "Branch",
  "mode": "Mode", "source": "Source", "lead source": "Source", "campaign": "Campaign",
  "stage": "Stage", "lead stage": "Stage", "status": "Status", "lead status": "Status", "sub status": "Status",
  "owner": "Owner", "counsellor": "Owner", "counselor": "Owner", "assigned to": "Owner", "sales person": "Owner", "salesperson": "Owner", "owner email": "Owner",
  "enquiry date": "Enquiry date", "inquiry date": "Enquiry date", "date": "Enquiry date", "created": "Enquiry date", "created date": "Enquiry date", "lead date": "Enquiry date",
  "last contacted": "Last contacted", "last call": "Last contacted", "last call date": "Last contacted",
  "next follow-up": "Next follow-up", "next follow up": "Next follow-up", "follow-up date": "Next follow-up", "follow up date": "Next follow-up", "next action": "Next follow-up", "next call": "Next follow-up",
  "follow-up type": "Follow-up type", "follow up type": "Follow-up type", "next action type": "Follow-up type",
  "notes": "Notes", "note": "Notes", "remarks": "Notes", "comments": "Notes", "call notes": "Notes", "feedback": "Notes",
  "lost reason": "Lost reason", "reason": "Lost reason",
  "final fee": "Final fee", "fee": "Final fee", "fees": "Final fee", "amount": "Final fee",
  "registration amount": "Registration amount", "registration": "Registration amount",
  "enrolled date": "Enrolled date", "enrolment date": "Enrolled date", "enrollment date": "Enrolled date", "admission date": "Enrolled date",
  "referred by phone": "Referred by phone", "referred by": "Referred by phone", "referrer phone": "Referred by phone",
  "qualification": "Qualification", "education": "Qualification", "occupation": "Occupation", "profession": "Occupation",
  "wants to start": "Wants to start", "preferred start": "Wants to start",
};

const STAGE_WORDS: Record<string, Stage> = {
  "new": "NEW", "fresh": "NEW", "contacted": "CONTACTED", "connected": "CONTACTED", "follow up": "CONTACTED", "follow-up": "CONTACTED", "interested": "CONTACTED",
  "visit scheduled": "VISIT_SCHEDULED", "visit booked": "VISIT_SCHEDULED", "visited": "VISITED", "walked in": "VISITED", "walk in done": "VISITED",
  "demo scheduled": "DEMO_SCHEDULED", "demo booked": "DEMO_SCHEDULED", "demo completed": "DEMO_COMPLETED", "demo done": "DEMO_COMPLETED", "demo attended": "DEMO_COMPLETED",
  "enrolled": "ENROLLED", "converted": "ENROLLED", "admission": "ENROLLED", "admitted": "ENROLLED", "won": "ENROLLED",
  "lost": "LOST", "not interested": "LOST", "closed lost": "LOST", "dead": "LOST",
};
const STATUS_WORDS: Record<string, SubStatus> = {
  "needs follow-up": "NEEDS_FOLLOW_UP", "needs follow up": "NEEDS_FOLLOW_UP", "follow up": "NEEDS_FOLLOW_UP", "callback": "NEEDS_FOLLOW_UP", "call back": "NEEDS_FOLLOW_UP",
  "not reachable": "NOT_REACHABLE", "no answer": "NOT_REACHABLE", "not answering": "NOT_REACHABLE", "switched off": "NOT_REACHABLE", "rnr": "NOT_REACHABLE",
  "wrong number": "WRONG_NUMBER", "invalid number": "WRONG_NUMBER", "on hold": "ON_HOLD", "hold": "ON_HOLD",
};
const FOLLOWUP_WORDS: Record<string, TaskType | "VISIT" | "DEMO"> = {
  "call": "CALLBACK", "call back": "CALLBACK", "callback": "CALLBACK", "follow up": "CALLBACK", "follow-up": "CALLBACK",
  "fee discussion": "FEE_DISCUSSION", "fees": "FEE_DISCUSSION", "send details": "SEND_DETAILS", "details": "SEND_DETAILS",
  "visit": "VISIT", "campus visit": "VISIT", "counselling": "VISIT", "demo": "DEMO", "demo class": "DEMO", "other": "OTHER",
};
function sourceOf(v: string): string {
  const s = v.toLowerCase();
  if (!s) return "csv";
  if (/walk/.test(s)) return "walk_in";
  if (/refer/.test(s)) return "referral";
  if (/whats/.test(s)) return "whatsapp";
  if (/chatgpt|openai/.test(s)) return "chatgpt_ads";
  if (/meta|facebook|instagram|fb|insta/.test(s)) return /form|lead ad/.test(s) ? "meta_lead_ad" : "meta_ads";
  if (/google|adwords|gads|youtube/.test(s)) return /form/.test(s) ? "google_lead_form" : "google_ads";
  if (/web|site|seo|organic/.test(s)) return "website";
  if (/call|phone|ivr/.test(s)) return "phone";
  return "csv";
}
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[_]/g, " ");

// ----------------------------------------------------------------------------- parsing
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const t = text.replace(/^﻿/, "");
  const delim = (t.split("\n")[0].match(/;/g)?.length ?? 0) > (t.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

function cellText(v: ExcelJS.CellValue): string | Date {
  if (v == null) return "";
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("text" in v && typeof (v as any).text === "string") return (v as any).text;
    if ("result" in v) return cellText((v as any).result);
    if ("richText" in v) return (v as any).richText.map((r: any) => r.text).join("");
    if ("hyperlink" in v) return String((v as any).text ?? (v as any).hyperlink);
  }
  return String(v);
}

async function readRows(fileName: string, buf: Buffer): Promise<(string | Date)[][]> {
  if (/\.xlsx$/i.test(fileName)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as any);
    const ws = wb.worksheets.find((w) => /lead/i.test(w.name)) ?? wb.worksheets[0];
    if (!ws) throw badRequest("EMPTY_FILE", "The Excel file has no sheets");
    const out: (string | Date)[][] = [];
    ws.eachRow({ includeEmpty: false }, (r) => {
      const vals = (r.values as ExcelJS.CellValue[]).slice(1).map(cellText);
      if (vals.some((v) => (v instanceof Date ? true : v.trim()))) out.push(vals);
    });
    return out;
  }
  if (/\.(csv|txt)$/i.test(fileName)) return parseCsv(buf.toString("utf8"));
  throw badRequest("FILE_TYPE", "Upload an Excel (.xlsx) or CSV file. Older .xls files: open in Excel and save as .xlsx first.");
}

/** Dates as written in India: 15/01/2027, 15-01-2027 4:30 pm, 2027-01-15, or a real Excel date. Interpreted as IST. */
function parseDate(v: string | Date): Date | null {
  if (v instanceof Date) {
    // Excel stores wall-clock time; treat it as IST
    return istTime(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate(), v.getUTCHours(), v.getUTCMinutes());
  }
  const s = v.trim();
  if (!s) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?)?/i.exec(s);
  let y: number, mo: number, d: number, h = 10, mi = 0, ap: string | undefined;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; if (m[4]) { h = +m[4]; mi = +m[5]; ap = m[6]; } }
  else {
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ ,T]+(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?)?$/i.exec(s);
    if (!m) {
      const t = Date.parse(s);
      return Number.isNaN(t) ? null : new Date(t);
    }
    d = +m[1]; mo = +m[2]; y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    if (m[4]) { h = +m[4]; mi = +m[5]; ap = m[6]; }
  }
  if (ap) { if (/pm/i.test(ap) && h < 12) h += 12; if (/am/i.test(ap) && h === 12) h = 0; }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return istTime(y, mo - 1, d, h, mi);
}
const money = (s: string | Date) => { const n = Number(String(s).replace(/[^\d.]/g, "")); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null; };
const str = (v: string | Date | undefined) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v ?? "").trim());

interface ParsedRow {
  row: number; errors: string[]; warnings: string[];
  name: string; phone: string | null; email: string | null; altPhone: string | null; city: string | null;
  courseId: string | null; courseName: string; branchId: string | null; mode: "OFFLINE" | "ONLINE" | "HYBRID";
  source: string; campaign: string | null; stage: Stage; subStatus: SubStatus | null; ownerId: string | null; ownerLabel: string;
  enquiryDate: Date | null; lastContacted: Date | null; nextAt: Date | null; nextType: TaskType | "VISIT" | "DEMO" | null;
  notes: string | null; lostReason: string | null; finalFee: number | null; registration: number | null; enrolledDate: Date | null;
  referredBy: string | null; qualification: string | null; occupation: string | null; preferredStart: string | null;
  duplicateOf: string | null;
}

async function parseImport(ctx: Ctx, fileName: string, buf: Buffer) {
  const raw = await readRows(fileName, buf);
  if (raw.length < 2) throw badRequest("EMPTY_FILE", "The file needs a header row and at least one lead");
  if (raw.length - 1 > MAX_ROWS) throw badRequest("TOO_MANY_ROWS", `Up to ${MAX_ROWS} leads per file. Split the file and upload in parts.`);
  const header = raw[0].map((h) => ALIASES[key(String(h))] ?? (COLUMNS as readonly string[]).find((c) => key(c) === key(String(h))) ?? null);
  if (!header.includes("Name") || !header.includes("Phone")) {
    throw badRequest("MISSING_COLUMNS", `The first row must have column names, including Name and Phone. Found: ${raw[0].map(String).filter(Boolean).join(", ") || "nothing"}`);
  }
  const unknownHeaders = raw[0].map(String).filter((h, i) => h.trim() && !header[i]);

  const [courses, branches, members] = await Promise.all([
    prisma.course.findMany({ where: { organizationId: ctx.orgId } }),
    prisma.branch.findMany({ where: { organizationId: ctx.orgId } }),
    prisma.user.findMany({ where: { deletedAt: null, organizations: { some: { organizationId: ctx.orgId } } }, select: { id: true, name: true, email: true, active: true } }),
  ]);
  const courseBy = new Map(courses.map((c) => [key(c.name), c]));
  const branchBy = new Map(branches.map((b) => [key(b.name), b]));
  const memberBy = new Map<string, (typeof members)[number]>();
  for (const m of members) { memberBy.set(key(m.email), m); memberBy.set(key(m.name), m); }
  const existing = new Map((await prisma.contact.findMany({ where: { organizationId: ctx.orgId, deletedAt: null }, select: { id: true, phone: true } })).map((c) => [c.phone, c.id]));
  const seenInFile = new Set<string>();

  const rows: ParsedRow[] = [];
  for (let i = 1; i < raw.length; i++) {
    const cells = raw[i];
    const get = (c: Col) => { const idx = header.indexOf(c); return idx >= 0 ? cells[idx] ?? "" : ""; };
    const errors: string[] = [], warnings: string[] = [];
    const name = str(get("Name"));
    if (!name) errors.push("Name is empty");
    const phoneRaw = str(get("Phone")).replace(/\.0$/, "");
    const phone = phoneRaw ? normalisePhone(phoneRaw) : null;
    if (!phone) errors.push(phoneRaw ? `Phone "${phoneRaw}" is not a valid mobile number` : "Phone is empty");

    const courseName = str(get("Course"));
    const course = courseName ? courseBy.get(key(courseName)) : undefined;
    if (courseName && !course) warnings.push(`Course "${courseName}" not in the course list: saved in notes`);
    const branchName = str(get("Branch"));
    const branch = branchName ? branchBy.get(key(branchName)) : undefined;
    if (branchName && !branch) warnings.push(`Branch "${branchName}" not found`);

    const stageText = key(str(get("Stage")));
    let stage: Stage = "NEW";
    if (stageText) {
      const st = STAGE_WORDS[stageText] ?? (STAGE_ORDER as string[]).concat("LOST").find((s) => key(s.replace(/_/g, " ")) === stageText) as Stage | undefined;
      if (st) stage = st; else warnings.push(`Stage "${str(get("Stage"))}" not recognised: imported as New`);
    }
    const statusText = key(str(get("Status")));
    let subStatus: SubStatus | null = null;
    if (statusText) {
      if (STATUS_WORDS[statusText]) subStatus = STATUS_WORDS[statusText];
      else if (STAGE_WORDS[statusText] && !stageText) stage = STAGE_WORDS[statusText]; // many sheets keep the stage in "Status"
    }
    const ownerText = str(get("Owner"));
    const owner = ownerText ? memberBy.get(key(ownerText)) : undefined;
    if (ownerText && !owner) warnings.push(`Owner "${ownerText}" is not a CRM user: assigned as chosen below`);
    if (owner && !owner.active) warnings.push(`Owner "${ownerText}" is deactivated: assigned as chosen below`);

    const dateOf = (c: Col) => {
      const v = get(c);
      if (v instanceof Date || str(v)) {
        const d = parseDate(v);
        if (!d) warnings.push(`${c} "${str(v)}" is not a date (use DD/MM/YYYY): ignored`);
        return d;
      }
      return null;
    };
    const enquiryDate = dateOf("Enquiry date"), lastContacted = dateOf("Last contacted"), nextAt = dateOf("Next follow-up"), enrolledDate = dateOf("Enrolled date");
    const ft = key(str(get("Follow-up type")));
    const nextType = ft ? FOLLOWUP_WORDS[ft] ?? "CALLBACK" : nextAt ? "CALLBACK" : null;

    let lostReason: string | null = str(get("Lost reason")) || null;
    if (stage === "LOST") {
      const match = LOST_REASONS.find((r) => key(r) === key(lostReason ?? ""));
      if (!match && lostReason) warnings.push(`Lost reason "${lostReason}" saved as Other`);
      lostReason = match ?? "Other";
    }
    const modeText = key(str(get("Mode")));
    const mode = /online/.test(modeText) ? "ONLINE" : /hybrid/.test(modeText) ? "HYBRID" : "OFFLINE";
    const finalFee = money(get("Final fee"));
    if (stage === "ENROLLED" && !finalFee) warnings.push("Enrolled without a fee: no enrolment record created, stage still Enrolled");

    let duplicateOf: string | null = null;
    if (phone) {
      const dupKey = `${phone}|${course?.id ?? ""}`;
      if (seenInFile.has(dupKey)) { errors.push("Same phone and course appear earlier in this file"); }
      seenInFile.add(dupKey);
      duplicateOf = existing.get(phone) ?? null;
    }
    const email = str(get("Email"));
    rows.push({
      row: i + 1, errors, warnings, name, phone, email: /\S+@\S+\.\S+/.test(email) ? email : null,
      altPhone: str(get("Alternate phone")) ? normalisePhone(str(get("Alternate phone"))) : null, city: str(get("City")) || null,
      courseId: course?.id ?? null, courseName, branchId: branch?.id ?? null, mode, source: sourceOf(str(get("Source"))),
      campaign: str(get("Campaign")) || null, stage, subStatus, ownerId: owner?.active ? owner.id : null, ownerLabel: ownerText,
      enquiryDate, lastContacted, nextAt, nextType, notes: str(get("Notes")) || null, lostReason, finalFee,
      registration: money(get("Registration amount")), enrolledDate, referredBy: str(get("Referred by phone")) || null,
      qualification: str(get("Qualification")) || null, occupation: str(get("Occupation")) || null, preferredStart: str(get("Wants to start")) || null,
      duplicateOf,
    });
  }
  return { rows, unknownHeaders };
}

// ----------------------------------------------------------------------------- import commit
const STAMP: Partial<Record<Stage, keyof Prisma.EnquiryUncheckedCreateInput>> = {
  CONTACTED: "contactedAt", VISIT_SCHEDULED: "visitScheduledAt", VISITED: "visitedAt",
  DEMO_SCHEDULED: "demoScheduledAt", DEMO_COMPLETED: "demoCompletedAt", ENROLLED: "enrolledAt",
};

async function commitRow(ctx: Ctx, r: ParsedRow, opts: { duplicates: "skip" | "update"; defaultOwner: string }, batch: string) {
  const now = new Date();
  const ownerId = r.ownerId ?? (opts.defaultOwner === "none" ? null
    : opts.defaultOwner === "auto" ? (autoAssignLeads() ? await pickCounsellor(ctx.orgId, r.courseId) : null)
    : opts.defaultOwner === "me" ? ctx.user.id : opts.defaultOwner);
  const notesText = [r.notes, r.courseId ? null : r.courseName ? `Course asked: ${r.courseName}` : null].filter(Boolean).join("\n");

  if (r.duplicateOf) {
    if (opts.duplicates === "skip") return "skipped";
    await prisma.contact.update({
      where: { id: r.duplicateOf },
      data: {
        name: r.name, ...(r.email ? { email: r.email } : {}), ...(r.city ? { city: r.city } : {}),
        ...(r.qualification ? { qualification: r.qualification } : {}), ...(r.occupation ? { occupation: r.occupation } : {}),
      },
    });
    const enq = await prisma.enquiry.findFirst({ where: { contactId: r.duplicateOf, deletedAt: null }, orderBy: { createdAt: "desc" } });
    if (enq) {
      if (notesText) await prisma.note.create({ data: { enquiryId: enq.id, authorId: ctx.user.id, body: `Imported update: ${notesText}` } });
      if (r.nextAt && r.nextType && !["VISIT", "DEMO"].includes(r.nextType) && enq.ownerId && !["ENROLLED", "LOST"].includes(enq.stage)) {
        await prisma.task.create({ data: { enquiryId: enq.id, assigneeId: enq.ownerId, type: r.nextType as TaskType, dueAt: r.nextAt, title: "Imported follow-up", createdBy: ctx.user.id } });
      }
      await logActivity(enq.id, ctx.user.id, "import", `Updated by import ${batch}`);
      await refreshEnquiry(enq.id);
    }
    return "updated";
  }

  const created = r.enquiryDate ?? now;
  let referredByContactId: string | undefined;
  if (r.referredBy) {
    const rp = normalisePhone(r.referredBy);
    if (rp) referredByContactId = (await prisma.contact.findUnique({ where: { organizationId_phone: { organizationId: ctx.orgId, phone: rp } } }))?.id;
  }
  // The same person can appear again in this file for another course: reuse the contact created a moment ago.
  const contact = (await prisma.contact.findUnique({ where: { organizationId_phone: { organizationId: ctx.orgId, phone: r.phone! } } }))
    ?? await prisma.contact.create({
      data: {
        organizationId: ctx.orgId, name: r.name, phone: r.phone!, email: r.email, altPhone: r.altPhone, city: r.city,
        qualification: r.qualification, occupation: r.occupation, consentSource: "import", referredByContactId, createdAt: created,
      },
    });
  // stamp every stage up to the one imported, so the funnel counts it
  const stamps: Record<string, Date> = {};
  const touched = r.lastContacted ?? created;
  if (r.stage !== "LOST" && r.stage !== "NEW") {
    for (const s of STAGE_ORDER.slice(1, STAGE_ORDER.indexOf(r.stage) + 1)) {
      const k = STAMP[s];
      if (k) stamps[k as string] = s === "ENROLLED" ? r.enrolledDate ?? touched : touched;
    }
  }
  const enq = await prisma.enquiry.create({
    data: {
      organizationId: ctx.orgId, contactId: contact.id, courseId: r.courseId, branchId: r.branchId, mode: r.mode,
      preferredStart: r.preferredStart, stage: r.stage, subStatus: r.subStatus, ownerId, ownerLockedUntil: addDays(now, 30),
      source: r.source, campaign: r.campaign, createdAt: created, lastContactedAt: r.lastContacted, firstCalledAt: r.lastContacted,
      lostReason: r.stage === "LOST" ? r.lostReason : null, lostAt: r.stage === "LOST" ? touched : null, ...stamps,
    },
  });
  if (notesText) await prisma.note.create({ data: { enquiryId: enq.id, authorId: ctx.user.id, body: `Imported: ${notesText}`, createdAt: touched } });
  if (r.nextAt && ownerId && !["ENROLLED", "LOST"].includes(r.stage)) {
    if (r.nextType === "VISIT" || r.nextType === "DEMO") {
      await prisma.session.create({
        data: { enquiryId: enq.id, type: r.nextType === "DEMO" ? "DEMO_CLASS" : "CAMPUS_VISIT", mode: r.mode, scheduledAt: r.nextAt, branchId: r.branchId, counsellorId: ownerId },
      });
      // a visit/demo in the future also needs a reminder step for the counsellor
      await prisma.task.create({ data: { enquiryId: enq.id, assigneeId: ownerId, type: r.nextType === "DEMO" ? "DEMO_REMINDER" : "VISIT_REMINDER", dueAt: new Date(r.nextAt.getTime() - 2 * 3600_000), title: `${r.nextType === "DEMO" ? "Demo" : "Visit"} reminder (imported)`, templateKey: r.nextType === "DEMO" ? "demo_reminder_today" : "visit_reminder_today", createdBy: ctx.user.id } });
    } else {
      await prisma.task.create({ data: { enquiryId: enq.id, assigneeId: ownerId, type: (r.nextType ?? "CALLBACK") as TaskType, dueAt: r.nextAt, title: "Imported follow-up", createdBy: ctx.user.id } });
    }
  }
  if (r.stage === "ENROLLED" && r.finalFee && r.courseId) {
    await prisma.conversion.create({
      data: {
        enquiryId: enq.id, courseId: r.courseId, feeAgreed: r.finalFee, finalFee: r.finalFee, paymentMode: "FULL",
        registrationAmount: r.registration ?? 0, registeredAt: r.enrolledDate ?? touched, closedById: ownerId ?? ctx.user.id,
        approvedById: ctx.user.id, approvedAt: r.enrolledDate ?? touched,
      },
    });
  }
  await logActivity(enq.id, ctx.user.id, "import", `Imported (${batch})`);
  await refreshEnquiry(enq.id);
  return "created";
}

// ----------------------------------------------------------------------------- export
async function buildExport(ctx: Ctx, q: z.infer<typeof exportQuery>) {
  const where: Prisma.EnquiryWhereInput = { ...(await enquiryScope(ctx)) };
  if (q.from || q.to || q.days) { const { start, end } = resolveRange(q); where.createdAt = { gte: start, lte: end }; }
  if (q.stage) where.stage = q.stage as Stage;
  if (q.ownerId) where.ownerId = q.ownerId;
  const enquiries = await prisma.enquiry.findMany({
    where, orderBy: { createdAt: "desc" }, take: 50_000,
    include: {
      contact: { include: { referredBy: { select: { phone: true } } } }, course: true, branch: true, owner: { select: { name: true, email: true } },
      conversion: { include: { installments: true } },
    },
  });
  const ids = enquiries.map((e) => e.id);
  const [notes, tasks, sessions, users] = await Promise.all([
    prisma.note.findMany({ where: { enquiryId: { in: ids } }, orderBy: { createdAt: "asc" } }),
    prisma.task.findMany({ where: { enquiryId: { in: ids } }, orderBy: { dueAt: "asc" }, include: { assignee: { select: { name: true } } } }),
    prisma.session.findMany({ where: { enquiryId: { in: ids } }, orderBy: { scheduledAt: "asc" }, include: { branch: { select: { name: true } } } }),
    prisma.user.findMany({ select: { id: true, name: true } }),
  ]);
  return { enquiries, notes, tasks, sessions, userName: new Map(users.map((u) => [u.id, u.name])) };
}

const LABEL: Record<string, string> = {
  NEW: "New", CONTACTED: "Contacted", VISIT_SCHEDULED: "Visit scheduled", VISITED: "Visited", DEMO_SCHEDULED: "Demo scheduled",
  DEMO_COMPLETED: "Demo completed", ENROLLED: "Enrolled", LOST: "Lost", NEEDS_FOLLOW_UP: "Needs follow-up", NOT_REACHABLE: "Not reachable",
  WRONG_NUMBER: "Wrong number", ON_HOLD: "On hold",
};
const d = (x: Date | null | undefined) => (x ? formatIst(x) : "");
const rs = (p: number | null | undefined) => (p == null ? "" : Math.round(p / 100));

function leadRow(e: Awaited<ReturnType<typeof buildExport>>["enquiries"][number], nextNote: string) {
  return {
    "Name": e.contact.name, "Phone": e.contact.phone, "Email": e.contact.email ?? "", "Alternate phone": e.contact.altPhone ?? "", "City": e.contact.city ?? "",
    "Course": e.course?.name ?? "", "Branch": e.branch?.name ?? "", "Mode": e.mode, "Source": e.source, "Campaign": e.campaign ?? "",
    "Stage": LABEL[e.stage], "Status": e.subStatus ? LABEL[e.subStatus] : "", "Owner": e.owner?.email ?? "",
    "Enquiry date": d(e.createdAt), "Last contacted": d(e.lastContactedAt), "Next follow-up": d(e.nextActionAt), "Follow-up type": e.nextActionType ?? "",
    "Notes": nextNote, "Lost reason": e.lostReason ?? "", "Final fee": rs(e.conversion?.finalFee), "Registration amount": rs(e.conversion?.registrationAmount),
    "Enrolled date": d(e.enrolledAt), "Referred by phone": e.contact.referredBy?.phone ?? "", "Qualification": e.contact.qualification ?? "",
    "Occupation": e.contact.occupation ?? "", "Wants to start": e.preferredStart ?? "",
    // export-only columns
    "Owner name": e.owner?.name ?? "", "Score": e.score, "Temperature": e.temperature, "Contacted on": d(e.contactedAt),
    "Visit scheduled on": d(e.visitScheduledAt), "Visited on": d(e.visitedAt), "Demo scheduled on": d(e.demoScheduledAt),
    "Demo completed on": d(e.demoCompletedAt), "Lost on": d(e.lostAt), "Payment mode": e.conversion?.paymentMode ?? "",
    "EMIs": e.conversion?.emiCount ?? "", "UTM source": e.utmSource ?? "", "UTM medium": e.utmMedium ?? "", "UTM campaign": e.utmCampaign ?? "",
    "gclid": e.gclid ?? "", "fbclid": e.fbclid ?? "", "Lead ID": e.id,
  };
}

const exportQuery = rangeQuery.extend({
  format: z.enum(["xlsx", "csv"]).default("xlsx"), stage: z.string().max(30).optional(), ownerId: z.string().uuid().optional(),
});

async function sendExport(reply: FastifyReply, ctx: Ctx, q: z.infer<typeof exportQuery>, req: FastifyRequest) {
  const x = await buildExport(ctx, q);
  const notesBy = new Map<string, string[]>();
  for (const n of x.notes) notesBy.set(n.enquiryId, [...(notesBy.get(n.enquiryId) ?? []), `${formatIst(n.createdAt)}: ${n.body}`]);
  const leads = x.enquiries.map((e) => leadRow(e, (notesBy.get(e.id) ?? []).join("\n")));
  const stamp = new Date().toISOString().slice(0, 10);
  await audit(req, {
    action: "export", entity: "file", entityId: q.format, summary: `Exported ${leads.length} leads as ${q.format.toUpperCase()}`,
    detail: { ...q, leads: leads.length } as any,
  });

  if (q.format === "csv") {
    const cols = Object.keys(leads[0] ?? leadRow({ contact: {}, conversion: null } as any, ""));
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [cols.join(","), ...leads.map((l) => cols.map((c) => esc((l as any)[c])).join(","))].join("\r\n");
    reply.header("content-type", "text/csv; charset=utf-8").header("content-disposition", `attachment; filename="digifine-leads-${stamp}.csv"`);
    return "﻿" + csv;
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Digifine CRM";
  const sheet = (name: string, rows: Record<string, unknown>[], fallbackCols: string[]) => {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    const cols = rows.length ? Object.keys(rows[0]) : fallbackCols;
    ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) }));
    rows.forEach((r) => ws.addRow(r));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF393959" } };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  };
  const nameOf = new Map(x.enquiries.map((e) => [e.id, { name: e.contact.name, phone: e.contact.phone }]));
  sheet("Leads", leads, [...COLUMNS]);
  sheet("Notes", x.notes.map((n) => ({ "Lead": nameOf.get(n.enquiryId)?.name, "Phone": nameOf.get(n.enquiryId)?.phone, "Date": d(n.createdAt), "By": x.userName.get(n.authorId) ?? "", "Call #": n.callNumber ?? "", "Note": n.body, "Lead ID": n.enquiryId })), ["Lead", "Phone", "Date", "By", "Call #", "Note", "Lead ID"]);
  sheet("Follow-ups", x.tasks.map((t) => ({ "Lead": nameOf.get(t.enquiryId)?.name, "Phone": nameOf.get(t.enquiryId)?.phone, "Step": t.title, "Type": t.type, "Due": d(t.dueAt), "Status": t.status, "Outcome": t.outcome ?? "", "Assigned to": t.assignee.name, "Done on": d(t.completedAt), "Lead ID": t.enquiryId })), ["Lead", "Phone", "Step", "Type", "Due", "Status", "Outcome", "Assigned to", "Done on", "Lead ID"]);
  sheet("Visits and demos", x.sessions.map((s) => ({ "Lead": nameOf.get(s.enquiryId)?.name, "Phone": nameOf.get(s.enquiryId)?.phone, "Type": s.type, "Mode": s.mode, "When": d(s.scheduledAt), "Branch": s.branch?.name ?? "", "Status": s.status, "Feedback": s.feedback ?? "", "Lead ID": s.enquiryId })), ["Lead", "Phone", "Type", "Mode", "When", "Branch", "Status", "Feedback", "Lead ID"]);
  sheet("Enrolments", x.enquiries.filter((e) => e.conversion).map((e) => {
    const c = e.conversion!;
    return {
      "Student": e.contact.name, "Phone": e.contact.phone, "Course": c.courseLabel ?? e.course?.name ?? "", "Fee agreed": rs(c.feeAgreed), "Discount": rs(c.discount),
      "Final fee": rs(c.finalFee), "Registration": rs(c.registrationAmount), "Payment mode": c.paymentMode, "EMIs": c.emiCount ?? "",
      "Batch start": c.batchStartDate ? c.batchStartDate.toISOString().slice(0, 10) : "", "Main sale": x.userName.get(c.closedById) ?? "",
      "Follow-up sale": c.followupById ? x.userName.get(c.followupById) ?? "" : "", "Approved": d(c.approvedAt),
      "EMIs due (₹)": c.installments.filter((i) => i.status === "due" || i.status === "part_paid").reduce((a, i) => a + i.amount - i.paidAmount, 0) / 100,
      "Status": ({ ACTIVE: "Active", CANCELLED: "Cancelled & refunded", ABSCONDED: "Absconded" } as Record<string, string>)[c.status] ?? c.status,
      "Status reason": c.statusReason ?? "", "Refund (₹)": (c.refundAmount ?? 0) / 100, "Lead ID": e.id,
    };
  }), ["Student", "Phone", "Course", "Final fee"]);
  const buf = await wb.xlsx.writeBuffer();
  reply.header("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    .header("content-disposition", `attachment; filename="digifine-leads-${stamp}.xlsx"`);
  return reply.send(Buffer.from(buf as ArrayBuffer));
}

async function sendTemplate(reply: FastifyReply, format: "xlsx" | "csv") {
  const example = [
    ["Priya Shah", "9876543210", "priya@example.com", "", "Vashi", "Data Analytics", "Vashi", "Offline", "Google Ads", "Jan intake", "Contacted", "Needs follow-up", "exec1.mumbai@digifine.test", "02/12/2026", "05/12/2026", "10/12/2026 11:00 am", "Call back", "Asked about EMI", "", "", "", "", "", "B.Com", "Student", "January"],
    ["Rahul Verma", "+91 98200 11223", "", "", "Mumbai", "Digital Marketing", "Mumbai", "Online", "Walk-in", "", "Enrolled", "", "Asha (Counsellor)", "20/11/2026", "28/11/2026", "", "", "Paid registration", "", "45000", "10000", "28/11/2026", "", "", "Working professional", ""],
  ];
  if (format === "csv") {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    reply.header("content-type", "text/csv; charset=utf-8").header("content-disposition", 'attachment; filename="digifine-import-template.csv"');
    return "﻿" + [COLUMNS.join(","), ...example.map((r) => r.map(esc).join(","))].join("\r\n");
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLUMNS.map((c) => ({ header: c, key: c, width: Math.max(14, c.length + 4) }));
  example.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF393959" } };
  const help = wb.addWorksheet("How to fill");
  help.columns = [{ header: "Column", key: "c", width: 22 }, { header: "What to enter", key: "h", width: 100 }];
  [
    ["Name, Phone", "Required. Phone: 10-digit Indian mobile, +91 is optional. One row per enquiry; the same phone with a different course becomes a second enquiry for the same person."],
    ["Course, Branch", "Must match the names in the CRM (e.g. Data Analytics; Mumbai, Vashi, Hyderabad). Unknown courses are kept in the notes."],
    ["Mode", "Offline, Online or Hybrid. Empty = Offline."],
    ["Source", "Website, Walk-in, Referral, WhatsApp, Phone, Google Ads, Meta Ads, ChatGPT Ads... (matched by words)."],
    ["Stage", "New, Contacted, Visit scheduled, Visited, Demo scheduled, Demo completed, Enrolled, Lost."],
    ["Status", "Needs follow-up, Not reachable, Wrong number, On hold."],
    ["Owner", "The counsellor's email or exact name in the CRM. Empty or unknown: you choose on the upload screen (you, auto-assign, or a person)."],
    ["Dates", "DD/MM/YYYY, optionally with time: 10/12/2026 11:00 am. Excel date cells also work. Times are India time."],
    ["Next follow-up", "Creates the next step for the owner. Follow-up type: Call back, Fee discussion, Send details, Visit, Demo (Visit/Demo books it)."],
    ["Notes", "Any history: becomes a note on the lead."],
    ["Lost reason", "Fees, Location, Competitor, Timing, Not interested, Other (needed when Stage = Lost)."],
    ["Final fee, Registration amount, Enrolled date", "For Enrolled leads: creates the enrolment record in rupees."],
    ["Duplicates", "Matched on phone. On upload choose: skip them, or update the existing lead (adds notes and the next follow-up)."],
  ].forEach(([c, h]) => help.addRow({ c, h }));
  help.getRow(1).font = { bold: true };
  const buf = await wb.xlsx.writeBuffer();
  reply.header("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    .header("content-disposition", 'attachment; filename="digifine-import-template.xlsx"');
  return reply.send(Buffer.from(buf as ArrayBuffer));
}

// ----------------------------------------------------------------------------- routes
/** Export is for the founder only; nobody else can be given it. */
function requireExport(ctx: Ctx) {
  if (!isFounder(ctx.user)) throw forbidden("Only the founder can export data");
}

export async function dataRoutes(app: FastifyInstance) {
  const importBody = z.object({
    fileName: z.string().min(1).max(200), contentBase64: z.string().min(4),
    mode: z.enum(["preview", "commit"]).default("preview"),
    duplicates: z.enum(["skip", "update"]).default("skip"),
    defaultOwner: z.string().default("none"), // "none" (unassigned) | "me" | "auto" | user id
  });

  app.post("/data/import", { bodyLimit: 25 * 1024 * 1024 }, async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canImport");
    const b = importBody.parse(req.body);
    if (!["me", "auto", "none"].includes(b.defaultOwner)) {
      const m = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId: b.defaultOwner, organizationId: ctx.orgId } } });
      if (!m) throw badRequest("OWNER", "The chosen owner is not in this organization");
    }
    const { rows, unknownHeaders } = await parseImport(ctx, b.fileName, Buffer.from(b.contentBase64, "base64"));
    const valid = rows.filter((r) => !r.errors.length);
    const summary = {
      total: rows.length, valid: valid.length, invalid: rows.length - valid.length,
      newLeads: valid.filter((r) => !r.duplicateOf).length, duplicates: valid.filter((r) => r.duplicateOf).length,
      withFollowUp: valid.filter((r) => r.nextAt).length, enrolled: valid.filter((r) => r.stage === "ENROLLED").length,
      unknownHeaders,
      problems: rows.filter((r) => r.errors.length || r.warnings.length).slice(0, 300)
        .map((r) => ({ row: r.row, name: r.name, errors: r.errors, warnings: r.warnings })),
      sample: valid.slice(0, 5).map((r) => ({ row: r.row, name: r.name, phone: r.phone, course: r.courseName, stage: LABEL[r.stage], owner: r.ownerLabel, duplicate: !!r.duplicateOf })),
    };
    if (b.mode === "preview") return { ...summary, committed: false };

    const batch = `${b.fileName} · ${formatIst(new Date())}`;
    const result = { created: 0, updated: 0, skipped: 0, failed: [] as { row: number; error: string }[] };
    for (const r of valid) {
      try {
        const o = await commitRow(ctx, r, { duplicates: b.duplicates, defaultOwner: b.defaultOwner }, batch);
        result[o as "created" | "updated" | "skipped"]++;
      } catch (e: any) {
        result.failed.push({ row: r.row, error: e?.message?.split("\n").pop() ?? "Could not save" });
      }
    }
    await audit(req, {
      action: "import", entity: "file", entityId: b.fileName.slice(0, 190),
      summary: `Imported ${b.fileName}: ${result.created} new, ${result.updated} updated, ${result.skipped} skipped, ${result.failed.length} failed`,
      detail: { fileName: b.fileName, duplicates: b.duplicates, defaultOwner: b.defaultOwner, created: result.created, updated: result.updated, skipped: result.skipped, failed: result.failed.length },
    });
    return { ...summary, committed: true, ...result };
  });

  /** 10-minute download link for an export or the import template. */
  app.post("/data/link", async (req) => {
    const ctx = await ctxOf(req);
    const b = z.object({ kind: z.enum(["export", "template"]), params: z.record(z.string(), z.string()).default({}) }).parse(req.body ?? {});
    if (b.kind === "export") { requireExport(ctx); exportQuery.parse(b.params); } else requirePermission(ctx.user, "canImport");
    const token = app.jwt.sign({ sub: ctx.user.id, org: ctx.orgId, purpose: `data_${b.kind}`, q: b.params } as any, { expiresIn: "10m" });
    const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol;
    return { url: `${proto}://${req.headers.host}/data/download?t=${encodeURIComponent(token)}` };
  });

  app.get("/data/download", async (req, reply) => {
    const { t } = z.object({ t: z.string().min(10) }).parse(req.query);
    let p: any;
    try { p = app.jwt.verify(t); } catch { throw forbidden("This download link has expired. Start the download again in the CRM."); }
    if (p.purpose === "data_template") return sendTemplate(reply, p.q?.format === "csv" ? "csv" : "xlsx");
    if (p.purpose !== "data_export") throw forbidden("Invalid download link");
    const u = await prisma.user.findFirst({ where: { id: p.sub, active: true, deletedAt: null } });
    if (!u) throw forbidden("Account is inactive");
    const ctx: Ctx = { user: authUserOf(u), orgId: p.org };
    requireExport(ctx);
    const q = exportQuery.parse(p.q ?? {});
    req.audit = { userId: u.id, orgId: p.org };
    return sendExport(reply, ctx, q, req);
  });
}
