import type { Metadata } from "next";
import { LogIn, LogOut } from "lucide-react";
import { logoutBard } from "./actions";
import { currentBard } from "@/lib/auth/bard-session";
import { discordConfigured } from "@/lib/auth/discord";
import { BARDES_PATH } from "@/lib/paths";
import { storageConfigured } from "@/lib/song-storage";
import { listSongs } from "@/lib/songs";
import { SongUploadForm } from "@/components/song-upload-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Les bardes de Libre-Ciel",
  description: "Les musiques des bardes de Libre-Ciel.",
};

/**
 * /les-bardes-de-libre-ciel: the bards' page, apart from the shops and open
 * to anyone, signed in or not: its songs, to listen to. A bard signs in with
 * Discord to send their own.
 */
export default async function Bardes({ searchParams }: { searchParams: Promise<{ discord?: string }> }) {
  const [bard, { discord }, songs] = await Promise.all([currentBard(), searchParams, listSongs()]);

  return (
    <main className="bardes">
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
      <h1>
        Les bardes de <span className="nowrap">Libre-Ciel</span>
      </h1>
      {songs.length === 0 ? (
        <p className="muted">Aucune musique pour l&apos;instant.</p>
      ) : (
        <ul className="song-list" aria-label="Musiques">
          {songs.map((song) => (
            <li key={song.id}>
              <div>
                <strong>{song.title}</strong> <span className="muted">{song.artist}</span>
              </div>
              {song.src && <audio controls preload="none" src={song.src} aria-label={`Écouter ${song.title}`} />}
            </li>
          ))}
        </ul>
      )}
      {bard && storageConfigured() && <SongUploadForm />}
    </main>
  );
}
