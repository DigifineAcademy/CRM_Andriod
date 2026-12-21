import type { FastifyInstance, FastifyRequest } from "fastify";
import { OLD_MENU, templateMenu } from "../lib/templates.js";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { config, loginCodeRequired } from "../config.js";
import { audit, deviceOf } from "../lib/audit.js";
import { layout, maskEmail, sendMail } from "../lib/mail.js";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { ctxOf } from "../app.js";
import { authUserOf, RANK } from "../lib/access.js";
import { LOST_REASONS, SALES_SOURCES } from "../lib/enquiry-service.js";

async function orgsFor(userId: string, accessLevel: string) {
  if (accessLevel === "ALL") return prisma.organization.findMany({ select: { id: true, name: true, code: true }, orderBy: { name: "asc" } });
  const rows = await prisma.userOrganization.findMany({ where: { userId }, include: { organization: { select: { id: true, name: true, code: true } } } });
  return rows.map((r) => r.organization).sort((a, b) => a.name.localeCompare(b.name));
}

type UserRow = NonNullable<Awaited<ReturnType<typeof prisma.user.findFirst>>>;
const publicUser = (u: UserRow) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, rank: RANK[u.role], accessLevel: u.accessLevel,
  permissions: authUserOf(u).perms, emailVerified: !!u.emailVerifiedAt,
});

const CODE_MINUTES = 10, CODE_TRIES = 5, RESEND_SECONDS = 30, MAX_SENDS = 5;
const hashCode = (challengeId: string, code: string) => createHash("sha256").update(`${challengeId}:${code}:${config.jwtSecret}`).digest("hex");
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

async function emailCode(u: UserRow, code: string, device: string | null) {
  const where = device ? ` from ${device.slice(0, 80)}` : "";
  await sendMail({
    to: u.email,
    subject: `${code} is your Digifine CRM sign-in code`,
    text: `Hi ${u.name.split(/\s+/)[0]},\n\nYour Digifine CRM sign-in code is ${code}. It expires in ${CODE_MINUTES} minutes.\n\nSomeone is signing in to your account${where}. If this was not you, do not share this code and tell the founder.\n\nDigifine Academy`,
    html: layout("Your sign-in code", [
      `Hi ${u.name.split(/\s+/)[0]}, enter this code in the CRM to finish signing in. It expires in ${CODE_MINUTES} minutes.`,
      `Someone is signing in to your account${where}. If this was not you, do not share this code and tell the founder.`,
    ], code),
  });
}

export async function authRoutes(app: FastifyInstance) {
  /** Starts a signed-in session for this device and returns what the app needs. */
  async function startSession(req: FastifyRequest, u: UserRow, via: string) {
    const session = await prisma.loginSession.create({
      data: { userId: u.id, ip: req.ip, device: deviceOf(req), userAgent: String(req.headers["user-agent"] ?? "").slice(0, 400) || null },
    });
    await audit(req, { action: "signed_in", userId: u.id, sessionId: session.id, orgId: null, summary: via });
    return {
      token: app.jwt.sign({ sub: u.id, sid: session.id }),
      user: publicUser(u),
      organizations: await orgsFor(u.id, u.accessLevel),
    };
  }

  app.post("/auth/login", async (req) => {
    const body = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }).parse(req.body);
    const user = await prisma.user.findFirst({ where: { email: body.email, active: true, deletedAt: null } });
    // 10 wrong passwords from the same network in 15 minutes pause sign-in there (a correct sign-in resets the count)
    const lastOk = user ? await prisma.auditLog.findFirst({ where: { userId: user.id, action: "signed_in" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }) : null;
    const since = new Date(Math.max(Date.now() - 15 * 60_000, lastOk?.createdAt.getTime() ?? 0));
    const recentFails = await prisma.auditLog.count({ where: { action: "sign_in_failed", entityId: body.email, ip: req.ip, createdAt: { gt: since } } });
    if (recentFails >= 10) throw new HttpError(429, "TOO_MANY_TRIES", "Too many wrong passwords. Wait 15 minutes and try again.");
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      await audit(req, { action: "sign_in_failed", userId: user?.id ?? null, entity: "email", entityId: body.email, summary: "Wrong email or password" });
      throw new HttpError(401, "BAD_CREDENTIALS", "Wrong email or password");
    }
    if (!loginCodeRequired()) return startSession(req, user, "Password");

    const recentCodes = await prisma.loginChallenge.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 15 * 60_000) } } });
    if (recentCodes >= 6) throw new HttpError(429, "TOO_MANY_CODES", "Too many sign-in codes asked for. Wait 15 minutes and try again.");
    const code = newCode();
    const ch = await prisma.loginChallenge.create({
      data: { userId: user.id, codeHash: "", expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000), ip: req.ip, device: deviceOf(req) },
    });
    await prisma.loginChallenge.update({ where: { id: ch.id }, data: { codeHash: hashCode(ch.id, code) } });
    await emailCode(user, code, deviceOf(req));
    await audit(req, { action: "sign_in_code_sent", userId: user.id, entity: "login_challenge", entityId: ch.id, summary: `Code sent to ${maskEmail(user.email)}` });
    return { codeRequired: true, challengeId: ch.id, sentTo: maskEmail(user.email), expiresInSeconds: CODE_MINUTES * 60, resendInSeconds: RESEND_SECONDS };
  });

  app.post("/auth/verify", async (req) => {
    const b = z.object({ challengeId: z.string().uuid(), code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") }).parse(req.body);
    const ch = await prisma.loginChallenge.findUnique({ where: { id: b.challengeId } });
    if (!ch || ch.verifiedAt) throw new HttpError(400, "CODE_EXPIRED", "This sign-in has ended. Enter your password again.");
    if (ch.expiresAt < new Date()) throw new HttpError(400, "CODE_EXPIRED", "The code has expired. Tap Resend code or sign in again.");
    if (ch.attempts >= CODE_TRIES) throw new HttpError(400, "CODE_LOCKED", "Too many wrong codes. Sign in again to get a new code.");
    const attempts = ch.attempts + 1;
    if (!sameHash(ch.codeHash, hashCode(ch.id, b.code))) {
      await prisma.loginChallenge.update({ where: { id: ch.id }, data: { attempts } });
      await audit(req, { action: attempts >= CODE_TRIES ? "sign_in_code_locked" : "sign_in_code_wrong", userId: ch.userId, entity: "login_challenge", entityId: ch.id, summary: `Wrong code (try ${attempts} of ${CODE_TRIES})` });
      const left = CODE_TRIES - attempts;
      throw new HttpError(400, left ? "CODE_WRONG" : "CODE_LOCKED", left ? `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Sign in again to get a new code.");
    }
    const user = await prisma.user.findFirst({ where: { id: ch.userId, active: true, deletedAt: null } });
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Account is inactive");
    await prisma.loginChallenge.update({ where: { id: ch.id }, data: { attempts, verifiedAt: new Date() } });
    const verified = user.emailVerifiedAt ? user : await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    return startSession(req, verified, "Password and email code");
  });

  app.post("/auth/resend", async (req) => {
    const { challengeId } = z.object({ challengeId: z.string().uuid() }).parse(req.body);
    const ch = await prisma.loginChallenge.findUnique({ where: { id: challengeId } });
    if (!ch || ch.verifiedAt || ch.attempts >= CODE_TRIES) throw new HttpError(400, "CODE_EXPIRED", "This sign-in has ended. Enter your password again.");
    if (ch.createdAt.getTime() < Date.now() - 30 * 60_000) throw new HttpError(400, "CODE_EXPIRED", "This sign-in has ended. Enter your password again.");
    const wait = Math.ceil((ch.lastSentAt.getTime() + RESEND_SECONDS * 1000 - Date.now()) / 1000);
    if (wait > 0) throw new HttpError(429, "RESEND_WAIT", `You can ask for a new code in ${wait} seconds.`);
    if (ch.sends >= MAX_SENDS) throw new HttpError(429, "TOO_MANY_CODES", "Too many codes sent. Sign in again.");
    const user = await prisma.user.findFirst({ where: { id: ch.userId, active: true, deletedAt: null } });
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Account is inactive");
    const code = newCode();
    // a new code replaces the old one and restarts the clock; the 5 tries count across all codes of this sign-in
    await prisma.loginChallenge.update({
      where: { id: ch.id },
      data: { codeHash: hashCode(ch.id, code), sends: ch.sends + 1, lastSentAt: new Date(), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) },
    });
    await emailCode(user, code, deviceOf(req));
    await audit(req, { action: "sign_in_code_resent", userId: user.id, entity: "login_challenge", entityId: ch.id, summary: `Code sent again to ${maskEmail(user.email)}` });
    return { sentTo: maskEmail(user.email), expiresInSeconds: CODE_MINUTES * 60, resendInSeconds: RESEND_SECONDS };
  });

  app.post("/auth/logout", async (req) => {
    let ctx;
    try { ctx = await ctxOf(req, { org: false }); } catch { return { ok: true }; }
    await prisma.loginSession.update({ where: { id: ctx.user.sessionId! }, data: { endedAt: new Date(), endReason: "signed_out" } });
    await audit(req, { action: "signed_out", summary: "Signed out" });
    return { ok: true };
  });

  app.get("/me", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return { user: publicUser(u), organizations: await orgsFor(u.id, u.accessLevel) };
  });

  app.post("/me/push-token", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const { token } = z.object({ token: z.string().min(10).max(300) }).parse(req.body);
    await prisma.user.update({ where: { id: user.id }, data: { pushToken: token } });
    return { ok: true };
  });

  /** The app calls this every couple of minutes while it is open on screen. */
  app.post("/me/heartbeat", async (req) => {
    await ctxOf(req, { org: false });
    return { ok: true };
  });

  /** Notifications for this user. `since` returns only newer ones (the app polls). */
  app.get("/notifications", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const { since, limit } = z.object({ since: z.coerce.date().optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }).parse(req.query);
    const all = await prisma.notification.findMany({
      where: { userId: user.id, ...(since ? { createdAt: { gt: since } } : {}) }, orderBy: { createdAt: "desc" }, take: limit,
    });
    // alerts about leads hidden as old or test data are left out
    const leadIds = [...new Set(all.map((n) => n.enquiryId).filter((x): x is string => !!x))];
    const hidden = new Set(leadIds.length ? (await prisma.enquiry.findMany({ where: { id: { in: leadIds }, deletedAt: { not: null } }, select: { id: true } })).map((e) => e.id) : []);
    const items = all.filter((n) => !n.enquiryId || !hidden.has(n.enquiryId));
    const unread = await prisma.notification.count({ where: { userId: user.id, readAt: null } });
    return { items, unread };
  });

  app.post("/notifications/read", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const { ids } = z.object({ ids: z.array(z.string().uuid()).optional() }).parse(req.body ?? {});
    await prisma.notification.updateMany({ where: { userId: user.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
    return { ok: true };
  });

  /** My open steps and visits/demos for the next 3 days, so the phone can ring at the right times. */
  app.get("/reminders", async (req) => {
    const { user } = await ctxOf(req, { org: false });
    const until = new Date(Date.now() + 3 * 86_400_000);
    const [tasks, sessions] = await Promise.all([
      prisma.task.findMany({
        where: { assigneeId: user.id, status: "OPEN", dueAt: { lte: until }, enquiry: { deletedAt: null } },
        select: { id: true, title: true, type: true, dueAt: true, enquiryId: true, enquiry: { select: { contact: { select: { name: true } }, course: { select: { name: true } } } } },
        orderBy: { dueAt: "asc" }, take: 200,
      }),
      prisma.session.findMany({
        where: { counsellorId: user.id, status: "SCHEDULED", scheduledAt: { gte: new Date(), lte: until }, enquiry: { deletedAt: null } },
        select: { id: true, type: true, mode: true, scheduledAt: true, enquiryId: true, enquiry: { select: { contact: { select: { name: true } } } }, branch: { select: { name: true } } },
        orderBy: { scheduledAt: "asc" }, take: 100,
      }),
    ]);
    return { tasks, sessions };
  });

  /** Everything the app needs for dropdowns in the selected organization. */
  app.get("/meta", async (req) => {
    const ctx = await ctxOf(req);
    const [courses, branches, team, templates] = await Promise.all([
      prisma.course.findMany({ where: { organizationId: ctx.orgId, active: true }, orderBy: [{ group: "asc" }, { name: "asc" }] }),
      prisma.branch.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
      prisma.user.findMany({
        where: { active: true, deletedAt: null, organizations: { some: { organizationId: ctx.orgId } } },
        select: { id: true, name: true, role: true, managerId: true, accessLevel: true }, orderBy: { name: "asc" },
      }),
      prisma.template.findMany({ where: { organizationId: ctx.orgId, active: true }, select: { key: true, name: true, body: true, channel: true }, orderBy: { name: "asc" } }),
    ]);
    return {
      courses, branches, team, templateMenu: templateMenu(templates), lostReasons: LOST_REASONS, sources: SALES_SOURCES,
      templates: OLD_MENU.map((t) => ({ ...t, body: "" })), // app versions before 0.4.12
    };
  });
}
