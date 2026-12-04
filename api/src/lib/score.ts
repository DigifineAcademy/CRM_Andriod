import type { Enquiry, Session, Note } from "../db.js";

/**
 * Transparent points score (blueprint: "Score, rules first"). Weights are a starting point to tune.
 * Hot = 70+, Warm = 40–69, Cold = under 40.
 */
export function computeScore(
  e: Pick<Enquiry, "source" | "firstCalledAt" | "contactedAt" | "lastContactedAt" | "createdAt" | "stage">,
  sessions: Pick<Session, "status">[],
  notes: Pick<Note, "body">[],
  now = new Date(),
): { score: number; temperature: "HOT" | "WARM" | "COLD"; reason: string } {
  if (e.stage === "ENROLLED") return { score: 100, temperature: "HOT", reason: "Enrolled" };
  if (e.stage === "LOST") return { score: 0, temperature: "COLD", reason: "Lost" };

  const parts: [string, number][] = [];
  if (["walk_in", "referral"].includes(e.source)) parts.push([e.source === "referral" ? "referral" : "walk-in", 20]);
  else if (["website", "google_lead_form", "meta_lead_ad", "google_ads", "meta_ads", "chatgpt_ads"].includes(e.source)) parts.push(["paid/web lead", 10]);

  if (e.firstCalledAt || e.contactedAt) parts.push(["answered call", 10]);

  const booked = sessions.some((s) => s.status !== "CANCELLED");
  const attended = sessions.filter((s) => s.status === "COMPLETED").length;
  if (booked) parts.push(["session booked", 15]);
  if (attended) parts.push([attended > 1 ? "visited + demo" : "attended session", 25]);

  if (notes.some((n) => /\b(fee|fees|emi|price|cost|batch|discount|installment)\b/i.test(n.body))) parts.push(["asked fees/dates", 10]);
  if (notes.some((n) => /\b(this month|next week|immediately|asap|join soon|start soon)\b/i.test(n.body))) parts.push(["wants to start soon", 10]);

  const lastTouch = e.lastContactedAt ?? e.createdAt;
  const quietDays = Math.floor((now.getTime() - lastTouch.getTime()) / 86_400_000);
  const decay = Math.min(30, Math.floor(quietDays / 3) * 5);
  if (decay) parts.push([`${quietDays}d quiet`, -decay]);

  const noShows = sessions.filter((s) => s.status === "NO_SHOW").length;
  if (noShows >= 2) parts.push(["2+ no-shows", -15]);

  const score = Math.max(0, Math.min(100, parts.reduce((a, [, p]) => a + p, 0)));
  const temperature = score >= 70 ? "HOT" : score >= 40 ? "WARM" : "COLD";
  const reason = parts.filter(([, p]) => p > 0).map(([l]) => l).join(", ") || "new lead";
  return { score, temperature, reason };
}
