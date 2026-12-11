import type { Metadata } from "next";
import { LogIn, LogOut, Upload } from "lucide-react";
import { logoutBard } from "./actions";
import { currentBard } from "@/lib/auth/bard-session";
import { discordConfigured } from "@/lib/auth/discord";
import { BARDES_PATH } from "@/lib/paths";
import { storageConfigured } from "@/lib/song-storage";
import { listSongs } from "@/lib/songs";
import { BardsModal } from "@/components/bards-modal";
import { BardsPlayer } from "@/components/bards-player";
import { SongUploadForm } from "@/components/song-upload-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Les bardes de Libreciel",
  description: "Les musiques des bardes de Libreciel.",
};

/**
 * /les-bardes-de-libreciel: the bards' album, apart from the shops and open
 * to anyone, signed in or not: a small header for signing in and sending a
 * song (in a window), the songs, and the player at the bottom of the screen.
 * A bard signs in with Discord to send their own, and changes them from the
 * pencil by each of them.
 */
export default async function Bardes({ searchParams }: { searchParams: Promise<{ discord?: string }> }) {
  const [bard, { discord }, songs] = await Promise.all([currentBard(), searchParams, listSongs()]);

  return (
    <div className="bardes">
      <header className="bardes-header">
        <h1>Les bardes de Libreciel</h1>
        <div className="bardes-account">
          {bard ? (
            <>
              <span className="small muted">
                Connecté : <strong data-testid="bard-name">{bard.name}</strong>
              </span>
              {storageConfigured() && (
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
        </div>
      </header>
      {discord === "erreur" && !bard && (
        <p className="notice error" role="alert">
          La connexion avec Discord n&apos;a pas abouti. Réessaie.
        </p>
      )}
      <main>
        <BardsPlayer songs={songs} bardId={bard?.id ?? null} />
      </main>
    </div>
  );
}
