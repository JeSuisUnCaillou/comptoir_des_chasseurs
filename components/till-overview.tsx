import Link from "@/components/link";
import { septims } from "@/lib/pricing";
import { hasPending, toSettle, type Till } from "@/lib/register";

/**
 * The four tiles of the till. Sales, buybacks and their margin: in large,
 * since the latest declared end of the week; below, discreet, since the
 * first line of the register. The treasury: in large, the whole till; below,
 * when there are any, the septims written but not yet put in it, and those not
 * yet taken from it.
 */
export function TillOverview({
  week,
  all,
  waiting,
  waitingHref,
  days,
  allDays,
}: {
  week: Till;
  all: Till;
  waiting: Till;
  /** The register showing the lines waiting for the till. */
  waitingHref: string;
  days: number | null;
  allDays: number | null;
}) {
  const since = sinceLabel(days);
  const { deposit, take } = toSettle(waiting);
  const total = (amount: number) => (
    <div className="stat-total">
      {septims(amount)} {sinceLabel(allDays)}
    </div>
  );
  return (
    <div className="stats till-overview">
      <div className="stat stat-accent-gold" data-testid="caisse-totale">
        <div className="stat-label">Trésorerie actuelle</div>
        <div className={`stat-value ${all.balance < 0 ? "minus" : ""}`} data-testid="tresorerie-actuelle">
          {septims(all.balance)}
        </div>
        {hasPending(waiting) && (
          <div className="stat-total" data-testid="tresorerie-en-attente">
            {deposit > 0 && (
              <div>
                <Link href={waitingHref}>
                  {septims(deposit)} pas encore mis en caisse
                </Link>
              </div>
            )}
            {take > 0 && (
              <div>
                <Link href={waitingHref}>
                  {septims(take)} pas encore sorti{take >= 2 ? "s" : ""} de la caisse
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="stat stat-accent-green" data-testid="total-ventes">
        <div className="stat-label">Ventes {since}</div>
        <div className="stat-value plus">{septims(week.sales)}</div>
        {total(all.sales)}
      </div>
      <div className="stat stat-accent-red" data-testid="total-rachats">
        <div className="stat-label">Rachats {since}</div>
        <div className="stat-value minus">{septims(week.buybacks)}</div>
        {total(all.buybacks)}
      </div>
      <div className="stat stat-accent-gold" data-testid="solde-ventes-rachats">
        <div className="stat-label">Solde ventes − rachats {since}</div>
        <div className={`stat-value ${week.margin < 0 ? "minus" : ""}`}>{septims(week.margin)}</div>
        {total(all.margin)}
      </div>
    </div>
  );
}

/** "depuis 3 jours"; "depuis l'ouverture" when there is nothing to count from. */
function sinceLabel(days: number | null) {
  if (days === null) return "depuis l'ouverture";
  if (days <= 0) return "depuis aujourd'hui";
  return `depuis ${days} jour${days >= 2 ? "s" : ""}`;
}
