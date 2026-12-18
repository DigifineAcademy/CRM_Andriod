import type { FastifyInstance, FastifyRequest } from "fastify";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { z } from "zod";
import { prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { loadEnquiryForUser, seesOthers, visibleUserIds } from "../lib/access.js";
import { badRequest, forbidden, HttpError, notFound } from "../lib/errors.js";
import { normalisePhone } from "../lib/phone.js";
import { audit } from "../lib/audit.js";
import { checkDob, dateOnly, personFields, QUALIFICATIONS, recordVisit, todayIst, updateContactDetails, visitorFormBody } from "../lib/visit.js";
import { createConversion, sendConfirmation } from "../lib/enrolment.js";
import { resolveRange } from "../lib/range.js";
import { scheduleItem } from "../lib/emi.js";
import { activeFields, checkExtra, extraInput } from "../lib/form-fields.js";

const uuid = z.string().uuid();
/** The India date (YYYY-MM-DD) of an instant; visit dates are stored as plain dates. */
const istDay = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const REG_MODES = ["cash", "upi", "card", "bank_transfer", "cheque"] as const;
const LOAN_STATUS = ["applied", "approved", "disbursed", "rejected"] as const;

interface LinkToken { purpose: "visitor_form"; org: string; branchId?: string | null; channel: "CENTRE" | "GOOGLE_MEET"; staffId?: string | null; sub: string }

function publicUrl(req: FastifyRequest, path: string) {
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol;
  return `${proto}://${req.headers.host}${path}`;
}

export async function formRoutes(app: FastifyInstance) {
  const readLink = (t: string): LinkToken => {
    let p: any;
    try { p = app.jwt.verify(t); } catch { throw new HttpError(410, "LINK_EXPIRED", "This form link has expired. Ask Digifine Academy for a new one."); }
    if (p.purpose !== "visitor_form") throw forbidden("Invalid form link");
    return p;
  };

  // ---------------------------------------------------------------- visitor form (staff)
  app.post("/visitor-forms", async (req, reply) => {
    const ctx = await ctxOf(req);
    const b = visitorFormBody.extend({ filledBy: z.enum(["STAFF", "VISITOR_PHONE"]).default("STAFF") }).parse(req.body);
    const r = await recordVisit(ctx.orgId, b, { userId: ctx.user.id, filledBy: b.filledBy, ip: req.ip });
    reply.status(201);
    return { id: r.form.id, enquiryIds: r.enquiryIds };
  });

  /** Staff confirm who they are before taking the phone back from a visitor. */
  app.post("/auth/check-password", async (req) => {
    const ctx = await ctxOf(req, { org: false });
    const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    if (!(await bcrypt.compare(password, u.passwordHash))) throw new HttpError(400, "BAD_PASSWORD", "Wrong password");
    return { ok: true };
  });

  /** A link (and QR code) visitors open on their own phone. "mine" names me as counsellor; "reception" is for a branch's front desk. */
  app.post("/visitor-links", async (req) => {
    const ctx = await ctxOf(req);
    const b = z.object({ kind: z.enum(["mine", "reception"]).default("mine"), branchId: uuid.optional().nullable(), channel: z.enum(["CENTRE", "GOOGLE_MEET"]).default("CENTRE") }).parse(req.body ?? {});
    if (b.branchId && !(await prisma.branch.findFirst({ where: { id: b.branchId, organizationId: ctx.orgId } }))) throw badRequest("BRANCH", "Pick a branch from the list");
    const days = b.kind === "reception" ? 365 : 30;
    const token = app.jwt.sign({ purpose: "visitor_form", org: ctx.orgId, branchId: b.branchId ?? null, channel: b.channel, staffId: b.kind === "mine" ? ctx.user.id : null, sub: ctx.user.id } as any, { expiresIn: `${days}d` });
    return {
      url: publicUrl(req, `/app/visit?t=${encodeURIComponent(token)}`),
      qrUrl: publicUrl(req, `/public/visitor-form/qr.png?t=${encodeURIComponent(token)}`),
      expiresAt: new Date(Date.now() + days * 86_400_000),
    };
  });

  // ---------------------------------------------------------------- visitor form (public, through a link)
  app.get("/public/visitor-form", async (req) => {
    const { t } = z.object({ t: z.string().min(10) }).parse(req.query);
    const p = readLink(t);
    const [org, branch, courses, staff] = await Promise.all([
      prisma.organization.findUniqueOrThrow({ where: { id: p.org }, select: { name: true } }),
      p.branchId ? prisma.branch.findUnique({ where: { id: p.branchId }, select: { id: true, name: true } }) : null,
      prisma.course.findMany({ where: { organizationId: p.org, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.user.findMany({
        where: { active: true, deletedAt: null, role: { not: "SUPER_ADMIN" }, organizations: { some: { organizationId: p.org } } },
        select: { id: true, name: true }, orderBy: { name: "asc" },
      }),
    ]);
    return { organization: org.name, branch, channel: p.channel, staffId: p.staffId ?? null, courses, staff, qualifications: QUALIFICATIONS, fields: await activeFields("visitor") };
  });

  app.post("/public/visitor-form", async (req, reply) => {
    const { t } = z.object({ t: z.string().min(10) }).parse(req.query);
    const p = readLink(t);
    const recent = await prisma.visitorForm.count({ where: { ip: req.ip, filledBy: "VISITOR_LINK", createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
    if (recent >= 30) throw new HttpError(429, "TOO_MANY", "Too many forms from this network. Please ask the front desk for help.");
    const b = visitorFormBody.parse(req.body);
    // the link decides the organization, branch and channel; a personal link names its counsellor
    const r = await recordVisit(p.org, {
      ...b, visitDate: todayIst(), channel: p.channel, branchId: p.branchId ?? null,
      counsellorId: p.staffId ?? b.counsellorId ?? null,
    }, { userId: null, filledBy: "VISITOR_LINK", ip: req.ip });
    await audit(req, { action: "visitor_form_public", userId: null, orgId: p.org, entity: "enquiry", entityId: r.enquiryIds[0], summary: `${b.firstName} ${b.lastName} filled the visitor form through a link` });
    reply.status(201);
    return { ok: true };
  });

  app.get("/public/visitor-form/qr.png", async (req, reply) => {
    const { t } = z.object({ t: z.string().min(10) }).parse(req.query);
    readLink(t);
    const png = await QRCode.toBuffer(publicUrl(req, `/app/visit?t=${encodeURIComponent(t)}`), { width: 600, margin: 2, color: { dark: "#393959", light: "#ffffff" } });
    reply.header("content-type", "image/png").header("cache-control", "private, max-age=3600");
    return reply.send(png);
  });

  // ---------------------------------------------------------------- registration form
  app.post("/enquiries/:id/registration", async (req, reply) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id: uuid }).parse(req.params);
    const e = await loadEnquiryForUser(ctx, eid);
    const b = z.object({
      ...personFields,
      email: z.string().trim().toLowerCase().email("Enter the student's email: the confirmation is sent there"),
      // one course (courseId), a combo (courseIds, 2 or more) or a custom course typed in (customCourse)
      courseId: uuid.optional().nullable(), courseIds: z.array(uuid).max(8).optional().nullable(),
      customCourse: z.string().trim().max(200).optional().nullable(),
      note: z.string().trim().max(4000).optional().nullable(), noteInEmail: z.boolean().default(true),
      salesRepId: uuid, enrolmentOfficerId: uuid,
      enrolmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      fees: z.number().positive("Enter the fees"), discount: z.number().min(0).default(0),
      registrationAmount: z.number().min(0), registrationMode: z.enum(REG_MODES).optional().nullable(),
      emiMonths: z.number().int().min(0).max(12), // 0 = full payment
      emiThrough: z.enum(["IN_HOUSE", "FINANCE_PARTNER"]).optional().nullable(),
      financePartner: z.string().trim().max(120).optional().nullable(), loanStatus: z.enum(LOAN_STATUS).optional().nullable(),
      batchStartDate: z.coerce.date().optional().nullable(), batchName: z.string().trim().max(120).optional().nullable(),
      followupById: uuid.optional().nullable(),
      emiSchedule: z.array(scheduleItem).max(12).optional().nullable(),
      extra: extraInput,
    }).parse(req.body);
    checkDob(b.dateOfBirth, b.altPhone);
    const extra = await checkExtra("registration", b.extra);
    if (b.emiMonths > 0 && !b.emiThrough) throw badRequest("EMI_TYPE", "Choose in-house EMI or finance partner");
    if (b.emiMonths > 0 && b.emiThrough === "FINANCE_PARTNER" && !b.financePartner) throw badRequest("PARTNER", "Enter the finance partner's name");
    const staff = [b.salesRepId, b.enrolmentOfficerId, b.followupById].filter(Boolean) as string[];
    if (await prisma.userOrganization.count({ where: { organizationId: ctx.orgId, userId: { in: staff } } }) !== new Set(staff).size) {
      throw badRequest("STAFF", "Pick team members from this organization");
    }
    const combo = [...new Set(b.courseIds ?? [])];
    const custom = b.customCourse?.trim() || null;
    if (!custom && combo.length < 2 && !b.courseId && combo.length !== 1) throw badRequest("COURSE", "Pick the course, the courses of the combo, or type a custom course");
    const picked = custom ? [] : combo.length ? combo : [b.courseId!];
    const courses = picked.length ? await prisma.course.findMany({ where: { id: { in: picked }, organizationId: ctx.orgId }, select: { id: true, name: true } }) : [];
    if (courses.length !== picked.length) throw badRequest("COURSE", "Pick courses from the list");
    const courseId = custom ? null : picked[0];
    const courseLabel = custom ?? (picked.length > 1 ? picked.map((id) => courses.find((c) => c.id === id)!.name).join(" + ") : null);
    // a corrected phone number moves to the person, unless someone else already has it
    const phone = normalisePhone(b.phone);
    if (!phone) throw badRequest("INVALID_PHONE", "Enter a valid 10-digit mobile number");
    const contact = await prisma.contact.findUniqueOrThrow({ where: { id: e.contactId } });
    if (phone !== contact.phone) {
      const other = await prisma.contact.findUnique({ where: { organizationId_phone: { organizationId: ctx.orgId, phone } } });
      if (other) throw badRequest("PHONE_TAKEN", "Another lead already has this phone number. Put it in Alternate phone instead.");
      await prisma.contact.update({ where: { id: contact.id }, data: { phone } });
    }
    const { conv, needsApproval } = await createConversion(ctx, e, {
      courseId, courseIds: picked.length > 1 ? picked : null, courseLabel, registrationNote: b.note || null, noteInEmail: b.noteInEmail,
      batchOrStart: b.batchName ?? null, batchStartDate: b.batchStartDate ?? null,
      feeRupees: b.fees, discountRupees: b.discount, registrationRupees: b.registrationAmount,
      registeredAt: b.enrolmentDate ? dateOnly(b.enrolmentDate) : new Date(),
      paymentMode: b.emiMonths ? "EMI" : "FULL", emiCount: b.emiMonths || null, emiType: b.emiMonths ? b.emiThrough ?? null : null,
      closedById: b.salesRepId, salesRepId: b.salesRepId, enrolmentOfficerId: b.enrolmentOfficerId, followupById: b.followupById ?? null,
      registrationMode: b.registrationMode ?? null, financePartner: b.financePartner ?? null, loanStatus: b.loanStatus ?? null,
      emiSchedule: b.emiThrough === "IN_HOUSE" ? b.emiSchedule ?? null : null,
    });
    if (extra) await prisma.conversion.update({ where: { id: conv.id }, data: { extra } });
    if (courseId && courseId !== e.courseId) await prisma.enquiry.update({ where: { id: eid }, data: { courseId } });
    // the discussion is kept on the lead too, whether or not the student sees it
    if (b.note) await prisma.note.create({ data: { enquiryId: eid, authorId: ctx.user.id, body: `Registration note${b.noteInEmail ? " (in the student's email)" : " (not in the email)"}: ${b.note}` } });
    await updateContactDetails(contact.id, b);
    const sent = await sendConfirmation(conv.id);
    reply.status(201);
    return { conversionId: conv.id, pendingApproval: needsApproval, email: { to: sent.confirmationEmailTo, status: sent.confirmationEmailStatus } };
  });

  app.post("/conversions/:id/resend-email", async (req) => {
    const ctx = await ctxOf(req);
    const { id: cid } = z.object({ id: uuid }).parse(req.params);
    const conv = await prisma.conversion.findUnique({ where: { id: cid } });
    if (!conv) throw notFound("Enrolment");
    await loadEnquiryForUser(ctx, conv.enquiryId);
    const sent = await sendConfirmation(cid);
    await audit(req, { action: "enrolment_email_sent", entity: "enquiry", entityId: conv.enquiryId, summary: `Confirmation email: ${sent.confirmationEmailStatus}` });
    return { to: sent.confirmationEmailTo, status: sent.confirmationEmailStatus };
  });

  // ---------------------------------------------------------------- audience report
  app.get("/reports/audience", async (req) => {
    const ctx = await ctxOf(req);
    if (!seesOthers(ctx.user)) throw forbidden("The audience report is for leads, managers and admins");
    const q = z.object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      days: z.coerce.number().int().min(1).max(3650).optional(),
    }).parse(req.query);
    const { start, end } = resolveRange(q, 90);
    const ids = await visibleUserIds(ctx);
    const forms = await prisma.visitorForm.findMany({
      where: {
        organizationId: ctx.orgId, archivedAt: null, visitDate: { gte: dateOnly(istDay(start)), lte: dateOnly(istDay(end)) },
        ...(ids ? { OR: [{ counsellorId: { in: ids } }, { salesRepId: { in: ids } }, { createdById: { in: ids } }] } : {}),
      },
      orderBy: { visitDate: "desc" },
    });
    // one row per person: their latest visit in the period
    const byContact = new Map<string, (typeof forms)[number]>();
    for (const f of forms) if (!byContact.has(f.contactId)) byContact.set(f.contactId, f);
    const people = [...byContact.values()];
    const conversions = await prisma.conversion.findMany({
      where: { approvedAt: { not: null }, enquiry: { contactId: { in: people.map((p) => p.contactId) }, deletedAt: null } },
      select: { courseId: true, courseIds: true, enquiry: { select: { contactId: true } } },
    });
    const enrolledCourses = new Map<string, Set<string>>();
    for (const c of conversions) {
      const s = enrolledCourses.get(c.enquiry.contactId) ?? new Set<string>();
      if (c.courseId) s.add(c.courseId);
      for (const id of (c.courseIds as string[] | null) ?? []) s.add(id);
      s.add("any"); enrolledCourses.set(c.enquiry.contactId, s);
    }
    const [courses, branches] = await Promise.all([
      prisma.course.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true } }),
      prisma.branch.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true } }),
    ]);
    const courseName = new Map(courses.map((c) => [c.id, c.name])), branchName = new Map(branches.map((b) => [b.id, b.name]));

    const ageBand = (f: (typeof people)[number]) => {
      if (!f.dateOfBirth) return "Not given";
      const a = Math.floor((f.visitDate.getTime() - f.dateOfBirth.getTime()) / (365.25 * 86_400_000));
      return a < 18 ? "Under 18" : a <= 21 ? "18 to 21" : a <= 25 ? "22 to 25" : a <= 30 ? "26 to 30" : a <= 40 ? "31 to 40" : "Over 40";
    };
    const tidy = (s: string | null) => (s ? s.trim().replace(/\s+/g, " ").toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase()) : "Not given");
    type Row = { value: string; visitors: number; enrolled: number };
    function group(label: string, key: string, values: (f: (typeof people)[number]) => { value: string; enrolled: boolean }[], opts: { order?: string[]; top?: number } = {}) {
      const m = new Map<string, Row>();
      for (const f of people) {
        for (const v of values(f)) {
          const r = m.get(v.value) ?? { value: v.value, visitors: 0, enrolled: 0 };
          r.visitors++; if (v.enrolled) r.enrolled++;
          m.set(v.value, r);
        }
      }
      let rows = [...m.values()];
      if (opts.order) rows.sort((a, b) => opts.order!.indexOf(a.value) - opts.order!.indexOf(b.value));
      else rows.sort((a, b) => b.visitors - a.visitors || a.value.localeCompare(b.value));
      if (opts.top && rows.length > opts.top) {
        const rest = rows.slice(opts.top).filter((r) => r.value !== "Not given");
        const notGiven = rows.slice(opts.top).find((r) => r.value === "Not given");
        rows = [...rows.slice(0, opts.top), { value: "Others", visitors: rest.reduce((s, r) => s + r.visitors, 0), enrolled: rest.reduce((s, r) => s + r.enrolled, 0) }, ...(notGiven ? [notGiven] : [])];
      }
      return { key, label, rows: rows.map((r) => ({ ...r, rate: r.visitors ? Math.round((r.enrolled / r.visitors) * 100) : 0 })) };
    }
    const enrolledAny = (f: (typeof people)[number]) => (enrolledCourses.get(f.contactId)?.size ?? 0) > 0;
    const one = (fn: (f: (typeof people)[number]) => string) => (f: (typeof people)[number]) => [{ value: fn(f), enrolled: enrolledAny(f) }];
    const enrolled = people.filter(enrolledAny).length;
    return {
      from: start, to: end,
      totals: { visitors: people.length, visits: forms.length, enrolled, rate: people.length ? Math.round((enrolled / people.length) * 100) : 0 },
      groups: [
        group("Age", "age", one(ageBand), { order: ["Under 18", "18 to 21", "22 to 25", "26 to 30", "31 to 40", "Over 40", "Not given"] }),
        group("Education", "qualification", one((f) => f.qualification ?? "Not given"), { order: [...QUALIFICATIONS, "Not given"] }),
        group("Course enquired", "course", (f) => {
          const ids = (f.courseIds as string[]) ?? [];
          return ids.length ? ids.map((id) => ({ value: courseName.get(id) ?? "Unknown course", enrolled: !!enrolledCourses.get(f.contactId)?.has(id) })) : [{ value: "Not given", enrolled: enrolledAny(f) }];
        }),
        group("Place", "place", one((f) => tidy(f.place)), { top: 12 }),
        group("College", "college", one((f) => tidy(f.college)), { top: 12 }),
        group("Branch", "branch", one((f) => (f.branchId ? branchName.get(f.branchId) ?? "Unknown" : "No branch"))),
        group("How they came", "channel", one((f) => (f.channel === "GOOGLE_MEET" ? "Google Meet" : "Centre visit"))),
      ],
    };
  });
}
