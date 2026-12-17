# Digifine Academy — website redesign

A premium, lead-focused static website for digifine.in. No framework, no CMS: one build script turns `src/` into plain HTML in `dist/`, which can be hosted anywhere (Cloudflare Pages, Netlify, Vercel, Hostinger/cPanel).

```
node build.mjs        # build dist/
node build.mjs --og   # also re-render the social share image (needs Playwright)
cd dist && python3 -m http.server 8765   # preview at http://localhost:8765
```

| File | What to edit there |
| --- | --- |
| `src/data.mjs` | **Everything factual**: phone, WhatsApp, email, campuses, programs, curriculum, FAQs, testimonials, hiring partners, quiz |
| `src/pages.mjs` | Page layouts and copy |
| `src/layout.mjs` | Header, footer, forms, floating buttons, popup, schema.org |
| `src/assets/css/site.css`, `src/assets/js/site.js` | Design and behaviour |
| `functions/api/enquiry.js` | Website → CRM lead forwarding (keeps the API key secret) |

## Pages (24)

Home · All programs (filterable) · 7 program pages (Digital Marketing, MBA in Digital Marketing, Graphic Design & Video, Multimedia & Animation, UI/UX, Data Science & AI, Full Stack) · Placements · Why Digifine · Campuses + Andheri, Vashi and Hyderabad pages · Contact · Guides + 3 articles · Thank-you · Privacy · Terms · 404.

## Program page layout (from the Mesa and Zenith references, adapted)

All 7 program pages use the long-form layout. It is switched on by `stages` in `PROGRAM_PAGES`, and each program also sets `meta`, `tags`, `banner` (the 4 photo-banner tiles), `eligibility` and `cases` (MBA reuses the Digital Marketing cases). Trainers, "A day at Digifine", the bonus points and the banner photo follow the program's track (marketing, design or tech). Sections, in order:
1. Hero facts (duration, mode, campus, next batch), promise tags and a "Certified & recognised by" strip.
2. The reel, with a bold hook caption on its cover (`hook` in `VIDEOS`).
3. Outcomes panel: a quote, the numbers and a gated "Download placement report" button.
4. Photo banners with 4 fact tiles each.
5. Scroll-stacking 4-stage curriculum. Each stage shows module, topic and tool counts and an outcome.
6. Project case cards, trainer cards, placed students (marketing) or a demo-class block (design and tech), and "A day at Digifine".
7. Admissions: who can apply, 4 steps, countdown, batch table (every row has a "Reserve a seat" form), and financing.

A scrolling announcement ticker runs at the top of every page.

## Hero videos (top of every main page)

Every main page opens with the message on the left and a short **vertical 9:16 reel** on the right (the same video you post on Instagram Reels or YouTube Shorts). Under the video are its chapters, a "Get the brochure" button and an "Ask on WhatsApp" button. A quick enquiry bar (name, mobile, program, campus) sits right under the hero.

- **Add a video:** in `src/data.mjs` → `VIDEOS`, paste the YouTube or YouTube Shorts ID into `youtube` (for youtube.com/shorts/AbC123, the ID is AbC123), or a file path into `mp4`. Also set `uploadDate` (for example `"2026-12-20"`). Then rebuild. Nothing else changes.
- **Speed:** the video loads only when someone presses play (YouTube's privacy-friendly player), so it doesn't slow the page down.
- **Before a video exists:** pressing play shows a 15-second animated highlights reel built from that page's facts. It ends with a "Get the brochure" button and a Replay button, so the slot is never empty or broken.
- **SEO:** once a video has `youtube` (or `mp4`) and `uploadDate`, the page also tells Google about the video (VideoObject schema), which can earn video results.
- **What to film:** shoot vertical (9:16, 1080×1920) on a phone, keep it 45–90 seconds, add burned-in captions, keep text away from the top and bottom 12% (the title and buttons sit there), and show one face (a trainer or a student). Home: the CEO on why Digifine. Program pages: the lead trainer covering curriculum, projects and certificates. Placements: 3 placed students. Campuses: a walk-through.
- **Analytics:** each play is tracked as a `video_play` event.

## One-file preview

`node build.mjs && node preview.mjs` writes `Digifine-Website-Preview.html`: the whole site (all pages, images, styles, scripts) in a single file. Open it by double-clicking, switch pages from the menu at the top, and switch between Desktop and Mobile. Forms run in demo mode in this file and send nothing.

## Lead capture

- **Forms everywhere:** hero form, a popup on every "Free counselling / Brochure / Demo / Syllabus" button, a call-back band on every page, sticky side forms on program/campus/guide pages, and the 60-second **program finder quiz**, which ends in a form.
- **Mobile:** a sticky bottom bar with **Call · WhatsApp · Enquire now**.
- **Desktop:** floating WhatsApp and call buttons, with a tooltip.
- **Polite popup:** at most once per session, on exit intent (desktop) or after 40 seconds of reading. It never shows to someone who already enquired.
- **Into the CRM:** forms post to `/api/enquiry`. `functions/api/enquiry.js` forwards them to the CRM's `/public/leads` with `x-api-key`.
  - Course names, `org` (MUM-NM / HYD) and `branch` (Mumbai / Vashi / Hyderabad) match the CRM, so leads route straight to the right counsellor queue.
  - UTM parameters, gclid/gbraid/wbraid, fbclid, `_fbp`/`_fbc` and the landing page are carried along (first touch, 90 days).
  - Set `CRM_URL` and `LEAD_API_KEY` in the hosting dashboard.
- **If the backend is down,** the form opens WhatsApp with the lead's details pre-typed, so no enquiry is lost.
- **Analytics:** `generate_lead`, `click_call`, `click_whatsapp`, `open_form` and `quiz_complete` events are fired to GA4 / GTM / Meta Pixel when those tags are on the page. Add your GTM snippet to `<head>` in `layout.mjs`. `/thank-you.html` is a clean conversion URL.

## SEO, AEO, AIO and GEO — what's built in

- **Search-intent titles and descriptions per page,** for example "Digital Marketing Course in Mumbai with AI & Placement". Each program page has an H1, canonical URL and hreflang en-IN.
- **Local SEO pages** for Andheri, Vashi and Hyderabad. They carry consistent name/address/phone, the areas served, a map link and LocalBusiness schema with opening hours.
- **Schema.org JSON-LD:** EducationalOrganization, LocalBusiness (per campus), Course with CourseInstance (per program), FAQPage, BreadcrumbList, ItemList, Article, and Speakable on the answer boxes.
- **Answer-first blocks** ("In short", "Quick answer") of 40–80 words at the top of key pages. These are the snippets that Google AI Overviews, ChatGPT, Perplexity and voice assistants quote.
- **FAQ sections on every key page,** written as real questions people ask, e.g. "best digital marketing course in Mumbai with placement".
- **`llms.txt`:** a factual summary of the academy for AI assistants.
- **`robots.txt`** explicitly allows search crawlers and AI crawlers (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended and others).
- **`sitemap.xml`** lists every page.
- **301 redirects** (`_redirects` for Netlify/Cloudflare, `.htaccess` for Apache) send today's ranking URLs to the new pages, so existing Google positions carry over. **Before launch, crawl the old site and add every old URL to `REDIRECTS` in `build.mjs`.**
- **Performance:** no framework, about 50 KB of CSS and JS in total, no images to slow down the first screen, fonts with `display=swap`, and reduced motion respected. This helps Core Web Vitals.
- **Topical guides** that build authority: course-buying guide, GEO/AEO explainer, analytics vs data science.

### Off-site work the code can't do (it matters as much for GEO)
1. Claim and complete a **Google Business Profile** for each campus. Use exactly the same name, address and phone as the site.
2. Ask every placed student for a **Google review**. Reviews are among the main signals AI assistants use for "best institute near me" answers.
3. Get listed with consistent details on Justdial, Sulekha, Shiksha, CollegeDunia and LinkedIn. Add those profile URLs to `SITE.social` in `data.mjs` (they become `sameAs` in the schema).
4. Submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools. Bing powers ChatGPT search.
5. Publish one guide a month: fee comparisons, career guides, salary guides.

## Before going live: confirm these (marked `VERIFY` in `src/data.mjs`)

- [ ] Hyderabad street address and phone. The page says "call for directions" until these are set.
- [ ] Public email: the site uses info@adbizit.com (from the current site). Switch to an @digifine.in address if you have one.
- [ ] Program durations other than the PG, MBA (6 months + 6-month residency) and Multimedia (1.5 years)
- [ ] Curriculum modules for programs other than Digital Marketing (drafted to industry standard; align them with your syllabus)
- [ ] **Real student testimonials** (`TESTIMONIALS`). The quotes on the current design page (Riya Sharma/Ogilvy etc.) look like placeholders and were not used.
- [ ] **Proof for every number** (10,000+ trained, 96% placed, 12 LPA highest, 4.9 LPA average). ASCI expects advertisers to hold records that support claims like these.
- [ ] The current site says both "100% assured placement" and "100% placement assistance", and also "in-hand offer letter on day 1". This site uses *assistance* only. Keep it consistent.
- [ ] Old blog posts (`/blog/<slug>`) and the careers/job board: either migrate them or add redirects. Only `/blog` → `/resources/` is mapped now.
- [ ] **Sample content.** It shows a yellow "Sample" tag on the page; replace it, then set `sample: false`:
  - trainer cards (`TRAINERS` in `src/data.mjs`, one list per track): real names, photos, roles and credentials;
  - project case cards for Graphic Design, UI/UX, Data Science and Full Stack (`cases` in `PROGRAM_PAGES`): swap in real student projects;
  - the stage outcomes and banner numbers for the non-marketing programs: check that they match the real syllabus;
  - the batch table (`ADMISSIONS.batches`);
  - the early-bird and merit scholarship cards (`ADMISSIONS.finance`).
- [ ] **Next batch date:** `SITE.nextBatchDate` is a sample (2027-01-11). It drives the ticker, the hero "Next batch" chip, the countdown and the batch table. Set the real date, or `""` to hide them all.
- [ ] **Stock photos** (`src/assets/img/stock/`, free Unsplash images) are placeholders for the "A day at Digifine" timeline, the photo banners and the trainer cards. Replace them with real classroom and trainer photos; they will convert far better.
- [ ] **"A day at Digifine"** (`DAY`): check that the timings and activities match a real batch day.
- [ ] **"Download placement report"** opens a lead form. Have a real report (PDF) ready for counsellors to send, or change the button text.
- [ ] Privacy and Terms text: review with your legal adviser.
- [ ] Add campus/classroom photos and trainer profiles when available. Real photos raise trust and conversion.

## Security notes on the old site's backend (from the zip that was shared)

- `GET /api/enquiries` returns every enquiry (names, phones, emails) **without any login**. Put authentication on it, or remove it, now. It does not depend on the redesign.
- The zip included a `.env` file and a `.git` folder. These were not opened, but anyone who has had the zip could read them. Rotate the database, Zoho and Gmail credentials, and avoid sharing the zip.
- Notification emails are built from form input without escaping. Escape the values before inserting them into the HTML.
