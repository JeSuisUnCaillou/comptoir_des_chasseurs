"use client";

import { Plus, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { ALIAS_MAX } from "@/lib/forms";
import { normalizeName } from "@/lib/game-count";

/**
 * A merchandise's game names (its alternative names), one hidden `alias`
 * field each: removed by their cross, added by typing. They are normalized as
 * counts from screenshots retain them, so they show as they will be saved.
 */
export function AliasField({ id, initial }: { id: string; initial: string[] }) {
  const [names, setNames] = useState(initial);
  const [typed, setTyped] = useState("");

  function add() {
    const name = normalizeName(typed);
    if (name && !names.includes(name)) setNames([...names, name]);
    setTyped("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter adds the name instead of saving the merchandise.
    if (event.key === "Enter") {
      event.preventDefault();
      add();
    }
  }

  return (
    <div className="field alias-field" role="group" aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={id}>
        Noms alternatifs
      </label>
      <p className="small muted alias-hint">Pour la recherche et la lecture des captures.</p>
      {names.length > 0 && (
        <ul className="alias-list">
          {names.map((name) => (
            <li key={name}>
              <input type="hidden" name="alias" value={name} />
              {name}
              <button
                type="button"
                className="icon-btn"
                aria-label={`Retirer ${name}`}
                title={`Retirer ${name}`}
                onClick={() => setNames(names.filter((n) => n !== name))}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="alias-add">
        {/* Named too, so a name typed and saved without « Ajouter » is kept. */}
        <input
          id={id}
          name="alias"
          maxLength={ALIAS_MAX}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button type="button" className="btn btn-small" onClick={add} disabled={!normalizeName(typed)}>
          <Plus size={14} /> Ajouter
        </button>
      </div>
    </div>
  );
}
