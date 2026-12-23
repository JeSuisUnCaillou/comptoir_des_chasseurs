import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/page-head";
import { AccountForm, DiscordForm, ResetPasswordForm } from "@/components/member-forms";
import { requireMember } from "@/lib/auth/session";
import { shopMemberOf } from "@/lib/members";
import { shopTitles } from "@/lib/member-titles";
import { shopPath } from "@/lib/paths";
import { canChangeRole, canEditAccount, canResetOrDeactivate, canSetDiscord, effectiveRole } from "@/lib/policies";

/**
 * A gérant changes an account of the shop: its name, title and role, and its
 * password. Nobody but the super admin touches the super admin's account, and
 * nobody changes their own password or role here.
 */
export default async function ModifierMembre({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember(["gerant"]);
  const id = Number((await params).id);
  // Ids are Postgres integers: anything else is no member.
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) notFound();
  const member = await shopMemberOf(me.shopId, id);
  if (!member || !canEditAccount(me, member)) notFound();
  const role = effectiveRole(member);
  const titles = await shopTitles(me.shopId);

  return (
    <>
      <PageHead eyebrow="Modifier le compte" title={member.name}>
        Identifiant : {member.username} · <Link href={shopPath(me.shop.slug, "/membres")}>← Membres</Link>
      </PageHead>
      <section className="panel" style={{ maxWidth: 520 }} aria-labelledby="nom-et-role">
        <h2 id="nom-et-role">Nom, titre et rôle</h2>
        <AccountForm
          id={member.id}
          name={member.name}
          role={canChangeRole(me, member) && role !== "desactive" ? role : undefined}
          titles={titles}
          titleId={member.titleId}
        />
      </section>
      {canResetOrDeactivate(me, member) && (
        <section className="panel" style={{ maxWidth: 520 }} aria-labelledby="mot-de-passe">
          <h2 id="mot-de-passe">Mot de passe</h2>
          <ResetPasswordForm id={member.id} />
        </section>
      )}
      {canSetDiscord(me) && (
        <section className="panel" style={{ maxWidth: 520 }} aria-labelledby="discord">
          <h2 id="discord">Discord</h2>
          <p data-testid="discord-state">
            {member.discordId ? (
              <>
                Lié à <strong>{member.discordName ?? member.discordUsername ?? "un compte Discord"}</strong>
                {member.discordUsername && member.discordName ? ` (@${member.discordUsername})` : ""}
                <span className="muted"> · identifiant {member.discordId}</span>
              </>
            ) : member.discordUsername ? (
              <>Lié à la première connexion de <strong>@{member.discordUsername}</strong></>
            ) : (
              <span className="muted">Aucun Discord lié</span>
            )}
          </p>
          <DiscordForm id={member.id} value={member.discordId ?? member.discordUsername ?? ""} />
        </section>
      )}
    </>
  );
}
