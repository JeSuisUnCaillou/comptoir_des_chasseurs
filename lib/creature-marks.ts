/**
 * Marks drawn for the app, for creatures no emoji shows well (a Keizaal troll
 * is no ogre 👹, a spriggan no leaf 🌿; no emoji shows a dwemer machine nor a burnt skeever). A creature takes one by its code in place of an emoji,
 * written as Discord writes its own emojis (":troll:"). Drawn here, not taken
 * from the game (the repository is public). Pure: usable from client
 * components.
 */

export type DrawnMark = { key: string; name: string; svg: string };

const EDGE = "#2e2d2a";
const SKIN = "#4f5358";
const EYE = "#ffb330";
const FANG = "#f4efe0";

/**
 * A troll standing, seen from the front, in shaggy `fur` (its tufts `tufts`):
 * massive shoulders, long arms down to the ground, a dark face with three
 * eyes (the third on its forehead) and two fangs.
 */
function troll(fur: string, tufts: string) {
  return (
    `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M6.8 9 L5.2 8.6 L5 10.4 L3.4 11.2 L3.8 13 L2.6 14.4 L3.4 16 L2.4 17.8 L3.2 19.6 L1.8 21.2 L6.2 21.2 L5.8 18.2 L6.6 14.8 L8 17.6 L7.6 21 L10.8 21 L11.2 18.6 L12.8 18.6 L13.2 21 L16.4 21 L16 17.6 L17.4 14.8 L18.2 18.2 L17.8 21.2 L22.2 21.2 L20.8 19.6 L21.6 17.8 L20.6 16 L21.4 14.4 L20.2 13 L20.6 11.2 L19 10.4 L18.8 8.6 L17.2 9 L16.6 6 L15 6.4 L14.8 3.8 L13.2 4.6 L12 2.4 L10.8 4.6 L9.2 3.8 L9 6.4 L7.4 6 Z" fill="${fur}" stroke="${EDGE}" stroke-width="0.9"/>` +
    `<path d="M8.8 6.6 Q12 5 15.2 6.6 L15 10.6 Q12 13.2 9 10.6 Z" fill="${SKIN}" stroke="${EDGE}" stroke-width="0.7"/>` +
    `<path d="M8.9 7.7 Q10.5 6.9 11.6 7.8 M12.4 7.8 Q13.5 6.9 15.1 7.7" fill="none" stroke="${EDGE}" stroke-width="0.8"/>` +
    `<circle cx="10.5" cy="8.6" r="0.8" fill="${EYE}"/><circle cx="13.5" cy="8.6" r="0.8" fill="${EYE}"/><circle cx="12" cy="6.9" r="0.62" fill="${EYE}"/>` +
    `<path d="M10.2 10.6 Q12 11.6 13.8 10.6" fill="none" stroke="${EDGE}" stroke-width="0.6"/>` +
    `<path d="M10.6 10.9 L10.9 9.8 L11.3 11.1 Z M13.4 10.9 L13.1 9.8 L12.7 11.1 Z" fill="${FANG}" stroke="${EDGE}" stroke-width="0.3"/>` +
    `<path d="M8.4 12.6 L9.2 14.8 M15.6 12.6 L14.8 14.8 M12 13.4 L12 16 M5 13.2 L5.4 15.2 M19 13.2 L18.6 15.2" fill="none" stroke="${tufts}" stroke-width="0.7"/>` +
    `</svg>`
  );
}

const WOOD = "#5e4630";
const BARK = "#7c5f3f";
const BARK_LIGHT = "#a3825a";
const SAP_GLOW = "#d4ff3a";
const SPRIGGAN_EDGE = "#1f1a14";

/** Its left antler, rising from the temple, with its tines; the right one mirrors it. */
const SPRIGGAN_ANTLER =
  "M9.5 7.4 C7.6 6.4 6.2 4.6 5.6 0.6 M6.1 3.6 C7 2.8 7.4 1.8 7.6 0.4 M7.3 5.6 C5.6 5.6 3.6 4.6 2.2 2.6 M4.4 4.9 C3.6 5.4 2.4 5.6 1.2 5.4 M5.8 3.2 C4.8 2.6 4.2 1.8 3.6 0.8";

/** Its glowing leaves: x, y, the angle they point at, their length. */
const SPRIGGAN_LEAVES: readonly (readonly [number, number, number, number])[] = [
  // On the crest and the antlers…
  [12, 1.6, -90, 1.8], [13.4, 3.4, -60, 1.6], [5.4, 1.2, -100, 1.8], [18.6, 1.2, -80, 1.8], [2.4, 2.8, -140, 1.8], [21.6, 2.8, -40, 1.8],
  // …along the cheeks…
  [9, 9.4, 190, 2.4], [8.9, 11.4, 168, 2.6], [9.3, 13.4, 148, 2.4], [15, 9.4, -10, 2.4], [15.1, 11.4, 12, 2.6], [14.7, 13.4, 32, 2.4],
  // …on the collar…
  [3.6, 19.6, -30, 2.6], [6, 17.4, -60, 2.4], [19.4, 19.4, 210, 2.6], [17.8, 17, 240, 2.4], [5.6, 22, -15, 2.4], [18.6, 22.2, 195, 2.4],
  [8.4, 20.6, 10, 2], [15.6, 20.6, 170, 2], [10.6, 18.6, -20, 1.6], [13.4, 18.4, 200, 1.6],
  // …and flying around her, as her swarm.
  [2.4, 9, -40, 2], [21.6, 8.6, 220, 2], [3.4, 12.6, 20, 1.8], [20.6, 12.4, 160, 1.8],
];

/** The left half of her collar of spiky branches; the right one mirrors it. */
const SPRIGGAN_COLLAR =
  "M12 17.8 L10.4 17.4 L9.8 14.6 L8.8 17.4 L7 13.8 L6.8 17.6 L3.8 14.8 L4.8 18.6 L1 17.4 L3.4 20.4 L0.8 21.6 L3.8 22.4 L3.2 24 L12 24 Z";

/** Drawn on the left half, then again mirrored on the right. */
function bothSides(svg: string) {
  return svg + `<g transform="matrix(-1 0 0 1 24 0)">${svg}</g>`;
}

/** A glowing leaf from (x, y): a narrow shard pointing at `angle` degrees. */
function glowingLeaf(x: number, y: number, angle: number, l: number) {
  return `<path transform="translate(${x} ${y}) rotate(${angle})" d="M0 0 C${l * 0.3} ${-l * 0.22} ${l * 0.7} ${-l * 0.2} ${l} 0 C${l * 0.7} ${l * 0.16} ${l * 0.3} ${l * 0.18} 0 0 Z" fill="#8fee2c" stroke="#4f9a12" stroke-width="0.3"/>`;
}

/**
 * A spriggan's head, seen from the front, as the game shows it: a long face of
 * bark ending in a pointed chin, under a tapering crest, antlers rising from
 * its temples, glowing yellow-green eyes, a collar of spiky branches, and
 * glowing leaves on all of it and flying around, as its swarm.
 */
function spriggan() {
  return (
    `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">` +
    bothSides(
      `<path d="${SPRIGGAN_ANTLER}" fill="none" stroke="${SPRIGGAN_EDGE}" stroke-width="1.7"/>` +
        `<path d="${SPRIGGAN_ANTLER}" fill="none" stroke="${BARK}" stroke-width="0.75"/>`,
    ) +
    // Collar, neck, crest, face.
    bothSides(
      `<path d="${SPRIGGAN_COLLAR}" fill="${WOOD}" stroke="${SPRIGGAN_EDGE}" stroke-width="0.8"/>` +
        `<path d="M5 20.6 C7 20 9 19.6 11.6 19.6 M7.4 22.6 C8.8 22 10.2 21.8 11.8 21.8" fill="none" stroke="${BARK_LIGHT}" stroke-width="0.4"/>`,
    ) +
    `<path d="M10.8 16.2 L10.6 19.6 L13.4 19.6 L13.2 16.2 Z" fill="${WOOD}" stroke="${SPRIGGAN_EDGE}" stroke-width="0.6"/>` +
    `<path d="M10 7.4 C9.8 5.6 10.6 3.6 12 1.4 C13.4 3.6 14.2 5.6 14 7.4 Z" fill="${WOOD}" stroke="${SPRIGGAN_EDGE}" stroke-width="0.8"/>` +
    `<path d="M12 2.6 L12 6.2 M11 4.4 C11.2 5.4 11.4 6 11.2 6.8 M13 4.4 C12.8 5.4 12.6 6 12.8 6.8" fill="none" stroke="${BARK_LIGHT}" stroke-width="0.4"/>` +
    `<path d="M12 5.6 C14.5 5.6 15.5 7.6 15.4 10 C15.3 12.8 14 15.4 12 17.2 C10 15.4 8.7 12.8 8.6 10 C8.5 7.6 9.5 5.6 12 5.6 Z" fill="${BARK}" stroke="${SPRIGGAN_EDGE}" stroke-width="0.85"/>` +
    // Plates of bark on the brow and cheeks; the glowing eyes.
    bothSides(
      `<path d="M9.2 8.4 C10 7.2 11 6.8 11.8 7.2 M9 11.4 C9.4 13 10.2 14.4 11.2 15.6 M10 12.4 C10.3 13.4 10.6 14 11 14.6" fill="none" stroke="${BARK_LIGHT}" stroke-width="0.45"/>` +
        `<circle cx="10.5" cy="10.1" r="1.5" fill="${SAP_GLOW}" opacity="0.25"/>` +
        `<path d="M9.3 9.8 C9.9 9.2 10.9 9.2 11.5 10.1 C10.8 10.6 9.9 10.5 9.3 9.8 Z" fill="${SAP_GLOW}" stroke="${SPRIGGAN_EDGE}" stroke-width="0.35"/>`,
    ) +
    `<path d="M12 10.6 L12 12.6 C11.8 12.9 11.6 13 11.5 13" fill="none" stroke="${WOOD}" stroke-width="0.45"/>` +
    `<path d="M11.1 14.3 C11.7 14.6 12.3 14.6 12.9 14.3" fill="none" stroke="${SPRIGGAN_EDGE}" stroke-width="0.5"/>` +
    SPRIGGAN_LEAVES.map(([x, y, angle, length]) => glowingLeaf(x, y, angle, length)).join("") +
    `</svg>`
  );
}

const BRONZE = "#cf8a2c";
const BRONZE_LIGHT = "#f2bd5a";
const BRONZE_EDGE = "#3d2510";
const BRONZE_DARK = "#94591a";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A circle as a path, to cut a hole in a shape (fill-rule evenodd). */
function circlePath(cx: number, cy: number, r: number) {
  return `M${round2(cx - r)} ${cy} a${r} ${r} 0 1 0 ${round2(2 * r)} 0 a${r} ${r} 0 1 0 ${round2(-2 * r)} 0 Z`;
}

/** A gear's outline around (cx, cy): `teeth` tapered teeth between radii `inner` and `outer`. */
function gearOutline(cx: number, cy: number, teeth: number, inner: number, outer: number) {
  const step = (Math.PI * 2) / teeth;
  const corners: [number, number][] = [];
  for (let i = 0; i < teeth; i++) {
    const angle = i * step - Math.PI / 2;
    const base = step / 4;
    const tip = base * 0.75;
    corners.push([angle - base, inner], [angle - tip, outer], [angle + tip, outer], [angle + base, inner]);
  }
  return "M" + corners.map(([a, r]) => `${round2(cx + r * Math.cos(a))} ${round2(cy + r * Math.sin(a))}`).join(" L") + " Z";
}

/**
 * The dwemer machines: two bronze gears meshing, a large one holed in its
 * middle and a smaller, darker one at its lower right.
 */
function dwemerGears() {
  return (
    `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="${gearOutline(9.4, 9.6, 9, 6.4, 8.8)} ${circlePath(9.4, 9.6, 2.2)}" fill="${BRONZE}" fill-rule="evenodd" stroke="${BRONZE_EDGE}" stroke-width="0.9"/>` +
    `<path d="${circlePath(9.4, 9.6, 4.4)}" fill="none" stroke="${BRONZE_LIGHT}" stroke-width="0.7"/>` +
    `<path d="${gearOutline(18.2, 18.2, 7, 3.6, 5.4)} ${circlePath(18.2, 18.2, 1.3)}" fill="${BRONZE_DARK}" fill-rule="evenodd" stroke="${BRONZE_EDGE}" stroke-width="0.9"/>` +
    `</svg>`
  );
}

const CHAR = "#141110";
const CHAR_EDGE = "#000";
const EMBER = "#ff6a00";
const EMBER_LIGHT = "#ffb02e";

/** The skeever in profile, facing left as 🐀 does: its body from the snout, and its tail. */
const SKEEVER_BODY =
  "M0.8 15.2 C2.2 13.8 3.8 12.6 5.8 11.8 C8.4 9.6 12.8 8.8 16.4 9.8 C19.6 10.8 21 13.6 20.2 16.2 C19.6 18 17.8 18.6 15.6 18.6 L8 18.6 C5.8 18.6 4.2 17.6 3.2 16.8 C2.2 16.2 1.2 16 0.8 15.2 Z";
const SKEEVER_TAIL = "M19.6 16 C22.4 16.2 23.6 18.6 22.2 20.6 C21.2 22.2 18.8 22.6 16.8 21.8";
const EMBER_CRACKS =
  "M9.6 11.2 L10.6 13 L9.8 14.8 M13 10.2 L13.6 12 L15.4 13 L15 15 M17.8 11.6 L17.2 13.4 L18.8 14.6 M11.6 16 L12.8 17.4 M4 15.4 L5.8 15.8";

/** A flame standing on (x, y), `s` times its size: orange, its heart yellow. */
function flame(x: number, y: number, s: number) {
  const at = `transform="translate(${x} ${y}) scale(${s})"`;
  return (
    `<path ${at} d="M0 0 C-1.6 -0.4 -2 -2 -1 -3.4 C-0.8 -2.4 -0.2 -2.2 0 -2.6 C-0.2 -3.8 0.4 -5 1.4 -5.6 C1.2 -4.2 2.2 -3.4 2 -1.8 C1.8 -0.6 1.2 0 0 0 Z" fill="#ff7a1a" stroke="#a83200" stroke-width="0.35"/>` +
    `<path ${at} d="M0.2 -0.4 C-0.6 -0.8 -0.6 -1.8 0 -2.4 C0.2 -1.8 0.6 -1.6 0.8 -2 C1.2 -1.2 1 -0.6 0.2 -0.4 Z" fill="#ffe066"/>`
  );
}

/**
 * The burnt skeever: a rat charred black, seen in profile, cracked with
 * glowing embers, a red eye, an orange glow around it and two flames on its
 * back.
 */
function burntSkeever() {
  return (
    `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="${SKEEVER_BODY}" fill="none" stroke="${EMBER}" stroke-width="2.6" opacity="0.55"/>` +
    `<circle cx="7.2" cy="10.8" r="2" fill="none" stroke="${EMBER}" stroke-width="2.4" opacity="0.55"/>` +
    `<path d="${SKEEVER_TAIL}" fill="none" stroke="${CHAR_EDGE}" stroke-width="1.7"/>` +
    `<path d="${SKEEVER_TAIL}" fill="none" stroke="#2a2420" stroke-width="0.8"/>` +
    `<path d="M6.8 18.2 L6.2 20.4 L8 20.4 M14.8 18.2 L14.4 20.4 L16.2 20.4" fill="${CHAR}" stroke="${CHAR_EDGE}" stroke-width="0.7"/>` +
    `<path d="${SKEEVER_BODY}" fill="${CHAR}" stroke="${CHAR_EDGE}" stroke-width="0.9"/>` +
    `<circle cx="7.2" cy="10.8" r="1.9" fill="${CHAR}" stroke="${CHAR_EDGE}" stroke-width="0.8"/>` +
    `<circle cx="7.2" cy="10.9" r="0.95" fill="#3a1a0c"/>` +
    `<circle cx="0.9" cy="15.2" r="0.6" fill="${CHAR_EDGE}"/>` +
    `<circle cx="4.6" cy="13.6" r="0.75" fill="#ff4a1a"/>` +
    `<path d="${EMBER_CRACKS}" fill="none" stroke="${EMBER}" stroke-width="1.1" opacity="0.45"/>` +
    `<path d="${EMBER_CRACKS}" fill="none" stroke="${EMBER_LIGHT}" stroke-width="0.5"/>` +
    flame(12.4, 9.6, 0.8) +
    flame(16.4, 9.8, 0.8) +
    `</svg>`
  );
}

export const DRAWN_MARKS: readonly DrawnMark[] = [
  // The troll of the forests and caves, brown-grey; the frost troll, white.
  { key: "troll", name: "Troll", svg: troll("#8f8270", "#655b4d") },
  { key: "troll-des-glaces", name: "Troll des glaces", svg: troll("#dcd8cf", "#a9a49a") },
  { key: "spriggan", name: "Spriggan", svg: spriggan() },
  { key: "dwemer", name: "Machines dwemer", svg: dwemerGears() },
  { key: "ragnard-carbonise", name: "Ragnard carbonisé", svg: burntSkeever() },
];

/** How a creature's emoji field names a drawn mark. */
export function drawnMarkCode(mark: Pick<DrawnMark, "key">) {
  return `:${mark.key}:`;
}

/** The drawn mark an emoji field names (":troll:"), if it names one. */
export function drawnMarkOf(emoji: string): DrawnMark | undefined {
  const code = emoji.trim().toLowerCase();
  return DRAWN_MARKS.find((m) => drawnMarkCode(m) === code);
}

/** A creature as text, in a field: its emoji before its name, or its name alone when its mark is drawn. */
export function creatureText(creature: { emoji: string; name: string }) {
  return drawnMarkOf(creature.emoji) ? creature.name : `${creature.emoji} ${creature.name}`;
}
