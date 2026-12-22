// The sample songs of a preview: rows added by scripts/seed-preview.mjs,
// files uploaded by scripts/bardes-bucket.mjs, all from one short song.
import { statSync } from "node:fs";

export const PREVIEW_SONGS = 30;

/** The short song every sample plays (the e2e tests' own). */
export const PREVIEW_SONG_FILE = new URL("../../e2e/fixtures/chanson.mp3", import.meta.url);

/** Its size, read only when a preview needs it: production never opens the file. */
export function previewSongSize() {
  return statSync(PREVIEW_SONG_FILE).size;
}

/** Where the sample `n` (from 1) lives in the bucket. */
export function previewSongPath(n) {
  return `preview/chanson-${n}.mp3`;
}
