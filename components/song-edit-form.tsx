"use client";

import { Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { editSongAction, removeSongAction } from "@/app/les-bardes-de-libreciel/actions";
import { SONG_ARTIST_MAX, SONG_TITLE_MAX } from "@/lib/song-rules.mjs";

/** One of the bard's own songs: its title and artist to change, or the song to remove (lib/songs.ts). */
export function SongEditForm({
  song,
  onRemoved,
}: {
  song: { id: number; title: string; artist: string };
  onRemoved: () => void;
}) {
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
      onRemoved();
      router.refresh();
    });
  }

  return (
    <form className="song-edit" aria-label="Modifier la musique" onSubmit={save}>
      <div className="field">
        <label htmlFor="song-edit-title">Titre</label>
        <input id="song-edit-title" name="title" required maxLength={SONG_TITLE_MAX} defaultValue={song.title} />
      </div>
      <div className="field">
        <label htmlFor="song-edit-artist">Artiste</label>
        <input id="song-edit-artist" name="artist" required maxLength={SONG_ARTIST_MAX} defaultValue={song.artist} />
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
      <div className="modal-actions">
        <button className="btn btn-small btn-ghost" type="button" disabled={pending} onClick={remove}>
          <Trash2 size={14} /> Retirer
        </button>
        <button className="btn btn-small" type="submit" disabled={pending}>
          <Save size={14} /> Enregistrer
        </button>
      </div>
    </form>
  );
}
