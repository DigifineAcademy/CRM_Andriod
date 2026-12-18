import { prisma } from "../db.js";

/** Words that do not tell courses apart. */
const FILLER = new Set(["program", "programme", "course", "in", "the", "of", "and", "with", "for", "a", "an", "certification", "certificate", "level"]);
const SAME: Record<string, string> = { masters: "master", "master's": "master", pg: "post graduate", ml: "machine learning", ui: "ui", ux: "ux", multimedia: "multi media" };

/** The meaningful words of a course name: lower case, no punctuation, filler words dropped. */
export function courseWords(name: string): Set<string> {
  const text = name.toLowerCase().replace(/&/g, " and ").replace(/['’]s\b/g, "").replace(/[^a-z0-9/ ]+/g, " ").replace(/\//g, " ");
  const words = text.split(/\s+/).filter(Boolean).flatMap((w) => (SAME[w] ?? w).split(" "));
  return new Set(words.filter((w) => !FILLER.has(w)));
}

/** How alike two course names are, 0 to 1 (shared words over all words). */
export function courseSimilarity(a: string, b: string) {
  const x = courseWords(a), y = courseWords(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / new Set([...x, ...y]).size;
}

/**
 * The CRM course a website form's course text means. Exact name first (any letter case),
 * then the closest name when it is clearly the closest (shares most words, and clearly more than the next best).
 */
export async function matchCourse(orgId: string, text: string | null | undefined) {
  const wanted = (text ?? "").trim();
  if (!wanted) return null;
  const courses = await prisma.course.findMany({ where: { organizationId: orgId, active: true }, select: { id: true, name: true, group: true } });
  const exact = courses.find((c) => c.name.toLowerCase() === wanted.toLowerCase());
  if (exact) return exact;
  const scored = courses.map((c) => ({ c, s: courseSimilarity(wanted, c.name) })).sort((a, b) => b.s - a.s);
  const [best, next] = scored;
  if (!best || best.s < 0.6) return null;
  if (next && best.s - next.s < 0.15) return null; // two courses fit about as well: leave it for a person
  return best.c;
}
