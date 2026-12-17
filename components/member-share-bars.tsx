import type { MemberShare } from "@/lib/activity";

const BARS = [
  { key: "sales", label: "ventes" },
  { key: "buybacks", label: "achats" },
  { key: "stockIn", label: "mises en stock" },
] as const;

const percent = (part: number) => `${Math.round(part * 100)} %`;

/**
 * A member's part of the shop's sales, buybacks and stock-ins: three thin
 * bars, one above the other. With `stockInOnly`, the part of the stock
 * regularizations: their stock-in bar alone, in its place.
 */
export function MemberShareBars({ share, stockInOnly = false }: { share: MemberShare; stockInOnly?: boolean }) {
  const shown = BARS.filter((bar) => !stockInOnly || bar.key === "stockIn");
  const label = shown.map((bar) => `${percent(share[bar.key])} des ${bar.label}`).join(", ");
  return (
    <div className="share-bars" role="img" aria-label={`Sa part : ${label}`} title={label}>
      {BARS.map((bar) =>
        !stockInOnly || bar.key === "stockIn" ? (
          <span key={bar.key} className={`share-bar share-${bar.key}`}>
            <span style={{ width: `${share[bar.key] * 100}%` }} />
          </span>
        ) : (
          <span key={bar.key} className="share-bar share-none" />
        ),
      )}
    </div>
  );
}

/** What the bars' colours stand for, above the list. */
export function MemberShareLegend() {
  return (
    <span className="share-legend">
      {BARS.map((bar) => (
        <span key={bar.key} className={`share-key share-${bar.key}`}>
          {bar.label}
        </span>
      ))}
    </span>
  );
}
