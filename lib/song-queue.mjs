// The order the bards' player plays the album in, and which songs it keeps
// (search, artist filter): which song comes after (or
// before) the one playing. Pure: no React, no audio, testable on its own
// (tests/song-queue.test.mjs); components/bards-player.tsx plays what it says.

/**
 * The song to play after (`step` 1) or before (`step` -1) `currentId`, and
 * the songs played so far once it plays, or null when there is none.
 *
 * - In order: the next or previous in `ids`; past an end, around again when
 *   `repeat`, else none. Nothing chosen yet: the first, or the last going back.
 * - Shuffling: forward, a song drawn among those not played yet (`history`),
 *   all of them again when `repeat`, else none once each had its turn;
 *   back, the song played before.
 *
 * @param {{ ids: number[], currentId: number | null, step: 1 | -1, shuffle: boolean, repeat: boolean, history: number[], random?: () => number }} queue
 * @returns {{ id: number, history: number[] } | null}
 */
export function nextSong({ ids, currentId, step, shuffle, repeat, history, random = Math.random }) {
  if (ids.length === 0) return null;
  const played = (id, before = history) => ({ id, history: before.at(-1) === id ? before : [...before, id] });

  if (shuffle) {
    if (step === -1) {
      const previous = history.at(-2);
      return previous !== undefined && ids.includes(previous) ? { id: previous, history: history.slice(0, -1) } : null;
    }
    const seen = new Set(history);
    let left = ids.filter((id) => !seen.has(id));
    let before = history;
    if (left.length === 0) {
      if (!repeat) return null;
      before = currentId === null ? [] : [currentId];
      left = ids.filter((id) => id !== currentId);
      if (left.length === 0) left = ids;
    }
    return played(left[Math.floor(random() * left.length)], before);
  }

  const index = ids.indexOf(currentId);
  if (index === -1) return played(step === 1 ? ids[0] : ids[ids.length - 1]);
  const next = index + step;
  if (next >= 0 && next < ids.length) return played(ids[next]);
  if (!repeat) return null;
  return played(ids[(next + ids.length) % ids.length]);
}

/** The repeat button's modes, in the order its taps go through them: none, the song, the album. */
export const REPEAT_MODES = ["off", "one", "all"];

/**
 * The player's modes once `tapped` (the repeat or the shuffle button) is
 * tapped. Repeating one song and shuffling exclude each other, like the
 * deux minutes du peuple: repeating the song turns shuffling off, and
 * shuffling while the song repeats repeats the album instead.
 *
 * @param {{ repeat: "off" | "one" | "all", shuffle: boolean }} modes
 * @param {"repeat" | "shuffle"} tapped
 * @returns {{ repeat: "off" | "one" | "all", shuffle: boolean }}
 */
export function tapMode({ repeat, shuffle }, tapped) {
  if (tapped === "repeat") {
    const next = REPEAT_MODES[(REPEAT_MODES.indexOf(repeat) + 1) % REPEAT_MODES.length];
    return { repeat: next, shuffle: next === "one" ? false : shuffle };
  }
  return { repeat: !shuffle && repeat === "one" ? "all" : repeat, shuffle: !shuffle };
}

/** Lower case, without accents: « Écho » and « echo » read the same. */
function folded(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr").trim();
}

/**
 * Whether a song stays in the album as filtered: its title or its artist
 * contains the text searched, and its artist is the one picked, if any.
 *
 * @param {{ title: string, artist: string }} song
 * @param {{ search?: string, artist?: string }} filter
 */
export function songMatches(song, { search = "", artist = "" }) {
  if (artist && song.artist !== artist) return false;
  const query = folded(search);
  return !query || folded(song.title).includes(query) || folded(song.artist).includes(query);
}
