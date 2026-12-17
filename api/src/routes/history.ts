import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { isFounder, RANK, requirePermission, visibleUserIds, type Ctx } from "../lib/access.js";
import { audit } from "../lib/audit.js";

/** Plain-English names for history actions; anything else is shown as stored. */
export const ACTION_LABELS: Record<string, string> = {
  signed_in: "Signed in", signed_out: "Signed out", signed_out_idle: "Signed out (24 hours without activity)",
  sign_in_failed: "Sign-in failed (wrong email or password)", sign_in_code_sent: "Sign-in code emailed",
  sign_in_code_resent: "Sign-in code emailed again", sign_in_code_wrong: "Wrong sign-in code", sign_in_code_locked: "Sign-in blocked after 5 wrong codes",
  lead_viewed: "Opened a lead", lead_added: "Added a lead", lead_edited: "Edited a lead", stage_changed: "Changed a lead's stage",
  lead_assigned: "Reassigned a lead", call_logged: "Logged a call", note_added: "Added a note", step_added: "Added a next step",
  step_updated: "Updated a step", details_shared: "Shared details", visit_or_demo_booked: "Booked a visit or demo",
  visit_or_demo_updated: "Updated a visit or demo", whatsapp_opened: "Opened WhatsApp", enrolment_recorded: "Recorded an enrolment",
  enrolment_approved: "Approved an enrolment", working_hours_set: "Set working hours", team_member_viewed: "Opened a team member",
  download_link_created: "Started a download", inactivity_report_link_created: "Started the inactivity report download",
  inactivity_report_downloaded: "Downloaded the inactivity report", import: "Imported leads", export: "Exported data",
  user_created: "Added a user", user_updated: "Edited a user", access_changed: "Changed someone's access", password_reset: "Reset a password",
  user_history_viewed: "Opened user history", visitor_form_filled: "Filled a visitor form", visitor_form_public: "Visitor form filled through a link",
  visitor_link_created: "Made a visitor form link", registration_form_filled: "Filled a registration form", enrolment_email_sent: "Sent the enrolment email again",
  audience_report_viewed: "Opened the audience report", collections_viewed: "Opened EMI collections",
  enrolment_status_changed: "Changed an enrolment's status", loan_status_changed: "Changed a loan status",
  emi_schedule_changed: "Changed an EMI schedule", emi_payment_recorded: "Recorded an EMI payment",
  call_list_created: "Made a call list", call_list_reassigned: "Moved pending calls to others", call_list_cancelled: "Cancelled a call list",
  leads_bulk_assigned: "Reassigned leads in bulk", form_field_added: "Added a form field", form_field_changed: "Changed a form field", leads_moved: "Moved someone's leads to others", call_list_viewed: "Opened a call list", calls_report_viewed: "Opened the calls report",
};

/** Filters on the history screen. */
const GROUPS: Record<string, string[]> = {
  signin: ["signed_in", "signed_out", "signed_out_idle", "sign_in_failed", "sign_in_code_sent", "sign_in_code_resent", "sign_in_code_wrong", "sign_in_code_locked"],
  leads: ["lead_viewed", "lead_added", "lead_edited", "stage_changed", "lead_assigned", "call_logged", "note_added", "step_added", "step_updated",
    "details_shared", "visit_or_demo_booked", "visit_or_demo_updated", "whatsapp_opened", "enrolment_recorded", "enrolment_approved",
    "visitor_form_filled", "visitor_form_public", "registration_form_filled", "enrolment_email_sent",
    "enrolment_status_changed", "loan_status_changed", "emi_schedule_changed", "emi_payment_recorded",
    "call_list_created", "call_list_reassigned", "call_list_cancelled", "leads_bulk_assigned", "leads_moved"],
  admin: ["user_created", "user_updated", "access_changed", "password_reset", "import", "export", "download_link_created",
    "inactivity_report_downloaded", "inactivity_report_link_created", "user_history_viewed", "working_hours_set"],
};

/** People whose history this viewer may see: the founder sees everyone; others see themselves and people below their role in their view. */
async function viewablePeople(ctx: Ctx) {
  if (isFounder(ctx.user)) {
    return prisma.user.findMany({ where: { deletedAt: null }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
  }
  const ids = await visibleUserIds(ctx);
  const people = await prisma.user.findMany({
    where: { deletedAt: null, organizations: { some: { organizationId: ctx.orgId } }, ...(ids ? { id: { in: ids } } : {}) },
    select: { id: true, name: true, role: true }, orderBy: { name: "asc" },
  });
  return people.filter((p) => p.id === ctx.user.id || RANK[p.role] < RANK[ctx.user.role]);
}

export async function historyRoutes(app: FastifyInstance) {
  app.get("/history", async (req) => {
    const ctx = await ctxOf(req);
    requirePermission(ctx.user, "canViewHistory");
    const q = z.object({
      userId: z.string().uuid().optional(), action: z.string().max(60).optional(), group: z.enum(["signin", "leads", "admin"]).optional(),
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      before: z.string().max(80).optional(), // cursor: "<ISO time>|<id>" of the last row shown
      limit: z.coerce.number().int().min(1).max(200).default(50),
    }).parse(req.query);
    const people = await viewablePeople(ctx);
    const allowed = new Set(people.map((p) => p.id));
    if (q.userId && !allowed.has(q.userId)) return { items: [], people, next: null };
    const where: Prisma.AuditLogWhereInput = { userId: q.userId ?? (isFounder(ctx.user) ? undefined : { in: [...allowed] }) };
    if (q.action) where.action = q.action;
    else if (q.group) where.action = { in: GROUPS[q.group] };
    if (q.from || q.to) {
      where.createdAt = {
        ...(q.from ? { gte: new Date(`${q.from}T00:00:00+05:30`) } : {}),
        ...(q.to ? { lte: new Date(`${q.to}T23:59:59.999+05:30`) } : {}),
      };
    }
    if (q.before) {
      const [t, id] = q.before.split("|");
      const at = new Date(t);
      if (!Number.isNaN(at.getTime())) {
        where.AND = [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: id ?? "" } }] }];
      }
    }
    const rows = await prisma.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: q.limit + 1 });
    const page = rows.slice(0, q.limit);
    const next = rows.length > q.limit ? `${page[page.length - 1].createdAt.toISOString()}|${page[page.length - 1].id}` : null;

    // names for the people and leads the rows point at
    const userIds = new Set(page.map((r) => r.userId).filter(Boolean) as string[]);
    page.forEach((r) => r.entity === "user" && r.entityId && userIds.add(r.entityId));
    const leadIds = [...new Set(page.filter((r) => r.entity === "enquiry" && r.entityId).map((r) => r.entityId!))];
    const [users, leads] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, name: true } }),
      prisma.enquiry.findMany({ where: { id: { in: leadIds } }, select: { id: true, contact: { select: { name: true } }, course: { select: { name: true } } } }),
    ]);
    const userName = new Map(users.map((u) => [u.id, u.name]));
    const leadName = new Map(leads.map((l) => [l.id, `${l.contact.name}${l.course ? ` · ${l.course.name}` : ""}`]));

    if (!q.before) await audit(req, { action: "user_history_viewed", entity: q.userId ? "user" : undefined, entityId: q.userId });
    return {
      people,
      next,
      items: page.map((r) => ({
        id: r.id, at: r.createdAt, userId: r.userId, person: r.userId ? userName.get(r.userId) ?? "Unknown" : r.entityId ?? "Unknown",
        action: r.action, label: ACTION_LABELS[r.action] ?? r.action, summary: r.summary,
        about: r.entity === "enquiry" ? leadName.get(r.entityId ?? "") ?? null : r.entity === "user" ? userName.get(r.entityId ?? "") ?? null : null,
        enquiryId: r.entity === "enquiry" ? r.entityId : null,
        detail: r.detail, ip: r.ip, device: r.device,
      })),
    };
  });
}
