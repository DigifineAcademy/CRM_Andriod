import { waDigits } from "./phone.js";
import { addDays, istParts } from "./time.js";

/** Values for the {fields} in a message. An empty value is left out, or shown as "[add ...]" where the counsellor must type it. */
export type MergeData = Record<string, string>;

/** Course names that already say "Program" read better without "course" after them. */
export function render(body: string, data: MergeData): string {
  const course = data.course ?? "";
  return body
    .replace(/\b(our|the|your) \{course\} course\b/g, (_, who: string) =>
      course ? `${who} ${course}${/\b(program|course)$/i.test(course) ? "" : " course"}` : who === "your" ? "your course" : "our courses")
    .replace(/\{(\w+)\}/g, (_, k: string) => data[k] ?? "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([\n,.])/g, "$1")
    .trim();
}

export const waLink = (phoneE164: string, text: string) =>
  `https://wa.me/${waDigits(phoneE164)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export function formatIst(d: Date): string {
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}
const istDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const istClock = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

const sameIstDay = (a: Date, b: Date) => { const x = istParts(a), y = istParts(b); return x.y === y.y && x.m === y.m && x.day === y.day; };
/** "today", "tomorrow", "yesterday" or "on Wed, 24 Dec" (India time), so a message sent a day late is still right. */
export function relativeDay(d: Date, now = new Date()): string {
  if (sameIstDay(d, now)) return "today";
  if (sameIstDay(d, addDays(now, 1))) return "tomorrow";
  if (sameIstDay(d, addDays(now, -1))) return "yesterday";
  return `on ${istDate(d)}`;
}

/** The fields about a visit or demo. `at` is empty when none is booked. */
export function sessionFields(at: Date | null, now = new Date()): MergeData {
  if (!at) return { session_time: "[add date and time]", session_date: "[add date]", session_clock: "[add time]", session_day: "on [add date],", session_rel: "", that_day: "that day" };
  const rel = relativeDay(at, now), near = rel === "today" || rel === "tomorrow";
  return {
    session_time: formatIst(at), session_date: istDate(at), session_clock: istClock(at),
    session_day: near ? `${rel}, ${istDate(at)},` : `${rel},`, session_rel: rel, that_day: near ? rel : "that day",
  };
}

/** The three centres, as sent to students. */
export const CENTRES: Record<string, { address: string; mapUrl: string }> = {
  Mumbai: { address: "A-303, Vertex Vikas, Andheri East, Mumbai - 400069 (Near Andheri East Metro Station)", mapUrl: "https://maps.app.goo.gl/Sk8H52YxuVNZiW4u5" },
  Vashi: { address: "610, 6th Floor, Vashi Infotech Park, Sector 30, Vashi, Navi Mumbai, Maharashtra 400703", mapUrl: "https://maps.app.goo.gl/9Kvt3Ka6ir2TmMo56" },
  Hyderabad: { address: "4th Floor, Maria Elixir, Hitech City Rd, above Vivo Mobile Showroom, near Image Hospital, Arunodaya Colony, Vittal Rao Nagar, Madhapur, Hyderabad, Telangana 500081", mapUrl: "https://maps.app.goo.gl/zdkRV2kzjhCHyQ1x9?g_st=ic" },
};

const HI = "Hi {first_name}, this is {counsellor} from Digifine.";
const centre = (name: string, called = name) =>
  `${HI} Here is the address of our ${called} centre:\n\n${CENTRES[name].address}\n\nGoogle Maps: ${CENTRES[name].mapUrl}\n\nPlease let me know what day and time suits you, and I will book your visit. If you need help with directions, just call me on this number.`;
const DM = "https://digifine.in/course-brochures", IT = "https://digifine.in/ds-course-brochures", IT_FSD = "https://digifine.in/fsd-course-brochures", GD = "https://digifine.in/graphic-design-curriculum";
const brochure = (course: string, link: string, find?: string) =>
  `${HI} As discussed, please find the brochure for our ${course} course below:\n\n${link}\n\n${find ? `${find}\n\n` : ""}The course comes with placement assistance and EMI options. If you have any questions after going through it, just reply here or call me.`;

/**
 * WhatsApp messages for each organization (wording approved by the founder, 21 Dec 2026).
 * `group` is the heading they sit under in the lead's WhatsApp menu; no group = shown directly.
 * Changing a message here changes new databases only: a live one needs a migration (see 20261221050000_whatsapp_messages).
 */
export const DEFAULT_TEMPLATES: { key: string; group?: string; name: string; body: string }[] = [
  { key: "address_mumbai", group: "Centre address", name: "Mumbai", body: centre("Mumbai") },
  { key: "address_vashi", group: "Centre address", name: "Vashi", body: centre("Vashi", "Vashi (Navi Mumbai)") },
  { key: "address_hyderabad", group: "Centre address", name: "Hyderabad", body: centre("Hyderabad") },

  { key: "brochure_all", group: "Brochure", name: "All brochures", body: `${HI} As discussed, you can view and download all our course brochures here:\n\nDigital Marketing: ${DM}\n\nIT (Full Stack, Data Science, Data Analytics): ${IT}\n\nGraphic Design and Video Editing: ${GD}\n\nOur courses come with placement assistance and EMI options. If you have any questions, or want help choosing the right course, just reply here or call me.` },
  { key: "brochure_full_stack", group: "Brochure", name: "IT: Full Stack Development", body: brochure("Full Stack Development", IT_FSD, "On the page, scroll to the Full Stack Developer brochures (Python, Java, or AI and Cloud Engineering) and tap Download Brochure.") },
  { key: "brochure_data_science", group: "Brochure", name: "IT: Data Science, Machine Learning and AI", body: brochure("Data Science, Machine Learning and AI", IT, "On the page, look for \"Data Science and Machine Learning with Ai\" and tap Download Brochure.") },
  { key: "brochure_data_analytics", group: "Brochure", name: "IT: Data Analytics with Gen AI", body: brochure("Data Analytics with Gen AI", IT, "On the page, look for \"Data Analytics with Gen AI\" and tap Download Brochure.") },
  { key: "brochure_graphic_design", group: "Brochure", name: "Graphic Design and Video Editing", body: `${HI} As discussed, please find the brochures for our Graphic Design and Video Editing courses below:\n\n${GD}\n\nThe courses come with placement assistance and EMI options. If you have any questions after going through them, just reply here or call me.` },
  { key: "brochure_digital_marketing", group: "Brochure", name: "Digital Marketing", body: brochure("Digital Marketing", DM) },

  { key: "no_answer_first", group: "Not picked up", name: "First call, not picked up", body: `${HI} You had enquired about our {course} course, and I just tried calling you to share the details.\n\nWhat would be a good time to call you back? If you prefer, reply here with your questions and I will answer them on WhatsApp.` },
  { key: "no_answer_followup", group: "Not picked up", name: "Follow-up call, not picked up", body: `${HI} I tried calling you today to follow up on our last conversation about the {course} course.\n\nIs there anything you would like to know about the course, fees or timings? Reply here, or tell me a good time and I will call you then.` },

  { key: "visit_booked", group: "Visit", name: "Visit booked", body: "Hi {first_name}, your visit to Digifine is booked.\n\nDate: {session_date}\nTime: {session_clock}\nCentre: {venue}\n\nYou can see the centre, meet our team and ask anything about the {course} course. If you need to change the time, just reply here.\n\n{counsellor}, Digifine" },
  { key: "visit_reminder", group: "Visit", name: "Visit reminder: day before", body: `${HI} A quick reminder that your visit to our {branch} centre is {session_day} at {session_clock}.\n\nLocation: {location}\n\nPlease reply YES to confirm, or send me another time if {that_day} does not work.` },
  { key: "visit_reminder_today", group: "Visit", name: "Visit reminder: same day", body: `${HI} We look forward to meeting you {session_rel} at {session_clock} at our {branch} centre.\n\nLocation: {location}\n\nIf you are running late or need directions, call me on this number.` },
  { key: "missed_visit", group: "Visit", name: "Missed visit (rebook)", body: `${HI} We missed you at our {branch} centre {session_rel}, and I hope all is well.\n\nWould you like to visit on another day? Send me a day and time that suits you, and I will book it.` },
  { key: "thank_you_visit", group: "Visit", name: "Thank you after visit", body: "Hi {first_name}, thank you for visiting our {branch} centre {session_rel}. It was good to meet you and talk about the {course} course.\n\nIf any questions come up while you decide, reply here or call me. I can also take you through the fees, EMI options and next batch dates again.\n\n{counsellor}, Digifine" },

  { key: "demo_booked", group: "Demo", name: "Demo booked", body: "Hi {first_name}, your demo session for the {course} course at Digifine is booked.\n\nDate: {session_date}\nTime: {session_clock}\nWhere: {venue}\n\nThe session will show you how the course is taught, and you can ask the trainer your questions. If you need to change the time, just reply here.\n\n{counsellor}, Digifine" },
  { key: "demo_reminder", group: "Demo", name: "Demo reminder: day before", body: `${HI} A quick reminder that your {course} demo session is {session_day} at {session_clock}.\n\nWhere: {venue}\n\nPlease reply YES to confirm, or send me another time if {that_day} does not work.` },
  { key: "demo_reminder_today", group: "Demo", name: "Demo reminder: same day", body: `${HI} Your {course} demo session is {session_rel} at {session_clock}.\n\nWhere: {venue}\n\nPlease be there 5 to 10 minutes early so we can start on time. If you need any help, call me on this number.` },
  { key: "missed_demo", group: "Demo", name: "Missed demo (rebook)", body: `${HI} We missed you at the {course} demo session {session_rel}, and I hope all is well.\n\nWould you like to attend another one? Send me a day and time that suits you, and I will check the next available session.` },
  { key: "thank_you_demo", group: "Demo", name: "Thank you after demo", body: "Hi {first_name}, thank you for attending the {course} demo session {session_rel}. How did you find it?\n\nIf you have any questions about the course, fees, EMI options or next batch, reply here or call me. If you would like to go ahead, I can explain the admission steps.\n\n{counsellor}, Digifine" },

  { key: "intro", name: "Intro after enquiry", body: "Hi {first_name}, thank you for your enquiry about the {course} course at Digifine. I am {counsellor}, and I will be helping you with the details.\n\nMay I know if you are a student, a working professional or running a business? I can then share what suits you best. Also, what is a good time for a short call?" },
  { key: "fee_followup", name: "Fee and start dates", body: `${HI} As discussed, here are the details for the {course} course:\n\nFee: {fee}\nNext batch starts: {batch_start}\nDuration: {duration}\n\nEMI options are available. Would you like me to explain the EMI plan, or book a visit to our centre?` },
  { key: "referral_ask", name: "Referral ask", body: `${HI} I hope your {course} course is going well.\n\nIf a friend or family member is looking for a course in digital marketing, graphic design or IT, please share my number with them. I will be happy to guide them.` },
];

/**
 * Names used by app versions before 0.4.12 (and by steps created then). They show a short flat list,
 * and each one opens the matching new message.
 */
export const OLD_MENU = [
  { key: "address", name: "Centre address" }, { key: "demo_reminder", name: "Demo reminder" }, { key: "fee_followup", name: "Fee and start dates" },
  { key: "intro", name: "Intro after enquiry" }, { key: "no_show", name: "Missed you (rebook)" }, { key: "referral_ask", name: "Referral ask" },
  { key: "thank_you", name: "Thank you after visit or demo" }, { key: "visit_reminder", name: "Visit reminder" },
];
export function currentKey(key: string, lead: { demoLast: boolean; branch?: string | null; orgCode: string }): string {
  if (key === "no_show") return lead.demoLast ? "missed_demo" : "missed_visit";
  if (key === "thank_you") return lead.demoLast ? "thank_you_demo" : "thank_you_visit";
  if (key === "address") return lead.branch && CENTRES[lead.branch] ? `address_${lead.branch.toLowerCase()}` : lead.orgCode === "HYD" ? "address_hyderabad" : "address_mumbai";
  return key;
}

/** The lead's WhatsApp menu, in order: headings with their messages, then single messages. */
export function templateMenu(rows: { key: string; name: string }[]) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const menu: { name: string; key?: string; items?: { key: string; name: string }[] }[] = [];
  for (const t of DEFAULT_TEMPLATES) {
    const row = byKey.get(t.key);
    if (!row) continue; // switched off for this organization
    if (!t.group) { menu.push({ key: t.key, name: row.name }); continue; }
    let g = menu.find((m) => m.items && m.name === t.group);
    if (!g) menu.push((g = { name: t.group, items: [] }));
    g.items!.push({ key: t.key, name: row.name });
  }
  const known = new Set([...DEFAULT_TEMPLATES, ...OLD_MENU].map((t) => t.key));
  for (const r of rows) if (!known.has(r.key)) menu.push({ key: r.key, name: r.name }); // added straight in the database
  return menu;
}
