import { dayRange, formatParisMinute, lastDays, parisDay, parisToday } from "@/lib/dates";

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

/** A week of the shop with its bounds: `to` is null for the week still going. */
export type WeekSpan = Week & { from: Date; to: Date | null };

/**
 * The weeks of a shop opened at `opened`, whose ends of the week were declared
 * at `ends`: week 1 runs to the first end, the last one, still going, since
 * the latest. Oldest first.
 */
export function weekList(opened: Date, ends: Date[]): WeekSpan[] {
  const sorted = [...ends].sort((x, y) => x.getTime() - y.getTime());
  return [...sorted, null].map((to, i) => {
    const from = i === 0 ? opened : sorted[i - 1];
    const number = i + 1;
    const label = to
      ? `Semaine ${number} · ${spanLabel(from, to)}`
      : `Semaine ${number} · depuis le ${fullDay.format(parisNoon(from))}`;
    return { number, label, from, to };
  });
}

/**
 * The week of an instant, in a shop opened at `opened` whose ends of the week
 * were declared at `ends` (see weekList). An instant at an end belongs to the
 * week it ends.
 */
export function weeks(opened: Date, ends: Date[]) {
  const list = weekList(opened, ends);
  return (at: Date): Week => {
    const week = list.find((w) => !w.to || at.getTime() <= w.to.getTime())!;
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
 * else since the last end of the week, or the last 7 days, today included,
 * before the first. `weeks` is weekList's, `lastEnd` the latest end. Lines
 * count from `from` included to `to` excluded. `du`/`au` are the days shown.
 */
export function activityPeriod(
  { du: duParam, au: auParam, semaine }: { du?: string; au?: string; semaine?: string },
  weeks: WeekSpan[],
  lastEnd: Date | undefined,
  now = new Date(),
) {
  const days = lastDays(duParam, auParam, 7, now);
  const { asked } = days;
  const dated = Boolean(asked.du || asked.au);
  const picked = dated ? undefined : weeks.find((w) => String(w.number) === semaine);
  const current = weeks.find((w) => !w.to);
  // The week still going, once a first end of the week was declared.
  const week = picked ?? (dated || !lastEnd ? undefined : current);
  const from = week ? week.from : days.from!;
  const to = week?.to ?? days.to!;
  const du = week ? parisToday(week.from) : days.du!;
  const au = week?.to ? parisToday(week.to) : days.au!;
  const label =
    week && !week.to && lastEnd
      ? `Depuis la fin de semaine du ${formatParisMinute(lastEnd)}`
      : week
        ? week.label
        : `Du ${longDate.format(days.from!)} au ${longDate.format(parisDay(days.au)!)}`;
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
