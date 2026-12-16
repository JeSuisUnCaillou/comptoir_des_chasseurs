import { Pencil, ScrollText, UserPlus } from "lucide-react";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { pageParam } from "@/lib/pagination";
import { ActiveToggleForm } from "@/components/member-forms";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { shopMemberPage } from "@/lib/members";
import { NO_SHARE, memberShares } from "@/lib/activity";
import { formatParisMinute, lastDays, parisDay } from "@/lib/dates";
import { param } from "@/lib/pagination";
import { shopWeekEnds } from "@/lib/register";
import { weekList } from "@/lib/weeks";
import { MemberDateFilters } from "@/components/member-date-filters";
import { WeekPicker } from "@/components/week-picker";
import { MemberShareBars, MemberShareLegend } from "@/components/member-share-bars";
import { canEditAccount, canResetOrDeactivate, effectiveRole, isGerant } from "@/lib/policies";
import type { MemberRole } from "@/lib/db/schema";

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

const longDate = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

export default async function Membres({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireMember();
  // Every member sees the list; the buttons that act on accounts are the gérants'.
  const gerant = isGerant(me);
  const at = (path: string) => shopPath(me.shop.slug, path);
  const path = at("/membres");
  const search = await searchParams;
  const page = pageParam(search.page);
  const [{ members, total, counts }, { opened, ends }] = await Promise.all([
    shopMemberPage(me.shopId, page),
    shopWeekEnds(me.shop),
  ]);
  // The latest first.
  const weeks = weekList(
    opened,
    ends.map((e) => e.declaredAt),
  ).reverse();

  // The bars' period: dates when asked, else a week of the shop when one is
  // picked, else since the last end of the week, or the last 7 days before the
  // first, as a member's Activité.
  const days = lastDays(param(search.du), param(search.au), 7);
  const { asked } = days;
  const dated = Boolean(asked.du || asked.au);
  const lastEnd = ends.at(-1)?.declaredAt;
  const picked = dated ? undefined : weeks.find((w) => String(w.number) === param(search.semaine));
  // The week still going, once a first end of the week was declared.
  const week = picked ?? (dated || !lastEnd ? undefined : weeks[0]);
  const from = week ? week.from : days.from!;
  const to = week?.to ?? days.to!;
  const shares = await memberShares(me.shopId, from, to);
  const period = dated
    ? `Du ${longDate.format(days.from!)} au ${longDate.format(parisDay(days.au)!)}`
    : !week
      ? "Sur 7 jours"
      : !week.to && lastEnd
        ? `Depuis la fin de semaine du ${formatParisMinute(lastEnd)}`
        : week.label;
  const params = {
    semaine: picked ? String(picked.number) : undefined,
    du: asked.du,
    au: asked.au,
  };

  return (
    <>
      <div className="panel-head">
        <PageHead title="Membres">{null}</PageHead>
        {gerant && (
          <Link className="btn btn-small" href={at("/membres/inviter")}>
            <UserPlus size={14} /> Inviter un employé
          </Link>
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
        {/* A week opens at once; dates wait for « Filtrer ». */}
        <MemberDateFilters
          path={path}
          label="Choisir la période"
          filters={params}
          du={dated ? days.du : undefined}
          au={dated ? days.au : undefined}
          resetLabel={lastEnd ? "Semaine en cours" : "7 derniers jours"}
        >
          <label className="small muted" htmlFor="f-semaine">
            Semaine
          </label>
          <WeekPicker path={path} weeks={weeks} value={week?.number ?? null} />
        </MemberDateFilters>
        <p className="small muted">
          {period} : <MemberShareLegend />
        </p>
        <div className="table-wrap">
          <table className="stack-cards-narrow">
            <thead>
              <tr>
                <th>Nom et identifiant</th>
                <th>Statut</th>
                <th>Sa part</th>
                {gerant && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} data-testid={`member-${m.username}`}>
                  <td className="stack-title">
                    <span>{m.name}</span> <span className="small muted member-username">{m.username}</span>
                  </td>
                  <td className="stack-aside">
                    <span className="badges">
                      <span className={BADGE[effectiveRole(m)]}>{LABELS[effectiveRole(m)]}</span>
                      {/* Only the super admin sees that role, on their own line. */}
                      {m.superAdmin && m.id === me.id && <span className="badge badge-gold">Super admin</span>}
                    </span>
                  </td>
                  <td data-label="Sa part">
                    <MemberShareBars share={shares.get(m.id) ?? NO_SHARE} />
                  </td>
                  {gerant && (
                    <td>
                      <div className="row-actions">
                        <Link className="btn btn-small btn-primary" href={at(`/membres/${m.id}`)}>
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
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={total} path={path} params={params} label="Pages des comptes" />
      </section>
    </>
  );
}
