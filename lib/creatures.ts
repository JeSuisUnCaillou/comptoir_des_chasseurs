/**
 * The creatures a point of the shop's map can be classed under (mostly
 * hunting spots), with the mark it shows on the map. Pure: usable from client
 * components. A point stores the key, so a label can change freely; a key
 * that leaves this list shows its point as having no creature.
 */

export type CreatureGroup = "Animaux" | "Monstres" | "Morts-vivants";

export type Creature = { key: string; label: string; emoji: string; group: CreatureGroup };

export const CREATURES: readonly Creature[] = [
  { key: "cervides", label: "Cervidés", emoji: "🦌", group: "Animaux" },
  { key: "chevre", label: "Chèvre", emoji: "🐐", group: "Animaux" },
  { key: "lievre", label: "Lièvre", emoji: "🐇", group: "Animaux" },
  { key: "renard", label: "Renard", emoji: "🦊", group: "Animaux" },
  { key: "loup", label: "Loup", emoji: "🐺", group: "Animaux" },
  { key: "loup-des-glaces", label: "Loup des glaces", emoji: "🐺", group: "Animaux" },
  { key: "ours", label: "Ours", emoji: "🐻", group: "Animaux" },
  { key: "ours-des-cavernes", label: "Ours des cavernes", emoji: "🐻", group: "Animaux" },
  { key: "ours-des-neiges", label: "Ours des neiges", emoji: "🐻‍❄️", group: "Animaux" },
  { key: "smilodon", label: "Smilodon", emoji: "🐅", group: "Animaux" },
  { key: "smilodon-des-neiges", label: "Smilodon des neiges", emoji: "🐅", group: "Animaux" },
  { key: "smilodon-des-vallees", label: "Smilodon des vallées", emoji: "🐅", group: "Animaux" },
  { key: "horqueur", label: "Horqueur", emoji: "🦭", group: "Animaux" },
  { key: "mammouth", label: "Mammouth", emoji: "🦣", group: "Animaux" },
  { key: "ragnard", label: "Ragnard", emoji: "🐀", group: "Animaux" },
  { key: "vasard", label: "Vasard", emoji: "🦀", group: "Animaux" },
  { key: "poisson", label: "Poisson carnassier", emoji: "🐟", group: "Animaux" },
  { key: "araignee", label: "Araignée géante", emoji: "🕷️", group: "Monstres" },
  { key: "chaurus", label: "Chaurus", emoji: "🪲", group: "Monstres" },
  { key: "troll", label: "Troll", emoji: "👹", group: "Monstres" },
  { key: "troll-des-glaces", label: "Troll des glaces", emoji: "👹", group: "Monstres" },
  { key: "spriggan", label: "Spriggan", emoji: "🌿", group: "Monstres" },
  { key: "riekling", label: "Riekling", emoji: "👺", group: "Monstres" },
  { key: "geant", label: "Géant", emoji: "🗿", group: "Monstres" },
  { key: "dragon", label: "Dragon", emoji: "🐉", group: "Monstres" },
  { key: "falmer", label: "Falmer", emoji: "👁️", group: "Monstres" },
  { key: "draugr", label: "Draugr", emoji: "🧟", group: "Morts-vivants" },
  { key: "squelette", label: "Squelette", emoji: "💀", group: "Morts-vivants" },
  { key: "vampire", label: "Vampire", emoji: "🧛", group: "Morts-vivants" },
];

export const CREATURE_GROUPS: readonly CreatureGroup[] = ["Animaux", "Monstres", "Morts-vivants"];

/** The mark of a point classed under no creature (or one no longer listed). */
export const NO_CREATURE = { label: "Sans créature", emoji: "📍" } as const;

/** The creature of `key`, or undefined for none or one no longer listed. */
export function creatureOf(key: string | null | undefined): Creature | undefined {
  return key ? CREATURES.find((c) => c.key === key) : undefined;
}

/** The longest name and note a point keeps. */
export const POINT_NAME_MAX = 80;
export const POINT_NOTES_MAX = 500;
