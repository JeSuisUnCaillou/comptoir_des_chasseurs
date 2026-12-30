"use client";

import { Check, PawPrint, Pencil, Trash2, X } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { addCreatureAction, deleteCreature, editCreature, type MapState } from "@/app/[boutique]/carte/actions";
import { ChoiceMark, CreatureMark } from "@/components/choice-mark";
import { Disclosure } from "@/components/disclosure";
import { Status } from "@/components/map-forms";
import { CREATURE_EMOJI_MAX, CREATURE_GROUPS, CREATURE_NAME_MAX, type Creature } from "@/lib/creatures";

type ListedCreature = Creature & { points: number; places: number };

/**
 * The shop's list of creatures by group, which every member manages: add
 * one, change its emoji, name or group, or remove it (its points stay, with none).
 */
export function CreatureManager({ creatures }: { creatures: ListedCreature[] }) {
  return (
    <Disclosure
      className="panel map-tools"
      title={
        <>
          <PawPrint size={16} /> Créatures ({creatures.length})
        </>
      }
    >
      <p className="small muted" style={{ marginTop: 0 }}>
        La liste où l&apos;on choisit la créature d&apos;un point, pour toutes les cartes de la boutique.
      </p>
      {CREATURE_GROUPS.filter((g) => creatures.some((c) => c.group === g)).map((group) => (
        <section key={group} className="creature-group-list" aria-label={group}>
          <h3 className="creature-group-title">{group}</h3>
          <ul className="creature-list">
            {creatures
              .filter((c) => c.group === group)
              .map((c) => (
                <CreatureRow key={`${c.id}-${c.name}-${c.emoji}-${c.group}`} creature={c} />
              ))}
          </ul>
        </section>
      ))}
      <NewCreatureForm />
    </Disclosure>
  );
}

/** A creature of the list on one line; « Modifier » opens its fields in place. */
function CreatureRow({ creature }: { creature: ListedCreature }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(editCreature, null);
  const [removed, remove, removing] = useActionState(deleteCreature, null);
  const shown = removed ?? state;
  return (
    <li>
      {editing ? (
        <form className="creature-row" onSubmit={submitWith(action)}>
          <input type="hidden" name="id" value={creature.id} />
          <CreatureFields creature={creature} />
          <div className="creature-row-actions">
            <button className="btn btn-small" type="submit" disabled={pending}>
              <Check size={14} /> Enregistrer
            </button>
            <button className="btn btn-small" type="button" onClick={() => setEditing(false)}>
              <X size={14} /> Annuler
            </button>
          </div>
        </form>
      ) : (
        <div className="creature-line">
          <span className="creature-line-name">
            <ChoiceMark>
              <CreatureMark emoji={creature.emoji} />
            </ChoiceMark>{" "}
            {creature.name}
            {creature.points > 0 && <span className="small muted"> · {creature.points} point{creature.points > 1 ? "s" : ""}</span>}
            {creature.places > 0 && <span className="small muted"> · {creature.places} lieu{creature.places > 1 ? "x" : ""}</span>}
          </span>
          <button className="icon-btn" type="button" onClick={() => setEditing(true)} aria-label={`Modifier ${creature.name}`} title="Modifier">
            <Pencil size={16} />
          </button>
          <button
            className="icon-btn minus"
            type="button"
            disabled={removing}
            aria-label={`Supprimer ${creature.name}`}
            title="Supprimer"
            onClick={() => {
              const points =
                creature.points === 0
                  ? ""
                  : creature.points === 1
                    ? " Son point passe en « Autre »."
                    : ` Ses ${creature.points} points passent en « Autre ».`;
              const places =
                creature.places === 0
                  ? ""
                  : creature.places === 1
                    ? " Elle quitte le lieu qui la liste."
                    : ` Elle quitte les ${creature.places} lieux qui la listent.`;
              if (!window.confirm(`Retirer « ${creature.name} » de la liste ?${points}${places}`)) return;
              const formData = new FormData();
              formData.set("id", String(creature.id));
              startTransition(() => remove(formData));
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
      {shown && !shown.ok && <Status state={shown} />}
    </li>
  );
}

/** Adds a creature to the list; the form empties once it is in. */
function NewCreatureForm() {
  const [added, setAdded] = useState(0);
  const [state, action, pending] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await addCreatureAction(prev, formData);
    if (result?.ok) setAdded((n) => n + 1);
    return result;
  }, null);
  return (
    <form className="creature-new" onSubmit={submitWith(action)}>
      <strong>Nouvelle créature</strong>
      <div className="creature-row" key={added}>
        <CreatureFields />
        <div className="creature-row-actions">
          <button className="btn btn-small" type="submit" disabled={pending}>
            Ajouter la créature
          </button>
        </div>
      </div>
      <Status state={state} />
    </form>
  );
}

/** A creature's emoji, name and group, labelled after it (or as a new one). */
function CreatureFields({ creature }: { creature?: Creature }) {
  const of = creature ? ` de ${creature.name}` : " de la nouvelle créature";
  return (
    <>
      <input
        className="creature-emoji"
        name="emoji"
        defaultValue={creature?.emoji}
        aria-label={`Emoji${of}`}
        placeholder="🐾"
        required
        maxLength={CREATURE_EMOJI_MAX}
        autoComplete="off"
      />
      <input
        className="creature-name"
        name="name"
        defaultValue={creature?.name}
        aria-label={`Nom${of}`}
        placeholder="Nom"
        required
        maxLength={CREATURE_NAME_MAX}
        autoComplete="off"
      />
      <select className="creature-group" name="group" defaultValue={creature?.group ?? CREATURE_GROUPS[0]} aria-label={`Groupe${of}`}>
        {CREATURE_GROUPS.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
    </>
  );
}

/** Submits a form to an action without React's reset, so a refusal keeps what was typed. */
function submitWith(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}
