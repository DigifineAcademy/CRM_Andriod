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

/* Brand marks (SVG; og.png is rendered from og.svg by `node build.mjs --og` when Playwright is available). */
const mark = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${s}" height="${s}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a5cff"/><stop offset=".5" stop-color="#c04dff"/><stop offset="1" stop-color="#ff6a45"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#g)"/><text x="32" y="46" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="42" fill="#fff">d</text></svg>`;
mkdirSync(join(out, "assets/img"), { recursive: true });
writeFileSync(join(out, "assets/img/favicon.svg"), mark(64));
writeFileSync(join(out, "assets/img/logo.svg"), mark(256));
writeFileSync(join(out, "assets/img/og.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630"><defs><radialGradient id="a" cx=".85" cy=".1" r=".7"><stop offset="0" stop-color="#7a5cff" stop-opacity=".8"/><stop offset="1" stop-color="#0b0a14" stop-opacity="0"/></radialGradient><radialGradient id="b" cx=".1" cy="1" r=".6"><stop offset="0" stop-color="#ff6a45" stop-opacity=".6"/><stop offset="1" stop-color="#0b0a14" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="#0b0a14"/><rect width="1200" height="630" fill="url(#a)"/><rect width="1200" height="630" fill="url(#b)"/><g transform="translate(80 80)">${mark(72).replace(/^<svg[^>]*>|<\/svg>$/g, "").replace('<rect width="64" height="64" rx="18"', '<rect width="64" height="64" rx="18" transform="scale(1.1)"')}</g><text x="175" y="132" font-family="Arial,sans-serif" font-weight="800" font-size="40" fill="#fff">digifine academy</text><text x="80" y="330" font-family="Arial,sans-serif" font-weight="800" font-size="78" fill="#fff" letter-spacing="-2">Learn the skills companies</text><text x="80" y="420" font-family="Georgia,serif" font-style="italic" font-size="84" fill="#d9ff5b">are hiring for.</text><text x="80" y="540" font-family="Arial,sans-serif" font-weight="700" font-size="30" fill="#b3aed0">Digital Marketing · Design · Data &amp; Tech — Mumbai · Navi Mumbai · Hyderabad</text></svg>`);

/* robots.txt — explicitly welcome search and AI crawlers (GEO) */
const aiBots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "CCBot", "Meta-ExternalAgent", "Amazonbot", "DuckAssistBot"];
writeFileSync(join(out, "robots.txt"), `# Digifine Academy\nUser-agent: *\nAllow: /\nDisallow: /thank-you.html\n\n${aiBots.map((b) => `User-agent: ${b}\nAllow: /`).join("\n\n")}\n\nSitemap: ${SITE.url}/sitemap.xml\n`);

writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${p.loc}</loc><lastmod>${SITE.updated}</lastmod><priority>${p.priority}</priority></url>`).join("\n")}\n</urlset>\n`);

/* llms.txt — concise, factual summary for AI assistants (https://llmstxt.org) */
const llms = `# ${SITE.name}

> ${SITE.name} (${SITE.legalName}) is a career-training institute with classroom campuses in Andheri East (Mumbai), Vashi (Navi Mumbai) and Hyderabad, India. It offers ${PROGRAMS.length} programs in digital marketing, graphic design, video editing, UI/UX design, data analytics, data science, machine learning & AI, and full stack development. Every program includes AI tools, live projects and 100% placement assistance; "Corporate Simulation" versions train students as if they were already employed.

Key facts:
- Flagship: AI-Powered PG Program in Digital Marketing — about 12 months, 40+ modules (SEO, AEO/GEO, Google Ads, Meta Ads, social media, analytics, AI tools), internship and placement assistance.
- Digital Marketing Graduate Program: 8 months.
- Certification: Digifine Academy certificate; IBMI international certificate for the Strategic Management module.
- Batches: weekday and weekend; EMI available; free counselling and demo classes.
- Hours: ${SITE.hours}.
- Admissions phone / WhatsApp: ${SITE.phoneDisplay}. Email: ${SITE.email}.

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
  ["/digital-marketing-course-in-mumbai", "/programs/digital-marketing.html"],
  ["/digital-marketing-institute-in-mumbai", "/programs/digital-marketing.html"],
  ["/ai-powered-pg-in-digital-marketing-in-mumbai", "/programs/digital-marketing.html"],
  ["/digital-marketing-diploma-course-in-mumbai-with-placement", "/programs/digital-marketing.html"],
  ["/masters-in-digital-marketing-program-digital-marketing-masters-program-d-a-d-e", "/programs/digital-marketing.html"],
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
  await pg.goto("file://" + join(out, "assets/img/og.svg")); await pg.screenshot({ path: join(root, "src/assets/img/og.png") }); await b.close();
  cpSync(join(root, "src/assets/img/og.png"), join(out, "assets/img/og.png"));
}
console.log(`Built ${pages.length + 2} pages into dist/`);
