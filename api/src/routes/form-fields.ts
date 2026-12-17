import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { ctxOf } from "../app.js";
import { isFounder } from "../lib/access.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { audit } from "../lib/audit.js";
import { activeFields, FIELD_TYPES, FORMS } from "../lib/form-fields.js";

const fieldBody = z.object({
  form: z.enum(FORMS), label: z.string().trim().min(1, "Type the label").max(200), type: z.enum(FIELD_TYPES),
  options: z.array(z.string().trim().min(1).max(120)).max(50).optional().nullable(), required: z.boolean().default(false),
});

export async function formFieldRoutes(app: FastifyInstance) {
  /** The extra fields a form shows (anyone signed in). */
  app.get("/form-fields", async (req) => {
    await ctxOf(req, { org: false });
    const { form } = z.object({ form: z.enum(FORMS) }).parse(req.query);
    return activeFields(form);
  });

  // ---- founder: manage the fields ----------------------------------------------------
  const founderOnly = async (req: any) => {
    const ctx = await ctxOf(req, { org: false });
    if (!isFounder(ctx.user)) throw forbidden("Only the founder can change the forms");
    return ctx;
  };

  app.get("/admin/form-fields", async (req) => {
    await founderOnly(req);
    const { form } = z.object({ form: z.enum(FORMS) }).parse(req.query);
    return prisma.formField.findMany({ where: { form }, orderBy: [{ active: "desc" }, { position: "asc" }, { createdAt: "asc" }] });
  });

  app.post("/admin/form-fields", async (req, reply) => {
    await founderOnly(req);
    const b = fieldBody.parse(req.body);
    if (b.type === "choice" && (b.options?.length ?? 0) < 2) throw badRequest("OPTIONS", "Give a dropdown at least two choices");
    const last = await prisma.formField.aggregate({ where: { form: b.form }, _max: { position: true } });
    const f = await prisma.formField.create({
      data: { form: b.form, label: b.label, type: b.type, options: b.type === "choice" ? [...new Set(b.options)] : undefined, required: b.required, position: (last._max.position ?? 0) + 1 },
    });
    await audit(req, { action: "form_field_added", entity: "form_field", entityId: f.id, summary: `${b.form} form: added "${b.label}" (${b.type})` });
    reply.status(201);
    return f;
  });

  app.patch("/admin/form-fields/:id", async (req) => {
    await founderOnly(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const old = await prisma.formField.findUnique({ where: { id } });
    if (!old) throw notFound("Field");
    const b = fieldBody.omit({ form: true }).partial().extend({ active: z.boolean().optional() }).parse(req.body);
    const type = b.type ?? old.type;
    const options = b.options ?? (old.options as string[] | null);
    if (type === "choice" && (options?.length ?? 0) < 2) throw badRequest("OPTIONS", "Give a dropdown at least two choices");
    const f = await prisma.formField.update({
      where: { id },
      data: { label: b.label, type: b.type, required: b.required, active: b.active, options: type === "choice" ? [...new Set(options ?? [])] : undefined },
    });
    await audit(req, { action: "form_field_changed", entity: "form_field", entityId: id, summary: `${old.form} form: "${old.label}" ${b.active === false ? "hidden" : b.active === true ? "shown again" : "changed"}` });
    return f;
  });

  /** Moves a field one place up or down. */
  app.post("/admin/form-fields/:id/move", async (req) => {
    await founderOnly(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { direction } = z.object({ direction: z.enum(["up", "down"]) }).parse(req.body);
    const f = await prisma.formField.findUnique({ where: { id } });
    if (!f) throw notFound("Field");
    const all = await prisma.formField.findMany({ where: { form: f.form }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    const i = all.findIndex((x) => x.id === id), j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= all.length) return { ok: true };
    [all[i], all[j]] = [all[j], all[i]];
    for (const [k, x] of all.entries()) if (x.position !== k + 1) await prisma.formField.update({ where: { id: x.id }, data: { position: k + 1 } });
    return { ok: true };
  });
}
