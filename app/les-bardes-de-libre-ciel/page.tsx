import type { Metadata } from "next";
import { ListMusic, LogIn, LogOut, Upload } from "lucide-react";
import { logoutBard } from "./actions";
import { currentBard } from "@/lib/auth/bard-session";
import { discordConfigured } from "@/lib/auth/discord";
import { BARDES_PATH } from "@/lib/paths";
import { storageConfigured } from "@/lib/song-storage";
import { listSongs, mySongs } from "@/lib/songs";
import { MySongs } from "@/components/my-songs";
import { BardsPlayer } from "@/components/bards-player";
import { SongUploadForm } from "@/components/song-upload-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Les bardes de Libre-Ciel",
  description: "Les musiques des bardes de Libre-Ciel.",
};

/**
 * /les-bardes-de-libre-ciel: the bards' album, apart from the shops and open
 * to anyone, signed in or not: a card to the side (below the title on a
 * phone) for signing in and sending a song, the songs in the middle, and the
 * player at the bottom of the screen. A bard signs in with Discord to send
 * their own.
 */
export default async function Bardes({ searchParams }: { searchParams: Promise<{ discord?: string }> }) {
  const [bard, { discord }, songs] = await Promise.all([currentBard(), searchParams, listSongs()]);
  const mine = bard ? await mySongs(bard.id) : [];

  return (
    <div className="bardes">
      <aside className="bardes-card">
        <h1>
          Les bardes de <span className="nowrap">Libre-Ciel</span>
        </h1>
        <p className="muted">L&apos;album des bardes de Keizaal, à écouter d&apos;une traite.</p>
        <div className="bardes-account">
          {bard ? (
            <>
              <span className="small muted">
                Connecté : <strong data-testid="bard-name">{bard.name}</strong>
              </span>
              <form action={logoutBard}>
                <button className="btn btn-small btn-ghost" type="submit">
                  <LogOut size={14} /> Se déconnecter
                </button>
              </form>
            </>
          ) : (
            discordConfigured() && (
              // A plain link: the route sends the visitor on to Discord.
              <a className="btn btn-small btn-discord" href={`${BARDES_PATH}/connexion`}>
                <LogIn size={14} /> Se connecter avec Discord
              </a>
            )
          )}
        </div>
        {discord === "erreur" && !bard && (
          <p className="notice error" role="alert">
            La connexion avec Discord n&apos;a pas abouti. Réessaie.
          </p>
        )}
        {bard && storageConfigured() && (
          <details className="bardes-send">
            <summary className="btn btn-small">
              <Upload size={14} /> Envoyer une musique
            </summary>
            <SongUploadForm />
          </details>
        )}
        {mine.length > 0 && (
          <details className="bardes-send">
            <summary className="btn btn-small">
              <ListMusic size={14} /> Mes musiques
            </summary>
            <MySongs songs={mine} />
          </details>
        )}
      </aside>
      <main>
        <BardsPlayer songs={songs} />
      </main>
    </div>
  );
}
