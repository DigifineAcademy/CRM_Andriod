import nodemailer, { type Transporter } from "nodemailer";
import { mailConfig } from "../config.js";
import { HttpError } from "./errors.js";

export interface Mail { to: string; subject: string; text: string; html?: string; bcc?: string }

/** Emails "sent" while email is not configured (development and tests). Newest last. */
export const outbox: Mail[] = [];

let transport: Transporter | null = null;
let transportKey = "";

/** Sends an email from the CRM mailbox. Without email settings, outside production, it is printed to the server log instead. */
export async function sendMail(m: Mail): Promise<{ delivered: boolean }> {
  const c = mailConfig();
  if (!c.configured) {
    if (process.env.NODE_ENV === "production") throw new HttpError(503, "EMAIL_NOT_SET_UP", "Email is not set up on the server yet");
    outbox.push(m);
    if (outbox.length > 200) outbox.shift();
    if (process.env.NODE_ENV !== "test") console.log(`\n[email not configured — would send]\nTo: ${m.to}\nSubject: ${m.subject}\n\n${m.text}\n`);
    return { delivered: false };
  }
  const key = `${c.host}:${c.port}:${c.user}:${c.pass}`;
  if (!transport || key !== transportKey) {
    transport = nodemailer.createTransport({ host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass } });
    transportKey = key;
  }
  try {
    await transport.sendMail({ from: c.from, to: m.to, bcc: m.bcc, subject: m.subject, text: m.text, html: m.html });
  } catch (e: any) {
    console.error("Email failed:", e?.message);
    throw new HttpError(502, "EMAIL_FAILED", "The email could not be sent. Try again in a minute.");
  }
  return { delivered: true };
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** Simple branded email layout: a heading, paragraphs, and an optional highlighted box. */
export function layout(title: string, paragraphs: string[], highlight?: string, extraHtml = "") {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;color:#1f1f2e">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:8px">
<tr><td style="background:#393959;color:#ffffff;padding:16px 24px;border-radius:8px 8px 0 0;font-size:18px;font-weight:bold">Digifine Academy</td></tr>
<tr><td style="padding:24px">
<h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>
${highlight ? `<div style="font-size:32px;letter-spacing:8px;font-weight:bold;background:#f0f0f5;border-radius:6px;padding:14px;text-align:center;margin:0 0 16px">${esc(highlight)}</div>` : ""}
${paragraphs.map((p) => `<p style="font-size:15px;line-height:22px;margin:0 0 12px">${esc(p)}</p>`).join("\n")}
${extraHtml}
</td></tr></table></td></tr></table></body></html>`;
}

export const maskEmail = (email: string) => {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}${"*".repeat(Math.max(1, name.length - 2))}@${domain}`;
};
