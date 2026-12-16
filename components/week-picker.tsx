"use client";

import { useRouter } from "next/navigation";
import { Combobox } from "@/components/combobox";

/**
 * A week of the shop, found by typing: picking one opens `path` on it
 * (`?semaine=<number>`). Without `value`, the field is empty (dates were chosen instead).
 */
export function WeekPicker({
  path,
  weeks,
  value,
}: {
  path: string;
  weeks: { number: number; label: string }[];
  value: number | null;
}) {
  const router = useRouter();
  return (
    <div className="member-filter week-filter">
      <Combobox
        id="f-semaine"
        choices={weeks.map((w) => ({ id: w.number, name: w.label }))}
        listLabel="Semaines"
        emptyText="Aucune semaine ne correspond."
        placeholder="Choisir une semaine"
        value={value}
        onChange={(n) => router.push(`${path}?semaine=${n}`)}
      />
    </div>
  );
}
