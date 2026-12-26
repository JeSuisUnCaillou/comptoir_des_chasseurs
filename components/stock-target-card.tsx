import Link from "@/components/link";
import { ChoicesStock, LineName, ProgressBar } from "@/components/contract-card";
import { lineProgress } from "@/lib/contract-progress";
import { formatNumber, plural } from "@/lib/pricing";
import type { StockTarget } from "@/lib/stock-targets";

/**
 * The État des stocks of the Grand livre: each line's stock against the stock
 * wanted, and « Ne plus en racheter » once it is reached. `manageHref`, for a gérant, opens its page.
 */
export function StockTargetCard({ targets, manageHref }: { targets: StockTarget[]; manageHref?: string }) {
  return (
    <article className="contract-card" aria-label="État des stocks">
      <div className="contract-card-head">
        <h3>État des stocks</h3>
        {manageHref && (
          <Link className="btn btn-small btn-ghost" href={manageHref}>
            Gérer
          </Link>
        )}
      </div>
      <p className="small muted stock-target-hint">Un objectif à viser à peu près, pour garder des stocks sains.</p>
      {targets.length === 0 ? (
        <p className="small muted">Aucune marchandise suivie.</p>
      ) : (
        <ul className="contract-lines" aria-label="Marchandises suivies">
          {targets.map((line) => {
            const p = lineProgress(line);
            return (
              <li key={line.id} aria-label={line.productName}>
                <div className="contract-line-head">
                  <LineName line={line} />
                  <span className="contract-line-count">
                    <strong>
                      {formatNumber(line.stock)} / {formatNumber(line.quantity)}
                    </strong>{" "}
                    <span className="small muted">{plural(line.unit, line.quantity)}</span>
                  </span>
                </div>
                <ProgressBar percent={p.percent} label={line.productName} done={p.done} />
                {p.done && <span className="small plus">Ne plus en racheter</span>}
                <ChoicesStock line={line} />
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
