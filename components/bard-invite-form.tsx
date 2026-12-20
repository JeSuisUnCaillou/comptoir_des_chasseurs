"use client";

import { useActionState } from "react";
import { inviteBard, type BardInvitationState } from "@/app/les-bardes-de-libreciel/actions";
import { InvitationLink } from "@/components/shop-forms";

/** The super admin makes a link that lets someone send songs, named beforehand or not. */
export function BardInviteForm() {
  const [state, action, pending] = useActionState<BardInvitationState, FormData>(inviteBard, null);
  return (
    <form action={action} key={state?.ok ? state.link : "form"} aria-label="Inviter un barde">
      <div className="field">
        <label htmlFor="bard-invite-name">Nom du barde (facultatif)</label>
        <input id="bard-invite-name" name="name" maxLength={60} autoComplete="off" />
      </div>
      {state && !state.ok && (
        <p className="notice error" role="alert">
          {state.message}
        </p>
      )}
      {state?.ok && (
        <div className="notice" role="status">
          <p style={{ marginTop: 0 }}>Lien créé{state.name ? ` pour ${state.name}` : ""}. Il ne sert qu&apos;une fois.</p>
          <InvitationLink path={state.link} label="Nouveau lien d'invitation" />
        </div>
      )}
      <button className="btn" type="submit" disabled={pending}>
        Créer un lien d&apos;invitation
      </button>
    </form>
  );
}
