"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { Lock, MapPin, Pencil, Trash2, X } from "lucide-react";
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

/** The filter value that keeps the points classed under no creature. */
const NONE = "aucune";
/** The filter value that keeps every point. */
const ALL = "";

/** The kinds of place as choices of the field, found by their name with or without accents. */
const PLACE_CHOICES: Choice<string>[] = PLACES.map((p) => ({ id: p.key, name: p.name, aliases: [normalizeName(p.name)] }));
/** The field's choice for a point that marks no kind of place. */
const NO_PLACE_CHOICE: Choice<string> = { id: "", name: "Aucun lieu" };

/** The field's choice for a point classed under no creature, always at the end of the list. */
const NO_CREATURE_CHOICE: Choice<string> = { id: "", name: `${NO_CREATURE.emoji} ${NO_CREATURE.name}` };

/** The creature field, typed into like the merchandise fields: none, or one of the shop's list by group. */
function CreatureCombobox({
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
    () =>
      creatures.map((c) => ({
        id: String(c.id),
        name: `${c.emoji} ${c.name}`,
        group: c.group,
        aliases: [normalizeName(c.name)],
      })),
    [creatures],
  );
  return (
    <Combobox
      id={id}
      name="creature"
      choices={choices}
      extras={[NO_CREATURE_CHOICE]}
      listLabel="Créatures"
      emptyText="Aucune créature ne correspond."
      strayText="Choisis une créature de la liste."
      value={value}
      onChange={(key) => onChange(key)}
    />
  );
}

/**
 * A map of the shop: its image, which one zooms and drags, with the points the
 * members put on it and a filter by creature. It opens locked: it only zooms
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
  const [chosenFilter, setFilter] = useState(ALL);
  const [editor, setEditor] = useState<Editor | null>(null);
  // Locked, the map only zooms and drags; unlocked, its points are added, moved and changed.
  const [unlocked, setUnlocked] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  // The creature of the last point added: the next one likely shares it.
  const [lastCreature, setLastCreature] = useState("");
  // Bumped to draw the pins again from the points, as after a refused move.
  const [redraw, setRedraw] = useState(0);

  const byId = useMemo(() => new Map(creatures.map((c) => [c.id, c])), [creatures]);
  const creatureOf = (point: MapPointView) => (point.creatureId === null ? undefined : byId.get(point.creatureId));
  const titleOf = (point: MapPointView) => pointTitle(point, creatureOf(point), placeOf(point.place));
  // The filter's value for a point: its creature's id, or NONE.
  const keyOf = (point: MapPointView) => String(creatureOf(point)?.id ?? NONE);
  // The creatures the map holds, with how many points each, in the order of the list.
  const counts = new Map<string, number>();
  for (const p of points) counts.set(keyOf(p), (counts.get(keyOf(p)) ?? 0) + 1);
  // Back to every point once the creature chosen has none left (its last one removed or reclassed).
  const filter = chosenFilter !== ALL && !counts.has(chosenFilter) ? ALL : chosenFilter;
  if (filter !== chosenFilter) setFilter(filter);
  const visible = points.filter((p) => filter === ALL || keyOf(p) === filter);
  const edited = editor?.kind === "edit" ? points.find((p) => p.id === editor.id) : undefined;
  // The point being edited stays on the map whatever the filter.
  const shown = useMemo(
    () => {
      const list = edited && !visible.includes(edited) ? [...visible, edited] : visible;
      return list.map((p) => ({ ...p, title: titleOf(p), mark: creatureOf(p), placeMark: placeOf(p.place) }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, filter, edited, byId],
  );

  const frame = useRef<HTMLDivElement>(null);
  useMap(frame, image, {
    points: shown,
    editor,
    redraw,
    unlocked,
    onMapClick: (spot) => {
      if (!unlocked) return;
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
        <div className="field map-filter">
          <label htmlFor="map-filter">Créatures montrées</label>
          <select
            id="map-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value={ALL}>Toutes ({points.length})</option>
            {creatures
              .filter((c) => counts.has(String(c.id)))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name} ({counts.get(String(c.id))})
                </option>
              ))}
            {counts.has(NONE) && (
              <option value={NONE}>
                {NO_CREATURE.emoji} {NO_CREATURE.name} ({counts.get(NONE)})
              </option>
            )}
          </select>
        </div>
      </div>
      <div className="map-stage">
        <div ref={frame} className="map-frame" data-testid="carte" style={{ aspectRatio: `${image.width} / ${image.height}` }} />
        {editor?.kind === "new" && (
          <NewPointCard
            mapId={mapId}
            spot={editor.spot}
            creatures={creatures}
            // The last creature only while still in the list (another member may have removed it).
            creature={filter !== ALL && filter !== NONE ? filter : byId.has(Number(lastCreature)) ? lastCreature : ""}
            onDone={(message, creature) => {
              setLastCreature(creature);
              // The new point could be hidden by the filter: show them all.
              setFilter(ALL);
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
        {notice && (!editor || !notice.ok) && (
          <p className={`map-notice small${notice.ok ? "" : " minus"}`} role={notice.ok ? "status" : "alert"}>
            {notice.message}
          </p>
        )}
      </div>
    </section>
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
 * A point's creature and how many of them, or its name: the name is needed
 * only for a point with no creature, and is then the field to type in.
 */
function PointFields({
  id,
  name,
  creatures,
  creature: initial,
  quantity,
  place: initialPlace = "",
}: {
  id: string;
  name?: string;
  creatures: Creature[];
  creature: string;
  quantity?: number | null;
  place?: string;
}) {
  const [creature, setCreature] = useState(initial);
  const [place, setPlace] = useState(initialPlace);
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-creature`}>Créature</label>
        <CreatureCombobox id={`${id}-creature`} creatures={creatures} value={creature} onChange={setCreature} />
      </div>
      {creature && (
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
        <label htmlFor={`${id}-name`}>{creature || place ? "Nom (facultatif)" : "Nom du point"}</label>
        <input
          id={`${id}-name`}
          name="name"
          defaultValue={name}
          required={!creature && !place}
          maxLength={POINT_NAME_MAX}
          autoComplete="off"
          autoFocus={!creature}
        />
      </div>
      <div className="field">
        <label htmlFor={`${id}-place`}>Lieu</label>
        <Combobox
          id={`${id}-place`}
          name="place"
          choices={PLACE_CHOICES}
          extras={[NO_PLACE_CHOICE]}
          listLabel="Lieux"
          emptyText="Aucun lieu ne correspond."
          strayText="Choisis un lieu de la liste."
          value={place}
          onChange={(key) => setPlace(key)}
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
  onMapClick: (spot: Spot) => void;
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
        if (spot.x > 0 && spot.x < 1 && spot.y > 0 && spot.y < 1) latest.current.onMapClick(spot);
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
