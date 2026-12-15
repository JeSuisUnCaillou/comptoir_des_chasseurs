import type { ReactNode } from "react";
import type { Week } from "@/lib/weeks";

/** Groups of cards, one per week, each opened by a line that names its week. */
export function WeekGroups<T>({ groups, children }: { groups: { week: Week; items: T[] }[]; children: (item: T) => ReactNode }) {
  return groups.map(({ week, items }) => (
    <section key={week.number} className="week-group" aria-label={week.label}>
      <h3 className="week-divider">{week.label}</h3>
      <div className="contract-grid">{items.map(children)}</div>
    </section>
  ));
}
