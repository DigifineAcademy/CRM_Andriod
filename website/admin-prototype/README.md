# Website backend — clickable prototype

`index.html` is a clickable prototype of the Digifine website backend (open it through any local server, e.g. `python3 -m http.server`). It uses sample data and saves nothing. Use **Viewing as** at the top to switch between Super Admin, Admin, Sales Executive and Editor.

## What it shows

| Area | What you can do |
|---|---|
| Dashboard | Leads today / 7 / 30 days, leads per day, top sources, pages and forms, recent activity. Editors see website stats only. |
| Leads | Every form submission with date, time, name, phone, email, program, campus, form name, page name, page URL, referrer, UTM, IP, device, status. Search and filters. Export (CSV/Excel) only for Super Admin and Admin. |
| Pages & editor | Visual editor: click to select, double-click to type on the page, drag sections in, reorder, duplicate, hide on mobile/desktop, undo/redo, desktop/tablet/mobile preview, version history with restore, publish. New pages from templates (ad landing page, program page, blank). Page SEO fields. |
| Media library | Upload videos and images (drag and drop), add YouTube/Shorts links, see where each file is used, replace a file everywhere, set it as the top reel of any page. |
| Tracking codes | Add GTM, GA4, Google Ads conversion, Meta Pixel (just paste the ID) or any custom code. Choose head / start of body / end of body, and entire site / only these pages / all except these pages. On/off switch per code. |
| Integrations & API | CRM (always on), server-side conversions, WhatsApp API, email alerts, Google Sheets, Meta/Google lead forms, Zapier/Make, webhooks with a sample payload, API keys (Super Admin only). |
| Users & roles | Invite users, change roles, remove access; permission matrix. |
| Site settings | Call and WhatsApp numbers, email, hours, next batch date, announcement bar. |
| Activity log | Who changed what, and when. |

## Roles

| Permission | Super Admin | Admin | Sales Executive | Editor |
|---|:-:|:-:|:-:|:-:|
| See leads | ✓ | ✓ | ✓ | |
| Export leads | ✓ | ✓ | | |
| Delete leads | ✓ | | | |
| Edit pages, publish, upload media | ✓ | ✓ | | ✓ |
| Tracking codes, integrations, site settings, users, activity log | ✓ | ✓ | | |
| Create API keys | ✓ | | | |

## How the real one would be built (proposal)

- **One backend, not two.** Add a "Website" module to the existing CRM API in `api/` (Fastify + Prisma + MariaDB). It already has logins, roles, OTP, an audit log, lead storage (`Enquiry`), Excel export and ad conversion events, so the website reuses them instead of duplicating them. Website roles (Editor) are added alongside the CRM roles.
- **Pages as blocks.** The site's sections (hero + reel, enquiry bar, curriculum stages, FAQ…) become blocks stored as JSON per page, with revisions. The editor edits blocks; publishing regenerates the static pages, so the site stays fast and SEO-friendly. Drag-and-drop works at the section level and styles come from the brand kit, so edits can't break the design.
- **Media** in object storage (Cloudflare R2 or S3) with automatic compression and a CDN; YouTube links stay on YouTube.
- **Tracking codes** stored with placement + page rules and injected at publish time. Only Admin/Super Admin can edit them, because scripts can read form data.
- **Leads** keep the fields the current backend has (date, time, IP, page URL, page name, referrer, form fields) plus UTM, device and consent, and permissions are enforced on the server for every request — including export.
