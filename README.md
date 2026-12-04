# Digifine Academy CRM

Sales CRM for Digifine Academy: Android app for counsellors and managers, backed by one API and one PostgreSQL database. Built from the *Digifine Academy CRM — CTO Architecture & Product Blueprint* and the v1 product spec.

```
api/        TypeScript API (Fastify + Prisma + PostgreSQL)
mobile/     Android app (Expo / React Native; the same code will build for iOS)
website/    Enquiry-form snippet that captures UTM and ad click IDs
docker-compose.yml   PostgreSQL + API on one server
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

**Not yet built** (next phases): push notifications, voice notes with AI structuring, the job that sends queued events to Google Ads / Meta / ChatGPT Ads (needs account access), admin screens for users/courses/templates (seeded for now), CSV import of the Google Sheet, web app, iOS build, cloud telephony.

## Run the API locally

```bash
cd api
cp .env.example .env          # set DATABASE_URL, JWT_SECRET, LEAD_API_KEY
npm install
npm run setup                 # generates the DB client, creates tables, adds organizations, courses, templates, test logins
npm run dev                   # http://localhost:4000/health
```

Tests (use a throwaway database, they create data): `DATABASE_URL=postgresql://.../digifine_crm_test npm test`

## Put the API on a server

Any small Linux VM (AWS Mumbai region per the blueprint) with Docker:

```bash
cp .env.example .env          # DB_PASSWORD, JWT_SECRET, LEAD_API_KEY: long random strings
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
