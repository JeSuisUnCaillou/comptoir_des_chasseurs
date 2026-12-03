"use client";

import { Combobox, type Choice } from "@/components/combobox";

/**
 * Which points the map shows: a search field over the creatures and places it
 * holds, to tick as many as wanted (all of them when none is ticked).
 */
export function MapFilter({
  options,
  total,
  chosen,
  onChange,
}: {
  /** `name`: the text that finds it and that the field shows (with an emoji mark); `mark`: its emoji or symbol in the list. */
  options: (Choice<string> & { count: number })[];
  total: number;
  chosen: string[];
  onChange: (chosen: string[]) => void;
}) {
  const shown = options.filter((o) => chosen.includes(o.id));
  const summary =
    shown.length === 0
      ? `Tous (${total})`
      : shown.length === 1
        ? `${shown[0].name} (${shown[0].count})`
        : `${shown.length} choisis (${shown.reduce((n, o) => n + o.count, 0)})`;
  return (
    <div className="field map-filter">
      <label className="map-filter-label" htmlFor="map-filter">
        Points montrés
      </label>
      <Combobox
        multiple
        id="map-filter"
        choices={options.map((o) => ({ ...o, label: `${o.label ?? o.name} (${o.count})` }))}
        listLabel="Points montrés"
        emptyText="Aucun point ne correspond."
        clearText="Tout montrer"
        summary={summary}
        value={chosen}
        onChange={onChange}
      />
    </div>
  );
}
