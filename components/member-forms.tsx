"use client";

import { useActionState, useState } from "react";
import {
  updateMember,
  inviteEmployee,
  createMember,
  resetPassword,
  setMemberActive,
  setMemberDiscord,
  type MemberFormState,
} from "@/app/[boutique]/membres/actions";
import { Combobox, type Choice } from "@/components/combobox";
import { keepValues } from "@/components/keep-values";
import { InvitationLink } from "@/components/shop-forms";

function Status({ state }: { state: MemberFormState }) {
  if (!state) return null;
  return (
    <p className={`small ${state.ok ? "plus" : "minus"}`} role={state.ok ? "status" : "alert"} style={{ margin: "6px 0 0" }}>
      {state.message}
    </p>
  );
}

export function NewMemberForm() {
  const [state, action, pending] = useActionState(createMember, null);
  return (
    <form onSubmit={keepValues(action)} key={state?.ok ? state.message : "form"}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="nm-username">Identifiant</label>
          <input id="nm-username" name="username" required maxLength={40} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="nm-name">Nom affiché (RP)</label>
          <input id="nm-name" name="name" required maxLength={60} />
        </div>
        <div className="field">
          <label htmlFor="nm-password">Mot de passe provisoire</label>
          <input id="nm-password" name="password" required minLength={8} autoComplete="new-password" />
        </div>
        <div className="field">
          <label htmlFor="nm-role">Rôle</label>
          <select id="nm-role" name="role" defaultValue="employe">
            <option value="employe">Employé</option>
            <option value="gerant">Gérant</option>
          </select>
        </div>
      </div>
      <button className="btn" type="submit" disabled={pending}>
        Créer le compte
      </button>
      <Status state={state} />
    </form>
  );
}

const NO_TITLE: Choice<string> = { id: "", name: "Aucun titre" };

/**
 * An account's name, its title among the shop's, and its role when given (not
 * for one's own, the super admin's or a deactivated one).
 */
export function AccountForm({
  id,
  name,
  role,
  titles,
  titleId,
}: {
  id: number;
  name: string;
  role?: "gerant" | "employe";
  titles: { id: number; name: string }[];
  titleId: number | null;
}) {
  const [state, action, pending] = useActionState(updateMember, null);
  const [title, setTitle] = useState(titleId == null ? "" : String(titleId));
  return (
    <form onSubmit={keepValues(action)}>
      <input type="hidden" name="id" value={id} />
      <div className="field">
        <label htmlFor="account-name">Nom affiché</label>
        <input id="account-name" name="name" defaultValue={name} required maxLength={60} />
      </div>
      <div className="field">
        <label htmlFor="account-title">Titre</label>
        <Combobox
          id="account-title"
          name="title"
          choices={titles.map((t) => ({ id: String(t.id), name: t.name }))}
          extras={[NO_TITLE]}
          listLabel="Titres"
          emptyText="Aucun titre ne correspond."
          strayText="Choisis un titre de la liste."
          placeholder="Aucun titre"
          value={title}
          onChange={(t) => setTitle(t)}
        />
      </div>
      {role && (
        <div className="field">
          <label htmlFor="account-role">Rôle</label>
          <select id="account-role" name="role" defaultValue={role}>
            <option value="gerant">Gérant</option>
            <option value="employe">Employé</option>
          </select>
        </div>
      )}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Enregistrer
      </button>
      <Status state={state} />
    </form>
  );
}

/** A gérant gives an account of the shop a new password, to pass on to its owner. */
export function ResetPasswordForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState(resetPassword, null);
  return (
    <form onSubmit={keepValues(action)} key={state?.ok ? "done" : "form"}>
      <input type="hidden" name="id" value={id} />
      <div className="field">
        <label htmlFor="reset-password">Nouveau mot de passe</label>
        <input id="reset-password" name="password" required minLength={8} autoComplete="new-password" />
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Changer le mot de passe
      </button>
      <Status state={state} />
    </form>
  );
}

/**
 * The super admin gives an account its Discord, by id or username, to sign in
 * with it; emptied, the account is unlinked.
 */
export function DiscordForm({ id, value }: { id: number; value: string }) {
  const [state, action, pending] = useActionState(setMemberDiscord, null);
  return (
    <form onSubmit={keepValues(action)}>
      <input type="hidden" name="id" value={id} />
      <div className="field">
        <label htmlFor="account-discord">Identifiant ou nom d&apos;utilisateur Discord</label>
        <input id="account-discord" name="discord" defaultValue={value} maxLength={60} autoComplete="off" />
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Enregistrer le Discord
      </button>
      <Status state={state} />
    </form>
  );
}

/** Deactivates an account of the shop, or reactivates it as an employé. */
export function ActiveToggleForm({ id, active, name }: { id: number; active: boolean; name: string }) {
  const [state, action, pending] = useActionState(setMemberActive, null);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <button
        className={active ? "btn btn-small btn-ghost" : "btn btn-small"}
        type="submit"
        disabled={pending}
        aria-label={`${active ? "Désactiver" : "Réactiver"} ${name}`}
      >
        {active ? "Désactiver" : "Réactiver"}
      </button>
      <Status state={state} />
    </form>
  );
}

/** Creates an employé invitation link, and shows it ready to copy. */
export function InviteEmployeeForm() {
  const [state, action, pending] = useActionState(inviteEmployee, null);
  return (
    <form action={action} key={state?.link ?? "form"}>
      <div className="field" style={{ maxWidth: 360 }}>
        <label htmlFor="invite-name">Nom de l&apos;employé (facultatif)</label>
        <input id="invite-name" name="name" maxLength={60} autoComplete="off" placeholder="Son nom RP" />
      </div>
      {state && (
        <div className="notice" role="status">
          <p style={{ marginTop: 0 }}>
            Lien créé{state.name ? ` pour ${state.name}` : ""}. Envoie-le à la personne : il ne sert
            qu&apos;une fois.
          </p>
          <InvitationLink path={state.link} label="Nouveau lien d'invitation" />
        </div>
      )}
      <button className="btn" type="submit" disabled={pending}>
        Créer un lien d&apos;invitation
      </button>
    </form>
  );
}
