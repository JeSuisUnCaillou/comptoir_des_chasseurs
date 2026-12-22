import type { Metadata } from "next";
import { cache } from "react";
import { LogIn, LogOut, Upload } from "lucide-react";
import { logoutBard } from "./actions";
import { currentBard } from "@/lib/auth/bard-session";
import { discordConfigured } from "@/lib/auth/discord";
import { previewMetadata } from "@/lib/link-preview";
import { BARDES_LOGO } from "@/lib/logo";
import { BARDES_PREVIEW, songPreview } from "@/lib/page-previews";
import { BARDES_PATH } from "@/lib/paths";
import { storageConfigured } from "@/lib/song-storage";
import { SONG_PARAM, songAnchors, songOfAnchor } from "@/lib/song-anchors.mjs";
import { BARD_ROLE_ONLY, listSongs } from "@/lib/songs";
import { BardsModal } from "@/components/bards-modal";
import { BardsPlayer } from "@/components/bards-player";
import { SongUploadForm } from "@/components/song-upload-form";

export const dynamic = "force-dynamic";

/** About one load in four, the heading jokes: « Bordelibre » for Libreciel. */
const JOKE_ODDS = 0.25;

function headingPlace(): string {
  return Math.random() < JOKE_ODDS ? "Bordelibre" : "Libreciel";
}

/** The songs, read once per request for the preview and the page. */
const songsOfRequest = cache(listSongs);

type Props = { searchParams: Promise<{ discord?: string; [SONG_PARAM]?: string | string[] }> };

/**
 * Its own tab and link preview: its name and mark, nothing of the shops. A
 * link to a song (?musique=lydia-le-serment) shows its title and artist.
 */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const named = (await searchParams)[SONG_PARAM];
  const songs = typeof named === "string" ? await songsOfRequest() : [];
  const anchors = songAnchors(songs);
  const id = typeof named === "string" ? songOfAnchor(named, anchors) : undefined;
  const song = songs.find((candidate) => candidate.id === id);
  const preview = song ? songPreview(song) : BARDES_PREVIEW;
  const path = song ? `${BARDES_PATH}?${new URLSearchParams({ [SONG_PARAM]: anchors.get(song.id)! })}` : BARDES_PATH;
  return {
    title: BARDES_PREVIEW.title,
    icons: { icon: { url: BARDES_LOGO, type: "image/svg+xml" } },
    ...(await previewMetadata(preview, path)),
  };
}

/**
 * /les-bardes-de-libreciel: the bards' album, apart from the shops and open
 * to anyone, signed in or not: a small header for signing in and sending a
 * song (in a window), the songs, and the player at the bottom of the screen.
 * A bard signs in with Discord to send their own, with the bards' role on
 * Discord, and changes them from the pencil by each of them. The heading is drawn on the server, per request,
 * so the browser never redraws it; the tab and link preview keep the name.
 */
export default async function Bardes({ searchParams }: Props) {
  const [bard, { discord }, songs] = await Promise.all([currentBard(), searchParams, songsOfRequest()]);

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
                <span className="small muted">Pour ajouter une musique</span>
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
      {discord === "role" && !bard && (
        <p className="notice error" role="alert">
          {BARD_ROLE_ONLY}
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
