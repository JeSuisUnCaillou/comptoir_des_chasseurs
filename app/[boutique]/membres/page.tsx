import { Award, ChevronRight, Pencil, ScrollText, UserPlus } from "lucide-react";
import Link from "@/components/link";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { pageParam } from "@/lib/pagination";
import { ActiveToggleForm } from "@/components/member-forms";
import { Disclosure } from "@/components/disclosure";
import { requireMember } from "@/lib/auth/session";
import { shopPath, withQuery } from "@/lib/paths";
import { shopMemberPage } from "@/lib/members";
import { NO_SHARE, memberShares } from "@/lib/activity";
import { param } from "@/lib/pagination";
import { shopWeeks } from "@/lib/register";
import { activityPeriod } from "@/lib/weeks";
import { MemberDateFilters } from "@/components/member-date-filters";
import { WeekPicker } from "@/components/week-picker";
import { MemberShareBars, MemberShareLegend, RegularizationShareBar } from "@/components/member-share-bars";
import { canEditAccount, canResetOrDeactivate, effectiveRole, isGerant } from "@/lib/policies";
import type { MemberRole } from "@/lib/db/schema";
import { titleBadgeClass } from "@/lib/title-colors";

const LABELS: Record<MemberRole, string> = {
  gerant: "Gérant",
  employe: "Employé",
  desactive: "Désactivé",
};

/** "3 gérants" above the list, one per group. */
const GROUPS: Record<MemberRole, [one: string, many: string]> = {
  gerant: ["gérant", "gérants"],
  employe: ["employé", "employés"],
  desactive: ["désactivé", "désactivés"],
};

const BADGE: Record<MemberRole, string> = {
  gerant: "badge badge-gold",
  employe: "badge badge-green",
  desactive: "badge badge-red",
};

type Search = {
  page?: string | string[];
  semaine?: string | string[];
  du?: string | string[];
  au?: string | string[];
};

export default async function Membres({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireMember();
  // Every member sees the list; the buttons that act on accounts are the gérants'.
  const gerant = isGerant(me);
  const at = (path: string) => shopPath(me.shop.slug, path);
  const path = at("/membres");
  const search = await searchParams;
  const page = pageParam(search.page);
  const [{ members, deactivated, total, counts }, oldest] = await Promise.all([
    shopMemberPage(me.shopId, page),
    shopWeeks(me.shop),
  ]);
  // The latest first.
  const weeks = oldest.reverse();

  // The bars' period: the same as a member's Activité, or a week of the shop.
  const { from, to, asked, picked, week, du, au } = activityPeriod(
    { du: param(search.du), au: param(search.au), semaine: param(search.semaine) },
    weeks,
  );
  const { members: shares, regularization } = await memberShares(me.shopId, from, to);
  const params = {
    semaine: picked ? String(picked.number) : undefined,
    du: asked.du,
    au: asked.au,
  };

  type Row = (typeof members)[number];
  const row = (m: Row) => (
    <tr key={m.id} data-testid={`member-${m.username}`}>
      <td className="stack-title">
        <span>{m.name}</span> <span className="small muted member-username">{m.username}</span>
      </td>
      <td className="stack-aside">
        <span className="badges">
          <span className={BADGE[effectiveRole(m)]}>{LABELS[effectiveRole(m)]}</span>
          {/* Only the super admin sees that role, on their own line. */}
          {m.superAdmin && m.id === me.id && <span className="badge badge-gold">Super admin</span>}
          {m.title && <span className={titleBadgeClass(m.titleColor)}>{m.title}</span>}
        </span>
      </td>
      <td data-label="Sa part">
        <MemberShareBars share={shares.get(m.id) ?? NO_SHARE} />
      </td>
      {gerant && (
        <td>
          <div className="row-actions">
            <Link className="btn btn-small btn-primary" href={withQuery(at(`/membres/${m.id}`), params)}>
              <ScrollText size={14} /> Activité
            </Link>
            {canEditAccount(me, m) && (
              <Link className="btn btn-small" href={at(`/membres/${m.id}/modifier`)}>
                <Pencil size={14} /> Modifier
              </Link>
            )}
            {canResetOrDeactivate(me, m) && (
              <ActiveToggleForm id={m.id} name={m.name} active={effectiveRole(m) !== "desactive"} />
            )}
          </div>
        </td>
      )}
    </tr>
  );

  const head = (
    <thead>
      <tr>
        <th>Nom et identifiant</th>
        <th>Statut</th>
        <th>Sa part</th>
        {gerant && <th>Actions</th>}
      </tr>
    </thead>
  );

  return (
    <>
      <div className="panel-head">
        <PageHead title="Membres" />
        {gerant && (
          <div className="row-actions">
            <Link className="btn btn-small" href={at("/membres/titres")}>
              <Award size={14} /> Gérer les titres
            </Link>
            <Link className="btn btn-small" href={at("/membres/inviter")}>
              <UserPlus size={14} /> Inviter un employé
            </Link>
          </div>
        )}
      </div>

      <section className="panel" aria-label="Comptes">
        <p className="badges" aria-label="Nombre de comptes">
          {(Object.keys(GROUPS) as MemberRole[]).map((r) => (
            <span key={r} className={BADGE[r]}>
              {counts[r]} {GROUPS[r][counts[r] > 1 ? 1 : 0]}
            </span>
          ))}
        </p>
        {/* A week opens at once and fills the dates; dates wait for « Filtrer ». The fields say the period. */}
        <MemberDateFilters
          path={path}
          label="Choisir la période"
          filters={params}
          du={du}
          au={au}
          reset={false}
        >
          <label className="small muted" htmlFor="f-semaine">
            Semaine
          </label>
          <WeekPicker path={path} weeks={weeks} value={week?.number ?? null} />
        </MemberDateFilters>
        <p className="small muted share-legend-line">
          <MemberShareLegend />
        </p>
        <div className="table-wrap">
          <table className="stack-cards-narrow">
            {head}
            <tbody>
              {members.map(row)}
            </tbody>
            {/* The stock regularizations count for no member: their part of the stock-ins, apart. */}
            <tfoot>
              <tr data-testid="member-regularisation">
                <td className="stack-title">
                  <span>Régularisation du stock</span>
                </td>
                <td className="stack-aside" />
                <td data-label="Sa part">
                  <RegularizationShareBar {...regularization} />
                </td>
                {gerant && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
        <Pagination page={page} total={total} path={path} params={params} label="Pages des comptes" />
      </section>

      {/* The deactivated accounts in a table of their own, folded until asked for. */}
      {deactivated.length > 0 && (
        <Disclosure
          label="Comptes désactivés"
          title={
            <>
              <ChevronRight size={16} className="disclosure-chevron" /> {deactivated.length}{" "}
              {GROUPS.desactive[deactivated.length > 1 ? 1 : 0]}
            </>
          }
        >
          <div className="table-wrap">
            <table className="stack-cards-narrow">
              {head}
              <tbody>{deactivated.map(row)}</tbody>
            </table>
          </div>
        </Disclosure>
      )}
    </>
  );
}
