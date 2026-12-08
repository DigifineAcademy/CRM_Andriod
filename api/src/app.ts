import Fastify, { type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { ZodError } from "zod";
import { config } from "./config.js";
import { HttpError } from "./lib/errors.js";
import { assertOrgMember, type AuthUser, type Ctx } from "./lib/access.js";
import { prisma } from "./db.js";
import { authRoutes } from "./routes/auth.js";
import { enquiryRoutes } from "./routes/enquiries.js";
import { workRoutes } from "./routes/work.js";
import { publicRoutes } from "./routes/public.js";
import { reportRoutes } from "./routes/reports.js";
import { teamRoutes } from "./routes/team.js";
import { adminRoutes } from "./routes/admin.js";
import { markActive } from "./lib/activity.js";

declare module "@fastify/jwt" {
  interface FastifyJWT { payload: { sub: string }; user: { sub: string } }
}

/** Authenticated user + organization for a request. Org comes from the x-org-id header. */
export async function ctxOf(req: FastifyRequest, opts: { org?: boolean } = { org: true }): Promise<Ctx> {
  try {
    await req.jwtVerify();
  } catch {
    throw new HttpError(401, "UNAUTHENTICATED", "Please sign in again");
  }
  const u = await prisma.user.findFirst({ where: { id: req.user.sub, active: true, deletedAt: null } });
  if (!u) throw new HttpError(401, "UNAUTHENTICATED", "Account is inactive");
  const user: AuthUser = { id: u.id, role: u.role, name: u.name, accessLevel: u.accessLevel };
  // background checks from the phone (notification polling) do not count as using the app
  if (req.headers["x-background"] !== "1") await markActive(u.id, u.lastActiveAt);
  if (opts.org === false) return { user, orgId: "" };
  const orgId = req.headers["x-org-id"];
  if (typeof orgId !== "string" || !orgId) throw new HttpError(400, "ORG_REQUIRED", "Select an organization");
  await assertOrgMember(user, orgId);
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

  app.get("/health", async () => ({ ok: true }));
  await app.register(authRoutes);
  await app.register(enquiryRoutes);
  await app.register(workRoutes);
  await app.register(reportRoutes);
  await app.register(teamRoutes);
  await app.register(adminRoutes);
  await app.register(publicRoutes);
  return app;
}
