import { Award, Pencil, ScrollText, UserPlus } from "lucide-react";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { pageParam } from "@/lib/pagination";
import { ActiveToggleForm } from "@/components/member-forms";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { shopMemberPage } from "@/lib/members";
import { NO_SHARE, memberShares } from "@/lib/activity";
import { formatParisMinute, lastDays } from "@/lib/dates";
import { lastWeekEnd } from "@/lib/week-ends";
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

export default async function Membres({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const me = await requireMember();
  // Every member sees the list; the buttons that act on accounts are the gérants'.
  const gerant = isGerant(me);
  const at = (path: string) => shopPath(me.shop.slug, path);
  const page = pageParam((await searchParams).page);
  const { members, total, counts } = await shopMemberPage(me.shopId, page);
  // Since the shop's last end of the week, or before the first the last 7 days, as a member's Activité.
  const days = lastDays(undefined, undefined, 7);
  const weekEnd = await lastWeekEnd(me.shopId);
  const shares = await memberShares(me.shopId, weekEnd?.declaredAt ?? days.from!, days.to!);
  const period = weekEnd ? `Depuis la fin de semaine du ${formatParisMinute(weekEnd.declaredAt)}` : "Sur 7 jours";

  return (
    <>
      <div className="panel-head">
        <PageHead title="Membres">{null}</PageHead>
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
                      {m.title && <span className="badge badge-title">{m.title}</span>}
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
        <Pagination page={page} total={total} path={at("/membres")} label="Pages des comptes" />
      </section>
    </>
  );
}
