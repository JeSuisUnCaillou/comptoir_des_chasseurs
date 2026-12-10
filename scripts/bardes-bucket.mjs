// Makes sure the bucket of the bards' songs exists in Supabase Storage,
// public (anyone listens) and refusing files that are too heavy or not
// audio. Run by scripts/vercel-build.sh on each deployment; the limits follow
// lib/song-rules.ts. Never fails the build: without storage, the page lists
// songs but offers no sending.
import { SONGS_BUCKET, storageConfig } from "../lib/storage-env.mjs";

// Same as SONG_MAX_BYTES and SONG_TYPES in lib/song-rules.ts.
const MAX_BYTES = 15 * 1024 * 1024;
const TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
  "audio/x-flac",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
];

const config = storageConfig();
if (!config) {
  console.log("Bardes : aucun stockage configuré (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY), pas d'envoi de musique.");
  process.exit(0);
}

const headers = { Authorization: `Bearer ${config.key}`, apikey: config.key, "Content-Type": "application/json" };
const settings = { public: true, file_size_limit: MAX_BYTES, allowed_mime_types: TYPES };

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
} catch (error) {
  console.warn(`::warning::Bardes : le bucket ${SONGS_BUCKET} n'a pas pu être préparé : ${error.message}`);
}
