import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { atLeast, enquiryScope, loadEnquiryForUser, RANK } from "../lib/access.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import {
  intakeEnquiry, moveStage, refreshEnquiry, logActivity, createTask, cancelOpenTasks, queueAdEvents,
  stageRank, isOpen, SALES_SOURCES,
} from "../lib/enquiry-service.js";
import { render, waLink, formatIst } from "../lib/templates.js";
import { addDays, addMinutes, nextWorkingDayAt } from "../lib/time.js";
import { normalisePhone } from "../lib/phone.js";
import { managersOf, notify } from "../lib/activity.js";
import { resolveRange } from "../lib/range.js";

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
    }).parse(req.body);
    let ownerId: string | null = null;
    if (b.ownerId && atLeast(ctx.user, "SALES_LEAD")) ownerId = b.ownerId;
    else if (b.assignToMe && ["SALES_EXECUTIVE", "SALES_INTERN", "SALES_LEAD"].includes(ctx.user.role)) ownerId = ctx.user.id;
    const res = await intakeEnquiry(ctx.orgId, { ...b, email: b.email || null, ownerId }, ctx.user.id);
    reply.status(res.duplicate ? 200 : 201);
    return { id: res.enquiry.id, duplicate: res.duplicate, ownerId: res.enquiry.ownerId };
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
        tasks: { where: { status: "OPEN" }, orderBy: { dueAt: "asc" } },
        conversion: { include: { installments: { orderBy: { dueDate: "asc" } } } },
      },
    });
    const userIds = [...new Set([
      ...e.notes.map((n) => n.authorId), ...e.activities.map((a) => a.userId).filter(Boolean) as string[],
      ...(e.conversion ? [e.conversion.closedById, e.conversion.followupById].filter(Boolean) as string[] : []),
    ])];
    const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
    const otherEnquiries = await prisma.enquiry.findMany({
      where: { contactId: e.contactId, id: { not: e.id }, deletedAt: null },
      select: { id: true, stage: true, createdAt: true, course: { select: { name: true } }, owner: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    const messages = await prisma.message.findMany({ where: { contactId: e.contactId }, orderBy: { openedAt: "desc" }, take: 30 });
    return { ...e, otherEnquiries, messages, userNames: Object.fromEntries(users.map((u) => [u.id, u.name])) };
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
    if (!atLeast(ctx.user, "SALES_LEAD")) throw forbidden("Only a sales lead or manager can reassign");
    const { id: eid } = z.object({ id }).parse(req.params);
    const e = await loadEnquiryForUser(ctx, eid);
    const { ownerId } = z.object({ ownerId: id }).parse(req.body);
    const member = await prisma.userOrganization.findUnique({ where: { userId_organizationId: { userId: ownerId, organizationId: ctx.orgId } } });
    if (!member) throw badRequest("NOT_IN_ORG", "That person is not in this organization");
    await prisma.enquiry.update({ where: { id: eid }, data: { ownerId, ownerLockedUntil: addDays(new Date(), 30) } });
    await prisma.task.updateMany({ where: { enquiryId: eid, status: "OPEN" }, data: { assigneeId: ownerId } });
    await logActivity(eid, ctx.user.id, "assignment", "Reassigned", { ownerId: e.ownerId }, { ownerId });
    if (ownerId !== ctx.user.id) {
      const c = await prisma.contact.findUnique({ where: { id: e.contactId }, select: { name: true } });
      await notify([ownerId], { type: "new_lead", title: "Lead assigned to you", body: `${c?.name ?? "A lead"} was assigned to you by ${ctx.user.name}`, enquiryId: eid });
    }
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
      next: z.object({ type: z.enum(TASK_TYPES), dueAt: z.coerce.date() }).optional(),
    }).parse(req.body);
    if (b.outcome === "CONNECTED" && !b.note) throw badRequest("NOTE_REQUIRED", "Add a short note (or voice note) for this call");
    const now = new Date();
    const callNumber = (await prisma.note.count({ where: { enquiryId: eid, callNumber: { not: null } } })) + 1;
    if (b.note || b.outcome !== "CONNECTED") {
      await prisma.note.create({
        data: { enquiryId: eid, authorId: ctx.user.id, callNumber, body: b.note || `Call ${callNumber}: ${b.outcome.replace("_", " ").toLowerCase()}` },
      });
    }
    await logActivity(eid, ctx.user.id, "call", `Call ${callNumber}: ${b.outcome}`);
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
    if (b.next) await createTask(e, b.next.type, b.next.dueAt, { createdBy: ctx.user.id });
    else if (b.outcome !== "CONNECTED" && b.outcome !== "WRONG_NUMBER" && isOpen(e.stage)) {
      await createTask(e, "CALLBACK", addMinutes(now, 120), { title: "Try calling again", templateKey: "intro" });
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
    const b = z.object({ type: z.enum(TASK_TYPES), dueAt: z.coerce.date(), title: z.string().trim().max(200).optional(), templateKey: z.string().optional() }).parse(req.body);
    const task = await createTask(e, b.type, b.dueAt, { title: b.title, templateKey: b.templateKey, createdBy: ctx.user.id });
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
    if (twoHours.getTime() > Date.now()) await createTask(e, type, twoHours, { title: `${isDemo ? "Demo" : "Visit"} in 2 hours: send reminder`, templateKey: tpl });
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
        title: isDemo ? "Decision call after demo" : "Follow-up call after visit", templateKey: "thank_you",
      });
    } else if (b.status === "NO_SHOW") {
      await createTask(e, "NO_SHOW_RECOVERY", addMinutes(now, 120), { templateKey: "no_show" });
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
      include: { contact: true, course: true, branch: true, owner: true, sessions: { where: { status: "SCHEDULED" }, orderBy: { scheduledAt: "asc" }, take: 1, include: { branch: true } } },
    });
    let text = b.body ?? "";
    if (!b.body && b.templateKey) {
      const tpl = await prisma.template.findUnique({ where: { organizationId_key: { organizationId: ctx.orgId, key: b.templateKey } } });
      if (!tpl) throw notFound("Template");
      const nextSession = e.sessions[0];
      const branch = nextSession?.branch ?? e.branch;
      text = render(tpl.body, {
        first_name: e.contact.name.split(/\s+/)[0], course: e.course?.name ?? "", branch: branch?.name ?? "",
        branch_address: branch?.address ?? "", map_url: branch?.mapUrl ?? "",
        session_time: nextSession ? formatIst(nextSession.scheduledAt) : "", counsellor: ctx.user.name.split(/\s+/)[0],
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
    if (b.discount > b.feeAgreed) throw badRequest("DISCOUNT", "Discount cannot exceed the fee");
    // older app builds sent EMI_2..EMI_4; normalise to EMI + count
    const legacy = /^EMI_(\d+)$/.exec(b.paymentMode);
    const paymentMode = legacy ? "EMI" : (b.paymentMode as "FULL" | "EMI" | "NOT_DECIDED");
    const emiCount = legacy ? Number(legacy[1]) : b.emiCount ?? null;
    if (paymentMode === "EMI" && !emiCount) throw badRequest("EMI_COUNT", "Choose the number of EMIs (2 to 12)");
    if (paymentMode === "EMI" && !b.emiType) throw badRequest("EMI_TYPE", "Choose in-house EMI or finance partner");
    const paise = (r: number) => Math.round(r * 100);
    const finalFee = paise(b.feeAgreed - b.discount);
    const needsApproval = ctx.user.role === "SALES_INTERN";
    const conv = await prisma.conversion.create({
      data: {
        enquiryId: eid, courseId: b.courseId, batchOrStart: b.batchOrStart, batchStartDate: b.batchStartDate ?? null,
        feeAgreed: paise(b.feeAgreed), discount: paise(b.discount), finalFee,
        paymentMode, emiCount: paymentMode === "EMI" ? emiCount : null, emiType: paymentMode === "EMI" ? b.emiType ?? null : null, registrationAmount: paise(b.registrationAmount), registeredAt: b.registeredAt ?? new Date(),
        closedById: ctx.user.id, followupById: b.followupById ?? null, creditSplitPct: b.creditSplitPct ?? null,
        approvedById: needsApproval ? null : ctx.user.id, approvedAt: needsApproval ? null : new Date(),
      },
    });
    const n = paymentMode === "EMI" ? emiCount : null;
    if (n) {
      const rest = finalFee - paise(b.registrationAmount);
      const each = Math.floor(rest / n);
      const start = conv.registeredAt ?? new Date();
      for (let i = 1; i <= n; i++) {
        await prisma.installment.create({ data: { conversionId: conv.id, dueDate: addDays(start, 30 * i), amount: i === n ? rest - each * (n - 1) : each } });
      }
    }
    await logActivity(eid, ctx.user.id, "conversion", needsApproval ? "Conversion submitted for manager approval" : "Converted");
    if (needsApproval) {
      const name = (await prisma.contact.findUnique({ where: { id: e.contactId }, select: { name: true } }))?.name ?? "A student";
      await notify(await managersOf(ctx.user.id), { type: "approval", title: "Enrolment to approve", body: `${ctx.user.name} enrolled ${name}. Tap to approve.`, enquiryId: eid });
    }
    if (!needsApproval) await completeEnrolment(eid, ctx.user.id);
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

  app.get("/conversions/pending", async (req) => {
    const ctx = await ctxOf(req);
    if (!atLeast(ctx.user, "SALES_MANAGER")) return [];
    return prisma.conversion.findMany({
      where: { approvedAt: null, enquiry: await enquiryScope(ctx) },
      include: { enquiry: { select: { id: true, contact: { select: { name: true } }, owner: { select: { name: true } } } } },
    });
  });
}

/** Enrolled: stage, ad-platform event with the fee, referral ask at day 30, close remaining sales tasks. */
async function completeEnrolment(enquiryId: string, userId: string) {
  let e = await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });
  const conv = await prisma.conversion.findUniqueOrThrow({ where: { enquiryId } });
  await cancelOpenTasks(enquiryId);
  e = await moveStage(e, "ENROLLED", userId, { force: true });
  await queueAdEvents(e, "enrolled", conv.finalFee);
  await createTask(e, "REFERRAL_ASK", addDays(new Date(), 30), { templateKey: "referral_ask" });
  if (conv.paymentMode === "NOT_DECIDED") await createTask(e, "CONFIRM_PAYMENT_MODE", addDays(new Date(), 3));
  // Referral tasks stay open after enrolment, so next action reflects them.
  const next = await prisma.task.findFirst({ where: { enquiryId, status: "OPEN" }, orderBy: { dueAt: "asc" } });
  await prisma.enquiry.update({ where: { id: enquiryId }, data: { score: 100, temperature: "HOT", scoreReason: "Enrolled", nextActionType: next?.type ?? null, nextActionAt: next?.dueAt ?? null } });
}

export { RANK };
