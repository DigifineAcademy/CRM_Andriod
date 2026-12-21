import type { FastifyRequest } from "fastify";
import { prisma, type Prisma } from "../db.js";

/** What the request's signed-in user is, set by ctxOf; the history hook reads it after the reply. */
export interface AuditInfo { userId: string; orgId?: string; sessionId?: string; done?: boolean }
declare module "fastify" {
  interface FastifyRequest { audit?: AuditInfo }
}

export const deviceOf = (req: FastifyRequest) => {
  const d = req.headers["x-device"];
  const ua = req.headers["user-agent"];
  return (typeof d === "string" && d ? d : typeof ua === "string" ? ua : "").slice(0, 200) || null;
};

export interface AuditEntry {
  action: string; summary?: string; entity?: string; entityId?: string; detail?: Prisma.InputJsonValue;
  userId?: string | null; orgId?: string | null; sessionId?: string | null;
}

/** Adds a row to user history. Never throws: a history write must not break the action itself. */
export async function audit(req: FastifyRequest | null, e: AuditEntry) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: e.userId !== undefined ? e.userId : req?.audit?.userId ?? null,
        organizationId: e.orgId !== undefined ? e.orgId : req?.audit?.orgId || null,
        sessionId: e.sessionId !== undefined ? e.sessionId : req?.audit?.sessionId ?? null,
        action: e.action, summary: e.summary?.slice(0, 500), entity: e.entity, entityId: e.entityId, detail: e.detail,
        ip: req?.ip ?? null, device: req ? deviceOf(req) : null,
      },
    });
  } catch (err) {
    console.error("User history write failed:", (err as Error).message);
  }
  if (req?.audit) req.audit.done = true;
}

type Pick = (body: any, query: any) => Prisma.InputJsonValue | undefined;
const keys = (...k: string[]): Pick => (b) => {
  if (!b || typeof b !== "object") return undefined;
  const o: Record<string, unknown> = {};
  for (const x of k) if (b[x] !== undefined && b[x] !== null && b[x] !== "") o[x] = b[x];
  return Object.keys(o).length ? (o as Prisma.InputJsonValue) : undefined;
};

/** Actions recorded automatically after a successful request: route → [action, entity, what to keep from the request]. */
const ROUTES: Record<string, [string, string?, Pick?]> = {
  "GET /enquiries/:id": ["lead_viewed", "enquiry"],
  "POST /enquiries": ["lead_added", "enquiry", keys("name", "courseId", "source", "leadDate")],
  "PATCH /enquiries/:id": ["lead_edited", "enquiry", (b) => (b && typeof b === "object" ? { fields: Object.keys(b) } : undefined)],
  "POST /enquiries/:id/stage": ["stage_changed", "enquiry", keys("stage", "lostReason")],
  "POST /enquiries/:id/assign": ["lead_assigned", "enquiry", keys("ownerId")],
  "POST /enquiries/:id/calls": ["call_logged", "enquiry", keys("outcome")],
  "POST /enquiries/:id/notes": ["note_added", "enquiry"],
  "POST /enquiries/:id/tasks": ["step_added", "enquiry", keys("type", "dueAt")],
  "POST /enquiries/:id/details-shared": ["details_shared", "enquiry", keys("items")],
  "POST /enquiries/:id/sessions": ["visit_or_demo_booked", "enquiry", keys("type", "scheduledAt", "mode")],
  "PATCH /sessions/:id": ["visit_or_demo_updated", "session", keys("status", "scheduledAt")],
  "POST /enquiries/:id/whatsapp": ["whatsapp_opened", "enquiry", keys("templateKey")],
  "POST /enquiries/:id/conversion": ["enrolment_recorded", "enquiry", keys("courseId", "paymentMode", "emiCount", "emiType")],
  "POST /conversions/:id/approve": ["enrolment_approved", "conversion"],
  "PATCH /tasks/:id": ["step_updated", "task", keys("status", "dueAt")],
  "PUT /team/:id/hours": ["working_hours_set", "user", keys("date", "start", "end", "off")],
  "GET /team/:id": ["team_member_viewed", "user"],
  "POST /data/link": ["download_link_created", undefined, keys("kind")],
  "POST /reports/inactivity/link": ["inactivity_report_link_created"],
  "POST /visitor-forms": ["visitor_form_filled", undefined, keys("channel", "filledBy", "courseIds")],
  "POST /visitor-links": ["visitor_link_created", undefined, keys("kind", "channel")],
  "POST /enquiries/:id/registration": ["registration_form_filled", "enquiry", keys("courseId", "emiMonths", "emiThrough", "salesRepId")],
  "GET /reports/audience": ["audience_report_viewed"],
  "GET /collections": ["collections_viewed"],
  "GET /call-lists/:id": ["call_list_viewed", "call_list"],
  "GET /reports/calls": ["calls_report_viewed"],
};
/** Not worth a history row (the app calls these in the background) or recorded by the route itself. */
const SKIP = new Set([
  "POST /me/heartbeat", "POST /me/push-token", "POST /notifications/read", "POST /auth/logout",
  "POST /call-lists", "POST /call-lists/:id/reassign", "DELETE /call-lists/:id", "POST /enquiries/bulk-assign", "POST /enquiries/move-owner", "POST /call-lists/preview",
  "POST /admin/form-fields", "PATCH /admin/form-fields/:id", "POST /admin/form-fields/:id/move",
  "POST /conversions/:id/status", "PATCH /conversions/:id/loan", "PUT /conversions/:id/schedule", "POST /installments/:id/payment",
  "POST /admin/users", "PATCH /admin/users/:id", "POST /data/import", "POST /conversions/:id/resend-email", "POST /auth/check-password",
]);

/** onResponse hook: records every successful change, and lead and team-member views, in user history. */
export async function auditHook(req: FastifyRequest, reply: { statusCode: number }) {
  const a = req.audit;
  if (!a || a.done || reply.statusCode >= 400) return;
  const route = `${req.method} ${req.routeOptions?.url ?? req.url}`;
  if (SKIP.has(route)) return;
  const known = ROUTES[route];
  if (!known && req.method === "GET") return;
  const params = (req.params ?? {}) as Record<string, string>;
  await audit(req, {
    action: known?.[0] ?? route.toLowerCase(), entity: known?.[1], entityId: params.id,
    detail: known?.[2]?.(req.body, req.query),
  });
}
