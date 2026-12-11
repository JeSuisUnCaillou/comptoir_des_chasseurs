"use client";

import { Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { editSongAction, removeSongAction } from "@/app/les-bardes-de-libre-ciel/actions";
import { SONG_ARTIST_MAX, SONG_TITLE_MAX } from "@/lib/song-rules.mjs";

type MySong = { id: number; title: string; artist: string };

/** One of the bard's songs: its title and artist to change, or the song to remove. */
function MySongForm({ song }: { song: MySong }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const done = await editSongAction(song.id, { title: String(data.get("title") ?? ""), artist: String(data.get("artist") ?? "") });
      if (!done.ok) return setError(done.message);
      setSaved(true);
      router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(`Retirer « ${song.title} » de l'album ?`)) return;
    setError(null);
    startTransition(async () => {
      const done = await removeSongAction(song.id);
      if (!done.ok) return setError(done.message);
      router.refresh();
    });
  }

  return (
    <li>
      <form className="panel my-song" aria-label={`Modifier « ${song.title} »`} onSubmit={save}>
        <div className="field">
          <label htmlFor={`my-song-title-${song.id}`}>Titre</label>
          <input id={`my-song-title-${song.id}`} name="title" required maxLength={SONG_TITLE_MAX} defaultValue={song.title} />
        </div>
        <div className="field">
          <label htmlFor={`my-song-artist-${song.id}`}>Artiste</label>
          <input id={`my-song-artist-${song.id}`} name="artist" required maxLength={SONG_ARTIST_MAX} defaultValue={song.artist} />
        </div>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {saved && !error && (
          <p className="notice" role="status">
            Enregistré.
          </p>
        )}
        <div className="my-song-actions">
          <button className="btn btn-small" type="submit" disabled={pending}>
            <Save size={14} /> Enregistrer
          </button>
          <button className="btn btn-small btn-ghost" type="button" disabled={pending} onClick={remove}>
            <Trash2 size={14} /> Retirer
          </button>
        </div>
      </form>
    </li>
  );
}

/** The songs a signed-in bard sent, to rename or take off the album (lib/songs.ts). */
export function MySongs({ songs }: { songs: MySong[] }) {
  return (
    <ul className="my-songs" aria-label="Mes musiques">
      {songs.map((song) => (
        <MySongForm key={song.id} song={song} />
      ))}
    </ul>
  );
}
