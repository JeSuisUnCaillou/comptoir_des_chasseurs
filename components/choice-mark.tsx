import type { ReactNode } from "react";
import type { Place } from "@/lib/places";

/**
 * What stands before a name in the lists of creatures and places: a
 * creature's emoji or a place's symbol, in a slot of the same width for all,
 * so that the names line up.
 */
export function ChoiceMark({ children }: { children: ReactNode }) {
  return <span className="choice-mark">{children}</span>;
}

/** A place's symbol, as drawn on the map (its SVG is ours, from lib/places.ts). */
export function PlaceSymbol({ place }: { place: Place }) {
  return <span className="place-symbol" aria-hidden="true" dangerouslySetInnerHTML={{ __html: place.svg }} />;
}
