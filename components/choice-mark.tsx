import type { ReactNode } from "react";
import { creatureText, drawnMarkOf } from "@/lib/creature-marks";
import type { Place } from "@/lib/places";

/**
 * What stands before a name in the lists of creatures and places: a
 * creature's emoji or a place's symbol, in a slot of the same width for all,
 * so that the names line up.
 */
export function ChoiceMark({ children }: { children: ReactNode }) {
  return <span className="choice-mark">{children}</span>;
}

/**
 * A creature's emoji, or the mark drawn for it when its emoji field names one
 * (":troll:"; its SVG is ours, from lib/creature-marks.ts).
 */
export function CreatureMark({ emoji }: { emoji: string }) {
  const drawn = drawnMarkOf(emoji);
  if (!drawn) return <>{emoji}</>;
  return <span className="drawn-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawn.svg }} />;
}

/** A creature as a choice of the lists of the map: its mark before its name, found by its name. */
export function creatureChoice(creature: { id: number; emoji: string; name: string }) {
  return {
    id: String(creature.id),
    name: creatureText(creature),
    mark: <CreatureMark emoji={creature.emoji} />,
    label: creature.name,
  };
}

/** A place's symbol, as drawn on the map (its SVG is ours, from lib/places.ts). */
export function PlaceSymbol({ place }: { place: Place }) {
  return <span className="place-symbol" aria-hidden="true" dangerouslySetInnerHTML={{ __html: place.svg }} />;
}
