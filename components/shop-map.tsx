"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { ChevronDown, Lock, MapPin, Pencil, Trash2, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { addPoint, deletePoint, editPoint, type MapState } from "@/app/[boutique]/carte/actions";
import { Combobox, type Choice } from "@/components/combobox";
import { NO_CREATURE, POINT_NAME_MAX, POINT_QUANTITY_MAX, pointTitle, type Creature } from "@/lib/creatures";
import { normalizeName } from "@/lib/game-count";
import { PLACES, placeOf, type Place } from "@/lib/places";

export type MapImage = { src: string; width: number; height: number };
export type MapPointView = {
  id: number;
  name: string;
  creatureId: number | null;
  quantity: number | null;
  place: string | null;
  x: number;
  y: number;
  author: string;
};

/** A place on the image, as fractions of its width and height from its top left corner. */
type Spot = { x: number; y: number };

/** What the card over the map is doing: placing a new point, or editing one. */
type Editor = { kind: "new"; spot: Spot } | { kind: "edit"; id: number; spot: Spot };

/** The filter's key for the points that are neither a creature nor a place. */
const NONE = "aucune";
/** How long an unlocked map waits, with nothing done on the page, before locking itself again. */
export const AUTO_LOCK_MINUTES = 5;

/** The kinds of place, listed after the creatures under their own heading, found by their name with or without accents. */
const PLACE_CHOICES: Choice<string>[] = PLACES.map((p) => ({
  id: `lieu:${p.key}`,
  name: p.name,
  group: "Lieux",
  aliases: [normalizeName(p.name)],
}));

/** The field's choice for a point that is neither a creature nor a place, always at the end of the list. */
const NO_CREATURE_CHOICE: Choice<string> = { id: "", name: `${NO_CREATURE.emoji} ${NO_CREATURE.name}` };

/**
 * What a point is, typed into like the merchandise fields: one of the shop's
 * creatures by group, or a kind of place, or neither. Its value is the
 * creature's id, or `lieu:` and the place's key; the form gets them as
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
  value: string;
  onChange: (value: string) => void;
}) {
  const choices = useMemo(
    () => [
      ...creatures.map((c) => ({
        id: String(c.id),
        name: `${c.emoji} ${c.name}`,
        group: c.group,
        aliases: [normalizeName(c.name)],
      })),
      ...PLACE_CHOICES,
    ],
    [creatures],
  );
  const place = value.startsWith("lieu:") ? value.slice("lieu:".length) : "";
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
        value={value}
        onChange={(key) => onChange(key)}
      />
      <input type="hidden" name="creature" value={place ? "" : value} />
      <input type="hidden" name="place" value={place} />
    </>
  );
}

/**
 * A map of the shop: its image, which one zooms and drags, with the points the
 * members put on it and a filter by creature or place. It opens locked: it only zooms
 * and drags, so nothing changes by mistake; « Modifier la carte » unlocks it.
 * Then everything happens on the map: a
 * click places a new point and opens a card to pick its creature and count
 * them, or name it;
 * a click on a point opens the same card to change, move or remove it.
 */
export function ShopMap({
  mapId,
  image,
  points,
  creatures,
}: {
  mapId: number;
  image: MapImage;
  points: MapPointView[];
  creatures: Creature[];
}) {
  // The kinds of point the filter shows (creatures, places), or none for all of them.
  const [chosenFilter, setFilter] = useState<string[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  // Locked, the map only zooms and drags; unlocked, its points are added, moved and changed.
  const [unlocked, setUnlocked] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  // Where a click on the locked map was, to say beside it that the map is locked.
  const [lockedAt, setLockedAt] = useState<{ x: number; y: number; n: number } | null>(null);
  // The creature of the last point added: the next one likely shares it.
  const [lastCreature, setLastCreature] = useState("");
  // Bumped to draw the pins again from the points, as after a refused move.
  const [redraw, setRedraw] = useState(0);

  const byId = useMemo(() => new Map(creatures.map((c) => [c.id, c])), [creatures]);
  const creatureOf = (point: MapPointView) => (point.creatureId === null ? undefined : byId.get(point.creatureId));
  const titleOf = (point: MapPointView) => pointTitle(point, creatureOf(point), placeOf(point.place));
  // The filter's key for a point: its creature's id, `lieu:` and its place, or NONE.
  const keyOf = (point: MapPointView) => {
    const place = placeOf(point.place);
    return place ? `lieu:${place.key}` : String(creatureOf(point)?.id ?? NONE);
  };
  // The creatures and places the map holds, with how many points each.
  const counts = new Map<string, number>();
  for (const p of points) counts.set(keyOf(p), (counts.get(keyOf(p)) ?? 0) + 1);
  const filterOptions = [
    ...creatures.map((c) => ({ key: String(c.id), label: `${c.emoji} ${c.name}` })),
    ...PLACES.map((p) => ({ key: `lieu:${p.key}`, label: p.name })),
    { key: NONE, label: `${NO_CREATURE.emoji} ${NO_CREATURE.name}` },
  ]
    .filter((o) => counts.has(o.key))
    .map((o) => ({ ...o, count: counts.get(o.key)! }));
  // A kind with no point left (its last one removed or reclassed) leaves the filter.
  const filter = chosenFilter.filter((key) => counts.has(key));
  if (filter.length !== chosenFilter.length) setFilter(filter);
  const filterKey = filter.join(" ");
  const visible = filter.length === 0 ? points : points.filter((p) => filter.includes(keyOf(p)));
  const edited = editor?.kind === "edit" ? points.find((p) => p.id === editor.id) : undefined;
  // The point being edited stays on the map whatever the filter.
  const shown = useMemo(
    () => {
      const list = edited && !visible.includes(edited) ? [...visible, edited] : visible;
      return list.map((p) => ({ ...p, title: titleOf(p), mark: creatureOf(p), placeMark: placeOf(p.place) }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, filterKey, edited, byId],
  );

  const frame = useRef<HTMLDivElement>(null);
  useMap(frame, image, {
    points: shown,
    editor,
    redraw,
    unlocked,
    onMapClick: (spot, at) => {
      if (!unlocked) {
        setLockedAt((last) => ({ ...at, n: (last?.n ?? 0) + 1 }));
        return;
      }
      setNotice(null);
      // A click beside the point being edited closes its card; otherwise it places (or moves) the new point.
      setEditor((current) => (current?.kind === "edit" ? null : { kind: "new", spot }));
    },
    onPointClick: (point) => {
      if (!unlocked) return;
      setNotice(null);
      setEditor({ kind: "edit", id: point.id, spot: { x: point.x, y: point.y } });
    },
    onMove: (spot) => setEditor((current) => current && { ...current, spot }),
    onDrag: (point, spot) => {
      // A pin dropped elsewhere is saved at once: moving a point is one gesture.
      setEditor((current) => (current?.kind === "edit" && current.id === point.id ? { ...current, spot } : current));
      const formData = new FormData();
      formData.set("id", String(point.id));
      formData.set("name", point.name);
      formData.set("creature", point.creatureId === null ? "" : String(point.creatureId));
      formData.set("quantity", point.quantity ? String(point.quantity) : "");
      formData.set("place", point.place ?? "");
      formData.set("x", String(spot.x));
      formData.set("y", String(spot.y));
      startTransition(async () => {
        const result = await editPoint(null, formData).catch(() => ({ ok: false, message: "Le point n'a pas pu être déplacé : réessaie." }));
        if (result?.ok) {
          setNotice({ ok: true, message: `« ${point.title} » est déplacé.` });
        } else {
          setNotice(result);
          // Refused: its pin, and its open card, go back where the map still has it.
          setEditor((current) =>
            current?.kind === "edit" && current.id === point.id ? { ...current, spot: { x: point.x, y: point.y } } : current,
          );
          setRedraw((n) => n + 1);
        }
      });
    },
  });

  // Said beside the click for a moment, then gone.
  useEffect(() => {
    if (!lockedAt) return;
    const timer = window.setTimeout(() => setLockedAt(null), 2000);
    return () => window.clearTimeout(timer);
  }, [lockedAt]);

  // Left unlocked with nothing done on the page for a while, the map locks itself:
  // a member who comes back to it moves nothing by mistake.
  useEffect(() => {
    if (!unlocked) return;
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    const check = () => {
      if (Date.now() - last < AUTO_LOCK_MINUTES * 60_000) return;
      setUnlocked(false);
      setEditor(null);
      setNotice({ ok: true, message: `Carte verrouillée après ${AUTO_LOCK_MINUTES} minutes sans activité.` });
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const e of events) document.addEventListener(e, active, { capture: true, passive: true });
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 10_000);
    return () => {
      for (const e of events) document.removeEventListener(e, active, { capture: true });
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [unlocked]);

  function done(message: string) {
    setEditor(null);
    setNotice({ ok: true, message });
  }

  return (
    <section className="panel map-panel" aria-label="La carte">
      <div className="map-head">
        <div className="map-mode">
          <p className="small muted map-help">
            {unlocked
              ? "Clique sur la carte pour poser un point, glisse un point pour le déplacer, clique dessus pour le modifier."
              : "Carte verrouillée : zoome et fais-la glisser. « Modifier la carte » permet d'ajouter, de déplacer ou de changer les points."}
          </p>
          <button
            className="btn btn-small"
            type="button"
            onClick={() => {
              setEditor(null);
              setNotice(null);
              setUnlocked(!unlocked);
            }}
          >
            {unlocked ? (
              <>
                <Lock size={14} /> Verrouiller la carte
              </>
            ) : (
              <>
                <Pencil size={14} /> Modifier la carte
              </>
            )}
          </button>
        </div>
        <MapFilter options={filterOptions} total={points.length} chosen={filter} onChange={setFilter} />
      </div>
      <div className="map-stage">
        <div ref={frame} className="map-frame" data-testid="carte" style={{ aspectRatio: `${image.width} / ${image.height}` }} />
        {editor?.kind === "new" && (
          <NewPointCard
            mapId={mapId}
            spot={editor.spot}
            creatures={creatures}
            // The last creature only while still in the list (another member may have removed it).
            creature={
              filter.length === 1 && byId.has(Number(filter[0])) ? filter[0] : byId.has(Number(lastCreature)) ? lastCreature : ""
            }
            onDone={(message, creature) => {
              setLastCreature(creature);
              // The new point could be hidden by the filter: show them all.
              setFilter([]);
              done(message);
            }}
            onClose={() => setEditor(null)}
          />
        )}
        {editor?.kind === "edit" && edited && (
          <EditPointCard
            key={edited.id}
            point={edited}
            title={titleOf(edited)}
            creatures={creatures}
            spot={editor.spot}
            onDone={done}
            onClose={() => setEditor(null)}
          />
        )}
        {lockedAt && (
          <p key={lockedAt.n} className="map-locked-hint small" role="status" style={{ left: lockedAt.x + 14, top: lockedAt.y + 14 }}>
            <Lock size={12} /> La carte est verrouillée
          </p>
        )}
        {notice && (!editor || !notice.ok) && (
          <p className={`map-notice small${notice.ok ? "" : " minus"}`} role={notice.ok ? "status" : "alert"}>
            {notice.message}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Which points the map shows: a button that opens the list of the creatures and
 * places it holds, to tick as many as wanted (all of them when none is ticked).
 */
function MapFilter({
  options,
  total,
  chosen,
  onChange,
}: {
  options: { key: string; label: string; count: number }[];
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
    shown.length === 0
      ? `Tous (${total})`
      : shown.length === 1
        ? `${shown[0].label} (${shown[0].count})`
        : `${shown.length} choisis (${shown.reduce((n, o) => n + o.count, 0)})`;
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
              {o.label} ({o.count})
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

/** The card over the map that picks a new point's creature and counts them, or names it. */
function NewPointCard({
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
        <PointFields id="new" creatures={creatures} creature={creature} />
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
function EditPointCard({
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
        />
        <p className="small muted map-card-hint">Posé par {point.author}.</p>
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
 */
function PointFields({
  id,
  name,
  creatures,
  creature,
  quantity,
  place = "",
}: {
  id: string;
  name?: string;
  creatures: Creature[];
  creature: string;
  quantity?: number | null;
  place?: string;
}) {
  const [subject, setSubject] = useState(place ? `lieu:${place}` : creature);
  const counted = subject !== "" && !subject.startsWith("lieu:");
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-creature`}>Créature ou lieu</label>
        <SubjectCombobox id={`${id}-creature`} creatures={creatures} value={subject} onChange={setSubject} />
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
            autoFocus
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
          autoFocus={!counted}
        />
      </div>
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

/** A point as drawn: with what it is called and its creature, if any. */
type DrawnPoint = MapPointView & { title: string; mark: Creature | undefined; placeMark: Place | undefined };

type MapLayers = {
  points: DrawnPoint[];
  editor: Editor | null;
  redraw: number;
  unlocked: boolean;
  /** `at`: where the click was, in pixels from the frame's top left corner. */
  onMapClick: (spot: Spot, at: { x: number; y: number }) => void;
  onPointClick: (point: DrawnPoint) => void;
  onMove: (spot: Spot) => void;
  onDrag: (point: DrawnPoint, spot: Spot) => void;
};

/**
 * Draws the map in `frame` with Leaflet (loaded in the browser only): the
 * image, whose pixels are its coordinates, and a marker per point.
 */
function useMap(frame: React.RefObject<HTMLDivElement | null>, image: MapImage, layers: MapLayers) {
  const state = useRef<{ L: typeof Leaflet; map: Leaflet.Map; markers: Leaflet.LayerGroup } | null>(null);
  const [ready, setReady] = useState(0);
  // The latest handlers, for the listeners set on the map and its markers.
  const latest = useRef(layers);
  useEffect(() => {
    latest.current = layers;
  });

  const { src, width, height } = image;
  const toLatLng = (spot: Spot): Leaflet.LatLngTuple => [-spot.y * height, spot.x * width];
  const toSpot = (at: Leaflet.LatLng): Spot => ({
    x: Math.min(1, Math.max(0, at.lng / width)),
    y: Math.min(1, Math.max(0, -at.lat / height)),
  });
  const convert = useRef({ toLatLng, toSpot });
  useEffect(() => {
    convert.current = { toLatLng, toSpot };
  });

  // The map and its image, made again when the image changes.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let cancelled = false;
    let made: Leaflet.Map | null = null;
    let resized: ResizeObserver | null = null;
    void import("leaflet").then(({ default: L }) => {
      if (cancelled) return;
      const bounds = L.latLngBounds([-height, 0], [0, width]);
      const map = L.map(el, {
        crs: L.CRS.Simple,
        // Below 0, so a large image fits its frame: Leaflet stops at 0 otherwise.
        minZoom: -8,
        zoomSnap: 0.25,
        zoomDelta: 0.5,
        maxBounds: bounds.pad(0.2),
        maxBoundsViscosity: 0.8,
        attributionControl: false,
      });
      made = map;
      L.imageOverlay(src, bounds, { alt: "Carte" }).addTo(map);
      map.fitBounds(bounds);
      map.setMinZoom(map.getZoom() - 0.5);
      map.setMaxZoom(map.getZoom() + 5);
      // The frame changes size with the window: the map follows.
      resized = new ResizeObserver(() => map.invalidateSize());
      resized.observe(el);
      map.on("click", (event: Leaflet.LeafletMouseEvent) => {
        const spot = convert.current.toSpot(event.latlng);
        if (spot.x > 0 && spot.x < 1 && spot.y > 0 && spot.y < 1) {
          latest.current.onMapClick(spot, { x: event.containerPoint.x, y: event.containerPoint.y });
        }
      });
      state.current = { L, map, markers: L.layerGroup().addTo(map) };
      setReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
      resized?.disconnect();
      made?.remove();
      state.current = null;
    };
  }, [frame, src, width, height]);

  // The markers, drawn again when the points or the card change.
  const { points, editor, redraw, unlocked } = layers;
  useEffect(() => {
    const current = state.current;
    if (!current) return;
    const { L, markers } = current;
    markers.clearLayers();
    for (const point of points) {
      const moving = editor?.kind === "edit" && editor.id === point.id;
      const marker = L.marker(convert.current.toLatLng(moving ? editor.spot : point), {
        icon: point.placeMark
          ? placeIcon(L, point.placeMark, moving ? "map-place map-place-moving" : "map-place", point.quantity)
          : pinIcon(L, point.mark?.emoji ?? NO_CREATURE.emoji, moving ? "map-pin map-pin-moving" : "map-pin", point.quantity),
        draggable: unlocked,
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: moving ? 1000 : 0,
      });
      const title = point.title;
      // A place shows its name beside its symbol, as those drawn on the map do; a pin, on hover.
      marker.bindTooltip(
        textElement(title),
        point.placeMark
          ? { permanent: true, direction: "right", offset: [12, 0], className: "map-place-label" }
          : { direction: "top", offset: [0, -30] },
      );
      // Locked, a click only shows its name, as Leaflet's tooltip already does on a click (a phone has no hover).
      marker.on("click", () => {
        if (unlocked) latest.current.onPointClick(point);
      });
      marker.on("dragend", () => latest.current.onDrag(point, convert.current.toSpot(marker.getLatLng())));
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", title));
      markers.addLayer(marker);
    }
    if (editor?.kind === "new") {
      const marker = L.marker(convert.current.toLatLng(editor.spot), {
        icon: pinIcon(L, "＋", "map-pin map-pin-draft"),
        draggable: true,
        zIndexOffset: 1000,
      });
      marker.on("dragend", () => latest.current.onMove(convert.current.toSpot(marker.getLatLng())));
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", "Nouveau point"));
      markers.addLayer(marker);
    }
  }, [points, editor, redraw, unlocked, ready]);
}

/**
 * A pin on the map showing `emoji`, with how many creatures when counted. A
 * member typed the emoji (the shop's creatures), so it is escaped.
 */
function pinIcon(L: typeof Leaflet, emoji: string, className: string, quantity?: number | null) {
  const count = quantity ? `<span class="map-pin-count">${Math.trunc(Number(quantity))}</span>` : "";
  return L.divIcon({
    className,
    html: `<span class="map-pin-mark"><span>${escapeHtml(emoji)}</span></span>${count}`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  });
}

/** A text a member typed, as an element, so Leaflet never reads it as HTML. */
function textElement(text: string) {
  const el = document.createElement("span");
  el.textContent = text;
  return el;
}

/** A text as HTML that shows it as is. */
function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

/**
 * A place's symbol on the map, with how many creatures when counted. The
 * symbols are drawn in lib/places.ts, never typed by a member.
 */
function placeIcon(L: typeof Leaflet, place: Place, className: string, quantity?: number | null) {
  const count = quantity ? `<span class="map-pin-count">${Math.trunc(Number(quantity))}</span>` : "";
  return L.divIcon({
    className,
    html: `<span class="map-place-mark">${place.svg}</span>${count}`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
