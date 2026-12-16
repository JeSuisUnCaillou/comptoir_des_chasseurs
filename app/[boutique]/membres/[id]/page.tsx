import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { MemberDateFilters } from "@/components/member-date-filters";
import { ActivityTable } from "@/components/activity-table";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { memberActivity, memberActivityCount, memberFabrications, memberHandStock } from "@/lib/activity";
import { requireMember } from "@/lib/auth/session";
import { shopPath, withQuery } from "@/lib/paths";
import { shopMemberOf } from "@/lib/members";
import { canActOn, isGerant } from "@/lib/policies";
import { PAGE_SIZE, offsetOf, pageParam, param } from "@/lib/pagination";
import { formatNumber, septims } from "@/lib/pricing";
import { shopWeekEnds, tillTotals } from "@/lib/register";
import { activityPeriod, weekList } from "@/lib/weeks";
import { WeekPicker } from "@/components/week-picker";

type Search = Record<"du" | "au" | "semaine" | "page", string | string[] | undefined>;

export default async function ActiviteMembre({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  const viewer = await requireMember();
  const at = (path: string) => shopPath(viewer.shop.slug, path);
  const gerant = isGerant(viewer);
  const id = Number((await params).id);
  // An employee sees only their own page.
  if (!gerant && id !== viewer.id) redirect(at("/"));
  // Ids are Postgres integers: anything else is no member.
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  // Members of this shop only.
  const member = await shopMemberOf(viewer.shopId, id);
  if (!member) notFound();

  const search = await searchParams;
  // Since the shop's last end of the week, or before the first the last 7 days,
  // today included, unless another week or dates are asked for: the same period as Membres.
  const { opened, ends } = await shopWeekEnds(viewer.shop);
  const lastEnd = ends.at(-1)?.declaredAt;
  // The latest first.
  const weeks = weekList(
    opened,
    ends.map((e) => e.declaredAt),
  ).reverse();
  const { from, to, du, au, asked, picked, week, label: period } = activityPeriod(
    { du: param(search.du), au: param(search.au), semaine: param(search.semaine) },
    weeks,
    lastEnd,
  );
  const page = pageParam(search.page);
  const path = at(`/membres/${member.id}`);
  const filters = { semaine: picked ? String(picked.number) : undefined, du: asked.du, au: asked.au };
  const filter = { memberId: member.id, from, to };
  // This very page, to come back to after editing a line's septims.
  const back = withQuery(path, { ...filters, page: page > 1 ? String(page) : undefined });

  const [stock, fabrication, totals, lines, lineTotal] = await Promise.all([
    memberHandStock(viewer.shopId, member.id, from!, to!),
    memberFabrications(viewer.shopId, member.id, from!, to!),
    tillTotals(viewer.shopId, filter),
    memberActivity(viewer.shopId, member.id, from!, to!, { limit: PAGE_SIZE, offset: offsetOf(page) }),
    memberActivityCount(viewer.shopId, member.id, from!, to!),
  ]);
  const cash = totals.inflows - totals.outflows;
  // What the till won or lost through this member.
  const till = totals.balance;

  return (
    <>
      <PageHead eyebrow={member.id === viewer.id ? "Mon activité" : "Activité d'un membre"} title={member.name}>
        <Link href={withQuery(at("/membres"), filters)} className="small">
          <ArrowLeft size={14} style={{ verticalAlign: "-2px" }} /> Retour aux membres
        </Link>
      </PageHead>

      <section className="panel" aria-labelledby="valeur">
        <div className="eyebrow">{period}</div>
        <h2 id="valeur">Ses totaux</h2>
        <MemberDateFilters
          path={path}
          label="Choisir la période"
          filters={filters}
          du={week ? undefined : du}
          au={week ? undefined : au}
          resetLabel={lastEnd ? "Depuis la fin de semaine" : "7 derniers jours"}
        >
          <label className="small muted" htmlFor="f-semaine">
            Semaine
          </label>
          <WeekPicker path={path} weeks={weeks} value={week?.number ?? null} />
        </MemberDateFilters>
        {/* One figure for the till, the others detailing it; the stock apart, as it is no till money. */}
        <div className="bilan">
          <div className="stat bilan-main" data-testid="bilan-caisse">
            <div className="stat-label">Bilan en caisse</div>
            <div className={`stat-value ${till >= 0 ? "plus" : "minus"}`}>{septims(till, { signed: true })}</div>
            <div className="small muted">
              Ventes − achats ± mouvements de caisse : ce que la caisse a gagné ou perdu sur la période.
            </div>
          </div>
          <div className="bilan-details">
            <Total testId="total-ventes" title="Ventes" amount={totals.sales}>
              Septims encaissés des clients.
            </Total>
            <Total testId="total-achats" title="Achats" amount={-totals.buybacks}>
              Septims payés aux vendeurs.
            </Total>
            <Total testId="total-caisse" title="Mouvements de caisse" amount={cash}>
              {septims(totals.inflows)} entrés / {septims(totals.outflows)} sortis, sans marchandise.
            </Total>
          </div>
          {/* Apart from the till: the stock moved by hand, and what fabrication gained. */}
          <div className="bilan-apart">
            <Total testId="total-inventaire" title="Inventaire, à part" amount={stock.value}>
              Entrées et sorties de stock manuelles (+{formatNumber(stock.unitsIn)} / −{formatNumber(stock.unitsOut)}),
              comptées au prix de rachat : pas des septims de la caisse.
            </Total>
            <Total testId="total-fabrication" title="Fabrication, à part" amount={fabrication.gain}>
              {formatNumber(fabrication.count)} fabrication(s) posée(s) : {septims(fabrication.made)} de produits au prix de
              vente − {septims(fabrication.cost)} de ressources au prix d&apos;achat.
            </Total>
          </div>
        </div>
        {stock.unpriced > 0 && (
          <p className="small muted">
            {stock.unpriced} mouvement(s) de stock laissé(s) de côté : leur marchandise n&apos;a pas de prix de rachat.
          </p>
        )}
        {fabrication.unpriced > 0 && (
          <p className="small muted">
            {fabrication.unpriced} mouvement(s) de fabrication laissé(s) de côté : leur marchandise n&apos;a pas de prix.
          </p>
        )}
      </section>

      <section className="panel" aria-labelledby="activite">
        <div className="panel-head">
          <h2 id="activite">Ce qu&apos;il a fait</h2>
          <span className="small muted">{lineTotal} opération(s)</span>
        </div>
        <p className="muted">
          Achats, ventes, mouvements de caisse et mouvements de stock faits à la main, du plus récent au plus ancien.
          Les lignes barrées sont annulées. Elles ne comptent pas, pas plus que celles qui ne sont pas encore en caisse.
        </p>
        {/* The author or a gérant settles a line waiting for the till, as in the register. */}
        <ActivityTable
          lines={lines}
          empty="Aucune activité sur cette période."
          shopSlug={viewer.shop.slug}
          back={back}
          canAct={canActOn(viewer, { memberId: member.id })}
        />
        <Pagination page={page} total={lineTotal} path={path} params={filters} label="Pages de l'activité" noun="opération" />
      </section>
    </>
  );
}

function Total({ title, amount, testId, children }: { title: string; amount: number; testId: string; children: ReactNode }) {
  return (
    <div className="stat" data-testid={testId}>
      <div className="stat-label">{title}</div>
      <div className={`stat-value ${amount >= 0 ? "plus" : "minus"}`}>{septims(amount, { signed: true })}</div>
      <div className="small muted">{children}</div>
    </div>
  );
}
