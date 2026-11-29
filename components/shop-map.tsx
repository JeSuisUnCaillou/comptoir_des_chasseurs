"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { MapPin, Trash2, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { addPoint, deletePoint, editPoint, type MapState } from "@/app/[boutique]/carte/actions";
import { CREATURE_GROUPS, CREATURES, creatureOf, NO_CREATURE, POINT_NAME_MAX } from "@/lib/creatures";

export type MapImage = { src: string; width: number; height: number };
export type MapPointView = { id: number; name: string; creature: string | null; x: number; y: number; author: string };

/** A place on the image, as fractions of its width and height from its top left corner. */
type Spot = { x: number; y: number };

/** What the card over the map is doing: placing a new point, or editing one. */
type Editor = { kind: "new"; spot: Spot } | { kind: "edit"; id: number; spot: Spot };

/** The filter value that keeps the points classed under no creature. */
const NONE = "aucune";
/** The filter value that keeps every point. */
const ALL = "";

/** The mark and label of a point's creature. */
function markOf(point: { creature: string | null }) {
  return creatureOf(point.creature) ?? NO_CREATURE;
}

/** The creature field: none, or one of the list by group. */
function CreatureSelect({ id, defaultValue }: { id: string; defaultValue?: string | null }) {
  return (
    <select id={id} name="creature" defaultValue={defaultValue ?? ""}>
      <option value="">
        {NO_CREATURE.emoji} {NO_CREATURE.label}
      </option>
      {CREATURE_GROUPS.map((group) => (
        <optgroup key={group} label={group}>
          {CREATURES.filter((c) => c.group === group).map((c) => (
            <option key={c.key} value={c.key}>
              {c.emoji} {c.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/**
 * A map of the shop: its image, which one zooms and drags, with the points the
 * members put on it and a filter by creature. Everything happens on the map: a
 * click places a new point and opens a card to name it and pick its creature;
 * a click on a point opens the same card to change, move or remove it.
 */
export function ShopMap({ mapId, image, points }: { mapId: number; image: MapImage; points: MapPointView[] }) {
  const [chosenFilter, setFilter] = useState(ALL);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  // The creature of the last point added: the next one likely shares it.
  const [lastCreature, setLastCreature] = useState<string | null>(null);
  // Bumped to draw the pins again from the points, as after a refused move.
  const [redraw, setRedraw] = useState(0);

  // The creatures the map holds, with how many points each, in the order of the list.
  const counts = useMemo(() => {
    const byKey = new Map<string, number>();
    for (const p of points) {
      const key = creatureOf(p.creature)?.key ?? NONE;
      byKey.set(key, (byKey.get(key) ?? 0) + 1);
    }
    return byKey;
  }, [points]);
  // Back to every point once the creature chosen has none left (its last one removed or reclassed).
  const filter = chosenFilter !== ALL && !counts.has(chosenFilter) ? ALL : chosenFilter;
  if (filter !== chosenFilter) setFilter(filter);
  const visible = useMemo(
    () => points.filter((p) => filter === ALL || (filter === NONE ? !creatureOf(p.creature) : p.creature === filter)),
    [points, filter],
  );
  const edited = editor?.kind === "edit" ? points.find((p) => p.id === editor.id) : undefined;
  // The point being edited stays on the map whatever the filter.
  const shown = useMemo(
    () => (edited && !visible.includes(edited) ? [...visible, edited] : visible),
    [visible, edited],
  );

  const frame = useRef<HTMLDivElement>(null);
  useMap(frame, image, {
    points: shown,
    editor,
    redraw,
    onMapClick: (spot) => {
      setNotice(null);
      // A click beside the point being edited closes its card; otherwise it places (or moves) the new point.
      setEditor((current) => (current?.kind === "edit" ? null : { kind: "new", spot }));
    },
    onPointClick: (point) => {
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
      formData.set("creature", point.creature ?? "");
      formData.set("x", String(spot.x));
      formData.set("y", String(spot.y));
      startTransition(async () => {
        const result = await editPoint(null, formData).catch(() => ({ ok: false, message: "Le point n'a pas pu être déplacé : réessaie." }));
        if (result?.ok) {
          setNotice({ ok: true, message: `« ${point.name} » est déplacé.` });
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
        <p className="small muted map-help">
          Clique sur la carte pour poser un point, glisse un point pour le déplacer, clique dessus pour le modifier.
        </p>
        <div className="field map-filter">
          <label htmlFor="map-filter">Créatures montrées</label>
          <select
            id="map-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value={ALL}>Toutes ({points.length})</option>
            {CREATURES.filter((c) => counts.has(c.key)).map((c) => (
              <option key={c.key} value={c.key}>
                {c.emoji} {c.label} ({counts.get(c.key)})
              </option>
            ))}
            {counts.has(NONE) && (
              <option value={NONE}>
                {NO_CREATURE.emoji} {NO_CREATURE.label} ({counts.get(NONE)})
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
            creature={filter !== ALL && filter !== NONE ? filter : lastCreature}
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
          <EditPointCard key={edited.id} point={edited} spot={editor.spot} onDone={done} onClose={() => setEditor(null)} />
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

/** The card over the map that names a new point and picks its creature. */
function NewPointCard({
  mapId,
  spot,
  creature,
  onDone,
  onClose,
}: {
  mapId: number;
  spot: Spot;
  creature: string | null;
  onDone: (message: string, creature: string | null) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await addPoint(prev, formData);
    if (result?.ok) onDone(result.message, String(formData.get("creature") ?? "") || null);
    return result;
  }, null);
  return (
    <PointCard title="Nouveau point" onClose={onClose}>
      <form onSubmit={submitWith(action)}>
        <input type="hidden" name="map" value={mapId} />
        <input type="hidden" name="x" value={spot.x} />
        <input type="hidden" name="y" value={spot.y} />
        <PointFields id="new" creature={creature ?? undefined} />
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
  spot,
  onDone,
  onClose,
}: {
  point: MapPointView;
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
    if (result?.ok) onDone(`« ${point.name} » est retiré de la carte.`);
    return result;
  }, null);
  return (
    <PointCard title={point.name} onClose={onClose}>
      <form onSubmit={submitWith(action)}>
        <input type="hidden" name="id" value={point.id} />
        <input type="hidden" name="x" value={spot.x} />
        <input type="hidden" name="y" value={spot.y} />
        <PointFields id={`point-${point.id}`} name={point.name} creature={creatureOf(point.creature)?.key} />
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
              if (!window.confirm(`Retirer « ${point.name} » de la carte ?`)) return;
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

/** A point's name and creature. */
function PointFields({ id, name, creature }: { id: string; name?: string; creature?: string }) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-name`}>Nom du point</label>
        <input id={`${id}-name`} name="name" defaultValue={name} required maxLength={POINT_NAME_MAX} autoComplete="off" autoFocus />
      </div>
      <div className="field">
        <label htmlFor={`${id}-creature`}>Créature</label>
        <CreatureSelect id={`${id}-creature`} defaultValue={creature} />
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

type MapLayers = {
  points: MapPointView[];
  editor: Editor | null;
  redraw: number;
  onMapClick: (spot: Spot) => void;
  onPointClick: (point: MapPointView) => void;
  onMove: (spot: Spot) => void;
  onDrag: (point: MapPointView, spot: Spot) => void;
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
  const { points, editor, redraw } = layers;
  useEffect(() => {
    const current = state.current;
    if (!current) return;
    const { L, markers } = current;
    markers.clearLayers();
    for (const point of points) {
      const mark = markOf(point);
      const moving = editor?.kind === "edit" && editor.id === point.id;
      const marker = L.marker(convert.current.toLatLng(moving ? editor.spot : point), {
        icon: pinIcon(L, mark === NO_CREATURE ? "✦" : mark.emoji, moving ? "map-pin map-pin-moving" : "map-pin"),
        draggable: true,
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: moving ? 1000 : 0,
      });
      marker.bindTooltip(textElement(point.name), { direction: "top", offset: [0, -30] });
      marker.on("click", () => latest.current.onPointClick(point));
      marker.on("dragend", () => latest.current.onDrag(point, convert.current.toSpot(marker.getLatLng())));
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", `${point.name} (${mark.label})`));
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
  }, [points, editor, redraw, ready]);
}

/** A pin on the map showing `emoji`. The emoji come from lib/creatures.ts, never from a member. */
function pinIcon(L: typeof Leaflet, emoji: string, className: string) {
  return L.divIcon({
    className,
    html: `<span class="map-pin-mark"><span>${emoji}</span></span>`,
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
