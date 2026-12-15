import { ScrollText, UserPlus } from "lucide-react";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { Pagination } from "@/components/pagination";
import { pageParam } from "@/lib/pagination";
import { ActiveToggleForm, ResetPasswordForm } from "@/components/member-forms";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { shopMemberPage } from "@/lib/members";
import { canEditAccount, canResetOrDeactivate, effectiveRole } from "@/lib/policies";
import type { MemberRole } from "@/lib/db/schema";
import { updateMember } from "./actions";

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

/** The selector moves between these; deactivating has its own button. */
const ROLES = ["gerant", "employe"] as const;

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
  const me = await requireMember(["gerant"]);
  const at = (path: string) => shopPath(me.shop.slug, path);
  const page = pageParam((await searchParams).page);
  const { members, total, counts } = await shopMemberPage(me.shopId, page);

  return (
    <>
      <PageHead title="Membres">
        Les membres de la boutique.
      </PageHead>

      <section className="panel" aria-labelledby="personnel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Personnel de la boutique</div>
            <h2 id="personnel">Comptes</h2>
          </div>
          <Link className="btn btn-small" href={at("/membres/inviter")}>
            <UserPlus size={14} /> Inviter un employé
          </Link>
        </div>
        <p className="muted">
          Le nom affiché est celui utilisé dans les registres. Un compte désactivé ne peut plus
          entrer, mais son nom reste dans l&apos;historique ; il passe en fin de liste et
          « Réactiver » le rend employé. Seul le super admin peut modifier son propre compte.
        </p>
        <p className="badges" aria-label="Nombre de comptes">
          {(Object.keys(GROUPS) as MemberRole[]).map((r) => (
            <span key={r} className={BADGE[r]}>
              {counts[r]} {GROUPS[r][counts[r] > 1 ? 1 : 0]}
            </span>
          ))}
        </p>
        <div className="table-wrap">
          <table className="stack-cards">
            <thead>
              <tr>
                <th>Identifiant</th>
                <th>Statut</th>
                <th>Nom et rôle</th>
                <th>Mot de passe</th>
                <th>Activité et accès</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} data-testid={`member-${m.username}`}>
                  <td className="stack-title">{m.username}</td>
                  <td className="stack-aside">
                    <span className="badges">
                      <span className={BADGE[effectiveRole(m)]}>{LABELS[effectiveRole(m)]}</span>
                      {m.superAdmin && <span className="badge badge-gold">Super admin</span>}
                    </span>
                  </td>
                  <td>
                    {!canEditAccount(me, m) ? (
                      <span>{m.name}</span>
                    ) : (
                      <form action={updateMember} className="inline-form">
                        <input type="hidden" name="id" value={m.id} />
                        <input name="name" defaultValue={m.name} aria-label="Nom affiché" required maxLength={60} />
                        {m.id === me.id ? (
                          <input type="hidden" name="role" value="gerant" />
                        ) : (
                          effectiveRole(m) !== "desactive" && (
                            <select name="role" defaultValue={effectiveRole(m)} aria-label="Rôle">
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {LABELS[r]}
                                </option>
                              ))}
                            </select>
                          )
                        )}
                        <button className="btn btn-small" type="submit">
                          Enregistrer
                        </button>
                      </form>
                    )}
                  </td>
                  <td>{canResetOrDeactivate(me, m) && <ResetPasswordForm id={m.id} />}</td>
                  <td>
                    <div className="row-actions">
                      <Link className="btn btn-small btn-primary" href={at(`/membres/${m.id}`)}>
                        <ScrollText size={14} /> Activité
                      </Link>
                      {canResetOrDeactivate(me, m) && (
                        <ActiveToggleForm id={m.id} name={m.name} active={effectiveRole(m) !== "desactive"} />
                      )}
                    </div>
                  </td>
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
