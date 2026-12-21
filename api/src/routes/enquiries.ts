import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { atLeast, enquiryScope, isFounder, loadEnquiryForUser, RANK, requirePermission } from "../lib/access.js";
import { audit } from "../lib/audit.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import {
  intakeEnquiry, moveStage, refreshEnquiry, logActivity, createTask, cancelOpenTasks, queueAdEvents, assignLeads,
  stageRank, isOpen, SALES_SOURCES,
} from "../lib/enquiry-service.js";
import { currentKey, relativeDay, render, sessionFields, waLink, formatIst } from "../lib/templates.js";
import { addDays, addMinutes, leadDateTime, nextWorkingDayAt } from "../lib/time.js";
import { normalisePhone } from "../lib/phone.js";
import { managersOf, notify } from "../lib/activity.js";
import { resolveRange } from "../lib/range.js";
import { completeEnrolment, createConversion } from "../lib/enrolment.js";
import { money } from "../lib/emi.js";
import { markCalled } from "./calls.js";
import { stepHandedOver, stepTaker } from "../lib/handover.js";

const id = z.string().uuid();
const optStr = z.string().trim().max(500).optional().nullable();
const STAGES = ["NEW", "CONTACTED", "VISIT_SCHEDULED", "VISITED", "DEMO_SCHEDULED", "DEMO_COMPLETED", "ENROLLED", "LOST"] as const;
const TASK_TYPES = [
  "FIRST_CALL", "CALLBACK", "SEND_DETAILS", "FEE_DISCUSSION", "VISIT_REMINDER", "DEMO_REMINDER",
  "NO_SHOW_RECOVERY", "DECISION_CALL", "REFERRAL_ASK", "CONFIRM_PAYMENT_MODE", "OTHER",
] as const;

const listItem = {
  id: true, stage: true, subStatus: true, temperature: true, score: true, scoreReason: true, source: true, mode: true,
  nextActionType: true, nextActionAt: true, createdAt: true, lastContactedAt: true,
  contact: { select: { id: true, name: true, phone: true } },
  course: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
} satisfies Prisma.EnquirySelect;

/** "3 min 12 s", "45 s". */
export const callLength = (sec: number) => (sec >= 60 ? `${Math.floor(sec / 60)} min${sec % 60 ? ` ${sec % 60} s` : ""}` : `${sec} s`);

/** Leads list order. Newest first by default, so new website leads show at the top. */
const SORTS: Record<string, Prisma.EnquiryOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "asc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  next: [{ nextActionAt: { sort: "asc", nulls: "last" } }, { score: "desc" }, { id: "asc" }],
  hot: [{ score: "desc" }, { createdAt: "desc" }, { id: "asc" }],
};

export async function enquiryRoutes(app: FastifyInstance) {
  // ---- list & search -------------------------------------------------------------
  app.get("/enquiries", async (req) => {
    const ctx = await ctxOf(req);
    const q = z.object({
      q: z.string().trim().optional(), stage: z.enum(STAGES).optional(), temperature: z.enum(["HOT", "WARM", "COLD"]).optional(),
      ownerId: id.optional(), courseId: id.optional(), open: z.enum(["1", "0"]).optional(), noNextAction: z.enum(["1"]).optional(),
      unassigned: z.enum(["1"]).optional(),
      page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(30),
      // report drill-down: enquiries received in [from, to] that reached a stage; or source / course / lost reason
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      days: z.coerce.number().int().min(1).max(730).optional(),
      reached: z.enum(["contacted", "visitScheduled", "visited", "demoScheduled", "demoCompleted", "enrolled"]).optional(),
      source: z.string().max(40).optional(), lostReason: z.string().max(40).optional(),
      by: z.enum(["created", "enrolled"]).default("created"),
      sort: z.enum(["newest", "oldest", "next", "hot"]).default("newest"),
    }).parse(req.query);
    const where: Prisma.EnquiryWhereInput = { ...(await enquiryScope(ctx)) };
    if (q.stage) where.stage = q.stage;
    if (q.open === "1") where.stage = { notIn: ["ENROLLED", "LOST"] };
    if (q.temperature) where.temperature = q.temperature;
    if (q.ownerId) where.ownerId = q.ownerId;
    if (q.unassigned) where.ownerId = null;
    if (q.courseId) where.courseId = q.courseId;
    if (q.noNextAction) { where.stage = { notIn: ["ENROLLED", "LOST"] }; where.nextActionAt = null; }
    if (q.from || q.to || q.days) {
      const { start, end } = resolveRange({ from: q.from, to: q.to, days: q.days });
      if (q.by === "enrolled") where.enrolledAt = { gte: start, lte: end };
      else where.createdAt = { gte: start, lte: end };
    }
    if (q.reached) (where as Record<string, unknown>)[`${q.reached}At`] = { not: null };
    if (q.source) where.source = q.source;
    if (q.lostReason) { where.stage = "LOST"; where.lostReason = q.lostReason; }
    if (q.q) {
      const digits = q.q.replace(/\D/g, "");
      where.contact = {
        OR: [
          { name: { contains: q.q } },
          { email: { contains: q.q } },
          ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-10) } }] : []),
        ],
      };
    }
    const [items, total] = await Promise.all([
      prisma.enquiry.findMany({
        where, select: listItem, orderBy: SORTS[q.sort],
        skip: (q.page - 1) * q.pageSize, take: q.pageSize,
      }),
      prisma.enquiry.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });

  // ---- quick add / manual add ----------------------------------------------------
  app.post("/enquiries", async (req, reply) => {
    const ctx = await ctxOf(req);
    const b = z.object({
      name: z.string().trim().min(1).max(120), phone: z.string().min(8).max(20), email: z.string().trim().email().optional().nullable().or(z.literal("")),
      city: optStr, courseId: id.optional().nullable(), branchId: id.optional().nullable(),
      mode: z.enum(["OFFLINE", "ONLINE", "HYBRID"]).optional(), preferredStart: optStr,
      source: z.enum(SALES_SOURCES).default("manual"), campaign: optStr, note: z.string().trim().max(4000).optional().nullable(),
      referredByPhone: optStr, assignToMe: z.boolean().default(true), ownerId: id.optional().nullable(),
      leadDate: z.string().optional().nullable(), // YYYY-MM-DD (India): the day the lead came in, when it is added later
    }).parse(req.body);
    const cameInAt = b.leadDate ? leadDateTime(b.leadDate) : null;
    if (b.leadDate && !cameInAt) throw badRequest("LEAD_DATE", "Pick a lead date that is today or earlier");
    // A lead added by hand belongs to whoever added it, unless they assign leads (founder, CSO, CFO): then it is
    // theirs to give out, or goes to the person they pick. Either way the person who added it can open it.
    let ownerId: string | null = null;
    if (b.ownerId && ctx.user.perms.canAssignLeads) ownerId = b.ownerId;
    else if (b.assignToMe && !ctx.user.perms.canAssignLeads) ownerId = ctx.user.id;
    const res = await intakeEnquiry(ctx.orgId, { ...b, email: b.email || null, ownerId, cameInAt }, ctx.user.id);
    reply.status(res.duplicate ? 200 : 201);
    // the number may already be someone else's lead: say whose, instead of opening a lead they cannot see
    const visible = !!(await prisma.enquiry.findFirst({ where: { id: res.enquiry.id, ...(await enquiryScope(ctx)) }, select: { id: true } }));
    const owner = !visible && res.enquiry.ownerId ? await prisma.user.findUnique({ where: { id: res.enquiry.ownerId }, select: { name: true } }) : null;
    return { id: res.enquiry.id, duplicate: res.duplicate, ownerId: res.enquiry.ownerId, visible, ownerName: owner?.name ?? null };
  });

  // ---- lead 360 -------------------------------------------------------------------
  app.get("/enquiries/:id", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    await loadEnquiryForUser(ctx, eid);
    const e = await prisma.enquiry.findUniqueOrThrow({
      where: { id: eid },
      include: {
        contact: true, course: true, branch: true, owner: { select: { id: true, name: true, role: true } },
        notes: { orderBy: { createdAt: "desc" } },
        activities: { orderBy: { createdAt: "desc" }, take: 100 },
        detailsShared: true,
        sessions: { orderBy: { scheduledAt: "desc" }, include: { branch: { select: { name: true } } } },
        tasks: { where: { status: "OPEN" }, orderBy: { dueAt: "asc" }, include: { assignee: { select: { id: true, name: true } } } },
        conversion: { include: { installments: { orderBy: { dueDate: "asc" }, include: { changes: { orderBy: { createdAt: "asc" } } } } } },
      },
    });
    const visits = await prisma.visitorForm.findMany({ where: { contactId: e.contactId, archivedAt: null }, orderBy: [{ visitDate: "desc" }, { createdAt: "desc" }], take: 20 });
    const userIds = [...new Set([
      ...e.notes.map((n) => n.authorId), ...e.activities.map((a) => a.userId).filter(Boolean) as string[],
      ...(e.conversion ? [e.conversion.closedById, e.conversion.followupById, e.conversion.salesRepId, e.conversion.enrolmentOfficerId, e.conversion.statusById].filter(Boolean) as string[] : []),
      ...visits.flatMap((v) => [v.counsellorId, v.salesRepId]).filter(Boolean) as string[],
    ])];
    const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
    const otherEnquiries = await prisma.enquiry.findMany({
      where: { contactId: e.contactId, id: { not: e.id }, deletedAt: null },
      select: { id: true, stage: true, createdAt: true, course: { select: { name: true } }, owner: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    const messages = await prisma.message.findMany({ where: { contactId: e.contactId }, orderBy: { openedAt: "desc" }, take: 30 });
    const conversionMoney = e.conversion ? money(e.conversion) : null;
    return { ...e, conversionMoney, otherEnquiries, messages, visits, userNames: Object.fromEntries(users.map((u) => [u.id, u.name])) };
  });

  app.patch("/enquiries/:id", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    const e = await loadEnquiryForUser(ctx, eid);
    const b = z.object({
      name: z.string().trim().min(1).max(120).optional(), email: z.string().trim().email().nullable().optional().or(z.literal("")),
      altPhone: optStr, city: optStr, qualification: optStr, occupation: optStr,
      courseId: id.nullable().optional(), branchId: id.nullable().optional(), mode: z.enum(["OFFLINE", "ONLINE", "HYBRID"]).optional(),
      preferredStart: optStr,
    }).parse(req.body);
    const { name, email, altPhone, city, qualification, occupation, ...enq } = b;
    await prisma.contact.update({
      where: { id: e.contactId },
      data: {
        name, city, qualification, occupation, email: email === "" ? null : email,
        altPhone: altPhone === undefined ? undefined : altPhone ? normalisePhone(altPhone) : null,
      },
    });
    await prisma.enquiry.update({ where: { id: eid }, data: enq });
    await logActivity(eid, ctx.user.id, "edit", "Details edited", null, b);
    return { ok: true };
  });

  // ---- stage change ---------------------------------------------------------------
  app.post("/enquiries/:id/stage", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    const e = await loadEnquiryForUser(ctx, eid);
    const b = z.object({
      stage: z.enum(STAGES).optional(), subStatus: z.enum(["NEEDS_FOLLOW_UP", "NOT_REACHABLE", "WRONG_NUMBER", "ON_HOLD"]).nullable().optional(),
      lostReason: z.string().optional(), lostNote: z.string().max(2000).optional(),
    }).parse(req.body);
    if (b.stage === "ENROLLED") throw badRequest("USE_CONVERSION", "Use the conversion form to mark a student enrolled");
    if (b.stage && ["VISIT_SCHEDULED", "DEMO_SCHEDULED"].includes(b.stage)) {
      throw badRequest("USE_SESSION", "Schedule the visit or demo to move to this stage");
    }
    let updated = e;
    if (b.stage) {
      const backwards = b.stage !== "LOST" && e.stage !== "LOST" && stageRank(b.stage) < stageRank(e.stage);
      if (backwards && !atLeast(ctx.user, "SALES_LEAD")) throw forbidden("Only a sales lead or manager can move a lead back a stage");
      updated = await moveStage(e, b.stage, ctx.user.id, { force: backwards, lostReason: b.lostReason, lostNote: b.lostNote });
    }
    if (b.subStatus !== undefined && isOpen(updated.stage)) {
      await prisma.enquiry.update({ where: { id: eid }, data: { subStatus: b.subStatus } });
      await logActivity(eid, ctx.user.id, "status", `Status: ${b.subStatus ?? "cleared"}`);
    }
    return refreshEnquiry(eid);
  });

  // ---- assign ---------------------------------------------------------------------
  app.post("/enquiries/:id/assign", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canAssignLeads");
    const { id: eid } = z.object({ id }).parse(req.params);
    await loadEnquiryForUser(ctx, eid);
    const { ownerId } = z.object({ ownerId: id }).parse(req.body);
    const member = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId: ownerId, organizationId: ctx.orgId } } });
    if (!member) throw badRequest("NOT_IN_ORG", "That person is not in this organization");
    await assignLeads([eid], ownerId, ctx.user, ctx.orgId);
    return refreshEnquiry(eid);
  });

  // ---- call outcome (call itself happens on the phone's dialer) --------------------
  app.post("/enquiries/:id/calls", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    let e = await loadEnquiryForUser(ctx, eid);
    const b = z.object({
      outcome: z.enum(["CONNECTED", "NO_ANSWER", "BUSY", "SWITCHED_OFF", "WRONG_NUMBER"]),
      note: z.string().trim().max(4000).optional(),
      next: z.object({ type: z.enum(TASK_TYPES), dueAt: z.coerce.date(), assigneeId: z.string().uuid().nullish() }).optional(),
      // how long the call lasted: read from the Android call log, or typed in
      durationSeconds: z.number().int().min(0).max(36_000).optional().nullable(),
      durationSource: z.enum(["phone", "typed"]).optional().nullable(),
      startedAt: z.coerce.date().optional().nullable(),
    }).parse(req.body);
    if (b.outcome === "CONNECTED" && !b.note) throw badRequest("NOTE_REQUIRED", "Add a short note (or voice note) for this call");
    const now = new Date();
    const callNumber = (await prisma.note.count({ where: { enquiryId: eid, callNumber: { not: null } } })) + 1;
    if (b.note || b.outcome !== "CONNECTED") {
      await prisma.note.create({
        data: { enquiryId: eid, authorId: ctx.user.id, callNumber, body: b.note || `Call ${callNumber}: ${b.outcome.replace("_", " ").toLowerCase()}` },
      });
    }
    const length = b.durationSeconds != null ? ` · ${callLength(b.durationSeconds)}${b.durationSource === "typed" ? " (typed)" : ""}` : "";
    await prisma.call.create({
      data: { enquiryId: eid, userId: ctx.user.id, outcome: b.outcome, startedAt: b.startedAt ?? null, durationSeconds: b.durationSeconds ?? null, durationSource: b.durationSeconds != null ? b.durationSource ?? "typed" : null },
    });
    await logActivity(eid, ctx.user.id, "call", `Call ${callNumber}: ${b.outcome}${length}`);
    await markCalled(eid, ctx.user.id, b.outcome);
    const data: Prisma.EnquiryUpdateInput = { firstCalledAt: e.firstCalledAt ?? now };
    if (b.outcome === "CONNECTED") { data.lastContactedAt = now; data.subStatus = null; }
    if (["NO_ANSWER", "BUSY", "SWITCHED_OFF"].includes(b.outcome)) data.subStatus = "NOT_REACHABLE";
    if (b.outcome === "WRONG_NUMBER") data.subStatus = "WRONG_NUMBER";
    e = await prisma.enquiry.update({ where: { id: eid }, data });
    if (b.outcome === "CONNECTED") e = await moveStage(e, "CONTACTED", ctx.user.id);

    // close the first-call / callback task this call answered
    await prisma.task.updateMany({
      where: { enquiryId: eid, status: "OPEN", type: { in: ["FIRST_CALL", "CALLBACK", "NO_SHOW_RECOVERY", "DECISION_CALL"] }, dueAt: { lte: addMinutes(now, 120) } },
      data: { status: "DONE", outcome: b.outcome, completedAt: now },
    });
    if (b.next) {
      const by = b.next.assigneeId ? await stepTaker(ctx, b.next.assigneeId) : null;
      const t = await createTask(e, b.next.type, b.next.dueAt, { createdBy: ctx.user.id, assigneeId: by?.id });
      if (t && by) await stepHandedOver(ctx, t, e.ownerId);
    }
    else if (b.outcome !== "CONNECTED" && b.outcome !== "WRONG_NUMBER" && isOpen(e.stage)) {
      await createTask(e, "CALLBACK", addMinutes(now, 120), { title: "Try calling again", templateKey: e.contactedAt ? "no_answer_followup" : "no_answer_first" });
    }
    return refreshEnquiry(eid);
  });

  // ---- notes ----------------------------------------------------------------------
  app.post("/enquiries/:id/notes", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    await loadEnquiryForUser(ctx, eid);
    const b = z.object({ body: z.string().trim().min(1).max(4000), source: z.enum(["typed", "voice"]).default("typed") }).parse(req.body);
    const note = await prisma.note.create({ data: { enquiryId: eid, authorId: ctx.user.id, body: b.body, source: b.source } });
    await logActivity(eid, ctx.user.id, "note", "Note added");
    await refreshEnquiry(eid);
    return note;
  });

  // ---- next action / tasks --------------------------------------------------------
  app.post("/enquiries/:id/tasks", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    const e = await loadEnquiryForUser(ctx, eid);
    if (!isOpen(e.stage)) throw badRequest("CLOSED", "This enquiry is closed");
    const b = z.object({
      type: z.enum(TASK_TYPES), dueAt: z.coerce.date(), title: z.string().trim().max(200).optional(), templateKey: z.string().optional(),
      assigneeId: z.string().uuid().nullish(), // someone else makes this call; the lead stays with its owner
    }).parse(req.body);
    const by = b.assigneeId ? await stepTaker(ctx, b.assigneeId) : null;
    const task = await createTask(e, b.type, b.dueAt, { title: b.title, templateKey: b.templateKey, createdBy: ctx.user.id, assigneeId: by?.id });
    if (task && by) await stepHandedOver(ctx, task, e.ownerId);
    if (b.type === "CALLBACK" || b.type === "FEE_DISCUSSION") {
      await prisma.enquiry.update({ where: { id: eid }, data: { subStatus: "NEEDS_FOLLOW_UP" } });
    }
    await logActivity(eid, ctx.user.id, "task", `Next action: ${task?.title} at ${formatIst(b.dueAt)}`);
    await refreshEnquiry(eid);
    return task;
  });

  // ---- details shared (brochure, address, ...) -------------------------------------
  app.post("/enquiries/:id/details-shared", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    await loadEnquiryForUser(ctx, eid);
    const b = z.object({
      item: z.enum(["BROCHURE", "ADDRESS", "PLACEMENT_REPORT", "PORTFOLIO", "FEE_STRUCTURE", "OTHER"]),
      shared: z.boolean().default(true), channel: z.enum(["whatsapp", "email", "in_person"]).default("whatsapp"),
    }).parse(req.body);
    if (b.shared) {
      await prisma.detailShared.upsert({
        where: { enquiryId_item: { enquiryId: eid, item: b.item } },
        create: { enquiryId: eid, item: b.item, channel: b.channel, sharedBy: ctx.user.id },
        update: {},
      });
    } else {
      await prisma.detailShared.deleteMany({ where: { enquiryId: eid, item: b.item } });
    }
    await logActivity(eid, ctx.user.id, "details_shared", `${b.item.replace("_", " ").toLowerCase()} ${b.shared ? "shared" : "unticked"}`);
    return prisma.detailShared.findMany({ where: { enquiryId: eid } });
  });

  // ---- visits, counselling calls and demos -----------------------------------------
  app.post("/enquiries/:id/sessions", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    let e = await loadEnquiryForUser(ctx, eid);
    if (!isOpen(e.stage) && e.stage !== "LOST") throw badRequest("CLOSED", "This enquiry is already enrolled");
    const b = z.object({
      type: z.enum(["CAMPUS_VISIT", "COUNSELLING_CALL", "DEMO_CLASS"]), mode: z.enum(["OFFLINE", "ONLINE", "HYBRID"]).default("OFFLINE"),
      scheduledAt: z.coerce.date(), branchId: id.optional().nullable(), meetingLink: z.string().url().optional().nullable(),
    }).parse(req.body);
    if (b.scheduledAt.getTime() < Date.now() - 3600_000) throw badRequest("PAST_TIME", "Pick a time in the future");
    const isDemo = b.type === "DEMO_CLASS";
    if (!isDemo) {
      // v1 rule: brochure and address must be shared before a visit is booked
      const shared = await prisma.detailShared.findMany({ where: { enquiryId: eid, item: { in: ["BROCHURE", "ADDRESS"] } } });
      if (shared.length < 2) throw badRequest("DETAILS_REQUIRED", "Share the brochure and the centre address before booking a visit");
    }
    const session = await prisma.session.create({
      data: { enquiryId: eid, type: b.type, mode: b.mode, scheduledAt: b.scheduledAt, branchId: b.branchId ?? e.branchId, meetingLink: b.meetingLink, counsellorId: e.ownerId },
    });
    if (e.stage === "LOST") e = await moveStage(e, "CONTACTED", ctx.user.id);
    e = await moveStage(e, isDemo ? "DEMO_SCHEDULED" : "VISIT_SCHEDULED", ctx.user.id);
    await logActivity(eid, ctx.user.id, "session", `${b.type.replace("_", " ").toLowerCase()} booked for ${formatIst(b.scheduledAt)}`);
    const tpl = isDemo ? "demo_reminder" : "visit_reminder";
    const type = isDemo ? "DEMO_REMINDER" : "VISIT_REMINDER";
    const dayBefore = addDays(b.scheduledAt, -1);
    if (dayBefore.getTime() > Date.now() + 3600_000) await createTask(e, type, dayBefore, { title: `${isDemo ? "Demo" : "Visit"} tomorrow: send reminder`, templateKey: tpl });
    const twoHours = addMinutes(b.scheduledAt, -120);
    if (twoHours.getTime() > Date.now()) await createTask(e, type, twoHours, { title: `${isDemo ? "Demo" : "Visit"} in 2 hours: send reminder`, templateKey: `${tpl}_today` });
    await refreshEnquiry(eid);
    return session;
  });

  app.patch("/sessions/:id", async (req) => {
    const ctx = await ctxOf(req);
    const { id: sid } = z.object({ id }).parse(req.params);
    const s = await prisma.session.findUnique({ where: { id: sid } });
    if (!s) throw notFound("Session");
    let e = await loadEnquiryForUser(ctx, s.enquiryId);
    const b = z.object({ status: z.enum(["COMPLETED", "NO_SHOW", "CANCELLED", "RESCHEDULED"]), feedback: z.string().trim().max(4000).optional() }).parse(req.body);
    if (s.status !== "SCHEDULED") throw badRequest("ALREADY_CLOSED", "This session is already closed");
    const now = new Date();
    await prisma.session.update({
      where: { id: sid },
      data: { status: b.status, feedback: b.feedback, checkedInAt: b.status === "COMPLETED" ? now : undefined },
    });
    const isDemo = s.type === "DEMO_CLASS";
    const reminderType = isDemo ? "DEMO_REMINDER" : "VISIT_REMINDER";
    await cancelOpenTasks(e.id, [reminderType]);
    if (b.status === "COMPLETED") {
      e = await prisma.enquiry.update({ where: { id: e.id }, data: { lastContactedAt: now } });
      e = await moveStage(e, isDemo ? "DEMO_COMPLETED" : "VISITED", ctx.user.id);
      if (b.feedback) await prisma.note.create({ data: { enquiryId: e.id, authorId: ctx.user.id, body: `${isDemo ? "Demo" : "Visit"} feedback: ${b.feedback}` } });
      await createTask(e, isDemo ? "DECISION_CALL" : "CALLBACK", nextWorkingDayAt(now, 11), {
        title: isDemo ? "Decision call after demo" : "Follow-up call after visit", templateKey: isDemo ? "thank_you_demo" : "thank_you_visit",
      });
    } else if (b.status === "NO_SHOW") {
      await createTask(e, "NO_SHOW_RECOVERY", addMinutes(now, 120), { templateKey: isDemo ? "missed_demo" : "missed_visit" });
    }
    await logActivity(e.id, ctx.user.id, "session", `${s.type.replace("_", " ").toLowerCase()}: ${b.status.toLowerCase().replace("_", "-")}`);
    await refreshEnquiry(e.id);
    return { ok: true };
  });

  // ---- WhatsApp click-to-chat ------------------------------------------------------
  app.post("/enquiries/:id/whatsapp", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    await loadEnquiryForUser(ctx, eid);
    const b = z.object({ templateKey: z.string().optional().nullable(), body: z.string().max(4000).optional(), taskId: id.optional() }).parse(req.body ?? {});
    const e = await prisma.enquiry.findUniqueOrThrow({
      where: { id: eid },
      include: { contact: true, course: true, branch: true, owner: true, organization: { select: { code: true } }, sessions: { where: { status: { not: "CANCELLED" } }, orderBy: { scheduledAt: "asc" }, include: { branch: true } } },
    });
    let text = b.body ?? "";
    if (!b.body && b.templateKey) {
      const key = currentKey(b.templateKey, { demoLast: e.sessions.at(-1)?.type === "DEMO_CLASS", branch: e.branch?.name, orgCode: e.organization.code });
      const tpl = await prisma.template.findUnique({ where: { organizationId_key: { organizationId: ctx.orgId, key } } });
      if (!tpl) throw notFound("Template");
      // the visit or demo the message is about: the next one booked, or for "missed" and "thank you" the last one
      const demo = key.includes("demo"), visit = key.includes("visit"), past = /^(missed|thank_you)/.test(key);
      const about = e.sessions.filter((s) => (demo ? s.type === "DEMO_CLASS" : visit ? s.type !== "DEMO_CLASS" : true));
      const session = past
        ? about.filter((s) => s.status === (key.startsWith("missed") ? "NO_SHOW" : "COMPLETED")).at(-1)
        : about.find((s) => s.status === "SCHEDULED");
      const branch = session?.branch ?? e.branch;
      const online = !!session && (session.mode === "ONLINE" || session.type === "COUNSELLING_CALL");
      const link = session?.meetingLink || "Online. I will share the joining link before the session.";
      const fields = sessionFields(session?.scheduledAt ?? null);
      // a visitor form without a booking still has the day they came
      const cameAt = key === "thank_you_visit" ? e.visitedAt : key === "thank_you_demo" ? e.demoCompletedAt : null;
      if (past && !session && cameAt) fields.session_rel = relativeDay(cameAt);
      text = render(tpl.body, {
        ...fields,
        first_name: e.contact.name.trim().split(/\s+/)[0], course: e.course?.name ?? "", counsellor: ctx.user.name.split(/\s+/)[0],
        branch: online ? "" : branch?.name ?? "", branch_address: branch?.address ?? "", map_url: branch?.mapUrl ?? "",
        venue: online ? link : [branch?.address, branch?.mapUrl].filter(Boolean).join("\n") || "[add address]",
        location: online ? link : branch?.mapUrl || branch?.address || "[add map link]",
        fee: e.course?.defaultFee ? `₹${Math.round(e.course.defaultFee / 100).toLocaleString("en-IN")}` : "[add fee]",
        batch_start: "[add date]", duration: e.course?.durationText || "[add duration]",
      });
    }
    await prisma.message.create({ data: { contactId: e.contactId, enquiryId: eid, userId: ctx.user.id, channel: "whatsapp_click", templateKey: b.templateKey, body: text } });
    await logActivity(eid, ctx.user.id, "whatsapp", `WhatsApp opened${b.templateKey ? ` (${b.templateKey})` : ""}`);
    if (b.taskId) {
      await prisma.task.updateMany({ where: { id: b.taskId, enquiryId: eid, status: "OPEN" }, data: { status: "DONE", outcome: "whatsapp_sent", completedAt: new Date() } });
      await refreshEnquiry(eid);
    }
    return { url: waLink(e.contact.phone, text), body: text };
  });

  // ---- conversion -------------------------------------------------------------------
  app.post("/enquiries/:id/conversion", async (req) => {
    const ctx = await ctxOf(req);
    const { id: eid } = z.object({ id }).parse(req.params);
    const e = await loadEnquiryForUser(ctx, eid);
    if (e.stage === "ENROLLED") throw badRequest("ALREADY_ENROLLED", "Already enrolled");
    const existing = await prisma.conversion.findUnique({ where: { enquiryId: eid } });
    if (existing) throw badRequest("PENDING_APPROVAL", "A conversion is already waiting for approval");
    const b = z.object({
      courseId: id, batchOrStart: z.string().trim().max(120).optional(), batchStartDate: z.coerce.date().optional().nullable(),
      feeAgreed: z.number().positive(), discount: z.number().min(0).default(0),
      paymentMode: z.enum(["FULL", "EMI", "EMI_2", "EMI_3", "EMI_4", "NOT_DECIDED"]), emiCount: z.number().int().min(2).max(12).optional().nullable(),
      emiType: z.enum(["IN_HOUSE", "FINANCE_PARTNER"]).optional().nullable(),
      registrationAmount: z.number().min(0).default(0), registeredAt: z.coerce.date().optional(),
      followupById: id.optional().nullable(), creditSplitPct: z.number().int().min(0).max(100).optional().nullable(),
    }).parse(req.body);
    // older app builds sent EMI_2..EMI_4; normalise to EMI + count
    const legacy = /^EMI_(\d+)$/.exec(b.paymentMode);
    const paymentMode = legacy ? "EMI" : (b.paymentMode as "FULL" | "EMI" | "NOT_DECIDED");
    const { conv, needsApproval } = await createConversion(ctx, e, {
      courseId: b.courseId, batchOrStart: b.batchOrStart, batchStartDate: b.batchStartDate ?? null,
      feeRupees: b.feeAgreed, discountRupees: b.discount, registrationRupees: b.registrationAmount, registeredAt: b.registeredAt ?? null,
      paymentMode, emiCount: legacy ? Number(legacy[1]) : b.emiCount ?? null, emiType: b.emiType ?? null,
      closedById: ctx.user.id, salesRepId: ctx.user.id, followupById: b.followupById ?? null, creditSplitPct: b.creditSplitPct ?? null,
    });
    return { conversionId: conv.id, pendingApproval: needsApproval };
  });

  app.post("/conversions/:id/approve", async (req) => {
    const ctx = await ctxOf(req);
    if (!atLeast(ctx.user, "SALES_MANAGER")) throw forbidden("Only a manager can approve conversions");
    const { id: cid } = z.object({ id }).parse(req.params);
    const conv = await prisma.conversion.findUnique({ where: { id: cid } });
    if (!conv) throw notFound("Conversion");
    await loadEnquiryForUser(ctx, conv.enquiryId);
    if (conv.approvedAt) return { ok: true };
    await prisma.conversion.update({ where: { id: cid }, data: { approvedById: ctx.user.id, approvedAt: new Date() } });
    await logActivity(conv.enquiryId, ctx.user.id, "conversion", "Conversion approved");
    await completeEnrolment(conv.enquiryId, ctx.user.id);
    return { ok: true };
  });

  // ---- founder: delete test or wrong leads (kept in the database, left out everywhere; can be brought back) ----
  const founderOnly = (ctx: { user: Parameters<typeof isFounder>[0] }) => {
    if (!isFounder(ctx.user)) throw forbidden("Only the founder can delete leads");
  };
  app.post("/enquiries/delete", async (req) => {
    const ctx = await ctxOf(req);
    founderOnly(ctx);
    const b = z.object({ enquiryIds: z.array(z.string().uuid()).min(1).max(500) }).parse(req.body);
    const leads = await prisma.enquiry.findMany({
      where: { id: { in: b.enquiryIds }, organizationId: ctx.orgId, deletedAt: null },
      select: { id: true, contact: { select: { name: true, phone: true } } },
    });
    const ids = leads.map((l) => l.id);
    const now = new Date();
    await prisma.enquiry.updateMany({ where: { id: { in: ids } }, data: { deletedAt: now } });
    await prisma.notification.updateMany({ where: { enquiryId: { in: ids }, readAt: null }, data: { readAt: now } });
    await audit(req, {
      action: "leads_deleted", entity: "enquiry", entityId: ids.length === 1 ? ids[0] : undefined,
      summary: `${ids.length} lead${ids.length === 1 ? "" : "s"} deleted: ${leads.slice(0, 10).map((l) => l.contact.name).join(", ")}${ids.length > 10 ? "…" : ""}`,
      detail: { leads: leads.map((l) => ({ id: l.id, name: l.contact.name, phone: l.contact.phone })) },
    });
    return { deleted: ids.length };
  });

  /** Leads the founder deleted (newest first), to bring one back if it was deleted by mistake. */
  app.get("/enquiries/deleted", async (req) => {
    const ctx = await ctxOf(req);
    founderOnly(ctx);
    return prisma.enquiry.findMany({
      where: { organizationId: ctx.orgId, deletedAt: { not: null }, archivedAt: null },
      select: { id: true, deletedAt: true, createdAt: true, stage: true, source: true, contact: { select: { name: true, phone: true } }, course: { select: { name: true } }, owner: { select: { name: true } } },
      orderBy: { deletedAt: "desc" }, take: 200,
    });
  });

  app.post("/enquiries/restore", async (req) => {
    const ctx = await ctxOf(req);
    founderOnly(ctx);
    const b = z.object({ enquiryIds: z.array(z.string().uuid()).min(1).max(500) }).parse(req.body);
    const r = await prisma.enquiry.updateMany({ where: { id: { in: b.enquiryIds }, organizationId: ctx.orgId, deletedAt: { not: null }, archivedAt: null }, data: { deletedAt: null } });
    await audit(req, { action: "leads_restored", entity: "enquiry", entityId: b.enquiryIds.length === 1 ? b.enquiryIds[0] : undefined, summary: `${r.count} deleted lead${r.count === 1 ? "" : "s"} brought back`, detail: { enquiryIds: b.enquiryIds } });
    return { restored: r.count };
  });

  app.get("/conversions/pending", async (req) => {
    const ctx = await ctxOf(req);
    if (!atLeast(ctx.user, "SALES_MANAGER")) return [];
    return prisma.conversion.findMany({
      where: { approvedAt: null, enquiry: await enquiryScope(ctx) },
      include: { enquiry: { select: { id: true, contact: { select: { name: true } }, owner: { select: { name: true } } } } },
    });
  });
}

export { RANK };
