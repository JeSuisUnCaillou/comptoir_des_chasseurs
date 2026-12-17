import type { MemberShare } from "@/lib/activity";

const BARS = [
  { key: "sales", label: "ventes" },
  { key: "buybacks", label: "achats" },
  { key: "stockIn", label: "mises en stock" },
] as const;

const percent = (part: number) => `${Math.round(part * 100)} %`;

/** A member's part of the shop's sales, buybacks and stock-ins: three thin bars, one above the other. */
export function MemberShareBars({ share }: { share: MemberShare }) {
  const label = BARS.map((bar) => `${percent(share[bar.key])} des ${bar.label}`).join(", ");
  return (
    <div className="share-bars" role="img" aria-label={`Sa part : ${label}`} title={label}>
      {BARS.map((bar) => (
        <span key={bar.key} className={`share-bar share-${bar.key}`}>
          <span style={{ width: `${share[bar.key] * 100}%` }} />
        </span>
      ))}
    </div>
  );
}

/**
 * The stock regularizations' part of all the stock-ins, in the stock-ins'
 * place: in dark blue on the left, the members' part in blue on the right. Empty
 * when nothing came in.
 */
export function RegularizationShareBar({ share, any }: { share: number; any: boolean }) {
  const label = `${percent(share)} des mises en stock sont dues à la régularisation`;
  return (
    <div className="share-bars" role="img" aria-label={label} title={label}>
      <span className="share-bar share-none" />
      <span className="share-bar share-none" />
      <span className="share-bar share-split">
        {any && (
          <>
            <span className="share-regularization" style={{ width: `${share * 100}%` }} />
            <span className="share-members" style={{ width: `${(1 - share) * 100}%` }} />
          </>
        )}
      </span>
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
      <span className="share-key share-regularization">régularisation</span>
    </span>
  );
}
