// The order of the bards' player (lib/song-queue.mjs) and when a listen counts (lib/song-rules.mjs), without a browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { nextSong, tapMode } from "../lib/song-queue.mjs";
import { listenCounts } from "../lib/song-rules.mjs";

const ids = [1, 2, 3];
const queue = (over) => ({ ids, currentId: null, step: 1, shuffle: false, repeat: true, history: [], ...over });

test("dans l'ordre : la suivante, la précédente, et rien choisi encore", () => {
  assert.equal(nextSong(queue({ currentId: 1 })).id, 2);
  assert.equal(nextSong(queue({ currentId: 2, step: -1 })).id, 1);
  assert.equal(nextSong(queue({})).id, 1);
  assert.equal(nextSong(queue({ step: -1 })).id, 3);
  assert.equal(nextSong(queue({ ids: [] })), null);
});

test("après la dernière, l'album reprend s'il se répète, sinon s'arrête", () => {
  assert.equal(nextSong(queue({ currentId: 3 })).id, 1);
  assert.equal(nextSong(queue({ currentId: 1, step: -1 })).id, 3);
  assert.equal(nextSong(queue({ currentId: 3, repeat: false })), null);
  assert.equal(nextSong(queue({ currentId: 1, step: -1, repeat: false })), null);
});

test("en aléatoire, la suivante est tirée parmi celles pas encore jouées", () => {
  const next = nextSong(queue({ shuffle: true, currentId: 1, history: [1, 3], random: () => 0.99 }));
  assert.deepEqual(next, { id: 2, history: [1, 3, 2] });
  const first = nextSong(queue({ shuffle: true, random: () => 0.5 }));
  assert.deepEqual(first, { id: 2, history: [2] });
});

test("en aléatoire, une fois chacune jouée : de nouveau toutes sauf la dernière, ou l'arrêt sans répéter", () => {
  const again = nextSong(queue({ shuffle: true, currentId: 2, history: [1, 3, 2], random: () => 0 }));
  assert.deepEqual(again, { id: 1, history: [2, 1] });
  assert.equal(nextSong(queue({ shuffle: true, currentId: 2, history: [1, 3, 2], repeat: false })), null);
  assert.equal(nextSong(queue({ ids: [7], shuffle: true, currentId: 7, history: [7] })).id, 7);
});

test("en aléatoire, « Précédente » revient à celle jouée avant", () => {
  assert.deepEqual(nextSong(queue({ shuffle: true, step: -1, currentId: 2, history: [3, 1, 2] })), { id: 1, history: [3, 1] });
  assert.equal(nextSong(queue({ shuffle: true, step: -1, currentId: 3, history: [3] })), null);
});

test("répéter : aucune, la musique, l'album, et de nouveau aucune", () => {
  const off = { repeat: "off", shuffle: false };
  assert.deepEqual(tapMode(off, "repeat"), { repeat: "one", shuffle: false });
  assert.deepEqual(tapMode({ repeat: "one", shuffle: false }, "repeat"), { repeat: "all", shuffle: false });
  assert.deepEqual(tapMode({ repeat: "all", shuffle: true }, "repeat"), { repeat: "off", shuffle: true });
});

test("répéter la musique et l'aléatoire s'excluent", () => {
  // Repeating the song turns shuffling off…
  assert.deepEqual(tapMode({ repeat: "off", shuffle: true }, "repeat"), { repeat: "one", shuffle: false });
  // …and shuffling while the song repeats repeats the album instead.
  assert.deepEqual(tapMode({ repeat: "one", shuffle: false }, "shuffle"), { repeat: "all", shuffle: true });
  assert.deepEqual(tapMode({ repeat: "off", shuffle: false }, "shuffle"), { repeat: "off", shuffle: true });
  assert.deepEqual(tapMode({ repeat: "all", shuffle: true }, "shuffle"), { repeat: "all", shuffle: false });
});

test("chercher une chanson par son titre ou son artiste, sans tenir compte des accents ni des majuscules", async () => {
  const { songMatches } = await import("../lib/song-queue.mjs");
  const song = { title: "L'Écho des Montagnes", artist: "Mjoll la Lionne" };
  assert.equal(songMatches(song, {}), true);
  assert.equal(songMatches(song, { search: "echo" }), true);
  assert.equal(songMatches(song, { search: "LIONNE" }), true);
  assert.equal(songMatches(song, { search: "dragon" }), false);
  assert.equal(songMatches(song, { artist: "Mjoll la Lionne", search: "mont" }), true);
  assert.equal(songMatches(song, { artist: "Sven" }), false);
});

test("une écoute compte à dix secondes, ou à la moitié d'une musique plus courte", () => {
  assert.equal(listenCounts(9.9, 180), false);
  assert.equal(listenCounts(10, 180), true);
  assert.equal(listenCounts(5.9, 12), false);
  assert.equal(listenCounts(6, 12), true);
  // Before the duration is known, the ten seconds.
  assert.equal(listenCounts(6, NaN), false);
  assert.equal(listenCounts(10, NaN), true);
});
