import { parisToday } from "@/lib/dates";

/** A week of the shop: between two declared ends of the week, the first from its opening. */
export type Week = { number: number; label: string };

const dayMonth = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const dayOnly = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The Paris day of an instant, as a date to format in UTC. */
function parisNoon(at: Date) {
  return new Date(`${parisToday(at)}T12:00:00Z`);
}

/** « du 27 novembre au 3 décembre 2026 », « du 6 au 13 décembre 2026 », the year twice when it changes. */
function spanLabel(from: Date, to: Date) {
  const a = parisNoon(from);
  const b = parisNoon(to);
  const start =
    a.getUTCFullYear() !== b.getUTCFullYear()
      ? fullDay.format(a)
      : a.getUTCMonth() !== b.getUTCMonth()
        ? dayMonth.format(a)
        : dayOnly.format(a);
  return `du ${start} au ${fullDay.format(b)}`;
}

/**
 * The weeks of a shop opened at `opened`, whose ends of the week were declared
 * at `ends` (oldest first): week 1 runs to the first end, the last one, still
 * going, since the latest. An instant at an end belongs to the week it ends.
 */
export function weeks(opened: Date, ends: Date[]) {
  const sorted = [...ends].sort((x, y) => x.getTime() - y.getTime());
  const label = (n: number) => {
    const from = n === 1 ? opened : sorted[n - 2];
    const to = sorted[n - 1];
    if (!to) return `Semaine ${n} · depuis le ${fullDay.format(parisNoon(from))}`;
    return `Semaine ${n} · ${spanLabel(from, to)}`;
  };
  return (at: Date): Week => {
    const index = sorted.findIndex((end) => at.getTime() <= end.getTime());
    const number = (index === -1 ? sorted.length : index) + 1;
    return { number, label: label(number) };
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
