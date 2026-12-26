# digifine.in — Crawlability & Indexing Audit

*Audit date: 26 Dec 2026. Method: every URL in the live sitemap (40) plus every URL linked from the site (16 more) was fetched as Googlebot, GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot and Bingbot without JavaScript (how AI crawlers and Google's first pass see it). Key pages were then rendered in a real browser (how Google sees it after rendering). All 51 blog posts were checked against the blog's data source.*

---

## 0. Where the site actually runs

| Thing | Where it is |
|---|---|
| **digifine.in (live website)** | **Vercel** (Next.js). DNS `@` → 216.198.79.1, `www` → Vercel CNAME. `www` 308-redirects to `digifine.in`. |
| Hostinger VPS (srv909638, 31.97.205.211) | Runs `crm.`, `api.`, `api-crm.` — **not** the website. |
| Hostinger shared hosting (`public_html`) | An old WordPress install. **Not served** to visitors (DNS points to Vercel). |
| Blog content | Loaded in the browser from **admin.schoolofdesign.co.in/api/blogs** (a different domain). |

The website's front-end source (Next.js) is not on Hostinger and is not in the repositories this session can access. The zip shared earlier only contains the old Express backend. So this audit is from the outside, exactly as crawlers see the site. To fix items in code, we need the front-end repository (or Vercel project) access.

---

## 1. Summary — why important pages aren't being crawled/ranked

| # | Issue | Impact | Pages hit |
|---|---|---|---|
| 1 | **Blog is invisible without JavaScript; every post looks like the homepage** | Critical | 51 posts + /blog |
| 2 | **35 of the 40 sitemap pages are not linked from anywhere on the site** (orphans). Menu links go to 14 old URLs that redirect | Critical | All Mumbai, Vashi, Hyderabad course pages |
| 3 | **Half of each course page's content only appears after JavaScript**, and no course page has an H1 in its HTML | Critical | 31 course pages |
| 4 | **Soft 404s** — missing pages return "200 OK" ("Course Not Found") | High | Site-wide, incl. 1 sitemap URL |
| 5 | Missing / wrong canonical tags | High | Home, payment, register, curriculum, blog posts |
| 6 | Duplicate / broken titles & descriptions | High | ~20 pages |
| 7 | Sitemap lists the wrong pages and has fake "last modified" dates | High | sitemap.xml |
| 8 | Thin, near-duplicate location pages | Medium-High | Vashi & Hyderabad pages |
| 9 | Structured data errors | Medium | All course pages |
| 10 | Footer city list (keyword-stuffing pattern) and redirecting links | Medium | Every page |

What's **working fine**: HTTPS; `www` → non-www redirect; trailing-slash redirect; `robots.txt` allows Google and all AI bots; Vercel does **not** block GPTBot / ClaudeBot / PerplexityBot (all get 200); course pages have unique titles, descriptions, Open Graph, and Course + FAQ schema.

---

## 2. Findings in detail

### 2.1 CRITICAL — The blog cannot be crawled properly

**What happens:**
- `/blog` HTML served to a crawler contains only the menu and the text **"Loading blogs..."**. The posts are fetched by the browser afterwards from `admin.schoolofdesign.co.in/api/blogs`.
- A post URL such as `/blog/what-is-mern-stack-development-a-complete-beginners-guide` returns HTML with:
  - title = the **homepage title** ("Digifine Academy | Digital Marketing, IT & Graphic Design Courses"),
  - **no H1, no article text, no canonical**, no Article schema.
- After JavaScript runs, the article does show (≈2,500 words, proper H1) — but the `<title>` is **still the homepage title**.
- **None of the 51 posts are in sitemap.xml.**
- The `/blog` listing page, once rendered, contains the **full text of every post (~108,000 words)**, so every post is duplicated on the listing page.

**Why it matters:**
- **AI crawlers (ChatGPT/GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Common Crawl) do not run JavaScript.** To them, all 51 posts are empty pages. Your blog — including posts written specifically to be cited by AI ("SEO in 2026: … Get Cited by AI") — **cannot be cited**.
- Google renders JS later (queued, slower), and then sees 51 pages **with the same title and description as the homepage** → treated as duplicates → "Duplicate, Google chose different canonical" / "Crawled – currently not indexed".
- Content is served from another brand's domain (schoolofdesign.co.in) — if that API is slow or down, Google sees empty pages.

**Fix:**
1. Render posts on the server (Next.js `generateStaticParams` + `generateMetadata`, or ISR) so the HTML already contains the article.
2. Per post: unique `<title>`, meta description, `<link rel="canonical" href="https://digifine.in/blog/<slug>">`, one H1, `Article`/`BlogPosting` schema with author + dates.
3. `/blog` listing: show title + excerpt + link only, not full bodies. Add pagination.
4. Add all posts to the sitemap with their real modified dates.
5. Return a real **404** for an unknown slug.

---

### 2.2 CRITICAL — Your main course pages are orphans

Every page on the site has the same ~21–27 internal links (menu + footer). Those menu links point to **old URLs that 308-redirect** to the new ones:

| Menu links to (old) | Redirects to |
|---|---|
| /mba-in-digital-marketing | /ai-powered-digital-marketing-course-in-mumbai |
| /digital-marketing-course-in-mumbai | /ai-powered-pg-in-digital-marketing-in-mumbai |
| /graduate-in-digital-marketing-course-in-mumbai | /digital-marketing-diploma-course-in-mumbai-with-placement |
| /masters-in-digital-marketing-program-…-d-a-d-e | /masters-in-digital-marketing-in-mumbai |
| /digital-marketing-institute-in-mumbai | /advanced-digital-marketing-course-in-mumbai |
| /graphic-design-course | /graphic-design-course-in-mumbai-with-placement |
| /graphic-design-course-in-mumbai | /advanced-graphic-design-course-in-mumbai |
| /multimedia-course-animation-classes | /multimedia-graphic-design-course-in-mumbai |
| /online-video-editing-course | /video-editing-course-in-mumbai-with-placement |
| /full-stack-developer-course | /full-stack-developer-course-in-mumbai-with-placement |
| /full-stack-python-development-course | /full-stack-developer-course-python-mumbai |
| /data-science-machine-learning-ai-course | /data-science-course-ml-ai-in-mumbai |
| /data-science-machine-learning-program | /data-science-machine-learning-course-in-mumbai |
| (+ footer link `http://digifine.in/digital-marketing-course-in-mumbai/` → 2 redirects) | |

**Not linked from any page at all (only in sitemap):**
- **All 13 Vashi / Navi Mumbai course pages**
- **All 4 Hyderabad course pages**
- /data-analytics-course-in-mumbai is the only Mumbai course linked directly.

**Why it matters:** Google judges importance largely by internal links. Pages only found in a sitemap, with zero internal links, get crawled rarely and rank poorly. AI crawlers that discover pages by following links **never find the Vashi and Hyderabad pages**. Every menu click also wastes a redirect hop.

**Fix:**
1. Change every menu/footer link to the final URL (no redirects).
2. Add a visible "Campuses" / "Courses by location" section (footer or mega menu) linking to all Mumbai, Vashi and Hyderabad pages as real `<a href>` links.
3. Cross-link: each Mumbai course ↔ its Vashi and Hyderabad version; related courses; blog posts → relevant course pages.

---

### 2.3 CRITICAL — Course page content depends on JavaScript, no H1

Example: `/ai-powered-pg-in-digital-marketing-in-mumbai`
- HTML without JS: **1,253 words**. After JS: **2,575 words**. About **half the page** (syllabus details, FAQs, tabs, accordions) is only built in the browser.
- **36 of 40 sitemap pages have no `<h1>` in the HTML.** After render there are **two H1s**, and the first is the **mega-menu label** ("MBA IN DIGITAL MARKETING MUMBAI"), so the real page heading is the second H1 on every page.
- Same on `/contact`, `/blog`, `/careers`: no H1 at all.

**Why it matters:** AI answer engines read only the HTML → they miss the syllabus, fees and FAQ answers that are exactly what people ask ("what is the syllabus of PG in digital marketing in Mumbai"). Google sees the menu label as the main heading of every page.

**Fix:** Server-render all content (accordion content can stay collapsed visually but must be in the HTML). Exactly one H1 per page = the page's main keyword heading. Change menu labels from `<h1>` to plain text/`<span>`.

---

### 2.4 HIGH — Soft 404s

- `/this-page-does-not-exist` → **200 OK**, title "Course Not Found".
- `/blog/any-wrong-slug` → **200 OK**, homepage title.
- `/it-course-brochures` (**listed in the sitemap**) → 200, "Course Not Found / No course found".

**Fix:** Return HTTP 404 (Next.js `notFound()`), with a helpful 404 page (course links + enquiry form). Remove `/it-course-brochures` from the sitemap or fix the page.

---

### 2.5 HIGH — Canonical tags

| Page | Problem |
|---|---|
| `/` (homepage) | **No canonical** |
| `/payment`, `/register`, `/it-course-brochures`, `/terms-and-conditions` | No canonical |
| `/graphic-design-curriculum` | Canonical uses **http://** — and its description is about **careers** ("Explore career opportunities… Join our team") |
| All blog posts | No canonical |

**Fix:** Self-referencing `https://digifine.in/<path>` canonical on every indexable page.

---

### 2.6 HIGH — Titles & descriptions

- `/payment`, `/register`, `/terms-and-conditions` and every blog post use the **homepage title + description** (duplicates).
- `/course-brochures` title is "AI-Powered Digital Marketing Course in Mumbai" (wrong page) — it is `noindex` but listed in the sitemap.
- **14 titles repeat the brand twice**, e.g. "…| Digifine | Digifine Academy", "…| Digifine Academy | Digifine Academy". The template adds "| Digifine Academy" to titles that already contain it.
- **38 of 40 titles are longer than 60 characters** → cut off in Google.
- Typos in titles: "Gurant**ee**" ×3 (video editing, Vashi graphic design, Hyderabad data analytics), "Placem**n**t" (Vashi Python full stack), "Ana**y**tics" (Hyderabad data analytics).

**Fix:** Remove the duplicate suffix in the title template; keep titles ≤ 60 chars, main keyword first; fix typos; give payment/register their own titles and mark them `noindex`.

---

### 2.7 HIGH — Sitemap problems

- Includes pages that shouldn't be indexed: `/course-brochures` (**noindex**), `/it-course-brochures` (**soft 404**), `/payment`, `/register`.
- Missing: all **51 blog posts**, `/careers`, `/privacy-policy`.
- All 40 URLs have the **same `<lastmod>`** (`2026-12-22T12:38:51Z`) — it's the build time, not the content date. Google learns to ignore it, so updated pages aren't recrawled faster.
- `changefreq`/`priority` are ignored by Google (harmless).

**Fix:** Generate the sitemap from real data: courses + blog posts, true last-modified dates, only 200-status, indexable, canonical URLs. Submit it in Google Search Console and Bing Webmaster Tools.

---

### 2.8 MEDIUM-HIGH — Thin, near-duplicate location pages

| Page | Words (HTML) |
|---|---|
| /data-science-machine-learning-ai-course-in-hyderabad | 289 |
| /multimedia-graphic-design-course-vashi-navi-mumbai | 342 |
| /masters-graphic-design-course-vashi-navi-mumbai | 345 |
| /graphic-design-course-in-vashi-navi-mumbai-with-placement | 347 (379 rendered) |
| Mumbai equivalents | ~1,100–1,250 |

Vashi/Hyderabad pages are short versions of the Mumbai pages with the city swapped. Combined with zero internal links, Google is likely to leave these as "Crawled/Discovered – currently not indexed".

**Fix:** Give each location page unique local content: campus address + map, how to reach, batch dates at that campus, local trainers, local placements/testimonials, local FAQs. Or, if you don't have that content, consolidate into one course page with a campus selector.

---

### 2.9 MEDIUM — Structured data (schema)

- `LocalBusiness` name is keyword-stuffed ("Digifine Academy | Digital Marketing, I.T., Graphic Design & Video Editing Institute in Andheri, Mumbai"). *(Correction after reading the code: Vashi and Hyderabad pages do use their own campus addresses.)*
- **Two `BreadcrumbList`s** per course page; one uses a relative `"item": "/"` and a middle item with no URL (invalid).
- `Course.name` = the SEO title (with "| Digifine"). Use the plain course name, add `provider`, `hasCourseInstance` (mode, location, duration), `offers`.
- Blog posts: no `Article` schema. Homepage: add `Organization` + `WebSite`.
- Validate with Google's Rich Results Test after changes.

---

### 2.10 MEDIUM — Other

- **Footer city list** ("Mumbai | Pune | Thane | Vashi | Nashik | Nagpur | Chembur | Borivali | Andheri | Ahmednagar…") on every page, where you have no campus in most of those cities — this is a known keyword-stuffing pattern that can hurt more than help. Keep only real campus locations.
- **Homepage loads 105 images** plus many tracking scripts (GTM, Meta pixel, Clarity, OpenAI pixel, a CloudFront script). Core Web Vitals couldn't be measured from here — run PageSpeed Insights / check Search Console "Core Web Vitals"; lazy-load below-the-fold images.
- **`/llms.txt`** doesn't exist (returns an HTML page with 200). Optional, but a simple `llms.txt` listing your courses, campuses and key facts helps AI tools.
- `/terms-and-conditions` is `noindex` but uses the homepage title — fine to keep noindex, but give it its own title.
- **Check separately:** digifineacademy.com (WordPress on the same Hostinger account) and digifinehyderabad-com-…hostingersite.com — if either is publicly reachable with similar content, it competes with digifine.in as duplicate content. They should 301 to digifine.in or be noindexed.
- The old backend exposes `GET /api/enquiries` without login (lead data). Not an SEO issue, but a security fix to do.

---

## 3. Recommended fix order

| Priority | Action | Effort |
|---|---|---|
| 1 | Server-render blog posts with unique title/description/canonical/H1; listing shows excerpts only; add posts to sitemap | Medium (front-end dev) |
| 2 | Point all menu/footer links to final URLs; add "Courses by campus" links to all Mumbai/Vashi/Hyderabad pages | Small |
| 3 | One H1 per page (remove H1 from mega menu); server-render syllabus/FAQ content | Small–Medium |
| 4 | Real 404 status for missing pages/slugs | Small |
| 5 | Canonical on every page; fix title template (double brand, length, typos); noindex payment/register | Small |
| 6 | Rebuild sitemap from real data with true lastmod; resubmit in Search Console & Bing | Small |
| 7 | Expand/merge thin Vashi & Hyderabad pages with real local content | Content team |
| 8 | Fix schema (per-campus addresses, one breadcrumb, Course details, Article) | Small |
| 9 | Remove footer city stuffing; image/script performance; add llms.txt | Small |

**After fixing, verify in Google Search Console:** Pages → "Discovered – currently not indexed", "Crawled – currently not indexed", "Duplicate without user-selected canonical", "Soft 404"; then use URL Inspection → "Test live URL" on a blog post and a Vashi page to confirm the HTML contains the content.

The new site in `website/redesign/` is built to avoid issues 1–6: static HTML, one H1 per page, canonicals, real links to every page, a generated sitemap, a 404 page and llms.txt. Before launch, its redirect map (`_redirects`) must be checked against every current URL in §2.2 and the sitemap, and all 51 blog slugs.

---

## 4. Status (26 Dec 2026)

Technical fixes for §2.1–2.7 and §2.9 are on branch `claude/seo-crawl-fixes` of the website repository (digifine_next), not yet live. Verified by crawling a local build as GPTBot: 87 sitemap URLs, all 200, one H1 and a canonical on each (except /careers and /graphic-design-curriculum, whose headings load in the browser); every Vashi and Hyderabad page now linked; real 404s; no duplicate titles. PG Mumbai page: 1,253 → 4,137 words in the HTML. Open for decision: footer city list, noindex for payment/register, two redirects that hide live blog posts, thin location pages (§2.8).
