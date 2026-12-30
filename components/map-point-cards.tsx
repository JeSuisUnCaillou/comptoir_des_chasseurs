"use client";

import { MapPin, Pencil, Trash2, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import { addPoint, deletePoint, editPoint, type MapState } from "@/app/[boutique]/carte/actions";
import { CreatureMark, creatureChoice, PlaceSymbol } from "@/components/choice-mark";
import { Combobox, focusCombobox, type Choice } from "@/components/combobox";
import { NO_CREATURE, POINT_NAME_MAX, POINT_QUANTITY_MAX, pointTitle, type Creature, type Dweller } from "@/lib/creatures";
import { normalizeName } from "@/lib/game-count";
import { PLACES, placeOf, placeOfValue, placeValue } from "@/lib/places";

/** The cards over the shop's map that add a point, or change, move or remove one (components/shop-map.tsx draws the map). */

export type MapPointView = {
  id: number;
  name: string;
  creatureId: number | null;
  quantity: number | null;
  place: string | null;
  x: number;
  y: number;
  author: string;
  /** The latest members who changed or moved it since its author, latest first. */
  contributors: string[];
  /** The creatures of a place, with how many of them. */
  dwellers: Dweller[];
};

/** A place on the image, as fractions of its width and height from its top left corner. */
export type Spot = { x: number; y: number };

/** The kinds of place, listed after the creatures under their own heading, found by their name with or without accents. */
const PLACE_CHOICES: Choice<string>[] = PLACES.map((p) => ({
  id: placeValue(p),
  name: p.name,
  mark: <PlaceSymbol place={p} />,
  group: "Lieux",
  aliases: [normalizeName(p.name)],
}));

/** The field's choice for a point that is neither a creature nor a place, always at the end of the list. */
const NO_CREATURE_CHOICE: Choice<string> = {
  id: "",
  name: `${NO_CREATURE.emoji} ${NO_CREATURE.name}`,
  mark: NO_CREATURE.emoji,
  label: NO_CREATURE.name,
};

/**
 * What a point is, typed into like the merchandise fields: one of the shop's
 * creatures by group, or a kind of place, or neither. Its value is the
 * creature's id, or the place's `placeValue`; the form gets them as
 * `creature` and `place`, one of them empty.
 */
function SubjectCombobox({
  id,
  creatures,
  value,
  onChange,
}: {
  id: string;
  creatures: Creature[];
  /** null: nothing picked yet, the field shows what to do. */
  value: string | null;
  onChange: (value: string) => void;
}) {
  const choices = useMemo(
    () => [
      ...creatures.map((c) => ({
        ...creatureChoice(c),
        group: c.group,
        aliases: [normalizeName(c.name)],
      })),
      ...PLACE_CHOICES,
    ],
    [creatures],
  );
  const place = placeOfValue(value ?? "")?.key ?? "";
  return (
    <>
      <Combobox
        id={id}
        name="subject"
        choices={choices}
        extras={[NO_CREATURE_CHOICE]}
        listLabel="Créatures et lieux"
        emptyText="Aucune créature ni aucun lieu ne correspond."
        strayText="Choisis une créature ou un lieu de la liste."
        placeholder="Sélectionner une créature"
        value={value}
        onChange={(key) => onChange(key)}
      />
      <input type="hidden" name="creature" value={place ? "" : (value ?? "")} />
      <input type="hidden" name="place" value={place} />
    </>
  );
}

/** The card over the map that picks a new point's creature and counts them, or names it. */
export function NewPointCard({
  mapId,
  spot,
  creatures,
  creature,
  onDone,
  onClose,
}: {
  mapId: number;
  spot: Spot;
  creatures: Creature[];
  creature: string;
  onDone: (message: string, creature: string) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await addPoint(prev, formData);
    if (result?.ok) {
      const chosen = String(formData.get("creature") ?? "");
      const title = pointTitle(
        { name: String(formData.get("name") ?? "").trim(), quantity: Number(formData.get("quantity")) || null },
        creatures.find((c) => String(c.id) === chosen),
        placeOf(String(formData.get("place") ?? "")),
      );
      onDone(`« ${title} » est sur la carte.`, chosen);
    }
    return result;
  }, null);
  return (
    <PointCard title="Nouveau point" onClose={onClose}>
      <form onSubmit={submitWith(action)}>
        <input type="hidden" name="map" value={mapId} />
        <input type="hidden" name="x" value={spot.x} />
        <input type="hidden" name="y" value={spot.y} />
        <PointFields id="new" creatures={creatures} creature={creature} focusSubject />
        <div className="map-card-actions">
          <button className="btn btn-small" type="submit" disabled={pending}>
            Ajouter le point
          </button>
        </div>
        <Refusal state={state} />
      </form>
    </PointCard>
  );
}

/** The card over the map that renames, reclasses or removes a point. */
export function EditPointCard({
  point,
  title,
  creatures,
  spot,
  onDone,
  onClose,
}: {
  point: MapPointView;
  title: string;
  creatures: Creature[];
  spot: Spot;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await editPoint(prev, formData);
    if (result?.ok) onDone(result.message);
    return result;
  }, null);
  const [, remove, removing] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await deletePoint(prev, formData);
    if (result?.ok) onDone(`« ${title} » est retiré de la carte.`);
    return result;
  }, null);
  return (
    <PointCard title={title} onClose={onClose}>
      <form onSubmit={submitWith(action)}>
        <input type="hidden" name="id" value={point.id} />
        <input type="hidden" name="x" value={spot.x} />
        <input type="hidden" name="y" value={spot.y} />
        <PointFields
          id={`point-${point.id}`}
          name={point.name}
          creatures={creatures}
          creature={creatures.some((c) => c.id === point.creatureId) ? String(point.creatureId) : ""}
          quantity={point.quantity}
          place={placeOf(point.place)?.key ?? ""}
          dwellers={point.dwellers}
        />
        <PointAuthors point={point} />
        <div className="map-card-actions">
          <button className="btn btn-small" type="submit" disabled={pending}>
            Enregistrer
          </button>
          <button
            className="btn btn-small minus"
            type="button"
            disabled={removing}
            onClick={() => {
              if (!window.confirm(`Retirer « ${title} » de la carte ?`)) return;
              const formData = new FormData();
              formData.set("id", String(point.id));
              startTransition(() => remove(formData));
            }}
          >
            <Trash2 size={14} /> Supprimer
          </button>
        </div>
        <Refusal state={state} />
      </form>
    </PointCard>
  );
}

/** The card over the locked map that says who made a point: its author, then its latest contributors. */
export function PointInfoCard({
  point,
  title,
  creatures,
  onEdit,
  onClose,
}: {
  point: MapPointView;
  title: string;
  creatures: Creature[];
  /** Unlocks the map and opens the card that changes the point. */
  onEdit: () => void;
  onClose: () => void;
}) {
  return (
    <PointCard title={title} onClose={onClose}>
      <DwellerList dwellers={point.dwellers} creatures={creatures} />
      <PointAuthors point={point} />
      <div className="map-card-actions">
        <button className="btn btn-small" type="button" onClick={onEdit}>
          <Pencil size={14} /> Modifier
        </button>
      </div>
    </PointCard>
  );
}

/** A place's creatures, one a line: its mark, how many of them, its name. */
function DwellerList({ dwellers, creatures }: { dwellers: Dweller[]; creatures: Creature[] }) {
  const listed = dwellers.flatMap((d) => {
    const creature = creatures.find((c) => c.id === d.creatureId);
    return creature ? [{ ...d, creature }] : [];
  });
  if (listed.length === 0) return null;
  return (
    <ul className="map-dwellers" aria-label="Créatures du lieu">
      {listed.map(({ creature, quantity }) => (
        <li key={creature.id}>
          <span className="choice-mark">
            <CreatureMark emoji={creature.emoji} />
          </span>
          {quantity ? <strong className="map-dweller-count">{quantity}</strong> : null}
          <span>{creature.name}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The creatures of a place, in its card: a line each, with how many of them
 * and a cross to remove it, then a field that adds one, found by typing. The
 * form sends them as `dweller` and `dweller-quantity`, line by line, and
 * `dwellers` even when the list is empty.
 */
function DwellerFields({ id, creatures, initial }: { id: string; creatures: Creature[]; initial: Dweller[] }) {
  const [dwellers, setDwellers] = useState(() => initial.filter((d) => creatures.some((c) => c.id === d.creatureId)));
  // Bumped by each pick, to empty the field that adds a creature.
  const [added, setAdded] = useState(0);
  const [focusOn, setFocusOn] = useState<number | null>(null);
  useEffect(() => {
    if (focusOn === null) return;
    const frame = requestAnimationFrame(() => document.getElementById(`${id}-dweller-${focusOn}`)?.focus());
    // A member who already went on typing or clicking before that frame keeps their field.
    const keep = () => cancelAnimationFrame(frame);
    const gestures = ["input", "keydown", "pointerdown"] as const;
    for (const gesture of gestures) document.addEventListener(gesture, keep, { capture: true, once: true });
    return () => {
      cancelAnimationFrame(frame);
      for (const gesture of gestures) document.removeEventListener(gesture, keep, { capture: true });
    };
  }, [id, focusOn, added]);
  const choices = creatures
    .filter((c) => !dwellers.some((d) => d.creatureId === c.id))
    .map((c) => ({ ...creatureChoice(c), group: c.group, aliases: [normalizeName(c.name)] }));
  return (
    <div className="field">
      <input type="hidden" name="dwellers" value="1" />
      {dwellers.length > 0 && <span className="map-dwellers-title">Créatures</span>}
      {dwellers.length > 0 && (
        <ul className="map-dweller-fields">
          {dwellers.flatMap((d) => {
            // A creature another member removed from the list meanwhile leaves the card.
            const creature = creatures.find((c) => c.id === d.creatureId);
            if (!creature) return [];
            return (
              <li key={d.creatureId}>
                <input type="hidden" name="dweller" value={d.creatureId} />
                <label htmlFor={`${id}-dweller-${d.creatureId}`}>
                  <span className="choice-mark" aria-hidden="true">
                    <CreatureMark emoji={creature.emoji} />
                  </span>
                  {creature.name}
                </label>
                <input
                  id={`${id}-dweller-${d.creatureId}`}
                  name="dweller-quantity"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={POINT_QUANTITY_MAX}
                  step={1}
                  defaultValue={d.quantity ?? undefined}
                />
                <button
                  className="icon-btn minus"
                  type="button"
                  aria-label={`Retirer ${creature.name}`}
                  title="Retirer"
                  onClick={() => setDwellers((list) => list.filter((other) => other.creatureId !== d.creatureId))}
                >
                  <X size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <label htmlFor={`${id}-dweller`} className="sr-only">
        Ajouter une créature
      </label>
      <Combobox
        key={added}
        id={`${id}-dweller`}
        choices={choices}
        listLabel="Créatures"
        emptyText="Aucune créature ne correspond."
        placeholder="Ajouter une créature"
        value={null}
        onChange={(key) => {
          const creatureId = Number(key);
          setDwellers((list) => [...list, { creatureId, quantity: null }]);
          setAdded((n) => n + 1);
          setFocusOn(creatureId);
        }}
      />
    </div>
  );
}

/** Who put the point there, and who changed it since, latest first. */
function PointAuthors({ point }: { point: MapPointView }) {
  return (
    <p className="small muted map-card-hint">
      Posé par {point.author}.
      {point.contributors.length > 0 && (
        <>
          <br />
          Modifié par {point.contributors.join(" et ")}.
        </>
      )}
    </p>
  );
}

/** The frame of the card over the map, with its title and a close button. */
function PointCard({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="map-card" role="dialog" aria-label={title}>
      <div className="map-card-head">
        <strong className="map-card-title">
          <MapPin size={15} style={{ verticalAlign: "-2px" }} /> {title}
        </strong>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="Fermer" title="Fermer">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  );
}

/**
 * What a point is, a creature (and how many of them) or a place, and its
 * name: the name is needed only for a point that is neither, and is then the
 * field to type in.
 *
 * The focus: on the creature or place first when `focusSubject` (a new point,
 * whose creature is what one picks first), else on the field to type in, the
 * count or the name; once a creature or place is picked, on that field.
 */
function PointFields({
  id,
  name,
  creatures,
  creature,
  quantity,
  place = "",
  dwellers = [],
  focusSubject = false,
}: {
  id: string;
  name?: string;
  creatures: Creature[];
  creature: string;
  quantity?: number | null;
  place?: string;
  dwellers?: Dweller[];
  focusSubject?: boolean;
}) {
  const known = placeOf(place);
  // A new point with no creature to take has nothing picked: the field says what to pick,
  // where a point saved without one shows « Autre ».
  const [subject, setSubject] = useState<string | null>(
    known ? placeValue(known) : creature || (focusSubject ? null : ""),
  );
  const counted = !!subject && !placeOfValue(subject);
  // Counts the picks of a creature or place, the same one again too: the field to type in
  // takes the focus once drawn.
  const [picks, setPicks] = useState(0);
  useEffect(() => {
    if (focusSubject) focusCombobox(`${id}-creature`);
    else document.getElementById(`${id}-${counted ? "quantity" : "name"}`)?.focus();
    // On opening only; a pick moves the focus below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!picks) return;
    // After the event that picked, so that Tab's own move or the list's blur does not undo it;
    // a field the member has already gone to keeps the focus.
    const frame = requestAnimationFrame(() => {
      const left = document.activeElement;
      if (left && left !== document.body && left.id !== `${id}-creature`) return;
      document.getElementById(`${id}-${counted ? "quantity" : "name"}`)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [id, counted, picks]);
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-creature`}>Créature ou lieu</label>
        <SubjectCombobox
          id={`${id}-creature`}
          creatures={creatures}
          value={subject}
          onChange={(value) => {
            setSubject(value);
            setPicks((n) => n + 1);
          }}
        />
      </div>
      {counted && (
        <div className="field">
          <label htmlFor={`${id}-quantity`}>Nombre</label>
          <input
            id={`${id}-quantity`}
            name="quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={POINT_QUANTITY_MAX}
            step={1}
            defaultValue={quantity ?? undefined}
          />
        </div>
      )}
      <div className="field">
        <label htmlFor={`${id}-name`}>{subject ? "Nom (facultatif)" : "Nom du point"}</label>
        <input
          id={`${id}-name`}
          name="name"
          defaultValue={name}
          required={!subject}
          maxLength={POINT_NAME_MAX}
          autoComplete="off"
        />
      </div>
      {/* Only a place lists creatures (the service drops them from anything else). */}
      {subject && placeOfValue(subject) && <DwellerFields id={id} creatures={creatures} initial={dwellers} />}
    </>
  );
}

function Refusal({ state }: { state: MapState }) {
  if (!state || state.ok) return null;
  return (
    <p className="small minus" role="alert" style={{ margin: "6px 0 0" }}>
      {state.message}
    </p>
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
