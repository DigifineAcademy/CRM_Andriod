import { waDigits } from "./phone.js";

export interface MergeData {
  first_name?: string; course?: string; branch?: string; branch_address?: string;
  map_url?: string; session_time?: string; counsellor?: string;
}

export function render(body: string, data: MergeData): string {
  return body
    .replace(/\{(\w+)\}/g, (_, k: keyof MergeData) => (data[k] ?? "").toString())
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export const waLink = (phoneE164: string, text: string) =>
  `https://wa.me/${waDigits(phoneE164)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export function formatIst(d: Date): string {
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}

/** Default WhatsApp templates seeded for each organization (editable later in settings). */
export const DEFAULT_TEMPLATES = [
  { key: "intro", name: "Intro after enquiry", body: "Hi {first_name}, this is {counsellor} from Digifine Academy. Thanks for your interest in our {course} course! When is a good time for a quick call? You can also visit us at our {branch} centre." },
  { key: "visit_reminder", name: "Visit reminder", body: "Hi {first_name}, a reminder of your visit to Digifine Academy, {branch} on {session_time}. Address: {branch_address} {map_url}\nSee you there! – {counsellor}" },
  { key: "demo_reminder", name: "Demo reminder", body: "Hi {first_name}, your {course} demo class at Digifine Academy is on {session_time}. Looking forward to seeing you! – {counsellor}" },
  { key: "no_show", name: "Missed you (rebook)", body: "Hi {first_name}, we missed you today at Digifine Academy. No worries – when would suit you for a new slot this week? – {counsellor}" },
  { key: "thank_you", name: "Thank you after visit or demo", body: "Hi {first_name}, thank you for visiting Digifine Academy today. Happy to answer any questions about the {course} course. – {counsellor}" },
  { key: "address", name: "Centre address", body: "Hi {first_name}, here is our {branch} centre address: {branch_address} {map_url}" },
  { key: "fee_followup", name: "Fee and start dates", body: "Hi {first_name}, sharing the fee details and upcoming start dates for {course}. Let me know a good time to discuss EMI options. – {counsellor}" },
  { key: "referral_ask", name: "Referral ask", body: "Hi {first_name}, hope you are enjoying the {course} course! If a friend is looking to learn too, share their name and number with me and we will take good care of them. – {counsellor}" },
];
