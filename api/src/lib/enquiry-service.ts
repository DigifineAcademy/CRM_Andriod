import { prisma, Prisma, Stage, TaskType, AdPlatform, type Enquiry } from "../db.js";
import { autoAssignLeads, config } from "../config.js";
import { normalisePhone } from "./phone.js";
import { computeScore } from "./score.js";
import { addDays, addMinutes, istYmd } from "./time.js";
import { badRequest } from "./errors.js";
import { notify } from "./activity.js";

/** Funnel order. LOST sits outside the order. */
export const STAGE_ORDER: Stage[] = [
  "NEW", "CONTACTED", "VISIT_SCHEDULED", "VISITED", "DEMO_SCHEDULED", "DEMO_COMPLETED", "ENROLLED",
];
export const stageRank = (s: Stage) => (s === "LOST" ? -1 : STAGE_ORDER.indexOf(s));
export const isOpen = (s: Stage) => s !== "ENROLLED" && s !== "LOST";

const STAGE_TIMESTAMP: Partial<Record<Stage, keyof Enquiry>> = {
  CONTACTED: "contactedAt", VISIT_SCHEDULED: "visitScheduledAt", VISITED: "visitedAt",
  DEMO_SCHEDULED: "demoScheduledAt", DEMO_COMPLETED: "demoCompletedAt", ENROLLED: "enrolledAt", LOST: "lostAt",
};

export const LOST_REASONS = ["Fees", "Location", "Competitor", "Timing", "Not interested", "Other"];

export const SALES_SOURCES = [
  "website", "google_lead_form", "meta_lead_ad", "google_ads", "meta_ads", "chatgpt_ads",
  "whatsapp", "walk_in", "google_meet", "referral", "phone", "csv", "manual",
] as const;

export async function logActivity(
  enquiryId: string, userId: string | null, type: string, summary: string,
  before?: unknown, after?: unknown,
) {
  await prisma.activity.create({
    data: {
      enquiryId, userId, type, summary,
      before: before === undefined ? undefined : (before as Prisma.InputJsonValue),
      after: after === undefined ? undefined : (after as Prisma.InputJsonValue),
    },
  });
}

/** Pick the counsellor with the lowest open load who sells this course. */
export async function pickCounsellor(orgId: string, courseId: string | null, excludeIds: string[] = []) {
  const candidates = await prisma.user.findMany({
    where: {
      active: true, deletedAt: null, id: { notIn: excludeIds },
      role: { in: ["SALES_EXECUTIVE", "SALES_INTERN"] },
      organizations: { some: { organizationId: orgId } },
    },
    select: { id: true, courseSkills: true },
    orderBy: { createdAt: "asc" },
  });
  const skills = (c: { courseSkills: unknown }) => (Array.isArray(c.courseSkills) ? (c.courseSkills as string[]) : []);
  const eligible = candidates.filter((c) => !courseId || skills(c).length === 0 || skills(c).includes(courseId));
  const pool = eligible.length ? eligible : candidates;
  if (!pool.length) {
    const fallback = await prisma.user.findFirst({
      where: { active: true, deletedAt: null, id: { notIn: excludeIds }, role: { in: ["SALES_LEAD", "SALES_MANAGER"] }, organizations: { some: { organizationId: orgId } } },
    });
    return fallback?.id ?? null;
  }
  const loads = await prisma.enquiry.groupBy({
    by: ["ownerId"],
    where: { organizationId: orgId, deletedAt: null, ownerId: { in: pool.map((p) => p.id) }, stage: { notIn: ["ENROLLED", "LOST"] } },
    _count: { _all: true },
  });
  const load = new Map(loads.map((l) => [l.ownerId, l._count._all]));
  return pool.reduce((best, c) => ((load.get(c.id) ?? 0) < (load.get(best.id) ?? 0) ? c : best), pool[0]).id;
}

/** Recompute score, temperature and next action from the enquiry's current records. */
export async function refreshEnquiry(enquiryId: string) {
  const e = await prisma.enquiry.findUniqueOrThrow({
    where: { id: enquiryId },
    include: { sessions: { select: { status: true } }, notes: { select: { body: true } } },
  });
  const s = computeScore(e, e.sessions, e.notes);
  const next = await prisma.task.findFirst({ where: { enquiryId, status: "OPEN" }, orderBy: { dueAt: "asc" } });
  return prisma.enquiry.update({
    where: { id: enquiryId },
    data: {
      score: s.score, temperature: s.temperature, scoreReason: s.reason,
      nextActionType: next?.type ?? null, nextActionAt: next?.dueAt ?? null,
    },
  });
}

const TASK_TITLES: Record<TaskType, string> = {
  FIRST_CALL: "First call", CALLBACK: "Call back", SEND_DETAILS: "Send details", FEE_DISCUSSION: "Fee discussion",
  VISIT_REMINDER: "Visit reminder", DEMO_REMINDER: "Demo reminder", NO_SHOW_RECOVERY: "No-show: rebook",
  DECISION_CALL: "Decision call after demo", REFERRAL_ASK: "Ask for referrals", CONFIRM_PAYMENT_MODE: "Confirm payment mode",
  OTHER: "Follow up",
};

export async function createTask(
  enquiry: Pick<Enquiry, "id" | "ownerId">, type: TaskType, dueAt: Date,
  opts: { title?: string; templateKey?: string; createdBy?: string; assigneeId?: string | null } = {},
) {
  // a step goes to the lead's owner unless someone else is named to make this one call; the lead stays with its owner
  const assigneeId = opts.assigneeId || enquiry.ownerId;
  if (!assigneeId) return null;
  return prisma.task.create({
    data: {
      enquiryId: enquiry.id, assigneeId, type, dueAt,
      title: opts.title ?? TASK_TITLES[type], templateKey: opts.templateKey, createdBy: opts.createdBy ?? "rule",
    },
  });
}

export async function cancelOpenTasks(enquiryId: string, types?: TaskType[]) {
  await prisma.task.updateMany({
    where: { enquiryId, status: "OPEN", ...(types ? { type: { in: types } } : {}) },
    data: { status: "CANCELLED", completedAt: new Date() },
  });
}

/** Queue a stage event for every ad platform this enquiry came from (sent by a later job). */
export async function queueAdEvents(e: Enquiry, eventName: string, valuePaise?: number) {
  const targets: { platform: AdPlatform; clickId: string | null }[] = [];
  if (e.gclid || e.gbraid || e.wbraid) targets.push({ platform: "GOOGLE", clickId: e.gclid ?? e.gbraid ?? e.wbraid });
  if (e.fbclid || e.fbc || ["meta_lead_ad", "meta_ads"].includes(e.source)) targets.push({ platform: "META", clickId: e.fbc ?? e.fbclid });
  if (e.source === "chatgpt_ads" || /chatgpt|openai/i.test(e.utmSource ?? "")) targets.push({ platform: "CHATGPT", clickId: e.otherClickId });
  for (const t of targets) {
    await prisma.adConversionEvent.upsert({
      where: { enquiryId_platform_eventName: { enquiryId: e.id, platform: t.platform, eventName } },
      create: { enquiryId: e.id, platform: t.platform, eventName, eventTime: eventName === "lead" ? e.createdAt : new Date(), valuePaise, clickId: t.clickId },
      update: {},
    });
  }
}

const STAGE_EVENT: Partial<Record<Stage, string>> = {
  CONTACTED: "qualified", VISITED: "visited", DEMO_COMPLETED: "demo_completed",
};

/**
 * Move an enquiry to a stage, stamping the stage date. Only forward moves happen automatically;
 * `force` lets managers move backwards. ENROLLED is set only through the conversion flow.
 */
export async function moveStage(
  e: Enquiry, target: Stage, userId: string | null,
  opts: { force?: boolean; lostReason?: string; lostNote?: string } = {},
): Promise<Enquiry> {
  if (target === e.stage) return e;
  const forward = target === "LOST" || e.stage === "LOST" || stageRank(target) > stageRank(e.stage);
  if (!forward && !opts.force) return e; // never move an enquiry backwards by accident

  const data: Prisma.EnquiryUpdateInput = { stage: target, subStatus: null };
  const ts = STAGE_TIMESTAMP[target];
  if (ts && !e[ts]) (data as Record<string, unknown>)[ts] = new Date();
  if (target === "LOST") {
    if (!opts.lostReason || !LOST_REASONS.includes(opts.lostReason)) {
      throw badRequest("LOST_REASON_REQUIRED", `Pick a lost reason: ${LOST_REASONS.join(", ")}`);
    }
    data.lostReason = opts.lostReason;
    data.lostNote = opts.lostNote ?? null;
    data.lostAt = new Date();
  }
  if (e.stage === "LOST" && target !== "LOST") {
    data.lostReason = null; data.lostNote = null; data.lostAt = null;
  }
  const updated = await prisma.enquiry.update({ where: { id: e.id }, data });
  await logActivity(e.id, userId, "stage_change", `Stage: ${e.stage} → ${target}`, { stage: e.stage }, { stage: target });
  if (target === "LOST") await cancelOpenTasks(e.id);
  const ev = STAGE_EVENT[target];
  if (ev) await queueAdEvents(updated, ev);
  return updated;
}

export interface IntakeInput {
  name: string; phone: string; email?: string | null; city?: string | null;
  courseId?: string | null; branchId?: string | null; mode?: "OFFLINE" | "ONLINE" | "HYBRID";
  preferredStart?: string | null; source: string; campaign?: string | null;
  // utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; utmTerm?: string | null; utmContent?: string | null;
  utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; utmTerm?: string | null; keyword?: string | null; utmContent?: string | null;
  landingPage?: string | null; gclid?: string | null; gbraid?: string | null; wbraid?: string | null;
  fbclid?: string | null; fbp?: string | null; fbc?: string | null; otherClickId?: string | null;
  consentMarketing?: boolean; consentSource?: string | null;
  referredByPhone?: string | null; note?: string | null; ownerId?: string | null;
  /** When the lead came in, if it is being added later. */
  cameInAt?: Date | null;
}

/**
 * Create an enquiry from any source: dedupe the person by phone, route to an owner,
 * create the first-call task, score it and queue the "lead" ad event.
 */
export async function intakeEnquiry(orgId: string, input: IntakeInput, actorId: string | null) {
  input = { ...input };
  const phone = normalisePhone(input.phone);
  if (!phone) throw badRequest("INVALID_PHONE", "Enter a valid 10-digit mobile number");
  const now = new Date();
  const cameInAt = input.cameInAt ?? now;
  const late = istYmd(cameInAt) !== istYmd(now) ? ` (lead date ${istYmd(cameInAt).split("-").reverse().join("/")})` : "";

  let contact = await prisma.contact.findUnique({ where: { organizationId_phone: { organizationId: orgId, phone } } });
  let referrer = null;
  if (input.referredByPhone) {
    const rp = normalisePhone(input.referredByPhone);
    if (rp) referrer = await prisma.contact.findUnique({ where: { organizationId_phone: { organizationId: orgId, phone: rp } } });
  }
  if (!contact) {
    contact = await prisma.contact.create({
      data: {
        organizationId: orgId, name: input.name.trim(), phone, email: input.email || null, city: input.city || null,
        consentMarketing: !!input.consentMarketing, consentSource: input.consentSource ?? input.source,
        consentAt: input.consentMarketing ? now : null, referredByContactId: referrer?.id,
      },
    });
  } else if (!(await prisma.enquiry.count({ where: { contactId: contact.id, deletedAt: null } }))) {
    // a number seen only on hidden (old or test) leads: start afresh with what they typed this time
    contact = await prisma.contact.update({
      where: { id: contact.id },
      data: { name: input.name.trim() || contact.name, email: input.email || contact.email, city: input.city || contact.city },
    });
  } else {
    // a known number: keep the person, and note what they typed this time when it differs
    const typed = [
      input.name.trim() && input.name.trim().toLowerCase() !== contact.name.trim().toLowerCase() ? `name "${input.name.trim()}"` : null,
      input.email && contact.email && input.email.toLowerCase() !== contact.email.toLowerCase() ? `email ${input.email}` : null,
    ].filter(Boolean);
    if (typed.length) input = { ...input, note: [`This number is already in the CRM as ${contact.name}; this time they gave ${typed.join(" and ")}.`, input.note].filter(Boolean).join("\n") };
    contact = await prisma.contact.update({
      where: { id: contact.id },
      data: { email: contact.email ?? (input.email || null), city: contact.city ?? (input.city || null) },
    });
  }

  // Duplicate: an open enquiry for the same course (or no course) already exists → log, don't create.
  const existing = await prisma.enquiry.findFirst({
    where: {
      contactId: contact.id, deletedAt: null, stage: { notIn: ["ENROLLED", "LOST"] },
      OR: [{ courseId: input.courseId ?? null }, { courseId: null }, ...(input.courseId ? [] : [{}])],
    },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    await logActivity(existing.id, actorId, "duplicate", `Enquired again via ${input.source}${late}${input.note ? `: ${input.note}` : ""}`);
    if (!existing.courseId && input.courseId) await prisma.enquiry.update({ where: { id: existing.id }, data: { courseId: input.courseId } });
    return { enquiry: await refreshEnquiry(existing.id), duplicate: true, contact };
  }

  // Owner: explicit (a counsellor's own lead, or chosen by someone who assigns leads). With automatic
  // assignment on: previous owner within lock → referrer's counsellor → least-loaded counsellor.
  // Otherwise the lead waits, unassigned, for the founder, CSO or CFO.
  let ownerId = input.ownerId ?? null;
  const auto = autoAssignLeads();
  if (!ownerId && auto) {
    const prev = await prisma.enquiry.findFirst({
      where: { contactId: contact.id, deletedAt: null, ownerLockedUntil: { gt: now }, owner: { active: true } },
      orderBy: { createdAt: "desc" },
    });
    ownerId = prev?.ownerId ?? null;
  }
  if (!ownerId && auto && referrer) {
    const refEnq = await prisma.enquiry.findFirst({ where: { contactId: referrer.id, owner: { active: true } }, orderBy: { createdAt: "desc" } });
    ownerId = refEnq?.ownerId ?? null;
  }
  if (!ownerId && auto) ownerId = await pickCounsellor(orgId, input.courseId ?? null);

  const enquiry = await prisma.enquiry.create({
    data: {
      organizationId: orgId, contactId: contact.id, courseId: input.courseId || null, branchId: input.branchId || null,
      mode: input.mode ?? "OFFLINE", preferredStart: input.preferredStart || null, ownerId,
      ownerLockedUntil: addDays(now, config.ownerLockDays), source: input.source, campaign: input.campaign || null,
      // utmSource: input.utmSource || null, utmMedium: input.utmMedium || null, utmCampaign: input.utmCampaign || null,
      // utmTerm: input.utmTerm || null, utmContent: input.utmContent || null, landingPage: input.landingPage || null,
      utmSource: input.utmSource || null, utmMedium: input.utmMedium || null, utmCampaign: input.utmCampaign || null,
utmTerm: input.utmTerm || null, keyword: input.keyword || null, utmContent: input.utmContent || null, landingPage: input.landingPage || null,
      gclid: input.gclid || null, gbraid: input.gbraid || null, wbraid: input.wbraid || null,
      fbclid: input.fbclid || null, fbp: input.fbp || null, fbc: input.fbc || null, otherClickId: input.otherClickId || null, createdAt: cameInAt,
    },
  });
  await logActivity(enquiry.id, actorId, "created", `Enquiry created via ${input.source}${late}`);
  if (ownerId) await logActivity(enquiry.id, actorId, "assignment", "Assigned", null, { ownerId });
  if (input.note?.trim()) {
    await prisma.note.create({ data: { enquiryId: enquiry.id, authorId: actorId ?? ownerId ?? "system", body: input.note.trim() } });
  }
  // Walk-ins are already in front of us; everyone else gets a first call within the SLA.
  if (input.source !== "walk_in" && input.source !== "google_meet") {
    await createTask(enquiry, "FIRST_CALL", addMinutes(now, config.firstCallSlaMinutes), { templateKey: "intro" });
  }
  await queueAdEvents(enquiry, "lead");
  if (!ownerId) {
    const course = input.courseId ? await prisma.course.findUnique({ where: { id: input.courseId }, select: { name: true } }) : null;
    await notify(await leadAssigners(orgId), {
      type: "new_lead", title: "New lead to assign", enquiryId: enquiry.id, organizationId: orgId,
      body: `${contact.name}${course ? ` · ${course.name}` : ""} · ${input.source.replace(/_/g, " ")}. Assign it to a counsellor.`,
    });
  }
  if (ownerId && ownerId !== actorId) {
    const course = input.courseId ? await prisma.course.findUnique({ where: { id: input.courseId }, select: { name: true } }) : null;
    await notify([ownerId], {
      type: "new_lead", title: "New lead: call now", enquiryId: enquiry.id,
      body: `${contact.name}${course ? ` · ${course.name}` : ""} · ${input.source.replace(/_/g, " ")}`,
    });
  }
  return { enquiry: await refreshEnquiry(enquiry.id), duplicate: false, contact };
}

/** The founder and everyone switched on for "assign leads" in this organization. */
export async function leadAssigners(orgId: string) {
  const people = await prisma.user.findMany({
    where: { active: true, deletedAt: null, OR: [{ role: "SUPER_ADMIN" }, { canAssignLeads: true }], AND: [{ OR: [{ accessLevel: "ALL" }, { organizations: { some: { organizationId: orgId } } }] }] },
    select: { id: true },
  });
  return people.map((p) => p.id);
}

/**
 * Gives leads to a counsellor: owner, open steps, a first call for leads nobody has worked yet, and one
 * notification for the batch.
 */
export async function assignLeads(leadIds: string[], ownerId: string, by: { id: string; name: string }, orgId: string, how = "Assigned") {
  const leads = await prisma.enquiry.findMany({ where: { id: { in: leadIds } }, select: { id: true, ownerId: true, stage: true, contact: { select: { name: true } } } });
  const moving = leads.filter((l) => l.ownerId !== ownerId);
  for (const l of moving) {
    const e = await prisma.enquiry.update({ where: { id: l.id }, data: { ownerId, ownerLockedUntil: addDays(new Date(), config.ownerLockDays) } });
    await prisma.task.updateMany({ where: { enquiryId: l.id, status: "OPEN" }, data: { assigneeId: ownerId } });
    // a lead nobody has called yet gets its first call now
    if (isOpen(e.stage) && !(await prisma.task.count({ where: { enquiryId: l.id, status: "OPEN" } }))) {
      await createTask(e, e.stage === "NEW" ? "FIRST_CALL" : "CALLBACK", addMinutes(new Date(), config.firstCallSlaMinutes), { templateKey: "intro" });
    }
    await logActivity(l.id, by.id, "assignment", l.ownerId ? how.replace("Assigned", "Reassigned") : how, { ownerId: l.ownerId }, { ownerId });
    await refreshEnquiry(l.id);
  }
  if (moving.length && ownerId !== by.id) {
    await notify([ownerId], {
      type: "new_lead", organizationId: orgId, enquiryId: moving.length === 1 ? moving[0].id : undefined,
      title: moving.length === 1 ? "Lead assigned to you" : `${moving.length} leads assigned to you`,
      body: moving.length === 1 ? `${moving[0].contact.name} was assigned to you by ${by.name}. Call them now.` : `${by.name} assigned you ${moving.length} leads. Open Leads to start calling.`,
    });
  }
  return { moved: moving.length, unchanged: leads.length - moving.length };
}
