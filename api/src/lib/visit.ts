import { z } from "zod";
import { prisma } from "../db.js";
import { badRequest } from "./errors.js";
import { normalisePhone } from "./phone.js";
import { createTask, intakeEnquiry, logActivity, moveStage, refreshEnquiry } from "./enquiry-service.js";
import { nextWorkingDayAt } from "./time.js";
import { notify } from "./activity.js";
import { checkExtra, extraInput } from "./form-fields.js";

export const QUALIFICATIONS = ["10th", "12th", "Diploma", "Bachelor's (pursuing)", "Bachelor's", "Master's", "Other"] as const;

const name = z.string().trim().min(1, "Required").max(60);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date");

/** Fields shared by the visitor form and the registration form. */
export const personFields = {
  firstName: name, lastName: name,
  email: z.string().trim().toLowerCase().email("Enter a valid email").optional().nullable().or(z.literal("")).transform((v) => v || null),
  phone: z.string().trim().min(8, "Enter a valid mobile number").max(20),
  altPhone: opt(20), place: opt(120), qualification: z.enum(QUALIFICATIONS).optional().nullable(), college: opt(160),
  dateOfBirth: ymd.optional().nullable().or(z.literal("")).transform((v) => v || null),
};

export const visitorFormBody = z.object({
  ...personFields,
  courseIds: z.array(z.string().uuid()).max(8).default([]),
  salesRepId: z.string().uuid().optional().nullable(), counsellorId: z.string().uuid().optional().nullable(),
  visitDate: ymd.optional(), channel: z.enum(["CENTRE", "GOOGLE_MEET"]).default("CENTRE"),
  branchId: z.string().uuid().optional().nullable(),
  extra: extraInput,
});
export type VisitorFormInput = z.infer<typeof visitorFormBody>;

export const dateOnly = (s: string) => new Date(`${s}T00:00:00Z`);
export const todayIst = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Rejects an alternate phone that is not a phone number, and a date of birth in the future or making the person younger than 10 or older than 80. */
export function checkDob(dob: string | null, altPhone?: string | null) {
  if (altPhone && !normalisePhone(altPhone)) throw badRequest("ALT_PHONE", "Check the alternate phone number");
  if (!dob) return;
  const years = (Date.now() - dateOnly(dob).getTime()) / (365.25 * 86_400_000);
  if (Number.isNaN(years) || years < 10 || years > 80) throw badRequest("DOB", "Check the date of birth");
}

/** Updates what we know about the person from a form they filled. Empty fields keep what was there. */
export async function updateContactDetails(contactId: string, f: { firstName: string; lastName: string; email: string | null; altPhone: string | null; place: string | null; qualification?: string | null; college: string | null; dateOfBirth: string | null }) {
  await prisma.contact.update({
    where: { id: contactId },
    data: {
      name: `${f.firstName} ${f.lastName}`.trim(),
      ...(f.email ? { email: f.email } : {}), ...(f.altPhone ? { altPhone: normalisePhone(f.altPhone) ?? f.altPhone } : {}),
      ...(f.place ? { city: f.place } : {}), ...(f.qualification ? { qualification: f.qualification } : {}),
      ...(f.college ? { college: f.college } : {}), ...(f.dateOfBirth ? { dateOfBirth: dateOnly(f.dateOfBirth) } : {}),
    },
  });
}

/**
 * A visit to the centre or a Google Meet enquiry: finds or creates the lead for each course,
 * moves each to Visited, completes today's booked visit, and keeps the form.
 */
export async function recordVisit(orgId: string, f: VisitorFormInput, by: { userId: string | null; filledBy: "STAFF" | "VISITOR_PHONE" | "VISITOR_LINK"; ip?: string | null }) {
  const phone = normalisePhone(f.phone);
  if (!phone) throw badRequest("INVALID_PHONE", "Enter a valid 10-digit mobile number");
  checkDob(f.dateOfBirth, f.altPhone);
  const extra = await checkExtra("visitor", f.extra);
  const staff = [f.salesRepId, f.counsellorId].filter(Boolean) as string[];
  if (staff.length) {
    const ok = await prisma.userOrganization.count({ where: { organizationId: orgId, userId: { in: staff } } });
    if (ok !== new Set(staff).size) throw badRequest("STAFF", "Pick team members from this organization");
  }
  if (f.courseIds.length) {
    const ok = await prisma.course.count({ where: { organizationId: orgId, id: { in: f.courseIds } } });
    if (ok !== new Set(f.courseIds).size) throw badRequest("COURSE", "Pick courses from the list");
  }
  if (f.branchId && !(await prisma.branch.findFirst({ where: { id: f.branchId, organizationId: orgId } }))) throw badRequest("BRANCH", "Pick a branch from the list");
  const visitDate = f.visitDate ?? todayIst();
  const fullName = `${f.firstName} ${f.lastName}`.trim();
  const source = f.channel === "GOOGLE_MEET" ? "google_meet" : "walk_in";
  const how = f.channel === "GOOGLE_MEET" ? "Google Meet enquiry" : "Centre visit";

  const enquiryIds: string[] = [];
  let contactId = "";
  for (const courseId of f.courseIds.length ? [...new Set(f.courseIds)] : [null]) {
    const r = await intakeEnquiry(orgId, {
      name: fullName, phone, email: f.email, city: f.place, courseId, branchId: f.branchId ?? null,
      mode: f.channel === "GOOGLE_MEET" ? "ONLINE" : "OFFLINE", source, ownerId: f.counsellorId ?? f.salesRepId ?? null,
    }, by.userId);
    contactId = r.contact.id;
    enquiryIds.push(r.enquiry.id);
  }
  await updateContactDetails(contactId, f);

  const start = dateOnly(visitDate), end = new Date(start.getTime() + 86_400_000);
  for (const eid of enquiryIds) {
    let e = await prisma.enquiry.findUniqueOrThrow({ where: { id: eid } });
    if (!e.branchId && f.branchId) e = await prisma.enquiry.update({ where: { id: eid }, data: { branchId: f.branchId } });
    e = await moveStage(e, "VISITED", by.userId);
    e = await prisma.enquiry.update({ where: { id: eid }, data: { lastContactedAt: new Date() } });
    // the visit or counselling call booked for that day happened
    await prisma.session.updateMany({
      where: { enquiryId: eid, status: "SCHEDULED", type: f.channel === "GOOGLE_MEET" ? "COUNSELLING_CALL" : "CAMPUS_VISIT", scheduledAt: { gte: new Date(start.getTime() - 5.5 * 3_600_000), lt: new Date(end.getTime() - 5.5 * 3_600_000) } },
      data: { status: "COMPLETED", checkedInAt: new Date() },
    });
    await prisma.task.updateMany({ where: { enquiryId: eid, status: "OPEN", type: { in: ["VISIT_REMINDER", "FIRST_CALL"] } }, data: { status: "DONE", outcome: "visited", completedAt: new Date() } });
    // same as marking a booked visit done: a follow-up call the next working day, unless a step is already open
    if (e.stage !== "ENROLLED" && e.stage !== "LOST" && !(await prisma.task.count({ where: { enquiryId: eid, status: "OPEN" } }))) {
      await createTask(e, "CALLBACK", nextWorkingDayAt(new Date(), 11), { title: f.channel === "GOOGLE_MEET" ? "Follow-up call after Google Meet" : "Follow-up call after visit", templateKey: "thank_you_visit" });
    }
    await logActivity(eid, by.userId, "visitor_form", `Visitor form: ${how} on ${visitDate}${by.filledBy === "STAFF" ? "" : " (filled by the visitor)"}`);
    await refreshEnquiry(eid);
  }

  const form = await prisma.visitorForm.create({
    data: {
      organizationId: orgId, contactId, branchId: f.branchId ?? null, channel: f.channel, filledBy: by.filledBy,
      firstName: f.firstName, lastName: f.lastName, email: f.email, phone, altPhone: f.altPhone, place: f.place,
      qualification: f.qualification ?? null, college: f.college, dateOfBirth: f.dateOfBirth ? dateOnly(f.dateOfBirth) : null,
      courseIds: f.courseIds, enquiryIds, salesRepId: f.salesRepId ?? null, counsellorId: f.counsellorId ?? null,
      visitDate: dateOnly(visitDate), createdById: by.userId, ip: by.ip ?? null, extra,
    },
  });
  // someone filled it on their own phone: tell the counsellor
  if (by.filledBy === "VISITOR_LINK") {
    const to = [...new Set([f.counsellorId, f.salesRepId].filter(Boolean) as string[])];
    const owner = to.length ? [] : [(await prisma.enquiry.findUnique({ where: { id: enquiryIds[0] }, select: { ownerId: true } }))?.ownerId].filter(Boolean) as string[];
    await notify([...to, ...owner], { type: "visitor_form", title: "Visitor form filled", body: `${fullName} filled the visitor form (${how.toLowerCase()})`, enquiryId: enquiryIds[0] });
  }
  return { form, enquiryIds, contactId };
}
