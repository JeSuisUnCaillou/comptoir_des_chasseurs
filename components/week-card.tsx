import { formatParisMinute } from "@/lib/dates";
import { septims } from "@/lib/pricing";
import type { WeekTill } from "@/lib/register";

/** A week of the shop and its figures: sales, buybacks, their margin, cash movements, the till at its start and end. */
export function WeekCard({ week }: { week: WeekTill }) {
  const { till } = week;
  const cash = till.inflows - till.outflows;
  const facts: [string, string, string?][] = [
    ["Ventes", septims(till.sales), "plus"],
    ["Rachats", septims(till.buybacks), "minus"],
    ["Solde ventes − rachats", septims(till.margin, { signed: true }), till.margin < 0 ? "minus" : undefined],
    ["Mouvements de caisse", septims(cash, { signed: true }), cash < 0 ? "minus" : undefined],
    ["Caisse au début", septims(week.tillBefore)],
    [week.to ? "Caisse à la fin" : "Caisse aujourd'hui", septims(week.tillAfter)],
  ];
  return (
    <article className="week-card" aria-label={week.label}>
      <h2>{week.label}</h2>
      <p className="small muted">
        {!week.to
          ? "En cours"
          : week.declared
            ? `Finie le ${formatParisMinute(week.to)} par ${week.declared.by}`
            : `Finie le ${formatParisMinute(week.to)}`}
      </p>
      <dl className="week-facts">
        {facts.map(([name, value, tone]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className={tone}>{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
