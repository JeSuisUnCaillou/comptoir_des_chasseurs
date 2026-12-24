import Link from "@/components/link";
import { PageHead } from "@/components/page-head";
import { InviteEmployeeForm, NewMemberForm } from "@/components/member-forms";
import { InvitationLink } from "@/components/shop-forms";
import { requireMember } from "@/lib/auth/session";
import { pendingEmployeeInvitations } from "@/lib/invitations";
import { invitationPath, shopPath } from "@/lib/paths";

const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

/** Two ways to bring someone in: an account made here, or a link they open themselves. */
export default async function InviterEmploye() {
  const me = await requireMember(["gerant"]);
  const invitations = await pendingEmployeeInvitations(me.shopId);

  return (
    <>
      <PageHead title="Inviter un employé">
        <Link href={shopPath(me.shop.slug, "/membres")}>← Membres</Link>
      </PageHead>

      <section className="panel" aria-labelledby="nouveau-membre">
        <div className="eyebrow">Nouveau compte</div>
        <h2 id="nouveau-membre">Créer un compte</h2>
        <p className="muted">
          Choisis un identifiant et un mot de passe provisoire, puis transmets-les à la personne.
          Elle pourra le changer ensuite avec l&apos;icône de clé, en haut à droite.
        </p>
        <NewMemberForm />
      </section>

      <section className="panel" aria-labelledby="inviter">
        <div className="eyebrow">Ou bien</div>
        <h2 id="inviter">Lien d&apos;invitation</h2>
        <p className="muted">
          Crée un lien et envoie-le, sur Discord par exemple : la personne qui l&apos;ouvre entre
          dans la boutique comme employé, avec son compte, un compte qu&apos;elle crée, ou Discord
          seul. Le nom que tu donnes devient celui de son nouveau compte. Un lien ne sert
          qu&apos;une fois.
        </p>
        <InviteEmployeeForm />
        {invitations.length > 0 && (
          <ul className="invitation-list" aria-label="Liens pas encore utilisés">
            {invitations.map((invitation) => (
              <li key={invitation.id}>
                <div>
                  {invitation.name && <strong>{invitation.name}</strong>}
                  <div className="small muted">Créé le {longDate.format(invitation.createdAt)}</div>
                </div>
                <InvitationLink path={invitationPath(invitation.token)} label="Lien d'invitation d'employé" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
