/**
 * Marks drawn for the app, for creatures no emoji shows well (a Keizaal troll
 * is no ogre 👹). A creature takes one by its code in place of an emoji,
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

export const DRAWN_MARKS: readonly DrawnMark[] = [
  // The troll of the forests and caves, brown-grey; the frost troll, white.
  { key: "troll", name: "Troll", svg: troll("#8f8270", "#655b4d") },
  { key: "troll-des-glaces", name: "Troll des glaces", svg: troll("#dcd8cf", "#a9a49a") },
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
