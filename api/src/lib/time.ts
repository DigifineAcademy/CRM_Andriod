// All times are stored in UTC; working-hour rules use India Standard Time (UTC+5:30, no DST).
const IST_OFFSET_MIN = 330;

export const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
export const addDays = (d: Date, n: number) => addMinutes(d, n * 1440);

/** Parts of a UTC instant as seen on an IST wall clock. */
export function istParts(d: Date) {
  const shifted = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return {
    y: shifted.getUTCFullYear(), m: shifted.getUTCMonth(), day: shifted.getUTCDate(),
    h: shifted.getUTCHours(), min: shifted.getUTCMinutes(), weekday: shifted.getUTCDay(),
  };
}

/** UTC instant for a given IST wall-clock time. */
export function istTime(y: number, m: number, day: number, h: number, min = 0): Date {
  return new Date(Date.UTC(y, m, day, h, min) - IST_OFFSET_MIN * 60_000);
}

export function endOfIstDay(d: Date): Date {
  const p = istParts(d);
  return istTime(p.y, p.m, p.day, 23, 59);
}
export function startOfIstDay(d: Date): Date {
  const p = istParts(d);
  return istTime(p.y, p.m, p.day, 0, 0);
}

/** Next working day (Mon–Sat) at the given IST hour. */
export function nextWorkingDayAt(d: Date, hour: number, minute = 0): Date {
  let p = istParts(addDays(d, 1));
  if (p.weekday === 0) p = istParts(addDays(d, 2));
  return istTime(p.y, p.m, p.day, hour, minute);
}

/** Working hours: Mon–Sat, 10:00–19:30 IST (configurable later in settings). */
export function isWorkingHours(d: Date): boolean {
  const p = istParts(d);
  if (p.weekday === 0) return false;
  const mins = p.h * 60 + p.min;
  return mins >= 600 && mins <= 1170;
}
