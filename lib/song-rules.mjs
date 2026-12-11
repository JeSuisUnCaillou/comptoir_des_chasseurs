/**
 * The songs of the bards of Libre-Ciel: what a sent song may be. Shared by
 * the form, which checks before sending, and the service, which decides.
 * Pure: usable from client components, and from scripts/bardes-bucket.mjs,
 * which gives the storage the same limits.
 */

/** Heaviest song, in bytes: a good five minutes in MP3 at 320 kbit/s (about 12 MB) fits. */
export const SONG_MAX_BYTES = 15 * 1024 * 1024;

/** The same limit, as the page says it. */
export const SONG_MAX_LABEL = "15 Mo";

/** The longest title and artist name. */
export const SONG_TITLE_MAX = 100;
export const SONG_ARTIST_MAX = 60;

/** Most songs one bard keeps. */
export const SONGS_PER_BARD = 30;

/**
 * Most bytes all songs take together: under the 1 GB of files Supabase's
 * free plan stores, with room to spare.
 */
export const SONGS_TOTAL_MAX_BYTES = 900 * 1024 * 1024;

/** Seconds of a song heard before it counts as listened to once. */
export const PLAY_COUNTS_AFTER = 10;

/**
 * Whether `secondsHeard` of a song lasting `duration` seconds make one
 * listen: PLAY_COUNTS_AFTER, or half of a shorter song. A song skipped at
 * once doesn't count.
 * @param {number} secondsHeard
 * @param {number} duration
 */
export function listenCounts(secondsHeard, duration) {
  const half = Number.isFinite(duration) && duration > 0 ? duration / 2 : PLAY_COUNTS_AFTER;
  return secondsHeard >= Math.min(PLAY_COUNTS_AFTER, half);
}

/** The audio formats a song may be in, by their media type, with the extension its file gets. */
/** @type {Record<string, string>} */
export const SONG_TYPES = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/webm": "webm",
};

/** The formats, as the page names them. */
export const SONG_FORMATS_LABEL = "MP3, OGG, M4A, AAC, FLAC, WAV ou WebM";

/** What the file input offers to pick. */
export const SONG_ACCEPT = Object.keys(SONG_TYPES).join(",");

/**
 * Whether the first bytes of a file are those of an audio format a song may
 * be in: a renamed image or program is refused, whatever its media type says.
 */
export function looksLikeAudio(head) {
  const at = (offset, ...bytes) => bytes.every((b, i) => head[offset + i] === b);
  const ascii = (offset, text) => at(offset, ...[...text].map((c) => c.charCodeAt(0)));
  return (
    ascii(0, "ID3") || // MP3 with tags
    (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) || // MPEG or AAC frame
    ascii(0, "OggS") ||
    ascii(4, "ftyp") || // M4A
    ascii(0, "fLaC") ||
    (ascii(0, "RIFF") && ascii(8, "WAVE")) ||
    at(0, 0x1a, 0x45, 0xdf, 0xa3) // WebM
  );
}
