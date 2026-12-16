"use client";

import { useRouter } from "next/navigation";
import { Combobox } from "@/components/combobox";

/**
 * A week of the shop, found by typing: picking one opens `path` on it
 * (`?semaine=<number>`), with the other filters of `params` (dates left out).
 * In a filter form, it sends `semaine` with the other fields. Without
 * `value`, the field is empty (dates were chosen instead).
 */
export function WeekPicker({
  path,
  weeks,
  value,
  params = {},
}: {
  path: string;
  weeks: { number: number; label: string }[];
  value: number | null;
  params?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  return (
    <div className="member-filter week-filter">
      <Combobox
        id="f-semaine"
        name="semaine"
        choices={weeks.map((w) => ({ id: w.number, name: w.label }))}
        listLabel="Semaines"
        emptyText="Aucune semaine ne correspond."
        placeholder="Choisir une semaine"
        value={value}
        onChange={(n) => {
          const kept = Object.entries(params).filter(
            (entry): entry is [string, string] => Boolean(entry[1]) && !["du", "au", "page", "semaine"].includes(entry[0]),
          );
          router.push(`${path}?${new URLSearchParams([...kept, ["semaine", String(n)]])}`);
        }}
      />
    </div>
  );
}
