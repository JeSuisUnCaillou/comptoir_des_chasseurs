// Makes sure the bucket of the bards' songs exists in Supabase Storage,
// public (anyone listens) and refusing files that are too heavy or not
// audio. Run by scripts/vercel-build.sh on each deployment; the limits follow
// lib/song-rules.mjs. Never fails the build: without storage, the page lists
// songs but offers no sending.
import { SONG_MAX_BYTES, SONG_TYPES } from "../lib/song-rules.mjs";
import { readFileSync } from "node:fs";
import { SONGS_BUCKET, storageConfig } from "../lib/storage-env.mjs";
import { PREVIEW_SONG_FILE, PREVIEW_SONGS, previewSongPath } from "./preview/songs.mjs";


const config = storageConfig();
if (!config) {
  console.log("Bardes : aucun stockage configuré (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY), pas d'envoi de musique.");
  process.exit(0);
}

const headers = { Authorization: `Bearer ${config.key}`, apikey: config.key, "Content-Type": "application/json" };
const settings = { public: true, file_size_limit: SONG_MAX_BYTES, allowed_mime_types: Object.keys(SONG_TYPES) };

try {
  const found = await fetch(`${config.api}/bucket/${SONGS_BUCKET}`, { headers });
  const response = found.ok
    ? await fetch(`${config.api}/bucket/${SONGS_BUCKET}`, { method: "PUT", headers, body: JSON.stringify(settings) })
    : await fetch(`${config.api}/bucket`, {
        method: "POST",
        headers,
        body: JSON.stringify({ id: SONGS_BUCKET, name: SONGS_BUCKET, ...settings }),
      });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  console.log(`Bardes : stockage prêt (bucket ${SONGS_BUCKET} ${found.ok ? "mis à jour" : "créé"}).`);
  // A preview's sample songs (scripts/seed-preview.mjs) play a short song of their own.
  if (process.env.VERCEL_ENV === "preview") {
    const file = readFileSync(PREVIEW_SONG_FILE);
    for (let n = 1; n <= PREVIEW_SONGS; n++) {
      const upload = await fetch(`${config.api}/object/${SONGS_BUCKET}/${previewSongPath(n)}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.key}`, apikey: config.key, "Content-Type": "audio/mpeg", "x-upsert": "true" },
        body: file,
      });
      if (!upload.ok) throw new Error(`musique d'exemple ${n} : ${upload.status} ${await upload.text()}`);
    }
    console.log(`Bardes : ${PREVIEW_SONGS} musiques d'exemple en place.`);
  }
} catch (error) {
  console.warn(`::warning::Bardes : le bucket ${SONGS_BUCKET} n'a pas pu être préparé : ${error.message}`);
}
