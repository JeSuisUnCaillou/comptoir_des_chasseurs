import Link from "next/link";
import { DepositButton } from "@/components/deposit-button";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { RegisterTable } from "@/components/register-table";
import { SettleAllButton } from "@/components/settle-all-button";
import { requireMember } from "@/lib/auth/session";
import { PAGE_SIZE, offsetOf, pageParam, param } from "@/lib/pagination";
import { shopPath } from "@/lib/paths";
import { formatNumber, septims } from "@/lib/pricing";
import { fabricationsUnderWay } from "@/lib/recipes";
import {
  pendingTotals,
  registerCount,
  registerEntries,
  stockReminders,
  toSettle,
  type RegisterFilter,
} from "@/lib/register";

type Search = Record<"page", string | string[] | undefined>;

const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });

/**
 * What the member signed in still has to settle: their entries whose septims
 * are not in the till yet, their purchases to put in the chest, and their
 * fabrications whose products are still to lay in the stock.
 */
export default async function ARegler({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember();
  const path = shopPath(member.shop.slug, "/a-regler");
  const page = pageParam(param((await searchParams).page));
  // Their lines waiting for the till, cancelled ones left out: nothing to settle there.
  const filter: RegisterFilter = { memberId: member.id, tillPending: true, live: true };
  const [entries, total, waiting, toDeposit, fabrications] = await Promise.all([
    registerEntries(member.shopId, filter, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    registerCount(member.shopId, filter),
    pendingTotals(member.shopId, filter),
    stockReminders(member.shopId, member.id),
    fabricationsUnderWay(member.shopId, member.id),
  ]);
  const { deposit, take } = toSettle(waiting);
  // « Tout régler » sits in the card of the side the net falls on.
  const settleAll = <SettleAllButton lines={total} deposit={deposit} take={take} />;
  const settleIn = deposit === 0 && take === 0 ? "none" : deposit >= take ? "deposit" : "take";

  return (
    <>
      <PageHead title="À régler">Ce qu&apos;il te reste à faire avec la caisse et le stock.</PageHead>
      <section className="panel" aria-labelledby="septims">
        <div className="eyebrow">Pas encore en caisse</div>
        <h2 id="septims">Mes septims</h2>
        {entries.length === 0 ? (
          <p className="muted">Rien à régler : tous tes septims sont en caisse.</p>
        ) : (
          <>
            <p className="muted">
              Une fois les septims déposés ou pris dans le jeu, dis-le avec le bouton de l&apos;écriture, ou règle tout
              d&apos;un coup : ils comptent alors dans la caisse.
            </p>
            <div className="stats">
              {deposit > 0 && (
                <div className="stat stat-accent-green" data-testid="a-mettre-en-caisse">
                  <div className="stat-label">À mettre en caisse</div>
                  <div className="stat-value plus">{septims(deposit)}</div>
                  {settleIn === "deposit" && settleAll}
                </div>
              )}
              {take > 0 && (
                <div className="stat stat-accent-red" data-testid="a-sortir-de-la-caisse">
                  <div className="stat-label">À sortir de la caisse</div>
                  <div className="stat-value minus">{septims(take)}</div>
                  {settleIn === "take" && settleAll}
                </div>
              )}
            </div>
            {settleIn === "none" && settleAll}
            <RegisterTable entries={entries} member={member} shopSlug={member.shop.slug} />
            <Pagination page={page} total={total} path={path} label="Pages des écritures à régler" />
          </>
        )}
      </section>
      <section className="panel" aria-labelledby="stock">
        <div className="eyebrow">Rappels d&apos;achat</div>
        <h2 id="stock">Mon stock à déposer</h2>
        {toDeposit.length === 0 ? (
          <p className="muted">Rien à déposer dans le stock.</p>
        ) : (
          <ul className="deposit-list">
            {toDeposit.map((r) => {
              const what = r.items.map((i) => `${formatNumber(i.quantity)} × ${i.label}`).join(", ");
              return (
                <li key={r.id} className="deposit-item" data-testid={`a-deposer-${r.id}`}>
                  <span>
                    <strong>{what}</strong>
                    <span className="small muted">
                      Acheté le {dateTime.format(r.createdAt)}
                      {r.counterparty ? ` à ${r.counterparty}` : ""}
                    </span>
                  </span>
                  <DepositButton id={r.id} what={what} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="panel" aria-labelledby="fabrications">
        <div className="eyebrow">Ressources prises</div>
        <h2 id="fabrications">Mes fabrications en cours</h2>
        {fabrications.length === 0 ? (
          <p className="muted">Aucune fabrication en cours.</p>
        ) : (
          <ul className="deposit-list">
            {fabrications.map((f) => {
              const made = f.products.map((p) => `${formatNumber(p.quantity)} × ${p.productName}`).join(", ");
              return (
                <li key={f.id} className="deposit-item" data-testid={`fabrication-${f.id}`}>
                  <span>
                    <strong>
                      {f.name}
                      {f.times > 1 ? ` × ${f.times}` : ""}
                    </strong>
                    <span className="small muted">
                      Lancée le {dateTime.format(f.createdAt)} · à poser : {made}
                    </span>
                  </span>
                  <Link className="btn btn-small" href={shopPath(member.shop.slug, "/recettes")}>
                    Poser dans l&apos;inventaire
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
