/**
 * The colours a gérant may give a member's title, its badge drawn in it
 * (`.title-<key>` in app/globals.css). A fixed set, each readable on the dark page.
 */
export const TITLE_COLORS = {
  or: "Or",
  argent: "Argent",
  bronze: "Bronze",
  vert: "Vert",
  bleu: "Bleu",
  violet: "Violet",
  rouge: "Rouge",
} as const;

export type TitleColor = keyof typeof TITLE_COLORS;

/** A colour sent by a form: one of TITLE_COLORS, null for none, undefined for anything else. */
export function readTitleColor(raw: unknown): TitleColor | null | undefined {
  if (raw === "" || raw == null) return null;
  return typeof raw === "string" && Object.hasOwn(TITLE_COLORS, raw) ? (raw as TitleColor) : undefined;
}

/** The class of a title's badge: coloured, or plain without a colour. */
export function titleBadgeClass(color: string | null) {
  return color && Object.hasOwn(TITLE_COLORS, color) ? `badge badge-title title-${color}` : "badge badge-title";
}
