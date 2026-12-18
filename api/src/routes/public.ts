
import type { FastifyInstance } from "fastify";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "../db.js";
import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { intakeEnquiry, SALES_SOURCES } from "../lib/enquiry-service.js";

function keyOk(given: unknown) {
  if (typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(config.leadApiKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Lead intake for the website form and ad-platform webhooks.
 * Auth: header `x-api-key: <LEAD_API_KEY>`.
 * Field names follow common form/UTM conventions.
 */
export async function publicRoutes(app: FastifyInstance) {
  // Simple per-IP rate limit: 30 leads per minute
  const hits = new Map<string, { n: number; t: number }>();

  app.post("/public/leads", async (req, reply) => {
    if (!keyOk(req.headers["x-api-key"])) {
      throw new HttpError(401, "BAD_KEY", "Invalid API key");
    }

    const now = Date.now();
    const h = hits.get(req.ip) ?? { n: 0, t: now };

    if (now - h.t > 60_000) {
      h.n = 0;
      h.t = now;
    }

    if (++h.n > 30) {
      throw new HttpError(429, "RATE_LIMIT", "Too many requests");
    }

    hits.set(req.ip, h);

    const s = z.string().trim().max(500).optional().nullable();

    const b = z.object({
      org: s,
      branch: s,
      name: z.string().trim().min(1).max(120),
      phone: z.string().min(8).max(20),
      email: s,
      city: s,
      course: s,
      mode: z.enum(["OFFLINE", "ONLINE", "HYBRID"]).optional(),
      message: z.string().max(4000).optional().nullable(),

      source: z.enum(SALES_SOURCES).default("website"),
      campaign: s,

      // UTM and landing-page tracking
      utm_source: s,
      utm_medium: s,
      utm_campaign: s,
      utm_term: s,
      keyword: s,
      utm_content: s,
      landing_page: s,
      pageUrl: s,

      // Advertising click identifiers
      gclid: s,
      gbraid: s,
      wbraid: s,
      fbclid: s,
      fbp: s,
      fbc: s,
      click_id: s,

      consent: z.union([z.boolean(), z.string()]).optional(),
      referred_by_phone: s,
    }).parse(req.body);

    const org = b.org
      ? await prisma.organization.findFirst({
          where: {
            OR: [
              { code: b.org },
              { name: { equals: b.org } },
            ],
          },
        })
      : await prisma.organization.findFirst({
          orderBy: { createdAt: "asc" },
        });

    if (!org) {
      throw new HttpError(422, "UNKNOWN_ORG", "Unknown organization");
    }

    // Landing-page URL has first priority for course assignment.
    const landingUrl = b.landing_page || b.pageUrl || "";
    let landingPath = "";

    try {
      landingPath = new URL(String(landingUrl)).pathname
        .replace(/\/+$/, "")
        .toLowerCase();
    } catch {
      landingPath = "";
    }

    // Exact landing-page path to CRM course name mapping.
    const landingPageCourses: Record<string, string> = {
  "/ai-powered-pg-in-digital-marketing-in-mumbai": "Digital Marketing",
  "/multimedia-graphic-design-course-in-mumbai": "Multi-Media Program in Graphic Design",
  "/video-editing-course-in-mumbai-with-placement": "Video Editing Master's Program",
  "/data-science-course-ml-ai-in-mumbai": "Data Science with Ai",
  "/data-analytics-course-in-mumbai": "Data Analytics",
  "/full-stack-developer-course-in-mumbai-with-placement": "Full Stack Development",
  "/full-stack-developer-course-java-mumbai": "Full Stack Development",
};

    // Submitted course-name aliases used when no landing-page match exists.
    const courseAliases: Record<string, string> = {
      "Post Graduate Program Ai Powered Digital Marketing":
        "Ai Powered Digital Marketing Post Graduate Program",

      "MBA Level Program AI Powered Marketing Data Analytics Program":
        "Ai Powered Digital Marketing Post Graduate Program",

      "Master Certification in Full Stack Developer with Ai & Cloud Engineering":
        "Full Stack Development",
    };

    const pathCourse = landingPageCourses[landingPath];

    // A matching landing-page path takes priority over the submitted course.
    const requestedCourse =
      pathCourse !== undefined
        ? pathCourse
        : b.course
          ? courseAliases[b.course.trim()] ?? b.course.trim()
          : null;

    const course = requestedCourse
      ? await prisma.course.findFirst({
          where: {
            organizationId: org.id,
            name: { equals: requestedCourse },
          },
        })
      : null;

    const branch = b.branch
      ? await prisma.branch.findFirst({
          where: {
            organizationId: org.id,
            name: { equals: b.branch },
          },
        })
      : null;

    const consent =
      b.consent === true ||
      b.consent === "true" ||
      b.consent === "on" ||
      b.consent === "1";

    const res = await intakeEnquiry(
      org.id,
      {
        name: b.name,
        phone: b.phone,
        email: b.email,
        city: b.city,
        courseId: course?.id,
        branchId: branch?.id,
        mode: b.mode,

        source: b.source,
        campaign: b.campaign ?? b.utm_campaign,

        // UTM tracking
        utmSource: b.utm_source,
        utmMedium: b.utm_medium,
        utmCampaign: b.utm_campaign,
        utmTerm: b.utm_term,
        keyword: b.keyword,
        utmContent: b.utm_content,
        landingPage: b.landing_page || b.pageUrl,

        // Advertising click identifiers
        gclid: b.gclid,
        gbraid: b.gbraid,
        wbraid: b.wbraid,
        fbclid: b.fbclid,
        fbp: b.fbp,
        fbc: b.fbc,
        otherClickId: b.click_id,

        consentMarketing: consent,
        consentSource: b.source,
        referredByPhone: b.referred_by_phone,

        note: [
          b.course && !course ? `Course asked: ${b.course}` : null,
          b.message,
        ]
          .filter(Boolean)
          .join("\n") || null,
      },
      null
    );

    reply.status(res.duplicate ? 200 : 201);

    return {
      ok: true,
      duplicate: res.duplicate,
    };
  });
}
