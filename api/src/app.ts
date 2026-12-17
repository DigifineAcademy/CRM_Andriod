import Fastify, { type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { ZodError } from "zod";
import { config } from "./config.js";
import { HttpError } from "./lib/errors.js";
import { assertOrgMember, authUserOf, type Ctx } from "./lib/access.js";
import { audit, auditHook } from "./lib/audit.js";
import { historyRoutes } from "./routes/history.js";
import { formRoutes } from "./routes/forms.js";
import { emiRoutes } from "./routes/emi.js";
import { callRoutes } from "./routes/calls.js";
import { briefingRoutes } from "./routes/briefing.js";
import { formFieldRoutes } from "./routes/form-fields.js";
import { prisma } from "./db.js";
import { authRoutes } from "./routes/auth.js";
import { enquiryRoutes } from "./routes/enquiries.js";
import { workRoutes } from "./routes/work.js";
import { publicRoutes } from "./routes/public.js";
import { reportRoutes } from "./routes/reports.js";
import { teamRoutes } from "./routes/team.js";
import { adminRoutes } from "./routes/admin.js";
import { dataRoutes } from "./routes/data.js";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fastifyStatic from "@fastify/static";
import { markActive } from "./lib/activity.js";

declare module "@fastify/jwt" {
  interface FastifyJWT { payload: { sub: string; sid?: string }; user: { sub: string; sid?: string; purpose?: string } }
}

/** Authenticated user + organization for a request. Org comes from the x-org-id header. */
export async function ctxOf(req: FastifyRequest, opts: { org?: boolean } = { org: true }): Promise<Ctx> {
  try {
    await req.jwtVerify();
  } catch {
    throw new HttpError(401, "UNAUTHENTICATED", "Please sign in again");
  }
  // download links are signed too, but only open their own download
  if (!req.user.sid || req.user.purpose) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in again");
  const session = await prisma.loginSession.findUnique({ where: { id: req.user.sid } });
  if (!session || session.userId !== req.user.sub || session.endedAt) throw new HttpError(401, "SIGNED_OUT", "You were signed out. Please sign in again.");
  const now = new Date();
  const background = req.headers["x-background"] === "1";
  if (now.getTime() - session.lastSeenAt.getTime() > config.idleSignOutHours * 3_600_000) {
    await prisma.loginSession.update({ where: { id: session.id }, data: { endedAt: now, endReason: "idle" } });
    await audit(req, { action: "signed_out_idle", userId: session.userId, sessionId: session.id, orgId: null, summary: `Signed out after ${config.idleSignOutHours} hours without activity` });
    throw new HttpError(401, "SIGNED_OUT_IDLE", `You were signed out after ${config.idleSignOutHours} hours without activity. Please sign in again.`);
  }
  // background checks from the phone (notification polling) do not count as using the app
  if (!background && now.getTime() - session.lastSeenAt.getTime() > 60_000) {
    await prisma.loginSession.update({ where: { id: session.id }, data: { lastSeenAt: now } });
  }
  const u = await prisma.user.findFirst({ where: { id: session.userId, active: true, deletedAt: null } });
  if (!u) {
    await prisma.loginSession.update({ where: { id: session.id }, data: { endedAt: now, endReason: "deactivated" } });
    throw new HttpError(401, "UNAUTHENTICATED", "Account is inactive");
  }
  const user = authUserOf(u, session.id);
  if (!background) await markActive(u.id, u.lastActiveAt);
  req.audit = { userId: u.id, sessionId: session.id };
  if (opts.org === false) return { user, orgId: "" };
  const orgId = req.headers["x-org-id"];
  if (typeof orgId !== "string" || !orgId) throw new HttpError(400, "ORG_REQUIRED", "Select an organization");
  await assertOrgMember(user, orgId);
  req.audit.orgId = orgId;
  return { user, orgId };
}

export async function buildApp() {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" ? { level: "info" } : false, trustProxy: true });
  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: "30d" } });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.code, message: err.message });
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.status(400).send({
        error: "VALIDATION", message: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input", issues: err.issues,
      });
    }
    app.log.error(err);
    return reply.status(500).send({ error: "SERVER_ERROR", message: "Something went wrong" });
  });

  app.addHook("onResponse", auditHook);

  app.get("/health", async () => ({ ok: true }));
  await app.register(authRoutes);
  await app.register(enquiryRoutes);
  await app.register(workRoutes);
  await app.register(reportRoutes);
  await app.register(teamRoutes);
  await app.register(adminRoutes);
  await app.register(dataRoutes);
  await app.register(historyRoutes);
  await app.register(formRoutes);
  await app.register(emiRoutes);
  await app.register(callRoutes);
  await app.register(briefingRoutes);
  await app.register(formFieldRoutes);

  // Web version of the CRM (built from mobile/ with `npm run build:web`), served at /app
  const webDir = process.env.WEB_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/app");
  if (existsSync(path.join(webDir, "index.html"))) {
    await app.register(fastifyStatic, { root: webDir, prefix: "/app/", wildcard: false });
    const spa = (_req: unknown, reply: any) => reply.type("text/html").sendFile("index.html", webDir);
    app.get("/", (_req, reply) => reply.redirect("/app/"));
    app.get("/app", (_req, reply) => reply.redirect("/app/"));
    app.get("/app/*", (req, reply) => {
      // real files (scripts, images) are served by the static plugin; any other /app path is a screen
      const rel = decodeURIComponent((req.params as any)["*"] ?? "");
      const file = path.join(webDir, rel);
      if (rel && file.startsWith(webDir) && existsSync(file)) return reply.sendFile(rel, webDir);
      return spa(req, reply);
    });
  }
  await app.register(publicRoutes);
  return app;
}
