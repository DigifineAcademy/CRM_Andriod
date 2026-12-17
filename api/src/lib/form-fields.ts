import { z } from "zod";
import { prisma, type Prisma } from "../db.js";
import { badRequest } from "./errors.js";

export const FORMS = ["visitor", "registration"] as const;
export const FIELD_TYPES = ["text", "long_text", "number", "date", "choice", "yes_no"] as const;
export type Form = (typeof FORMS)[number];

/** Answers to the founder's own fields, sent by the app as { fieldId: value }. */
export const extraInput = z.record(z.string(), z.union([z.string().max(4000), z.number(), z.boolean(), z.null()])).optional().nullable();

export const activeFields = (form: Form) =>
  prisma.formField.findMany({ where: { form, active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, label: true, type: true, options: true, required: true } });

/**
 * Checks the answers against the form's fields and returns what to keep: the label is saved with each answer,
 * so old forms still read correctly after a field is renamed or hidden.
 */
export async function checkExtra(form: Form, input: Record<string, unknown> | null | undefined): Promise<Prisma.InputJsonValue | undefined> {
  const fields = await activeFields(form);
  if (!fields.length) return undefined;
  const out: { fieldId: string; label: string; value: string | number | boolean }[] = [];
  for (const f of fields) {
    let v = input?.[f.id];
    if (typeof v === "string") v = v.trim();
    const empty = v === undefined || v === null || v === "";
    if (empty) {
      if (f.required) throw badRequest("FIELD_REQUIRED", `Fill in "${f.label}"`);
      continue;
    }
    if (f.type === "number") {
      const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
      if (!Number.isFinite(n)) throw badRequest("FIELD", `"${f.label}" must be a number`);
      v = n;
    } else if (f.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw badRequest("FIELD", `"${f.label}" must be a date`);
    } else if (f.type === "yes_no") {
      if (typeof v !== "boolean") v = String(v).toLowerCase() === "yes" || v === "true";
    } else if (f.type === "choice") {
      const opts = (f.options as string[] | null) ?? [];
      if (!opts.includes(String(v))) throw badRequest("FIELD", `Pick one of the choices for "${f.label}"`);
    } else {
      v = String(v).slice(0, f.type === "long_text" ? 4000 : 300);
    }
    out.push({ fieldId: f.id, label: f.label, value: v as string | number | boolean });
  }
  return out.length ? out : undefined;
}
