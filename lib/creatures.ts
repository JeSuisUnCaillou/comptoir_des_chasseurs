/**
 * The creatures a point of the shop's maps can be classed under (mostly
 * hunting spots), with the mark it shows on the map. Each shop keeps its own
 * list in the database (map_creatures), which its members manage; this file
 * holds what is pure about them, usable from client components.
 */

export type CreatureGroup = "Animaux" | "Monstres" | "Morts-vivants";

export const CREATURE_GROUPS: readonly CreatureGroup[] = ["Animaux", "Monstres", "Morts-vivants"];

/** `emoji`: an emoji, or the code of a mark drawn for the app (":troll:", lib/creature-marks.ts). */
export type Creature = { id: number; name: string; emoji: string; group: CreatureGroup };

/**
 * The list a shop starts with (a new shop, and those open when the list came;
 * migration 0045 added the ice wraith and the atronachs to those, 0048 the
 * dwemer machines, 0049 the burnt skeever; 0051 gave the snow beasts their
 * white fur, the wolf a darker grey and the vale sabre cat its leopard).
 */
export const DEFAULT_CREATURES: readonly Omit<Creature, "id">[] = [
  { name: "Cervidés", emoji: "🦌", group: "Animaux" },
  { name: "Chèvre", emoji: "🐐", group: "Animaux" },
  { name: "Lièvre", emoji: "🐇", group: "Animaux" },
  { name: "Renard", emoji: "🦊", group: "Animaux" },
  { name: "Renard des neiges", emoji: ":renard-des-neiges:", group: "Animaux" },
  { name: "Loup", emoji: ":loup:", group: "Animaux" },
  { name: "Loup des glaces", emoji: ":loup-des-glaces:", group: "Animaux" },
  { name: "Ours", emoji: "🐻", group: "Animaux" },
  { name: "Ours des cavernes", emoji: "🐻", group: "Animaux" },
  { name: "Ours des neiges", emoji: "🐻‍❄️", group: "Animaux" },
  { name: "Smilodon", emoji: "🐅", group: "Animaux" },
  { name: "Smilodon des neiges", emoji: ":smilodon-des-neiges:", group: "Animaux" },
  { name: "Smilodon des vallées", emoji: "🐆", group: "Animaux" },
  { name: "Horqueur", emoji: "🦭", group: "Animaux" },
  { name: "Mammouth", emoji: "🦣", group: "Animaux" },
  { name: "Ragnard", emoji: "🐀", group: "Animaux" },
  { name: "Ragnard carbonisé", emoji: ":ragnard-carbonise:", group: "Animaux" },
  { name: "Vasard", emoji: "🦀", group: "Animaux" },
  { name: "Poisson carnassier", emoji: "🐟", group: "Animaux" },
  { name: "Araignée géante", emoji: "🕷️", group: "Monstres" },
  { name: "Chaurus", emoji: "🪲", group: "Monstres" },
  { name: "Troll", emoji: ":troll:", group: "Monstres" },
  { name: "Troll des glaces", emoji: ":troll-des-glaces:", group: "Monstres" },
  { name: "Spriggan", emoji: ":spriggan:", group: "Monstres" },
  { name: "Riekling", emoji: "👺", group: "Monstres" },
  { name: "Falmer", emoji: "👁️", group: "Monstres" },
  { name: "Spectre de glace", emoji: "👻", group: "Monstres" },
  { name: "Atronach de flammes", emoji: "🔥", group: "Monstres" },
  { name: "Atronach de givre", emoji: "❄️", group: "Monstres" },
  { name: "Atronach de foudre", emoji: "⚡", group: "Monstres" },
  { name: "Machines dwemer", emoji: ":dwemer:", group: "Monstres" },
  { name: "Draugr", emoji: "🧟", group: "Morts-vivants" },
  { name: "Squelette", emoji: "💀", group: "Morts-vivants" },
];

/** The mark of a point classed under no creature (or one since removed). */
export const NO_CREATURE = { name: "Autre", emoji: "📍" } as const;

/** The longest name a creature keeps. */
export const CREATURE_NAME_MAX = 40;

/**
 * The longest emoji a creature keeps, in characters: some emoji take several,
 * and the code of a drawn mark more (":troll-des-glaces:", 18).
 */
export const CREATURE_EMOJI_MAX = 24;

/** The longest name a point keeps. */
export const POINT_NAME_MAX = 80;

/** The most creatures a point counts. */
export const POINT_QUANTITY_MAX = 999;

/** A creature found in a place of the map (a cave…), with how many of them when counted. */
export type Dweller = { creatureId: number; quantity: number | null };

/**
 * What a point is called: its name, or its creature with how many of them
 * ("3 × Smilodon"), or both ("Grotte · 3 × Smilodon"); with neither, the
 * kind of place it marks ("Tertre").
 */
/** A creature with how many of them, when counted: "3 × Smilodon", or "Smilodon". */
export function countedName(creature: Pick<Creature, "name">, quantity: number | null) {
  return quantity ? `${quantity} × ${creature.name}` : creature.name;
}

export function pointTitle(
  point: { name: string; quantity: number | null },
  creature: Pick<Creature, "name"> | undefined,
  place?: { name: string },
): string {
  const what = creature ? countedName(creature, point.quantity) : "";
  if (point.name && what) return `${point.name} · ${what}`;
  return point.name || what || place?.name || NO_CREATURE.name;
}
