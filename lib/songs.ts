import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { authKey } from "@/lib/auth/key";
import { getDb, schema } from "@/lib/db";
import type { Bard } from "@/lib/db/schema";
import { UserError } from "@/lib/errors";
import { deleteStoredFile, signedUploadUrl, songUrl, storedFile } from "@/lib/song-storage";
import {
  SONG_ARTIST_MAX,
  SONG_FORMATS_LABEL,
  SONG_MAX_BYTES,
  SONG_MAX_LABEL,
  SONG_TITLE_MAX,
  SONG_TYPES,
  SONGS_PER_BARD,
  SONGS_TOTAL_MAX_BYTES,
  looksLikeAudio,
} from "@/lib/song-rules.mjs";

/**
 * The bards' songs. Sending one takes two steps around the browser's own
 * upload to the storage: `prepareSong` checks what is announced and gives the
 * address to send the file to, with a signed ticket; `finishSong` checks the
 * file that arrived and lists the song.
 */

export type SongDraft = { title: string; artist: string; size: number; type: string };

const TICKET_AGE = 2 * 60 * 60;

/** The songs of the page, the latest first, with where to listen to each. */
export async function listSongs() {
  const rows = await getDb()
    .select({
      id: schema.songs.id,
      title: schema.songs.title,
      artist: schema.songs.artist,
      path: schema.songs.path,
      plays: schema.songs.plays,
    })
    .from(schema.songs)
    .orderBy(desc(schema.songs.createdAt), desc(schema.songs.id));
  return rows.map(({ path, ...song }) => ({ ...song, src: songUrl(path) }));
}

/** One more listen of the song (the player says when: lib/song-rules.mjs, listenCounts). */
export async function countPlay(songId: number) {
  if (!Number.isInteger(songId) || songId <= 0) return;
  await getDb()
    .update(schema.songs)
    .set({ plays: sql`${schema.songs.plays} + 1` })
    .where(eq(schema.songs.id, songId));
}

export type ListedSong = Awaited<ReturnType<typeof listSongs>>[number];

/** The songs `bardId` sent, the latest first: the ones they may change or remove. */
export async function mySongs(bardId: number) {
  return getDb()
    .select({ id: schema.songs.id, title: schema.songs.title, artist: schema.songs.artist })
    .from(schema.songs)
    .where(eq(schema.songs.bardId, bardId))
    .orderBy(desc(schema.songs.createdAt), desc(schema.songs.id));
}

export type MySong = Awaited<ReturnType<typeof mySongs>>[number];

/** A title and an artist as a song keeps them, or why not. */
function songNames(draft: { title: string; artist: string }) {
  const title = draft.title.trim().slice(0, SONG_TITLE_MAX);
  const artist = draft.artist.trim().slice(0, SONG_ARTIST_MAX);
  if (!title) throw new UserError("Donne un titre à ta musique.");
  if (!artist) throw new UserError("Donne le nom de l'artiste.");
  return { title, artist };
}

/** Renames one of the bard's own songs. */
export async function editSong(bard: Bard, songId: number, draft: { title: string; artist: string }) {
  const names = songNames(draft);
  const [changed] = await getDb()
    .update(schema.songs)
    .set(names)
    .where(and(eq(schema.songs.id, songId), eq(schema.songs.bardId, bard.id)))
    .returning({ id: schema.songs.id });
  if (!changed) throw new UserError("Cette musique n'est pas à toi.");
  return names;
}

/** Takes one of the bard's own songs off the album, and its file out of the storage. */
export async function removeSong(bard: Bard, songId: number) {
  const [removed] = await getDb()
    .delete(schema.songs)
    .where(and(eq(schema.songs.id, songId), eq(schema.songs.bardId, bard.id)))
    .returning({ path: schema.songs.path });
  if (!removed) throw new UserError("Cette musique n'est pas à toi.");
  // The song is already gone from the page; a file the storage keeps is only an orphan (#489).
  await deleteStoredFile(removed.path).catch(() => {});
}

/** Refuses a song the bard may not add now: too many of theirs, or no room left for `size` more bytes. */
async function checkRoom(bardId: number, size: number) {
  const db = getDb();
  const [[mine], [all]] = await Promise.all([
    db.select({ n: count() }).from(schema.songs).where(eq(schema.songs.bardId, bardId)),
    db.select({ bytes: sql<string>`coalesce(sum(${schema.songs.size}), 0)` }).from(schema.songs),
  ]);
  if (mine.n >= SONGS_PER_BARD) throw new UserError(`Tu as déjà ${SONGS_PER_BARD} musiques : c'est le plus.`);
  if (Number(all.bytes) + size > SONGS_TOTAL_MAX_BYTES) throw new UserError("L'album est plein.");
}

/** Checks the song announced and gives where to send its file, and the ticket that finishes it. */
export async function prepareSong(bard: Bard, draft: SongDraft) {
  const { title, artist } = songNames(draft);
  const extension = SONG_TYPES[draft.type];
  if (!extension) throw new UserError(`Envoie une musique en ${SONG_FORMATS_LABEL}.`);
  if (!Number.isInteger(draft.size) || draft.size <= 0) throw new UserError("Ce fichier est vide.");
  if (draft.size > SONG_MAX_BYTES) throw new UserError(`Une musique fait ${SONG_MAX_LABEL} au plus.`);
  await checkRoom(bard.id, draft.size);

  const path = `${bard.id}/${randomUUID()}.${extension}`;
  const uploadUrl = await signedUploadUrl(path);
  const ticket = await new SignJWT({ kind: "song", bardId: bard.id, path, title, artist })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TICKET_AGE}s`)
    .sign(authKey());
  return { uploadUrl, ticket };
}

async function readTicket(ticket: string, bard: Bard) {
  try {
    const { payload } = await jwtVerify(ticket, authKey(), { algorithms: ["HS256"] });
    const { kind, bardId, path, title, artist } = payload;
    if (
      kind === "song" &&
      bardId === bard.id &&
      typeof path === "string" &&
      typeof title === "string" &&
      typeof artist === "string"
    ) {
      return { path, title, artist };
    }
  } catch {}
  throw new UserError("L'envoi a expiré. Réessaie.");
}

/** Lists the song whose file just arrived, once that file is checked: there, not too heavy, and audio. */
export async function finishSong(bard: Bard, ticket: string) {
  const song = await readTicket(ticket, bard);
  // Already listed (a ticket played twice): nothing to check, and above all nothing to delete.
  const [listed] = await getDb().select({ id: schema.songs.id }).from(schema.songs).where(eq(schema.songs.path, song.path)).limit(1);
  if (listed) return;
  const file = await storedFile(song.path);
  if (!file) throw new UserError("Le fichier n'est pas arrivé. Réessaie.");
  const refuse = async (message: string): Promise<never> => {
    await deleteStoredFile(song.path);
    throw new UserError(message);
  };
  if (file.size > SONG_MAX_BYTES) await refuse(`Une musique fait ${SONG_MAX_LABEL} au plus.`);
  if (!looksLikeAudio(file.head)) await refuse(`Envoie une musique en ${SONG_FORMATS_LABEL}.`);
  await getDb().transaction(async (tx) => {
    // One sending at a time, so two at once can't both pass the limits.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('songs'))`);
    try {
      await checkRoom(bard.id, file.size);
    } catch (error) {
      await deleteStoredFile(song.path);
      throw error;
    }
    await tx
      .insert(schema.songs)
      .values({ bardId: bard.id, title: song.title, artist: song.artist, path: song.path, size: file.size })
      .onConflictDoNothing({ target: schema.songs.path });
  });
}
