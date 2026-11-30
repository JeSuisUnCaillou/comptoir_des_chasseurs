/**
 * The kinds of places a point of the shop's maps can mark (a cave, a barrow…),
 * each with its symbol in the style of the shipped maps: a white glyph with a
 * dark edge, its name beside it. The symbols are drawn here, not taken from the
 * game (the repository is public). Pure: usable from client components. A
 * point stores the key, so a name can change freely.
 */

export type Place = { key: string; name: string; svg: string };

/** A 24×24 symbol from its shapes, white with a dark edge. */
function symbol(shapes: string) {
  return `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="#f4f1e6" stroke="#1c1d1a" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${shapes}</svg>`;
}

/** A white line `w` wide, with the same dark edge as the shapes. */
function line(d: string, w = 2.2) {
  return `<path d="${d}" fill="none" stroke="#1c1d1a" stroke-width="${w + 2.4}"/><path d="${d}" fill="none" stroke="#f4f1e6" stroke-width="${w}"/>`;
}

export const PLACES: readonly Place[] = [
  {
    key: "grotte",
    name: "Grotte",
    // A peak with the dark mouth of a cave at its foot.
    svg: symbol(`<path d="M2 21 L9 7 L12 11 L15 5 L22 21 Z"/><path d="M8.5 21 V17.5 A3.5 3.5 0 0 1 15.5 17.5 V21 Z" fill="#1c1d1a"/>`),
  },
  {
    key: "tertre",
    name: "Tertre",
    // A burial mound, its stone door open.
    svg: symbol(`<path d="M1.5 21 Q12 3 22.5 21 Z"/><path d="M8.5 21 V14 H15.5 V21 Z" fill="#1c1d1a"/><path d="M7.5 13.5 H16.5" stroke-width="2"/><path d="M10.5 21 V16 H13.5 V21 Z"/>`),
  },
  {
    key: "fort",
    name: "Fort",
    // A crenellated keep with its gate.
    svg: symbol(`<path d="M5 21 V6 H8 V8.5 H10.5 V6 H13.5 V8.5 H16 V6 H19 V21 Z"/><path d="M10 21 V16 A2 2 0 0 1 14 16 V21 Z" fill="#1c1d1a"/>`),
  },
  {
    key: "tour-de-guet",
    name: "Tour de guet",
    // A slender tower flying a pennant.
    svg: symbol(`<path d="M8.5 21 L9.5 9 H14.5 L15.5 21 Z"/><path d="M8.5 9 H15.5 V6.5 H8.5 Z"/>${line("M12 6.5 V2", 1.2)}<path d="M12.6 2 L16.5 3.5 L12.6 5 Z"/><rect x="11" y="12" width="2" height="3" fill="#1c1d1a"/>`),
  },
  {
    key: "ville",
    name: "Ville",
    // A shield with a crown.
    svg: symbol(`<path d="M4.5 5 H19.5 V12 Q19.5 18.5 12 22 Q4.5 18.5 4.5 12 Z"/><path d="M8 13 L8.8 8.5 L10.5 11 L12 8 L13.5 11 L15.2 8.5 L16 13 Z" fill="#1c1d1a" stroke="none"/>`),
  },
  {
    key: "chateau",
    name: "Château",
    // Two towers and the wall between them.
    svg: symbol(`<path d="M2.5 21 V7 H4.5 V9 H6 V7 H8 V12 H16 V7 H18 V9 H19.5 V7 H21.5 V21 Z"/><path d="M10 21 V17 A2 2 0 0 1 14 17 V21 Z" fill="#1c1d1a"/>`),
  },
  {
    key: "camp",
    name: "Camp",
    // A tent with its flap open.
    svg: symbol(`<path d="M2 20 L12 5 L22 20 Z"/><path d="M12 20 L12 12 L9 20 Z" fill="#1c1d1a"/>`),
  },
  {
    key: "mine",
    name: "Mine",
    // Two crossed pickaxes.
    svg: symbol(`${line("M8.5 5 L20 20")}${line("M15.5 5 L4 20")}<path d="M3 7 Q9 1.5 15 5 L14 6.5 Q9 4 4.5 8 Z"/><path d="M21 7 Q15 1.5 9 5 L10 6.5 Q15 4 19.5 8 Z"/>`),
  },
  {
    key: "sanctuaire",
    name: "Sanctuaire",
    // An obelisk on its base.
    svg: symbol(`<path d="M10 18 L10.5 6 L12 3 L13.5 6 L14 18 Z"/><path d="M7 21 V18 H17 V21 Z"/>`),
  },
  {
    key: "ruine",
    name: "Ruine",
    // Two broken columns under a lintel.
    svg: symbol(`<path d="M4 6 H20 V8.5 H4 Z"/><path d="M6 8.5 H9 V21 H6 Z"/><path d="M15 8.5 H18 V16 L16.5 15 L15 17 Z"/>${line("M3 21 H21", 1.6)}`),
  },
  {
    key: "repere",
    name: "Repère",
    // A standing stone, tall and sharp.
    svg: symbol(`<path d="M9 21 L8 11 L12 2 L16 11 L15 21 Z"/><path d="M12 6 V17" stroke-width="1"/>`),
  },
  {
    key: "maison",
    name: "Maison",
    // A house with its door.
    svg: symbol(`<path d="M3 11 L12 3 L21 11"/><path d="M5 10 V21 H19 V10"/><path d="M10 21 V15 H14 V21 Z" fill="#1c1d1a"/>`),
  },
  {
    key: "ferme",
    name: "Ferme",
    // A barn and its sheaf.
    svg: symbol(`<path d="M3 21 V11 L8 6 L13 11 V21 Z"/><path d="M6 21 V15 H10 V21 Z" fill="#1c1d1a"/>${line("M17.5 21 V12 M17.5 12 L15 8 M17.5 12 L20 8 M17.5 12 V7", 1.6)}`),
  },
  {
    key: "ecurie",
    name: "Écurie",
    // A horseshoe.
    svg: symbol(`<path d="M5 20 V11 A7 7 0 0 1 19 11 V20 H15 V11 A3 3 0 0 0 9 11 V20 Z"/>`),
  },
  {
    key: "temple",
    name: "Temple",
    // A dome on columns.
    svg: symbol(`<path d="M4 10 A8 6 0 0 1 20 10 Z"/><path d="M5 10 H19 V12 H5 Z"/>${line("M7 12 V19 M12 12 V19 M17 12 V19")}<path d="M4 21 V19 H20 V21 Z"/>`),
  },
  {
    key: "port",
    name: "Port",
    // An anchor.
    svg: symbol(`${line("M12 6.5 V20 M8 10 H16 M4 14 Q5 20 12 20 Q19 20 20 14")}<circle cx="12" cy="4.5" r="2.2"/>`),
  },
  {
    key: "bateau",
    name: "Bateau",
    // A sailing ship: its hull, its mast and two sails.
    svg: symbol(`${line("M12 16 V2.5", 1.2)}<path d="M13 3.5 L19.5 13.5 H13 Z"/><path d="M11 6 L5 13.5 H11 Z"/><path d="M2 16 H22 L18.5 21 H5.5 Z"/>`),
  },
];

/** The place of `key`, or undefined for none or one no longer listed. */
export function placeOf(key: string | null | undefined): Place | undefined {
  return key ? PLACES.find((p) => p.key === key) : undefined;
}

/**
 * A place as a value of the fields that list creatures and places together
 * (the point's « Créature ou lieu », the map's filter), apart from creature ids.
 */
export function placeValue(place: Place): string {
  return `lieu:${place.key}`;
}

/** The place of such a value, or undefined for a creature's or none. */
export function placeOfValue(value: string): Place | undefined {
  return value.startsWith("lieu:") ? placeOf(value.slice("lieu:".length)) : undefined;
}
