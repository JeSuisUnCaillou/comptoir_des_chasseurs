import { addDays, dayRange, lastDays, parisDay, parisToday } from "@/lib/dates";

/** A week of the shop: Monday to Sunday in Paris, numbered from the shop's first. */
export type Week = { number: number; label: string };

const dayMonth = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const dayOnly = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** « du 14 au 20 décembre 2026 », « du 30 novembre au 6 décembre 2026 », the year twice when it changes. */
function spanLabel(monday: string, sunday: string) {
  const a = new Date(`${monday}T12:00:00Z`);
  const b = new Date(`${sunday}T12:00:00Z`);
  const start =
    a.getUTCFullYear() !== b.getUTCFullYear()
      ? fullDay.format(a)
      : a.getUTCMonth() !== b.getUTCMonth()
        ? dayMonth.format(a)
        : dayOnly.format(a);
  return `du ${start} au ${fullDay.format(b)}`;
}

/** The day of the week of a "YYYY-MM-DD" day: 0 for Monday, 6 for Sunday. */
function weekday(day: string) {
  return (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** The Monday, "YYYY-MM-DD", of the Paris week holding an instant. */
export function mondayOf(at: Date) {
  const day = parisToday(at);
  return addDays(day, -weekday(day));
}

/**
 * The Monday, "YYYY-MM-DD", whose midnight a declared end of the week moves:
 * the next one for a Sunday, that day for a Monday (salaries paid past
 * midnight). Undefined on any other day: such an end moves no week.
 */
export function cutMonday(at: Date) {
  const day = parisToday(at);
  const w = weekday(day);
  return w === 6 ? addDays(day, 1) : w === 0 ? day : undefined;
}

/** An end of the week a gérant declared: the instant the week stops, and who said so. */
export type DeclaredEnd = { declaredAt: Date; by: string };

/**
 * A week of the shop with its bounds: lines from `from` included to `to`
 * excluded, `to` null for the week still going. `declared` is the end a
 * gérant set, when the week did not stop at Monday midnight.
 */
export type WeekSpan = Week & { from: Date; to: Date | null; declared: DeclaredEnd | null };

/**
 * The weeks of a shop opened at `opened`, Monday to Sunday in Paris, from the
 * one holding the opening to the one going on at `now`. A week stops at
 * midnight on Monday, or at the end of the week a gérant declared that
 * Sunday or Monday (the latest of `ends`, given in the order they were
 * declared); the next starts there. Oldest first.
 */
export function weekList(opened: Date, ends: DeclaredEnd[], now = new Date()): WeekSpan[] {
  const declared = new Map<string, DeclaredEnd>();
  for (const end of ends) {
    const monday = cutMonday(end.declaredAt);
    if (monday) declared.set(monday, end);
  }
  const first = mondayOf(opened);
  const list: WeekSpan[] = [];
  let from = opened;
  for (let i = 0; ; i++) {
    const monday = addDays(first, 7 * i);
    const next = addDays(monday, 7);
    const end = declared.get(next) ?? null;
    const stop = end?.declaredAt ?? parisDay(next)!;
    const over = stop.getTime() <= now.getTime();
    const number = i + 1;
    list.push({
      number,
      label: `Semaine ${number} · ${spanLabel(monday, addDays(next, -1))}`,
      from,
      to: over ? stop : null,
      declared: end,
    });
    if (!over) return list;
    from = stop;
  }
}

/**
 * The week of an instant, among `list` (weekList's, in any order). An instant
 * at the end of a week belongs to the next one, as on the Grand livre.
 */
export function weekOf(list: WeekSpan[]) {
  const oldest = [...list].sort((x, y) => x.number - y.number);
  return (at: Date): Week => {
    const week = oldest.find((w) => !w.to || at.getTime() < w.to.getTime())!;
    return { number: week.number, label: week.label };
  };
}

/** `items` grouped by the week of their creation, the latest week first; each group keeps their order. */
export function byWeek<T extends { createdAt: Date }>(items: T[], weekOf: (at: Date) => Week) {
  const groups = new Map<number, { week: Week; items: T[] }>();
  for (const item of items) {
    const week = weekOf(item.createdAt);
    const group = groups.get(week.number) ?? { week, items: [] };
    group.items.push(item);
    groups.set(week.number, group);
  }
  return [...groups.values()].sort((x, y) => y.week.number - x.week.number);
}

const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

/**
 * The period of a member's activity, and of the Membres bars: the dates asked
 * (`du`, `au`) when there are any, else the shop's week numbered `semaine`,
 * else the week going on. `weeks` is weekList's. Lines count from `from`
 * included to `to` excluded. `du`/`au` are the days shown.
 */
export function activityPeriod(
  { du: duParam, au: auParam, semaine }: { du?: string; au?: string; semaine?: string },
  weeks: WeekSpan[],
  now = new Date(),
) {
  const days = lastDays(duParam, auParam, 7, now);
  const { asked } = days;
  const dated = Boolean(asked.du || asked.au);
  const picked = dated ? undefined : weeks.find((w) => String(w.number) === semaine);
  const week = dated ? undefined : (picked ?? weeks.find((w) => !w.to));
  const from = week ? week.from : days.from!;
  const to = week?.to ?? days.to!;
  const du = week ? parisToday(week.from) : days.du!;
  // The last day it holds: a week stopping at midnight ends on Sunday.
  const au = week?.to ? parisToday(new Date(week.to.getTime() - 1)) : days.au!;
  const label = week ? week.label : `Du ${longDate.format(days.from!)} au ${longDate.format(parisDay(days.au)!)}`;
  return { from, to, du, au, asked, dated, picked, week, label };
}

/**
 * The period of a filtered list (the registre, the stock history): the dates
 * asked (`du`, `au`) when there are any, else the shop's week numbered
 * `semaine`, else no bound. `weeks` is weekList's. Lines count from `from`
 * included to `to` excluded; `du`/`au` are the days typed, empty for a week.
 */
export function listPeriod(
  { du: duParam, au: auParam, semaine }: { du?: string; au?: string; semaine?: string },
  weeks: WeekSpan[],
) {
  const days = dayRange(duParam, auParam);
  const week = days.du || days.au ? undefined : weeks.find((w) => String(w.number) === semaine);
  return week
    ? { week, from: week.from, to: week.to ?? undefined, du: undefined, au: undefined }
    : { week, from: days.from, to: days.to, du: days.du, au: days.au };
}
