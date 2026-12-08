import { z } from "zod";
import { addDays, istTime, startOfIstDay, endOfIstDay } from "./time.js";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const rangeQuery = z.object({
  from: ymd.optional(), to: ymd.optional(), days: z.coerce.number().int().min(1).max(730).optional(),
});

/** IST calendar range. `from`/`to` (YYYY-MM-DD, inclusive) win over `days`; default = `defDays` ending today. */
export function resolveRange(q: z.infer<typeof rangeQuery>, defDays = 30) {
  const now = new Date();
  if (q.from || q.to) {
    const day = (s: string) => { const [y, m, d] = s.split("-").map(Number); return istTime(y, m - 1, d, 0, 0); };
    const start = q.from ? day(q.from) : startOfIstDay(addDays(now, -(defDays - 1)));
    const end = q.to ? endOfIstDay(day(q.to)) : endOfIstDay(now);
    return { start, end: new Date(end.getTime() + 59_999) };
  }
  const days = q.days ?? defDays;
  return { start: startOfIstDay(addDays(now, -(days - 1))), end: new Date(endOfIstDay(now).getTime() + 59_999) };
}
