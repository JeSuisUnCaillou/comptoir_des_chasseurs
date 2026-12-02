/** Calendar days in the shops' time zone (Europe/Paris), for filters and counts of days. */

const parisHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  hourCycle: "h23",
});
const parisDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

/** Midnight in the shops' time zone (Europe/Paris) for a "YYYY-MM-DD" date. */
export function parisDay(value: string | undefined, offsetDays = 0): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const utc = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(utc.getTime())) return undefined;
  utc.setUTCDate(utc.getUTCDate() + offsetDays);
  // Paris is UTC+1 or UTC+2: find which by formatting that instant there.
  return new Date(utc.getTime() - Number(parisHour.format(utc)) * 3600_000);
}

/**
 * The "du" and "au" dates of a filter, from the query string ("YYYY-MM-DD",
 * anything else ignored), and the instants they stand for in Paris: from
 * midnight on "du" to midnight after "au", which is included. A reversed
 * range is put back in order.
 */
export function dayRange(duParam: string | undefined, auParam: string | undefined) {
  let du = duParam && parisDay(duParam) ? duParam : undefined;
  let au = auParam && parisDay(auParam) ? auParam : undefined;
  if (du && au && du > au) [du, au] = [au, du];
  return { du, au, from: parisDay(du), to: parisDay(au, 1) };
}

/**
 * Like `dayRange`, but a period of `days` days ending today when nothing is
 * asked: a lone "au" gets the `days` days ending on it, a lone "du" runs to today.
 */
export function lastDays(duParam: string | undefined, auParam: string | undefined, days: number, now = new Date()) {
  const asked = dayRange(duParam, auParam);
  const au = asked.au ?? parisToday(now);
  const du = asked.du ?? parisToday(parisDay(au, 1 - days)!);
  return { ...dayRange(du, au), asked };
}

/** Days from one "YYYY-MM-DD" date to another. */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Today's date in Paris, as "YYYY-MM-DD". */
export function parisToday(now = new Date()) {
  return parisDate.format(now);
}

/** A "YYYY-MM-DD" day a date field sent: null when empty, undefined when it is no day. */
export function optionalDay(raw: string): string | null | undefined {
  if (raw === "") return null;
  const utc = new Date(`${raw}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(utc.getTime()) && utc.toISOString().startsWith(raw)
    ? raw
    : undefined;
}

const longDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "30 novembre 2026" for a "YYYY-MM-DD" day. */
export function formatDay(day: string) {
  return longDay.format(new Date(`${day}T12:00:00Z`));
}

const parisParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The Paris wall clock of an instant, as a datetime field writes it: "YYYY-MM-DDTHH:MM". */
export function parisDateTimeValue(at: Date) {
  const p = Object.fromEntries(parisParts.formatToParts(at).map((part) => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The instant a "YYYY-MM-DDTHH:MM" datetime field stands for in Paris; undefined when it is none. */
export function parisDateTime(raw: string): Date | undefined {
  const wall = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? Date.parse(`${raw}:00Z`) : NaN;
  if (Number.isNaN(wall) || !new Date(wall).toISOString().startsWith(raw)) return undefined;
  // Paris is UTC+1 or UTC+2: guess, then correct with the offset at the guess.
  const offset = (t: number) => Date.parse(`${parisDateTimeValue(new Date(t))}:00Z`) - t;
  const guess = wall - offset(wall);
  return new Date(wall - offset(guess));
}

const parisMinute = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Paris" });

/** "dimanche 29 novembre 2026 à 21:30", at the shops' hour (Europe/Paris). */
export function formatParisMinute(at: Date) {
  return parisMinute.format(at);
}

/** The "YYYY-MM-DD" day `days` days after another (before when negative). */
export function addDays(day: string, days: number) {
  const utc = new Date(`${day}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

/** The Monday starting the week of a "YYYY-MM-DD" day: the shops' weeks run Monday to Sunday. */
export function weekStart(day: string) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/**
 * The week a "?semaine=YYYY-MM-DD" asks for (any of its days), the current
 * one when it asks for none or for a week still to come: its Monday, and the
 * instants it runs between in Paris, from Monday 00:00 to the next Monday 00:00.
 */
export function weekOf(asked: string | undefined, now = new Date()) {
  const current = weekStart(parisToday(now));
  const day = asked && parisDay(asked) ? weekStart(asked) : current;
  const monday = day > current ? current : day;
  return { monday, current: monday === current, from: parisDay(monday)!, to: parisDay(monday, 7)! };
}

const shortDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

/** "du 30 novembre au 6 décembre 2026" for the week starting on a Monday. */
export function formatWeek(monday: string) {
  return `du ${shortDay.format(new Date(`${monday}T12:00:00Z`))} au ${formatDay(addDays(monday, 6))}`;
}

/** "30/11" for a day, to name a week under its bar. */
export function formatDayShort(day: string) {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}
