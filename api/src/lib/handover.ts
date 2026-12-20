import { prisma } from "../db.js";
import type { Ctx } from "./access.js";
import { badRequest } from "./errors.js";
import { notify } from "./activity.js";
import { logActivity } from "./enquiry-service.js";
import { formatIst } from "./templates.js";

/** Someone who may take one call (step) on a lead: any active member of this organization. */
export async function stepTaker(ctx: Ctx, userId: string) {
  const m = await prisma.userOrganization.findUnique({
    where: { userId_organizationId: { userId, organizationId: ctx.orgId } },
    include: { user: { select: { id: true, name: true, active: true, deletedAt: true } } },
  });
  if (!m || !m.user.active || m.user.deletedAt) throw badRequest("ASSIGNEE", "Pick an active team member of this organization");
  return m.user;
}

/** Notes on the lead and tells the person when a call is handed to someone other than the lead's owner. */
export async function stepHandedOver(ctx: Ctx, task: { id: string; enquiryId: string; title: string; dueAt: Date; assigneeId: string }, ownerId: string | null) {
  const [to, owner, lead] = await Promise.all([
    prisma.user.findUnique({ where: { id: task.assigneeId }, select: { name: true } }),
    ownerId ? prisma.user.findUnique({ where: { id: ownerId }, select: { name: true } }) : null,
    prisma.enquiry.findUnique({ where: { id: task.enquiryId }, select: { contact: { select: { name: true } } } }),
  ]);
  const keeps = owner ? `; the lead stays with ${owner.name}` : "";
  await logActivity(task.enquiryId, ctx.user.id, "task", `${task.title} at ${formatIst(task.dueAt)} given to ${to?.name ?? "a colleague"}${keeps}`);
  if (task.assigneeId !== ctx.user.id) {
    await notify([task.assigneeId], {
      type: "step_handed", title: `Call ${lead?.contact.name ?? "a lead"} for ${ctx.user.name}`,
      body: `${task.title} at ${formatIst(task.dueAt)}${owner ? `. The lead stays with ${owner.name}` : ""}`, enquiryId: task.enquiryId,
    });
  }
}
