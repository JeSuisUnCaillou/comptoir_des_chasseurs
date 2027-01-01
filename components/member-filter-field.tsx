"use client";

import { useEffect, useRef, useState } from "react";
import { submitFilters } from "@/components/auto-submit";
import { Combobox, type Choice } from "@/components/combobox";

const EVERYONE: Choice<string> = { id: "", name: "Tous" };

/** The member a filtered list is narrowed to, found by typing their name ("Tous": no filter), sent as `employe`. */
export function MemberFilterField({
  members,
  employe,
  autoSubmit = false,
}: {
  members: { id: number; name: string }[];
  employe?: string;
  /** Picking a member sends the form at once. */
  autoSubmit?: boolean;
}) {
  const choices = [EVERYONE, ...members.map((m) => ({ id: String(m.id), name: m.name }))];
  const [value, setValue] = useState(choices.some((c) => c.id === employe) ? (employe ?? "") : "");
  const box = useRef<HTMLDivElement>(null);
  const picked = useRef(false);
  // Once the field holds the member picked, send the form with it.
  useEffect(() => {
    if (!autoSubmit || !picked.current) return;
    picked.current = false;
    const form = box.current?.closest("form");
    if (form) submitFilters(form);
  }, [value, autoSubmit]);
  return (
    <div className="member-filter" ref={box}>
      <Combobox
        id="f-employe"
        name="employe"
        choices={choices}
        listLabel="Membres"
        emptyText="Aucun membre ne correspond."
        strayText="Choisis un membre de la liste."
        value={value}
        onChange={(id) => {
          picked.current = true;
          setValue(id);
        }}
      />
    </div>
  );
}
