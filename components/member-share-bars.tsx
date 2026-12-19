import { Fragment } from "react";
import type { MemberShare } from "@/lib/activity";

const BARS = [
  { key: "sales", label: "ventes" },
  { key: "buybacks", label: "achats" },
  { key: "stockIn", label: "mises en stock" },
] as const;

const percent = (part: number) => `${Math.round(part * 100)} %`;

/** A bar's percentage beside it, the number alone, small and grey. */
function SharePercent({ part }: { part?: number }) {
  return <span className="share-number">{part == null ? "" : Math.round(part * 100)}</span>;
}

/**
 * A member's part of the shop's sales, buybacks and stock-ins: three thin bars,
 * one above the other, each with its percentage beside it. In the sales' bar,
 * the contracts they delivered are in dark green at the end of their part, on
 * the right, after their other sales in green.
 */
export function MemberShareBars({ share }: { share: MemberShare }) {
  const label = BARS.map(
    (bar) =>
      `${percent(share[bar.key])} des ${bar.label}` +
      (bar.key === "sales" && share.contracts > 0 ? ` dont ${percent(share.contracts)} en contrats` : ""),
  ).join(", ");
  // The contracts' part of the member's own sales: the end of the green fill.
  const contracts = share.sales > 0 ? share.contracts / share.sales : 0;
  return (
    <div className="share-bars" role="img" aria-label={`Sa part : ${label}`} title={label}>
      {BARS.map((bar) => (
        <Fragment key={bar.key}>
          <span className={`share-bar share-${bar.key}`}>
            <span style={{ width: `${share[bar.key] * 100}%` }}>
              {bar.key === "sales" && <span className="share-contracts" style={{ width: `${contracts * 100}%` }} />}
            </span>
          </span>
          <SharePercent part={share[bar.key]} />
        </Fragment>
      ))}
    </div>
  );
}

/**
 * The stock regularizations' part of all the stock-ins, in the stock-ins'
 * place: in dark blue on the left, the members' part in blue on the right,
 * its percentage beside it. Empty when nothing came in.
 */
export function RegularizationShareBar({ share, any }: { share: number; any: boolean }) {
  const label = `${percent(share)} des mises en stock sont dues à la régularisation`;
  return (
    <div className="share-bars" role="img" aria-label={label} title={label}>
      <span className="share-bar share-none" />
      <SharePercent />
      <span className="share-bar share-none" />
      <SharePercent />
      <span className="share-bar share-split">
        {any && (
          <>
            <span className="share-regularization" style={{ width: `${share * 100}%` }} />
            <span className="share-members" style={{ width: `${(1 - share) * 100}%` }} />
          </>
        )}
      </span>
      <SharePercent part={any ? share : undefined} />
    </div>
  );
}

/** What the bars' colours stand for, above the list. */
export function MemberShareLegend() {
  return (
    <span className="share-legend">
      {BARS.map((bar) => (
        <Fragment key={bar.key}>
          <span className={`share-key share-${bar.key}`}>{bar.label}</span>
          {bar.key === "sales" && <span className="share-key share-contracts">contrats</span>}
        </Fragment>
      ))}
      <span className="share-key share-regularization">régularisation</span>
    </span>
  );
}
