import { Megaphone, ScrollText } from "lucide-react";
import Link from "@/components/link";
import { AnnouncementBoard } from "@/components/announcement-board";
import { ContractCard } from "@/components/contract-card";
import { PageHead } from "@/components/page-head";
import { RegisterTable } from "@/components/register-table";
import { ShopSetup } from "@/components/shop-setup";
import { StockTargetCard } from "@/components/stock-target-card";
import { TillOverview } from "@/components/till-overview";
import { WeekEndButton } from "@/components/week-end-button";
import { requireMember } from "@/lib/auth/session";
import { canActOn, canDeliver, isGerant } from "@/lib/policies";
import { shopPath } from "@/lib/paths";
import { announcementList } from "@/lib/announcements";
import { shelfContracts } from "@/lib/contracts";
import { formatParisMinute, parisToday } from "@/lib/dates";
import { pendingTotals, registerEntries, tillSummary } from "@/lib/register";
import { shopSetup } from "@/lib/shop-setup";
import { stockTargets } from "@/lib/stock-targets";

export default async function GrandLivre() {
  const member = await requireMember();
  const at = (path: string) => shopPath(member.shop.slug, path);
  const tillAndWeek = tillSummary(member.shop);
  const [till, waiting, recent, announcements, contracts, setup, targets] = await Promise.all([
    tillAndWeek,
    pendingTotals(member.shopId),
    registerEntries(member.shopId, {}, { limit: 25 }),
    announcementList(member.shopId),
    shelfContracts(member.shopId, tillAndWeek.then((t) => t.current.from)),
    // A new shop with nothing in stock is offered to its gérants to set up.
    isGerant(member) ? shopSetup(member.shop) : null,
    stockTargets(member.shopId),
  ]);
  const today = parisToday();
  // Followed merchandises for all; a gérant sees it empty too, to choose them.
  const showStock = targets.length > 0 || isGerant(member);

  return (
    <>
      <PageHead title="Grand livre" />
      {setup && <ShopSetup tillDone={setup.tillDone} />}
      <section className="panel" aria-label="Caisse">
        <TillOverview week={till.week} all={till.all} waiting={waiting} waitingHref={at("/achat-vente?type=attente")} days={till.days} allDays={till.allDays} />
        <div className="week-end">
          <div>
            <p className="small muted" data-testid="fin-de-semaine">
              {till.current.label}
              {till.started && (
                <>
                  <br />
                  Depuis la fin déclarée par {till.started.by} le {formatParisMinute(till.started.declaredAt)}
                </>
              )}
            </p>
            <Link className="small" href={at("/semaines")}>
              Voir les semaines précédentes →
            </Link>
          </div>
          {isGerant(member) && <WeekEndButton />}
        </div>
      </section>
      {(showStock || contracts.length > 0) && (
        // Only delivered contracts and no État des stocks: shown on a computer only, as they are.
        <section
          className={`section-gap${showStock || contracts.some((c) => !c.delivered) ? "" : " desktop-only"}`}
          aria-label="Stocks et contrats"
        >
          <div className="panel-head">
            <h2>
              <ScrollText size={18} style={{ verticalAlign: "-2px" }} /> Stocks et contrats
            </h2>
            <Link className="small" href={at("/contrats")}>
              Tous les contrats →
            </Link>
          </div>
          <div className="contract-grid">
            {showStock && <StockTargetCard targets={targets} manageHref={isGerant(member) ? at("/etat-des-stocks") : undefined} />}
            {contracts.map((c) => (
              <ContractCard
                key={c.id}
                contract={c}
                editHref={canActOn(member, c) ? at(`/contrats/${c.id}`) : undefined}
                today={today}
                canDeliver={canDeliver(member, c)}
                canReceive={isGerant(member)}
                duplicateHref={at(`/contrats/nouveau?depuis=${c.id}`)}
                // The week's delivered ones fill the section on a computer only.
                className={c.delivered ? "desktop-only" : undefined}
              />
            ))}
          </div>
        </section>
      )}
      <section className="section-gap">
        <div className="panel-head">
          <h2>
            <Megaphone size={18} style={{ verticalAlign: "-2px" }} /> Annonces
          </h2>
          <Link className="btn btn-small" href={at("/annonces")}>
            <Megaphone size={14} /> Afficher un parchemin
          </Link>
        </div>
        <AnnouncementBoard announcements={announcements} member={member} back={at("/")} />
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Dernières écritures</h2>
          <Link className="small" href={at("/achat-vente")}>
            Tout le registre →
          </Link>
        </div>
        <RegisterTable entries={recent} member={member} shopSlug={member.shop.slug} showNotes={false} />
      </section>
    </>
  );
}
