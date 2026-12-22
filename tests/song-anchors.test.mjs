// The anchors of the bards' songs in the page's address (lib/song-anchors.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { songAnchors, songOfAnchor, songOfLink } from "../lib/song-anchors.mjs";

test("l'artiste puis le titre, sans accents ni majuscules, joints par des tirets", () => {
  const anchors = songAnchors([{ id: 7, title: "Le Chant de l'Été !", artist: "Lydia Cœur-Brisé" }]);
  assert.equal(anchors.get(7), "lydia-coeur-brise-le-chant-de-l-ete");
});

test("deux musiques au même nom : la plus ancienne garde le sien, la suivante prend -2", () => {
  const anchors = songAnchors([
    { id: 9, title: "Le Serment", artist: "Lydia" },
    { id: 3, title: "le serment", artist: "LYDIA" },
    { id: 12, title: "Serment", artist: "Lydia le" },
    { id: 14, title: "Le Serment 2", artist: "Lydia" },
  ]);
  assert.equal(anchors.get(3), "lydia-le-serment");
  assert.equal(anchors.get(9), "lydia-le-serment-2");
  assert.equal(anchors.get(12), "lydia-le-serment-3");
  assert.equal(anchors.get(14), "lydia-le-serment-2-2");
});

test("un nom sans lettre ni chiffre, ou qui se lirait comme un ancien lien, garde musique-<id>", () => {
  const anchors = songAnchors([
    { id: 4, title: "!!!", artist: "…" },
    { id: 5, title: "8", artist: "Musique" },
  ]);
  assert.equal(anchors.get(4), "musique-4");
  assert.equal(anchors.get(5), "musique-5");
});

test("un lien trouve sa musique, par son nom ou par l'ancien musique-<id>", () => {
  const anchors = songAnchors([{ id: 7, title: "Le Serment", artist: "Lydia" }]);
  assert.equal(songOfAnchor("#lydia-le-serment", anchors), 7);
  assert.equal(songOfAnchor("lydia-le-serment", anchors), 7);
  assert.equal(songOfAnchor("#musique-7", anchors), 7);
  assert.equal(songOfAnchor("#musique-8", anchors), undefined);
  assert.equal(songOfAnchor("#autre", anchors), undefined);
  assert.equal(songOfAnchor("", anchors), undefined);
});

test("un lien nomme sa musique par ?musique=, et les anciens par leur ancre", () => {
  const anchors = songAnchors([
    { id: 3, title: "Le Serment", artist: "Lydia" },
    { id: 8, title: "Givre", artist: "Sven" },
  ]);
  assert.equal(songOfLink("?musique=lydia-le-serment", "", anchors), 3);
  assert.equal(songOfLink("discord=erreur&musique=sven-givre", "", anchors), 8);
  assert.equal(songOfLink("", "#sven-givre", anchors), 8);
  assert.equal(songOfLink("", "#musique-3", anchors), 3);
  assert.equal(songOfLink("?musique=personne", "#sven-givre", anchors), 8);
  assert.equal(songOfLink("?musique=personne", "", anchors), undefined);
});
