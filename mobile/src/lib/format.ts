export const STAGE_LABEL: Record<string, string> = {
  NEW: "New", CONTACTED: "Contacted", VISIT_SCHEDULED: "Visit scheduled", VISITED: "Visited",
  DEMO_SCHEDULED: "Demo scheduled", DEMO_COMPLETED: "Demo completed", ENROLLED: "Enrolled", LOST: "Lost",
};
export const SUBSTATUS_LABEL: Record<string, string> = {
  NEEDS_FOLLOW_UP: "Needs follow-up", NOT_REACHABLE: "Not reachable", WRONG_NUMBER: "Wrong number", ON_HOLD: "On hold",
};
export const TASK_LABEL: Record<string, string> = {
  FIRST_CALL: "First call", CALLBACK: "Call back", SEND_DETAILS: "Send details", FEE_DISCUSSION: "Fee discussion",
  VISIT_REMINDER: "Visit reminder", DEMO_REMINDER: "Demo reminder", NO_SHOW_RECOVERY: "No-show: rebook",
  DECISION_CALL: "Decision call", REFERRAL_ASK: "Referral ask", CONFIRM_PAYMENT_MODE: "Confirm payment mode", OTHER: "Follow up",
};
export const SESSION_LABEL: Record<string, string> = {
  CAMPUS_VISIT: "Campus visit", COUNSELLING_CALL: "Counselling call", DEMO_CLASS: "Demo class",
};
export const SOURCE_LABEL: Record<string, string> = {
  website: "Website", google_lead_form: "Google lead form", meta_lead_ad: "Meta lead ad", google_ads: "Google Ads",
  meta_ads: "Meta Ads", chatgpt_ads: "ChatGPT Ads", whatsapp: "WhatsApp", walk_in: "Walk-in", google_meet: "Google Meet", referral: "Referral",
  phone: "Phone call", csv: "Import", manual: "Manual",
};
export const DETAIL_LABEL: Record<string, string> = {
  BROCHURE: "Brochure", ADDRESS: "Address", PLACEMENT_REPORT: "Placement report", PORTFOLIO: "Portfolio",
  FEE_STRUCTURE: "Fee structure", OTHER: "Other",
};

const tz = { timeZone: "Asia/Kolkata" } as const;
export function when(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso), now = new Date();
  const day = (x: Date) => x.toLocaleDateString("en-IN", tz);
  const time = d.toLocaleTimeString("en-IN", { ...tz, hour: "numeric", minute: "2-digit" });
  if (day(d) === day(now)) return `Today ${time}`;
  const tmr = new Date(now.getTime() + 86_400_000);
  if (day(d) === day(tmr)) return `Tomorrow ${time}`;
  const yst = new Date(now.getTime() - 86_400_000);
  if (day(d) === day(yst)) return `Yesterday ${time}`;
  return `${d.toLocaleDateString("en-IN", { ...tz, day: "numeric", month: "short" })} ${time}`;
}
export const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
export const firstName = (n: string) => n.split(/\s+/)[0];
