import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { ChartLegend, PersonBars, WeekBars, type PersonBar } from "@/components/week-charts";
import { requireMember } from "@/lib/auth/session";
import { addDays, formatDayShort, formatWeek, weekOf } from "@/lib/dates";
import { param } from "@/lib/pagination";
import { shopPath } from "@/lib/paths";
import { formatNumber, septims } from "@/lib/pricing";
import { pendingTotals, toSettle } from "@/lib/register";
import { topSales, weekHistory, weekPeople, type WeekFigures } from "@/lib/weeks";

type Search = Record<"semaine", string | string[] | undefined>;

/** The measures followed over the weeks, each in its own small chart. */
const MEASURES: { key: keyof Omit<WeekFigures, "monday">; title: string; format: (n: number) => string }[] = [
  { key: "sales", title: "Ventes", format: (n) => septims(n) },
  { key: "buybacks", title: "Rachats", format: (n) => septims(n) },
  { key: "margin", title: "Solde ventes − rachats", format: (n) => septims(n) },
  { key: "treasury", title: "Trésorerie en fin de semaine", format: (n) => septims(n) },
  { key: "salesCount", title: "Nombre de ventes", format: (n) => `${formatNumber(n)} vente${n >= 2 ? "s" : ""}` },
  { key: "activeMembers", title: "Membres actifs", format: (n) => `${formatNumber(n)} membre${n >= 2 ? "s" : ""}` },
];

const units = (n: number) => `${formatNumber(n)} unité${n >= 2 ? "s" : ""}`;

/** The shop's accounts week by week, Monday 00:00 to Sunday 24:00 in Paris. Gérants only. */
export default async function Semaines({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember(["gerant"]);
  const at = (path: string) => shopPath(member.shop.slug, path);
  const week = weekOf(param((await searchParams).semaine));
  const sunday = addDays(week.monday, 6);
  const weekHref = (monday: string) => at(`/semaines?semaine=${monday}`);
  const [history, people, top, pending] = await Promise.all([
    weekHistory(member.shopId, week.monday),
    weekPeople(member.shopId, week.from, week.to),
    topSales(member.shopId, week.from, week.to),
    pendingTotals(member.shopId, { from: week.from, to: week.to }),
  ]);
  const figures = history[history.length - 1];
  const before = history[history.length - 2];
  const waiting = toSettle(pending);
  const cash = figures.inflows - figures.outflows;
  const activity = (id: number) => at(`/membres/${id}?du=${week.monday}&au=${sunday}`);

  const sellers = people.filter((p) => p.sales + p.pendingSales > 0).sort((a, b) => b.sales + b.pendingSales - (a.sales + a.pendingSales));
  const salesRows: PersonBar[][] = sellers.map((p) => [
    {
      key: p.memberId,
      name: p.name,
      href: activity(p.memberId),
      segments: [
        { value: p.sales, kind: "blue" },
        { value: p.pendingSales, kind: "blue-striped" },
      ],
      text: p.pendingSales > 0 ? `${septims(p.sales)} + ${septims(p.pendingSales)} pas encore en caisse` : septims(p.sales),
    },
  ]);
  const movers = people
    .filter((p) => p.unitsIn + p.unitsOut > 0)
    .sort((a, b) => b.unitsIn + b.unitsOut - (a.unitsIn + a.unitsOut));
  const stockRows: PersonBar[][] = movers.map((p) => [
    { key: p.memberId, name: p.name, href: activity(p.memberId), segments: [{ value: p.unitsIn, kind: "blue" }], text: `entrées ${p.unitsIn ? "+" : ""}${formatNumber(p.unitsIn)}` },
    { key: p.memberId, name: p.name, href: activity(p.memberId), segments: [{ value: p.unitsOut, kind: "gold" }], text: `sorties ${p.unitsOut ? "−" : ""}${formatNumber(p.unitsOut)}` },
  ]);

  return (
    <>
      <PageHead eyebrow="Bilan" title="Semaines">
        Les comptes de la boutique semaine par semaine, du lundi 00:00 au dimanche 24:00 (heure de Paris).
      </PageHead>

      <section className="panel" aria-labelledby="semaine">
        <div className="week-nav">
          <Link className="btn btn-small" href={weekHref(addDays(week.monday, -7))}>
            <ChevronLeft size={14} /> Semaine précédente
          </Link>
          <div className="week-nav-title">
            <div className="eyebrow">{week.current ? "Semaine en cours" : "Semaine passée"}</div>
            <h2 id="semaine">Semaine {formatWeek(week.monday)}</h2>
          </div>
          {week.current ? (
            <span />
          ) : (
            <Link className="btn btn-small" href={weekHref(addDays(week.monday, 7))}>
              Semaine suivante <ChevronRight size={14} />
            </Link>
          )}
        </div>
        <form className="week-go" method="get">
          <label>
            Aller à la semaine du
            <input type="date" name="semaine" defaultValue={week.monday} required />
          </label>
          <button className="btn btn-small" type="submit">
            Voir
          </button>
        </form>

        <div className="stats till-overview">
          <div className="stat stat-accent-green" data-testid="semaine-ventes">
            <div className="stat-label">Ventes</div>
            <div className="stat-value plus">{septims(figures.sales)}</div>
            <div className="stat-since">
              {formatNumber(figures.salesCount)} vente{figures.salesCount >= 2 ? "s" : ""}
            </div>
          </div>
          <div className="stat stat-accent-red" data-testid="semaine-rachats">
            <div className="stat-label">Rachats</div>
            <div className="stat-value minus">{septims(figures.buybacks)}</div>
          </div>
          <div className="stat stat-accent-gold" data-testid="semaine-solde">
            <div className="stat-label">Solde ventes − rachats</div>
            <div className={`stat-value ${figures.margin < 0 ? "minus" : ""}`}>{septims(figures.margin)}</div>
            <div className="stat-since">
              {septims(figures.margin - before.margin, { signed: true })} par rapport à la semaine d&apos;avant
            </div>
          </div>
          <div className="stat stat-accent-gold" data-testid="semaine-tresorerie">
            <div className="stat-label">{week.current ? "Trésorerie actuelle" : "Trésorerie au dimanche soir"}</div>
            <div className={`stat-value ${figures.treasury < 0 ? "minus" : ""}`}>{septims(figures.treasury)}</div>
            <div className="stat-since">{septims(figures.treasury - before.treasury, { signed: true })} sur la semaine</div>
          </div>
          <div className="stat" data-testid="semaine-caisse">
            <div className="stat-label">Mouvements de caisse</div>
            <div className={`stat-value ${cash < 0 ? "minus" : ""}`}>{septims(cash, { signed: true })}</div>
            <div className="stat-since">
              {septims(figures.inflows)} entrés, {septims(figures.outflows)} sortis
            </div>
          </div>
          <div className="stat" data-testid="semaine-attente">
            <div className="stat-label">Pas encore en caisse</div>
            {waiting.deposit + waiting.take > 0 ? (
              <>
                <div className="stat-value">{septims(waiting.deposit - waiting.take, { signed: true })}</div>
                <div className="stat-since">
                  {septims(waiting.deposit)} à mettre, {septims(waiting.take)} à sortir ·{" "}
                  <Link href={at(`/achat-vente?type=attente&du=${week.monday}&au=${sunday}`)}>les voir</Link>
                </div>
              </>
            ) : (
              <>
                <div className="stat-value">—</div>
                <div className="stat-since">Tout est réglé.</div>
              </>
            )}
          </div>
        </div>
        <p className="small muted week-note">
          Les septims comptent quand ils sont en caisse, à la date où l&apos;écriture a été inscrite ; une écriture
          réglée plus tard compte dans sa semaine.
        </p>
      </section>

      <div className="week-grid">
        <section className="panel" aria-labelledby="ventes-personne">
          <h2 id="ventes-personne">Ventes par personne</h2>
          {salesRows.length ? (
            <>
              <ChartLegend
                items={[
                  { kind: "blue", label: "En caisse" },
                  { kind: "blue-striped", label: "Pas encore en caisse" },
                ]}
              />
              <PersonBars rows={salesRows} name="Ventes par personne" />
            </>
          ) : (
            <p className="muted">Aucune vente cette semaine.</p>
          )}
        </section>

        <section className="panel" aria-labelledby="stock-personne">
          <h2 id="stock-personne">Mouvements de stock par personne</h2>
          <p className="small muted">
            Faits à la main sur l&apos;Inventaire (chasses, pertes, fabrications…), hors achats et ventes, en unités
            toutes marchandises confondues.
          </p>
          {stockRows.length ? (
            <>
              <ChartLegend
                items={[
                  { kind: "blue", label: "Entrées" },
                  { kind: "gold", label: "Sorties" },
                ]}
              />
              <PersonBars rows={stockRows} name="Mouvements de stock par personne" />
            </>
          ) : (
            <p className="muted">Aucun mouvement de stock cette semaine.</p>
          )}
        </section>
      </div>

      <section className="panel" aria-labelledby="plus-vendues">
        <h2 id="plus-vendues">Les plus vendues</h2>
        {top.length ? (
          <ol className="top-sales">
            {top.map((t) => (
              <li key={t.label}>
                <span>{t.label}</span>
                <span className="muted">
                  {units(t.quantity)} · {septims(t.amount)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">Aucune vente cette semaine.</p>
        )}
      </section>

      <section className="panel" aria-labelledby="evolution">
        <h2 id="evolution">Évolution sur 12 semaines</h2>
        <p className="small muted">
          Jusqu&apos;à la semaine regardée, en surbrillance. Un clic sur une barre ouvre sa semaine.
        </p>
        <div className="week-trends">
          {MEASURES.map((m) => (
            <figure className="week-trend" key={m.key}>
              <figcaption>
                <span className="stat-label">{m.title}</span>
                <span className="week-trend-value">{m.format(figures[m.key])}</span>
              </figcaption>
              <WeekBars
                name={m.title}
                selected={week.monday}
                bars={history.map((w) => ({
                  monday: w.monday,
                  label: formatDayShort(w.monday),
                  value: w[m.key],
                  title: `Semaine du ${formatDayShort(w.monday)} : ${m.format(w[m.key])}`,
                  href: weekHref(w.monday),
                }))}
              />
            </figure>
          ))}
        </div>
        <details className="week-table">
          <summary>Voir le tableau</summary>
          <div className="table-wrap">
            <table className="stack-cards">
              <thead>
                <tr>
                  <th>Semaine du</th>
                  {MEASURES.map((m) => (
                    <th key={m.key} className="num">
                      {m.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...history].reverse().map((w) => (
                  <tr key={w.monday}>
                    <td className="stack-title">
                      <Link href={weekHref(w.monday)}>Semaine du {formatDayShort(w.monday)}</Link>
                    </td>
                    {MEASURES.map((m) => (
                      <td key={m.key} className="num" data-label={m.title}>
                        {formatNumber(w[m.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}
