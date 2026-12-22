// The anchors naming the bards' songs in the page's address
// (/les-bardes-de-libreciel?musique=lydia-le-serment). Pure: no React, testable on its
// own (tests/song-anchors.test.mjs); components/bards-player.tsx uses them.

/** « Lydia », « Le Serment » → « lydia-le-serment »: lower case, accents dropped, words joined by dashes. */
function urlify(text) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The first anchors' form, still understood: « musique-12 ». */
function oldAnchor(id) {
  return `musique-${id}`;
}

/**
 * Each song's anchor, by id: its artist then its title, urlified. Two songs
 * with the same one: the older (smaller id) keeps it, the next gets « -2 »,
 * then « -3 »…, so a new song never changes the link of an older one (a
 * renamed or removed one does: the link follows the names). A song
 * without a letter or digit in its names, or whose anchor would read as an
 * old one, keeps « musique-<id> ».
 *
 * @param {{ id: number, title: string, artist: string }[]} songs
 * @returns {Map<number, string>}
 */
export function songAnchors(songs) {
  const anchors = new Map();
  const taken = new Set(songs.map((song) => oldAnchor(song.id)));
  for (const song of [...songs].sort((a, b) => a.id - b.id)) {
    const base = urlify(`${song.artist} ${song.title}`);
    if (!base || /^musique-\d+$/.test(base)) {
      anchors.set(song.id, oldAnchor(song.id));
      continue;
    }
    let anchor = base;
    for (let n = 2; taken.has(anchor); n++) anchor = `${base}-${n}`;
    taken.add(anchor);
    anchors.set(song.id, anchor);
  }
  return anchors;
}

/**
 * The song a link's anchor (« #lydia-le-serment », « #musique-12 », or
 * without its #) names, or undefined.
 *
 * @param {string} hash
 * @param {Map<number, string>} anchors
 * @returns {number | undefined}
 */
export function songOfAnchor(hash, anchors) {
  let name = hash.replace(/^#/, "");
  try {
    name = decodeURIComponent(name);
  } catch {}
  for (const [id, anchor] of anchors) if (anchor === name) return id;
  const old = /^musique-(\d+)$/.exec(name);
  if (old && anchors.has(Number(old[1]))) return Number(old[1]);
  return undefined;
}

/** The query parameter naming a song in a link: /les-bardes-de-libreciel?musique=lydia-le-serment. */
export const SONG_PARAM = "musique";

/**
 * The song a link names: by its parameter (« ?musique=lydia-le-serment »),
 * the server reading it too for the link's preview, or by the anchors of
 * older links (« #lydia-le-serment », « #musique-12 »), which only the browser sees.
 *
 * @param {string} search the address's query string, with or without its ?
 * @param {string} hash the address's anchor, with or without its #
 * @param {Map<number, string>} anchors
 * @returns {number | undefined}
 */
export function songOfLink(search, hash, anchors) {
  const named = new URLSearchParams(search).get(SONG_PARAM);
  return (named === null ? undefined : songOfAnchor(named, anchors)) ?? songOfAnchor(hash, anchors);
}
