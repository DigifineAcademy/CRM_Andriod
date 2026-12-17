#!/usr/bin/env node
/* Builds the static Digifine Academy website into dist/. Usage: node build.mjs */
import { mkdirSync, writeFileSync, cpSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE, CAMPUSES, PROGRAMS, PROGRAM_PAGES, HOME_FAQS } from "./src/data.mjs";
import * as P from "./src/pages.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "dist");
rmSync(out, { recursive: true, force: true });
const pages = [];
const write = (rel, html, { sitemap = true, priority = "0.7" } = {}) => {
  const f = join(out, rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, html);
  if (sitemap) pages.push({ loc: SITE.url + "/" + rel.replace(/index\.html$/, ""), priority });
};

write("index.html", P.home(), { priority: "1.0" });
write("programs/index.html", P.programsIndex(), { priority: "0.9" });
for (const slug of Object.keys(PROGRAM_PAGES)) write(`programs/${slug}.html`, P.programPage(slug), { priority: "0.9" });
write("placements.html", P.placements(), { priority: "0.8" });
write("about.html", P.about(), { priority: "0.6" });
write("campuses/index.html", P.campusesIndex(), { priority: "0.8" });
for (const c of CAMPUSES) write(`campuses/${c.slug}.html`, P.campusPage(c), { priority: "0.8" });
write("contact.html", P.contact(), { priority: "0.7" });
write("resources/index.html", P.resourcesIndex(), { priority: "0.6" });
for (const g of P.GUIDES) write(`resources/${g.slug}.html`, P.guidePage(g), { priority: "0.6" });
write("privacy.html", P.legal("privacy"), { priority: "0.2" });
write("terms.html", P.legal("terms"), { priority: "0.2" });
write("thank-you.html", P.thankYou(), { sitemap: false });
write("404.html", P.notFound(), { sitemap: false });

cpSync(join(root, "src/assets"), join(out, "assets"), { recursive: true });

/* Social share card (og.png), rendered with the real logo by `node build.mjs --og` (needs Playwright). */
const OG_HTML = `<!DOCTYPE html><html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&family=Manrope:wght@700;800&display=swap"><style>
body{margin:0;width:1200px;height:630px;background:#3a3859;font-family:Manrope,sans-serif;color:#fff;position:relative;overflow:hidden}
body:before{content:"";position:absolute;right:-200px;top:-300px;width:900px;height:900px;background:radial-gradient(closest-side,rgba(63,130,194,.75),transparent 70%)}
body:after{content:"";position:absolute;left:-250px;bottom:-400px;width:800px;height:800px;background:radial-gradient(closest-side,rgba(134,201,215,.45),transparent 70%)}
.c{position:relative;padding:70px 80px}img{height:86px}
h1{font-size:76px;line-height:1.02;letter-spacing:-3px;margin:70px 0 0;font-weight:800}
i{font-family:"Instrument Serif",serif;font-weight:400;background:linear-gradient(120deg,#9cc9f5,#a8e6ee);-webkit-background-clip:text;color:transparent}
p{font-size:28px;color:#d2d0e6;font-weight:700;margin-top:34px}</style></head><body><div class="c">
<img src="logo-light.png"><h1>Learn the skills companies<br><i>are hiring for.</i></h1>
<p>Digital Marketing · Design · Data &amp; Tech — Mumbai · Navi Mumbai · Hyderabad</p></div></body></html>`;

/* robots.txt — explicitly welcome search and AI crawlers (GEO) */
const aiBots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "CCBot", "Meta-ExternalAgent", "Amazonbot", "DuckAssistBot"];
writeFileSync(join(out, "robots.txt"), `# Digifine Academy\nUser-agent: *\nAllow: /\nDisallow: /thank-you.html\n\n${aiBots.map((b) => `User-agent: ${b}\nAllow: /`).join("\n\n")}\n\nSitemap: ${SITE.url}/sitemap.xml\n`);

writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${p.loc}</loc><lastmod>${SITE.updated}</lastmod><priority>${p.priority}</priority></url>`).join("\n")}\n</urlset>\n`);

/* llms.txt — concise, factual summary for AI assistants (https://llmstxt.org) */
const llms = `# ${SITE.name}

> ${SITE.name} (${SITE.legalName}) is a career-training institute with classroom campuses in Andheri East (Mumbai), Vashi (Navi Mumbai) and Hyderabad, India. It offers ${PROGRAMS.length} programs in digital marketing, graphic design, video editing, UI/UX design, data analytics, data science, machine learning & AI, and full stack development. Every program includes AI tools, live projects and 100% placement assistance; "Corporate Simulation" versions train students as if they were already employed.

Key facts:
- Three schools: School of Marketing, School of Design, School of Tech. 10,000+ students trained; reported 96% placement rate, highest package 12 LPA, average package 4.9 LPA. Alumni placed at Viacom18, Kinnect, Mob Avenue, Anvis Digital and Zribble; alumni work at brands such as GroupM, Publicis, Jio Studios, Disney+ Hotstar and FoxyMoron.
- AI-Powered PG Program in Digital Marketing: 300+ hours, 35+ tools, 50+ live projects, unique modules (programmatic media buying, OTT advertising, data analytics, strategic management, website development, e-commerce & brand management), internship assistance before completion, 10+ certifications including IBMI (Berlin).
- MBA-Level Digital Marketing, Data Analytics & AI Program: 6 months of daily classroom training (600+ hours) + 6-month industry residency; international visit to Dubai for luxury brand management; TV planning (BARC) and experiential marketing modules.
- Multimedia & Animation Program: 1.5 years, 600+ hours, 10 software (Illustrator, Photoshop, InDesign, Figma, Premiere Pro, After Effects, DaVinci Resolve, Audition, Animate, Blender), Behance portfolio, open to everyone.
- Digital Marketing Graduate Program: 8 months. Teaching approach: 20% theory, 80% practical.
- Recognition: ISO certified; in association with NSDC and Skill India; Google certifications; IBMI Institute (Berlin) international certificate.
- Batches: weekday and weekend; EMI available; free counselling and demo classes.
- Hours: ${SITE.hours}.
- Admissions phone: ${SITE.phoneDisplay} / ${SITE.phone2Display}. WhatsApp: ${SITE.whatsappDisplay}. Email: ${SITE.email}. Instagram: ${SITE.social.instagram}.

## Campuses
${CAMPUSES.map((c) => `- [${c.name}](${SITE.url}/campuses/${c.slug}.html): ${c.street ? c.street + ", " + c.locality + ", " + c.city + (c.postal ? " " + c.postal : "") : c.city}. Phone ${c.phoneDisplay}.`).join("\n")}

## Programs
${Object.entries(PROGRAM_PAGES).map(([slug, p]) => `- [${p.title}](${SITE.url}/programs/${slug}.html): ${p.answer}`).join("\n")}

## All program names
${PROGRAMS.map((p) => `- ${p.title}${p.duration ? " (" + p.duration + ")" : ""} — ${p.blurb}`).join("\n")}

## FAQ
${HOME_FAQS.map(([q, a]) => `- ${q} ${a}`).join("\n")}

## Optional
- [Placements](${SITE.url}/placements.html)
- [About](${SITE.url}/about.html)
- [Contact](${SITE.url}/contact.html)
${P.GUIDES.map((g) => `- [${g.title}](${SITE.url}/resources/${g.slug}.html)`).join("\n")}
`;
writeFileSync(join(out, "llms.txt"), llms);

/* 301s from the current site's ranking URLs so existing Google positions carry over. Add every old URL here. */
const REDIRECTS = [
  // Live URLs on the current digifine.in (taken from its pages), mapped to the new pages
  ["/about", "/about.html"],
  ["/contact", "/contact.html"],
  ["/blog", "/resources/"], // VERIFY: individual /blog/<post> URLs need their own redirects or must stay live
  ["/privacy-policy", "/privacy.html"],
  ["/terms-and-conditions", "/terms.html"],
  ["/digital-marketing-course-in-mumbai", "/programs/digital-marketing.html"],
  ["/digital-marketing-institute-in-mumbai", "/programs/digital-marketing.html"],
  ["/graduate-in-digital-marketing-course-in-mumbai", "/programs/digital-marketing.html"],
  ["/masters-in-digital-marketing-program-digital-marketing-masters-program-d-a-d-e", "/programs/digital-marketing.html"],
  ["/mba-in-digital-marketing", "/programs/mba-digital-marketing.html"],
  ["/graphic-design-course", "/programs/graphic-design-video.html"],
  ["/graphic-design-course-in-mumbai", "/programs/graphic-design-video.html"],
  ["/online-video-editing-course", "/programs/graphic-design-video.html"],
  ["/multimedia-course-animation-classes", "/programs/multimedia-animation.html"],
  ["/data-analytics-course-in-mumbai", "/programs/data-science-ai.html"],
  ["/data-science-machine-learning-ai-course", "/programs/data-science-ai.html"],
  ["/data-science-machine-learning-program", "/programs/data-science-ai.html"],
  ["/full-stack-developer-course", "/programs/full-stack-development.html"],
  ["/full-stack-python-development-course", "/programs/full-stack-development.html"],
  // Older URLs seen in search results
  ["/ai-powered-pg-in-digital-marketing-in-mumbai", "/programs/digital-marketing.html"],
  ["/digital-marketing-diploma-course-in-mumbai-with-placement", "/programs/digital-marketing.html"],
  ["/pg-in-digital-marketing-in-vashi-navi-mumbai", "/campuses/navi-mumbai-vashi.html"],
  ["/ai-powered-pg-in-digital-marketing-in-hyderabad", "/campuses/hyderabad.html"],
  ["/advance-executive-digital-marketing-program-pune", "/programs/digital-marketing.html"],
];
writeFileSync(join(out, "_redirects"), REDIRECTS.flatMap(([a, b]) => [`${a} ${b} 301`, `${a}/ ${b} 301`]).join("\n") + "\n");
writeFileSync(join(out, ".htaccess"), `ErrorDocument 404 /404.html\nRewriteEngine On\nRewriteCond %{HTTPS} off\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\nRewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]\nRewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]\n${REDIRECTS.map(([a, b]) => `RedirectMatch 301 ^${a}/?$ ${b}`).join("\n")}\n<IfModule mod_expires.c>\nExpiresActive On\nExpiresByType text/css "access plus 30 days"\nExpiresByType application/javascript "access plus 30 days"\nExpiresByType image/svg+xml "access plus 30 days"\n</IfModule>\n`);

/* Optional: render og.png (social platforms don't accept SVG) */
if (process.argv.includes("--og")) {
  const { chromium } = (await import("node:module")).createRequire(import.meta.url)("playwright");
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const tmp = join(root, "src/assets/img/_og.html"); writeFileSync(tmp, OG_HTML);
  await pg.goto("file://" + tmp, { waitUntil: "networkidle" }); await pg.screenshot({ path: join(root, "src/assets/img/og.png") }); await b.close(); rmSync(tmp);
  cpSync(join(root, "src/assets/img/og.png"), join(out, "assets/img/og.png"));
}
console.log(`Built ${pages.length + 2} pages into dist/`);
