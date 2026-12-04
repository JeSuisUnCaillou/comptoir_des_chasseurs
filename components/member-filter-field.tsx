"use client";

import { useState } from "react";
import { Combobox, type Choice } from "@/components/combobox";

const EVERYONE: Choice<string> = { id: "", name: "Tous" };

/** The member a filtered list is narrowed to, found by typing their name ("Tous": no filter), sent as `employe`. */
export function MemberFilterField({ members, employe }: { members: { id: number; name: string }[]; employe?: string }) {
  const choices = [EVERYONE, ...members.map((m) => ({ id: String(m.id), name: m.name }))];
  const [value, setValue] = useState(choices.some((c) => c.id === employe) ? (employe ?? "") : "");
  return (
    <div className="member-filter">
      <Combobox
        id="f-employe"
        name="employe"
        choices={choices}
        listLabel="Membres"
        emptyText="Aucun membre ne correspond."
        strayText="Choisis un membre de la liste."
        value={value}
        onChange={(id) => setValue(id)}
      />
    </div>
  );
}
