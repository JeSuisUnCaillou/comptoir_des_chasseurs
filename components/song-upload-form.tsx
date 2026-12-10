"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { finishSongAction, prepareSongAction } from "@/app/les-bardes-de-libre-ciel/actions";
import {
  SONG_ACCEPT,
  SONG_ARTIST_MAX,
  SONG_FORMATS_LABEL,
  SONG_MAX_BYTES,
  SONG_MAX_LABEL,
  SONG_TITLE_MAX,
  SONG_TYPES,
} from "@/lib/song-rules.mjs";

/** Sends `file` with PUT to `url`, telling how far it got, from 0 to 1. */
function put(url: string, file: File, onProgress: (done: number) => void) {
  return new Promise<boolean>((resolve) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", file.type);
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = () => resolve(false);
    request.send(file);
  });
}

/**
 * A signed-in bard sends a song: its file, its title and its artist. The file
 * goes straight from the browser to the storage (lib/songs.ts).
 */
export function SongUploadForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    const title = String(data.get("title") ?? "");
    const artist = String(data.get("artist") ?? "");
    setError(null);
    setSent(null);
    if (!(file instanceof File) || file.size === 0) return setError("Choisis le fichier de ta musique.");
    if (!SONG_TYPES[file.type]) return setError(`Envoie une musique en ${SONG_FORMATS_LABEL}.`);
    if (file.size > SONG_MAX_BYTES) return setError(`Une musique fait ${SONG_MAX_LABEL} au plus.`);

    setProgress(0);
    try {
      const prepared = await prepareSongAction({ title, artist, size: file.size, type: file.type });
      if (!prepared.ok) return setError(prepared.message);
      if (!(await put(prepared.value.uploadUrl, file, setProgress))) {
        return setError("L'envoi du fichier n'a pas abouti. Réessaie.");
      }
      const finished = await finishSongAction(prepared.value.ticket);
      if (!finished.ok) return setError(finished.message);
      form.current?.reset();
      setSent(title.trim());
      router.refresh();
    } catch {
      setError("L'envoi n'a pas abouti. Réessaie.");
    } finally {
      setProgress(null);
    }
  }

  const sending = progress !== null;
  return (
    <form ref={form} className="panel song-upload" aria-labelledby="song-upload-title" onSubmit={submit}>
      <h2 id="song-upload-title">Envoyer une musique</h2>
      <div className="field">
        <label htmlFor="song-file">Fichier</label>
        <input id="song-file" name="file" type="file" accept={SONG_ACCEPT} required />
        <p className="small muted">
          {SONG_FORMATS_LABEL}, {SONG_MAX_LABEL} au plus.
        </p>
      </div>
      <div className="field">
        <label htmlFor="song-title">Titre</label>
        <input id="song-title" name="title" required maxLength={SONG_TITLE_MAX} />
      </div>
      <div className="field">
        <label htmlFor="song-artist">Artiste</label>
        <input id="song-artist" name="artist" required maxLength={SONG_ARTIST_MAX} />
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {sent && (
        <p className="notice" role="status">
          « {sent} » est en ligne.
        </p>
      )}
      <button className="btn" type="submit" disabled={sending}>
        <Upload size={14} /> {sending ? `Envoi… ${Math.round(progress * 100)} %` : "Envoyer la musique"}
      </button>
    </form>
  );
}
