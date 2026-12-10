import "server-only";
import { SONGS_BUCKET, storageConfig } from "@/lib/storage-env.mjs";

/**
 * The files of the bards' songs, in Supabase Storage (lib/storage-env.mjs).
 * The browser sends a file straight there, through a signed upload address:
 * a song is far heavier than the 4.5 MB Vercel lets a request carry.
 */

export function storageConfigured() {
  return storageConfig() !== null;
}

function config() {
  const found = storageConfig();
  if (!found) throw new Error("Aucun stockage pour les musiques (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).");
  return found;
}

function objectPath(path: string) {
  return `${SONGS_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

async function call(url: string, init: RequestInit = {}) {
  const { key } = config();
  return fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, apikey: key, ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
}

/** Where anyone listens to the file at `path`; null without storage, where the song is listed without a player. */
export function songUrl(path: string) {
  const found = storageConfig();
  return found ? `${found.api}/object/public/${objectPath(path)}` : null;
}

/** An address the browser sends the file at `path` to, with PUT, for the next two hours. */
export async function signedUploadUrl(path: string) {
  const { api } = config();
  const response = await call(`${api}/object/upload/sign/${objectPath(path)}`, { method: "POST" });
  if (!response.ok) throw new Error(`Stockage : adresse d'envoi refusée (${response.status}).`);
  const { url } = (await response.json()) as { url?: string };
  if (!url) throw new Error("Stockage : pas d'adresse d'envoi.");
  return `${api}${url}`;
}

/** The size of the file at `path` and its first bytes, or null if it isn't there. */
export async function storedFile(path: string): Promise<{ size: number; head: Uint8Array } | null> {
  const response = await call(`${config().api}/object/public/${objectPath(path)}`, { headers: { Range: "bytes=0-15" } });
  if (response.status !== 206 && response.status !== 200) return null;
  const head = new Uint8Array(await response.arrayBuffer()).slice(0, 16);
  const range = response.headers.get("content-range");
  const size = range ? Number(range.split("/")[1]) : Number(response.headers.get("content-length"));
  return Number.isFinite(size) ? { size, head } : null;
}

export async function deleteStoredFile(path: string) {
  await call(`${config().api}/object/${objectPath(path)}`, { method: "DELETE" });
}
