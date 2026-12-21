# Digifine Academy CRM

Sales CRM for Digifine Academy: Android app for counsellors and managers, backed by one API and one MySQL database. Built from the *Digifine Academy CRM — CTO Architecture & Product Blueprint* and the v1 product spec.

```
api/        TypeScript API (Fastify + Prisma + MySQL 8)
mobile/     The app: Android, iPhone and web from one codebase (Expo / React Native)
website/    Enquiry-form snippet that captures UTM and ad click IDs
docker-compose.yml   MySQL + API on one server
```

## What works in this first build (Phase 1a)

| Area | Included |
| --- | --- |
| Sign-in and roles | Email + password; super admin, admin, sales manager, sales lead, executive, intern; every request checked on the server |
| Two organizations | Mumbai + Navi Mumbai (Vashi) and Hyderabad; a Hyderabad user cannot see Mumbai data even by editing a request |
| Lead capture | Website / ad webhook endpoint with API key, quick add in the app (WhatsApp, phone, walk-in, referral...), duplicate check on mobile number |
| Contacts and enquiries | One person, one enquiry per course; other enquiries shown on the lead |
| Routing | Least-loaded counsellor who sells that course; previous owner kept for 30 days; referrals go to the referrer's counsellor |
| Speed-to-lead | First-call step due in 5 minutes; untouched after 15 minutes in working hours → reassigned once |
| Funnel | New → Contacted → Visit scheduled → Visited → Demo scheduled → Demo completed → Enrolled, plus Lost; every stage date kept |
| Rules from v1 | Brochure + address before a visit; lost needs a reason; a connected call needs a note; intern enrolments need manager approval |
| Today queue | One ranked list: overdue first, first calls first, then hottest lead; visits and demos today; leads with no next step |
| Calls | Tap Call → phone dialer (own SIM) → on return the app asks for the outcome |
| WhatsApp | Tap WhatsApp → pick a template → WhatsApp opens in that lead's chat with the message typed; click and template logged |
| Visits and demos | Campus visit, counselling call, offline or live-online demo; reminder steps day before and 2 h before; no-show → rebook step |
| Enrolment | Conversion form, discount, registration amount, EMI schedule (2/3/4), follow-up credit |
| Lead score | Transparent points score with reason, Hot / Warm / Cold |
| Ad platforms | Click IDs stored; Lead, Qualified, Visited, Demo completed and Enrolled (with fee) events queued per platform |
| Dashboard | Funnel with stage-to-stage %, speed-to-lead median, overdue steps, revenue, per counsellor, sources, courses, lost reasons |

### Added in 0.2.0

| Area | Included |
| --- | --- |
| Access levels | Founder sets per person: Everything (super admin), Whole organization, Their team (standard), Own leads only. Managers see their team at any depth, never people above them |
| Users and access | More → Users and access (founder only): add people, role, access, reporting line, organizations, deactivate, reset password |
| Team screen | Per person: calls (connected), WhatsApp sent and % of new leads messaged, follow-ups set, visits and demos booked/done, overdue steps, main vs follow-up sales, live status (active / inactive / off hours); tap for their open steps and upcoming visits/demos |
| Working hours and inactivity | Default 09:00–22:00 IST; managers set hours per day or as default, or mark a day off. 30 minutes without using the app inside working hours → notification to the manager chain. Inactivity report downloads as CSV |
| Notifications | Alarm with sound for every open step and 30 min before / at each visit or demo, even with the app closed; alerts for new leads, reassignments, approvals, inactivity; bell with unread count |
| Reports | Today / 7 / 30 / 90 days / custom dates; every number opens the leads behind it; main sales and follow-up sales counted separately, with who followed up on whose sale |
| Enrolment | Payment mode dropdown: full, 2–12 EMIs, not decided; batch start date from a calendar |
| Branding | D.A.D.E logo on sign-in and More, brain icon as the app icon, brand navy #393959 |

Alerts reach a phone within about a minute while the app is open and roughly every 15 minutes when it is closed (Android limits background checks). Instant alerts to a closed app need Firebase Cloud Messaging, planned with the hosted server.

### Added in 0.3.0: web version, iPhone, import and export

| Area | Included |
| --- | --- |
| Web version | Every feature of the app in a browser at `<server address>/app` (e.g. `https://crm-api.digifine.in/app`), served by the same server. Build it with `cd mobile && npm run build:web` |
| Import | More → Import and export (managers, admins, founder). Excel (.xlsx) or CSV, up to 5,000 rows per file. Recognises common column names (Student Name, Mobile Number, Counsellor, Remarks...), Indian dates (DD/MM/YYYY 4:30 pm), stage, owner, notes, next follow-up (call back / visit / demo), enrolment fee. Preview first; duplicates by phone are skipped or updated; template with instructions to download |
| Export | Excel with sheets Leads, Notes, Follow-ups, Visits and demos, Enrolments; or CSV. All leads or a period / stage; only what the person may see. The Leads sheet can be imported back |
| iPhone | Same app; build on a Mac. See `docs/IOS.md` (free install on your own iPhone, or TestFlight for the team) |

### Added in 0.4 (step 1): security, user history, leads order

| Area | Included |
| --- | --- |
| Email code at sign-in | After the password, a 6-digit code is emailed to the person (expires in 10 minutes, 5 tries, Resend after 30 seconds). Sent from the CRM mailbox (`SMTP_USER`, `SMTP_PASS` in `api/.env`). On by default once email is set; `LOGIN_CODE=off` keeps it off until every user's email is correct. Users and access shows who has not confirmed their email yet |
| Auto sign-out | A device is signed out after 24 hours without activity. Background checks for reminders do not count as activity. Sign out ends the session on the server; deactivating a person signs them out everywhere |
| Wrong passwords | 10 wrong passwords from the same network in 15 minutes pause sign-in there for 15 minutes; a correct sign-in resets the count |
| User history | More → User history. Sign-ins and failures, codes, device and IP, leads opened, edits, calls, WhatsApp, assignments, enrolments, imports, exports, access changes (with before and after). The database refuses any change or deletion of history |
| Permissions | Users and access has switches per person: assign calls, mark cancellations and absconding, record EMI payments, import leads, download inactivity report, view user history. Export is the founder's only |
| Leads list | Newest first (website leads show at the top). Sort by Newest, Oldest, Next follow-up or Hottest; each person's choice is remembered |

### Added in 0.4 (step 2): visitor form, registration form, audience report

| Area | Included |
| --- | --- |
| Visitor form | For every centre visit or Google Meet enquiry: first and last name, email, phone, alternate phone, place, education, college, date of birth, courses enquired (one or more), sales representative, counsellor, date of visit. From Add → Visitor form, or a lead's Visits section. Matches the lead by phone (or creates it), one lead per course, moves it to Visited, completes that day's booked visit, and adds a follow-up call |
| Visitor fills it | Add → Hand phone to visitor: the phone shows only the form; the staff password unlocks the CRM again. Or More → Visitor form link and QR: a personal link (30 days) to send on WhatsApp, or a branch QR code for reception (1 year). The visitor's page needs no sign-in |
| Registration form | On a lead, Registration form (enrol): student details (pre-filled), course, sales representative (gets the sale), enrolment officer, date of enrolment, fees, discount, net fees, registration paid and how, balance, payment plan (full or 1 to 12 months EMI, in-house or finance partner with loan status) |
| Confirmation email | Sent to the student as soon as the form is saved, from the CRM mailbox (fees, balance, plan, EMI dates). The lead shows whether it was sent, with Send again. Gmail keeps a copy in the mailbox's Sent folder |
| Audience report | Reports → Audience report: visitors and visit-to-enrolment rate by age, education, course, place, college, branch and channel |

### Added in 0.4 (step 3): enrolment status and in-house EMI

| Area | Included |
| --- | --- |
| Enrolment status | Active, Cancelled & refunded (date, reason, note, refund amount and date), Absconded (date, reason, note). Reasons: Financial, Job or time, Relocated, Not satisfied, Health, Personal or family, Unreachable, Joined elsewhere, Other. Shows collected, refunded and revenue lost; unpaid EMIs stop (and restart if made active again). Needs the "mark cancellations and absconding" switch |
| In-house EMI | On the registration form the EMIs are pre-filled one a month after enrolment; every date and amount can be changed and they must add up to the balance. Later: Change EMI dates or amounts (paid EMIs stay; each change is kept with its reason), Record payment (amount, date, mode; part payments allowed), finance partner loan status. Needs the "record EMI payments" switch |
| Reminders | The counsellor is notified 2 days before an EMI is due; the counsellor and their managers once when it is overdue (working hours, grouped per person) |
| EMI collections | More → EMI collections: overdue (with days late), due in the next 7 days, collected this month |
| Reports | Gross and net sales, cancelled, absconded, refunds, revenue lost, why students left, and leavers per counsellor with their rate. The export's Enrolments sheet has status, reason and refund |

### Added in 0.4 (step 4): daily call lists, bulk reassign, calls report

| Area | Included |
| --- | --- |
| Call lists | Today → Call lists → New call list: who calls, the calling day, the order (oldest, newest or hottest first), and one or more blocks, each with its own courses, lead dates, branch and sources (e.g. Graphic Design leads 1 Nov to 10 Dec plus Digital Marketing leads 1 to 7 Dec). Check how many leads first; leads already on someone's list that day are named, and you can still go ahead. Owners do not change. Up to 1,000 leads per list. Needs the "assign calls" switch; you can only give calls to yourself or your team |
| Calling | The counsellor sees "My call list" on Today and a queue in the chosen order with Call, Log call and WhatsApp. Only a logged call takes a lead off. Leads not called carry over to the next days |
| Progress | Each list shows total, called, connected and pending, per block too, with a lead-date bar (green all called, amber some left, grey none) and the dates not covered |
| Reassign | Move pending leads (all, one block, or a range of lead dates) to one person or split equally among several. In Leads, Select to reassign changes the owner of many leads at once |
| Calls report | Reports → Calls report: assigned, called, connected, pending and all calls, per counsellor and per day |

### Added in 0.4 (step 5): My day briefing (free, no AI)

| Area | Included |
| --- | --- |
| My day | A card at the top of Today, and a screen that opens by itself the first time the app is used each day. Counts for today (to call, follow-ups, demos, visits, EMIs due), "You're missing" (overdue calls, demos in the next 2 days not confirmed by a call or WhatsApp, hot leads not called for 3+ days, no-shows not booked again, leads with no next step) and a suggested calling order |
| Morning notification | One notification at the start of each person's working hours with their day |
| Managers | My day → My team: each person's counts and what they are missing; tap to open their day |

### Changed in 0.4.5: programs, combo and custom courses, registration note

| Area | Included |
| --- | --- |
| Programs | Digifine's 23 programs in four groups (Digital Marketing, Graphic Design, UI/UX, IT Programs), in every organization. Existing courses with the same name keep their leads. The older general names (Digital Marketing, Graphic Design, Video Editing, Machine Learning and AI; Data Science, Machine Learning and AI) stay for leads and website forms in a "General enquiry" group and are not offered at registration |
| Course at registration | One course, a combo (two or more courses, shown as "A + B"), or a custom course typed in |
| Registration note | A note at the bottom of the registration form, kept on the lead; tick "Don't include this note in the student's email" to keep it for the team only |

### Changed for go-live: lead assignment

| Area | Included |
| --- | --- |
| New leads | Website, ad and imported leads stay **unassigned**. Only the founder and people switched on for **"Assign and reassign leads"** (Users and access; for the CSO and CFO) see them, under Leads → Unassigned, and get a notification when one arrives. `AUTO_ASSIGN_LEADS=on` in `api/.env` brings back automatic routing |
| Assigning | Only the founder and people with that switch can assign or reassign leads, one at a time (on the lead) or many at once (Select to assign). The counsellor gets a notification ("Lead assigned to you" / "5 leads assigned to you") and a first call |
| Own leads | Leads a counsellor adds or registers through a visitor form stay with them |
| Call lists | A counsellor can open and call every lead on their call list, even one someone else owns, while it is on the list |
| Lead list | Each lead shows when it came in |
| Form fields | More → Form fields (founder): add your own fields to the visitor form or the registration form (short text, long text, number, date, dropdown, yes/no), required or optional, in any order; hide one without losing answers. They appear in every version of the form, and the answers show on the lead |
| Call duration | Android app: after a call made from the CRM, the call log screen fills in how long it lasted (and whether it was answered) from the phone's call log. Each counsellor allows "Call logs" once; only the call to that lead's number is read. iPhone and web: an optional "minutes" box. Calls report shows talk time per counsellor and day. The native part is in `mobile/modules/call-log` (Android only), so it needs a new APK, not an over-the-air update |
| Moving leads | Team → a person → Move their leads: open (or all) leads, some courses or lead dates, to one person or split equally (assign-leads switch) |
| Organizations | People in both organizations come back to the one they used last; notifications open in the right organization |

### Added in 0.4.12: WhatsApp messages and lead date

| Area | Included |
| --- | --- |
| WhatsApp messages | 24 messages in the lead's WhatsApp menu, under Centre address (Mumbai, Vashi, Hyderabad), Brochure (all, Full Stack, Data Science, Data Analytics, Graphic Design, Digital Marketing), Not picked up, Visit and Demo, plus intro, fee and start dates, and referral ask. Name, course, centre, date and time are filled in; anything the CRM does not know shows as "[add ...]" for the counsellor to type in WhatsApp. The wording is in `api/src/lib/templates.ts`; a live database gets it from the migration `20261221050000_whatsapp_messages` |
| Lead date | Add lead has a Lead date: today unless you pick an earlier day. The lead then counts on that day in lists, reports and call lists. The first call is still due now. The date shows on the lead, and the timeline says the lead was added later |

**Email setup (once):** create `crm@adbizit.com` in Google Workspace, turn on 2-Step Verification for it, create an App Password, then add to `api/.env`:

```
SMTP_USER=crm@adbizit.com
SMTP_PASS=<the 16-letter App Password>
LOGIN_CODE=off
```

Restart the server. Check every person's email in Users and access, then change `LOGIN_CODE=off` to `LOGIN_CODE=on` and restart. Without email settings, codes are printed in the server window instead of being emailed (useful for testing on the Mac).

### Updating a running server

```bash
git pull
cd api && npm install && npm run setup
```

Then restart the server the way it is run there (for example `npm run build && npm start`, or restart the pm2/systemd service). `npm run setup` applies database changes; it adds the test logins (`@digifine.test`) only to an empty database, never to a live one that already has users.

To refresh the web version after an update: `cd mobile && npm install && npm run build:web` (then restart the server).

**Not yet built** (next phases): instant push to a closed app (Firebase), voice notes with AI structuring, the job that sends queued events to Google Ads / Meta / ChatGPT Ads (needs account access), admin screens for courses and templates (seeded for now), CSV import of the Google Sheet, web app, iOS build, cloud telephony.

## Database

MySQL 8, character set utf8mb4. Connection string in `api/.env`:
`DATABASE_URL=mysql://USER:PASSWORD@HOST:3306/digifine_crm`. Managed MySQL (for example AWS RDS for MySQL, Mumbai region) works the same way.

On a Mac for testing:

```bash
brew install mysql
brew services start mysql
mysql -u root -e "CREATE DATABASE digifine_crm; CREATE USER 'crm'@'localhost' IDENTIFIED BY 'choose-a-password'; GRANT ALL ON digifine_crm.* TO 'crm'@'localhost';"
```

## Run the API locally

```bash
cd api
cp .env.example .env          # set DATABASE_URL, JWT_SECRET, LEAD_API_KEY
npm install
npm run setup                 # generates the DB client, creates tables, adds organizations, courses, templates, test logins
npm run dev                   # http://localhost:4000/health
```

Tests (use a throwaway database, they create data): `DATABASE_URL=mysql://.../digifine_crm_test npm test`

## Put the API on a server

Any small Linux VM (AWS Mumbai region per the blueprint) with Docker:

```bash
cp .env.example .env          # DB_PASSWORD, DB_ROOT_PASSWORD, JWT_SECRET, LEAD_API_KEY: long random strings
docker compose up -d --build
docker compose exec api npx tsx prisma/seed.ts
```

Put HTTPS in front of port 4000 (for example Caddy or a load balancer) at an address like `https://crm-api.digifine.in`. That address is what the app asks for on the sign-in screen.

## Build the Android app

```bash
cd mobile && npm install
cd android && ./gradlew assembleRelease      # needs JDK 17 and the Android SDK
# APK: mobile/android/app/build/outputs/apk/release/app-release.apk
```

The current APK is signed with the debug key: fine for installing on test phones, not for the Play Store. Create a release keystore before publishing.

## Test logins (seed)

All use password `Digifine@2026` (set `SEED_PASSWORD` to change). Change or remove them before real use.

| Email | Role | Organization |
| --- | --- | --- |
| founder@digifine.test | Super admin | Both |
| cso@digifine.test | Admin (CSO) | Both |
| manager.mumbai@digifine.test | Sales manager | Mumbai + Vashi |
| lead.mumbai@digifine.test | Sales lead | Mumbai + Vashi |
| exec1.mumbai@digifine.test, exec2.mumbai@digifine.test | Sales executive | Mumbai + Vashi |
| intern.mumbai@digifine.test | Sales intern | Mumbai + Vashi |
| manager.hyd@digifine.test, exec1.hyd@digifine.test | Manager, executive | Hyderabad |

## Sending a lead from the website or an ad webhook

```bash
curl -X POST https://crm-api.digifine.in/public/leads \
  -H "x-api-key: $LEAD_API_KEY" -H "content-type: application/json" \
  -d '{"org":"MUM-NM","name":"Priya Shah","phone":"9876543210","course":"Data Analytics","utm_source":"google","gclid":"..."}'
```

Fields: `org` (MUM-NM or HYD), `branch`, `name`, `phone`, `email`, `city`, `course` (exact course name), `mode`, `message`, `source`, `campaign`, `utm_*`, `landing_page`, `gclid`, `gbraid`, `wbraid`, `fbclid`, `fbp`, `fbc`, `click_id`, `consent`, `referred_by_phone`. See `website/lead-capture.html`.
