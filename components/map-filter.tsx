"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChoiceMark } from "@/components/choice-mark";

/**
 * Which points the map shows: a button that opens the list of the creatures and
 * places it holds, to tick as many as wanted (all of them when none is ticked).
 */
export function MapFilter({
  options,
  total,
  chosen,
  onChange,
}: {
  /** `mark`: the creature's emoji or the place's symbol, before its name. */
  options: { key: string; mark: ReactNode; label: string; count: number }[];
  total: number;
  chosen: string[];
  onChange: (chosen: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const shown = options.filter((o) => chosen.includes(o.key));
  const summary =
    shown.length === 0 ? (
      `Tous (${total})`
    ) : shown.length === 1 ? (
      <>
        <ChoiceMark>{shown[0].mark}</ChoiceMark> {shown[0].label} ({shown[0].count})
      </>
    ) : (
      `${shown.length} choisis (${shown.reduce((n, o) => n + o.count, 0)})`
    );
  return (
    <div className="field map-filter" ref={box}>
      <span className="map-filter-label" id="map-filter-label">
        Points montrés
      </span>
      <button
        className="map-filter-toggle"
        type="button"
        aria-expanded={open}
        aria-labelledby="map-filter-label map-filter-summary"
        onClick={() => setOpen(!open)}
      >
        <span id="map-filter-summary">{summary}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="map-filter-list" role="group" aria-label="Points montrés">
          {options.map((o) => (
            <label key={o.key} className="map-filter-option">
              <input
                type="checkbox"
                checked={chosen.includes(o.key)}
                onChange={(event) =>
                  onChange(event.target.checked ? [...chosen, o.key] : chosen.filter((key) => key !== o.key))
                }
              />
              <span>
                <ChoiceMark>{o.mark}</ChoiceMark> {o.label} ({o.count})
              </span>
            </label>
          ))}
          <button className="btn btn-small" type="button" disabled={chosen.length === 0} onClick={() => onChange([])}>
            Tout montrer
          </button>
        </div>
      )}
    </div>
  );
}
