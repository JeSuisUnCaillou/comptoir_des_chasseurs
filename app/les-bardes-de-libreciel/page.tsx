import type { Metadata } from "next";
import { LogIn, LogOut, Upload, UserPlus } from "lucide-react";
import { logoutBard } from "./actions";
import { currentBard } from "@/lib/auth/bard-session";
import { discordConfigured } from "@/lib/auth/discord";
import { currentAccount } from "@/lib/auth/session";
import { pendingBardInvitations } from "@/lib/bards";
import { canInviteBards } from "@/lib/policies";
import { previewMetadata } from "@/lib/link-preview";
import { BARDES_LOGO } from "@/lib/logo";
import { BARDES_PREVIEW } from "@/lib/page-previews";
import { BARDES_PATH, bardInvitationPath } from "@/lib/paths";
import { storageConfigured } from "@/lib/song-storage";
import { INVITED_ONLY, listSongs } from "@/lib/songs";
import { BardInviteForm } from "@/components/bard-invite-form";
import { InvitationLink } from "@/components/shop-forms";
import { BardsModal } from "@/components/bards-modal";
import { BardsPlayer } from "@/components/bards-player";
import { SongUploadForm } from "@/components/song-upload-form";

export const dynamic = "force-dynamic";

const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

/** About one load in four, the heading jokes: « Bordelibre » for Libreciel. */
const JOKE_ODDS = 0.25;

function headingPlace(): string {
  return Math.random() < JOKE_ODDS ? "Bordelibre" : "Libreciel";
}

/** Its own tab and link preview: its name and mark, nothing of the shops. */
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: BARDES_PREVIEW.title,
    icons: { icon: { url: BARDES_LOGO, type: "image/svg+xml" } },
    ...(await previewMetadata(BARDES_PREVIEW, BARDES_PATH)),
  };
}

/**
 * /les-bardes-de-libreciel: the bards' album, apart from the shops and open
 * to anyone, signed in or not: a small header for signing in and sending a
 * song (in a window), the songs, and the player at the bottom of the screen.
 * A bard signs in with Discord to send their own, once invited by a link of
 * the super admin's, and changes them from the pencil by each of them. The
 * super admin, signed in to the shops, makes those links here. The heading is drawn on the server, per request,
 * so the browser never redraws it; the tab and link preview keep the name.
 */
export default async function Bardes({ searchParams }: { searchParams: Promise<{ discord?: string }> }) {
  const [bard, { discord }, songs, account] = await Promise.all([
    currentBard(),
    searchParams,
    listSongs(),
    currentAccount(),
  ]);
  const invitations = account && canInviteBards(account) ? await pendingBardInvitations() : null;

  // The heading and account, held at the top of the screen with the filters.
  const top = (
    <>
      <header className="bardes-header">
        <h1>Les bardes de {headingPlace()}</h1>
        <div className="bardes-account">
          {bard ? (
            <>
              <span className="small muted">
                Connecté : <strong data-testid="bard-name">{bard.name}</strong>
              </span>
              {bard.canSend && storageConfigured() && (
                <BardsModal label="Envoyer une musique" icon={<Upload size={14} />}>
                  <SongUploadForm />
                </BardsModal>
              )}
              <form action={logoutBard}>
                <button className="btn btn-small btn-ghost" type="submit">
                  <LogOut size={14} /> Se déconnecter
                </button>
              </form>
            </>
          ) : (
            discordConfigured() && (
              <>
                <span className="small muted">Pour envoyer une musique</span>
                {/* A plain link: the route sends the visitor on to Discord. */}
                <a className="btn btn-small btn-discord" href={`${BARDES_PATH}/connexion`}>
                  <LogIn size={14} /> Se connecter avec Discord
                </a>
              </>
            )
          )}
          {invitations && (
            <BardsModal label="Inviter un barde" icon={<UserPlus size={14} />}>
              <BardInviteForm />
              {invitations.length > 0 && (
                <ul className="invitation-list" aria-label="Liens pas encore utilisés">
                  {invitations.map((invitation) => (
                    <li key={invitation.id}>
                      <div>
                        {invitation.name && <strong>{invitation.name}</strong>}
                        <div className="small muted">Créé le {longDate.format(invitation.createdAt)}</div>
                      </div>
                      <InvitationLink path={bardInvitationPath(invitation.token)} label="Lien d'invitation de barde" />
                    </li>
                  ))}
                </ul>
              )}
            </BardsModal>
          )}
        </div>
      </header>
      {discord === "erreur" && !bard && (
        <p className="notice error" role="alert">
          La connexion avec Discord n&apos;a pas abouti. Réessaie.
        </p>
      )}
      {discord === "invitation" && !bard && (
        <p className="notice error" role="alert">
          {INVITED_ONLY}
        </p>
      )}
    </>
  );

  return (
    <div className="bardes">
      <main>
        <BardsPlayer songs={songs} bardId={bard?.id ?? null} top={top} />
      </main>
    </div>
  );
}
