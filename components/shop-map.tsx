"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { Crosshair, MapPin, Pencil, Trash2 } from "lucide-react";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { addPoint, deletePoint, editPoint, saveMap, type MapState } from "@/app/[boutique]/carte/actions";
import { keepValues } from "@/components/keep-values";
import { CREATURE_GROUPS, CREATURES, creatureOf, NO_CREATURE, POINT_NAME_MAX, POINT_NOTES_MAX } from "@/lib/creatures";
import { MAP_MAX_BYTES, MAP_MAX_SIDE } from "@/lib/shop-map";

export type MapImage = { src: string; width: number; height: number };
export type MapPointView = { id: number; name: string; creature: string | null; notes: string; x: number; y: number; author: string };

/** A place on the image, as fractions of its width and height from its top left corner. */
type Spot = { x: number; y: number };

/** The filter value that keeps the points classed under no creature. */
const NONE = "aucune";
/** The filter value that keeps every point. */
const ALL = "";

/** The mark and label of a point's creature. */
function markOf(point: { creature: string | null }) {
  return creatureOf(point.creature) ?? NO_CREATURE;
}

function Status({ state }: { state: MapState }) {
  if (!state) return null;
  return (
    <p className={`small ${state.ok ? "plus" : "minus"}`} role={state.ok ? "status" : "alert"} style={{ margin: "6px 0 0" }}>
      {state.message}
    </p>
  );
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

/** Where the point is, said under the form. */
function SpotHint({ spot, placing }: { spot: Spot | null; placing: string }) {
  return (
    <p className="small muted map-spot-hint" data-testid="map-spot">
      <Crosshair size={14} style={{ verticalAlign: "-2px" }} /> {spot ? `Placé sur la carte. ${placing}` : "Clique sur la carte pour placer le point."}
    </p>
  );
}

/**
 * The shop's map: its image, which one zooms and drags, with the points the
 * members put on it, a filter by creature, the form adding a point where one
 * clicks, and the list of points to edit or remove them.
 */
export function ShopMap({ image, points }: { image: MapImage | null; points: MapPointView[] }) {
  const [filter, setFilter] = useState(ALL);
  const [draft, setDraft] = useState<Spot | null>(null);
  const [editing, setEditing] = useState<{ id: number; spot: Spot } | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [added, addAction, adding] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await addPoint(prev, formData);
    if (result?.ok) {
      setDraft(null);
      setAddKey((k) => k + 1);
    }
    return result;
  }, null);
  const [addKey, setAddKey] = useState(0);

  const visible = useMemo(
    () => points.filter((p) => filter === ALL || (filter === NONE ? !creatureOf(p.creature) : p.creature === filter)),
    [points, filter],
  );
  // The creatures the map holds, with how many points each, in the order of the list.
  const counts = useMemo(() => {
    const byKey = new Map<string, number>();
    for (const p of points) {
      const key = creatureOf(p.creature)?.key ?? NONE;
      byKey.set(key, (byKey.get(key) ?? 0) + 1);
    }
    return byKey;
  }, [points]);

  const frame = useRef<HTMLDivElement>(null);
  const view = useMap(frame, image, {
    points: visible,
    draft,
    editing,
    focused,
    onClick: (spot) => (editing ? setEditing({ ...editing, spot }) : setDraft(spot)),
    onDraftMove: setDraft,
    onEditMove: (spot) => editing && setEditing({ ...editing, spot }),
  });

  function show(point: MapPointView) {
    setFocused(point.id);
    view.current?.focus(point);
    frame.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function submitNew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (draft) {
      formData.set("x", String(draft.x));
      formData.set("y", String(draft.y));
    }
    startTransition(() => addAction(formData));
  }

  return (
    <>
      {image ? (
        <section className="panel" aria-labelledby="map-title">
          <div className="map-head">
            <h2 id="map-title">
              <MapPin size={18} style={{ verticalAlign: "-2px" }} /> La carte
            </h2>
            <div className="field map-filter">
              <label htmlFor="map-filter">Créature</label>
              <select id="map-filter" value={filter} onChange={(event) => {
                  // A point being edited could leave the list: the edit stops.
                  setEditing(null);
                  setFilter(event.target.value);
                }}>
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
          <div ref={frame} className="map-frame" data-testid="carte" />
          <p className="small muted map-help">
            Molette ou pincement pour zoomer, glisser pour se déplacer. Un clic sur la carte place un nouveau point.
          </p>
        </section>
      ) : (
        <section className="panel" aria-labelledby="map-title">
          <h2 id="map-title">
            <MapPin size={18} style={{ verticalAlign: "-2px" }} /> La carte
          </h2>
          <p className="muted">Pas encore de carte : choisis son image ci-dessous pour y poser des points.</p>
          <MapImageForm hasImage={false} />
        </section>
      )}

      {image && !editing && (
        <section className="panel" aria-labelledby="map-add-title">
          <h2 id="map-add-title">Ajouter un point</h2>
          <form key={addKey} onSubmit={submitNew}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="point-name">Nom du point</label>
                <input id="point-name" name="name" required maxLength={POINT_NAME_MAX} autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="point-creature">Créature</label>
                <CreatureSelect id="point-creature" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="point-notes">Note (facultative)</label>
              <textarea id="point-notes" name="notes" rows={2} maxLength={POINT_NOTES_MAX} />
            </div>
            <SpotHint spot={draft} placing="Un autre clic le déplace." />
            <button className="btn" type="submit" disabled={adding || !draft}>
              Ajouter le point
            </button>
          </form>
          <Status state={added} />
        </section>
      )}

      <section className="section-gap" aria-labelledby="map-points-title">
        <h2 id="map-points-title" className="map-points-title">
          Points {filter !== ALL && <span className="muted small">(filtrés)</span>}
        </h2>
        {visible.length === 0 ? (
          <p className="muted">{points.length === 0 ? "Aucun point sur la carte pour l'instant." : "Aucun point pour cette créature."}</p>
        ) : (
          <ul className="map-point-grid" aria-label="Points de la carte">
            {visible.map((point) =>
              editing?.id === point.id ? (
                <li key={point.id} className="map-point-card map-point-editing" aria-label={point.name}>
                  <EditPointForm
                    point={point}
                    spot={editing.spot}
                    onDone={() => setEditing(null)}
                  />
                </li>
              ) : (
                <PointCard
                  key={point.id}
                  point={point}
                  focused={focused === point.id}
                  onShow={image ? () => show(point) : undefined}
                  onEdit={() => {
                    setDraft(null);
                    setEditing({ id: point.id, spot: { x: point.x, y: point.y } });
                    if (image) show(point);
                  }}
                />
              ),
            )}
          </ul>
        )}
      </section>

      {image && (
        <section className="panel section-gap" aria-labelledby="map-image-title">
          <h2 id="map-image-title">Image de la carte</h2>
          <p className="muted">Les points gardent leur place sur une nouvelle image aux mêmes proportions.</p>
          <MapImageForm hasImage />
        </section>
      )}
    </>
  );
}

/** A point in the list: its creature, name, note and author, with its buttons. */
function PointCard({
  point,
  focused,
  onShow,
  onEdit,
}: {
  point: MapPointView;
  focused: boolean;
  onShow?: () => void;
  onEdit: () => void;
}) {
  const mark = markOf(point);
  return (
    <li className={`map-point-card${focused ? " map-point-focused" : ""}`} aria-label={point.name}>
      <div className="eyebrow">
        <span aria-hidden>{mark.emoji}</span> {mark.label}
      </div>
      <h3>{point.name}</h3>
      {point.notes && <p className="map-point-notes">{point.notes}</p>}
      <p className="small muted map-point-author">Posé par {point.author}</p>
      <div className="map-point-actions">
        {onShow && (
          <button className="btn btn-small" type="button" onClick={onShow}>
            <Crosshair size={14} /> Voir sur la carte
          </button>
        )}
        <button className="btn btn-small" type="button" onClick={onEdit} aria-label={`Modifier ${point.name}`}>
          <Pencil size={14} /> Modifier
        </button>
        <form
          action={deletePoint}
          onSubmit={(event) => {
            if (!window.confirm(`Retirer « ${point.name} » de la carte ?`)) event.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={point.id} />
          <button className="btn btn-small minus" type="submit" aria-label={`Supprimer ${point.name}`}>
            <Trash2 size={14} /> Supprimer
          </button>
        </form>
      </div>
    </li>
  );
}

/** Editing a point in its card: name, creature, note, and its place, moved on the map. */
function EditPointForm({ point, spot, onDone }: { point: MapPointView; spot: Spot; onDone: () => void }) {
  const [state, action, pending] = useActionState(async (prev: MapState, formData: FormData) => {
    const result = await editPoint(prev, formData);
    if (result?.ok) onDone();
    return result;
  }, null);
  return (
    <form onSubmit={keepValues(action)}>
      <input type="hidden" name="id" value={point.id} />
      <input type="hidden" name="x" value={spot.x} />
      <input type="hidden" name="y" value={spot.y} />
      <div className="field">
        <label htmlFor={`point-name-${point.id}`}>Nom du point</label>
        <input id={`point-name-${point.id}`} name="name" defaultValue={point.name} required maxLength={POINT_NAME_MAX} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor={`point-creature-${point.id}`}>Créature</label>
        <CreatureSelect id={`point-creature-${point.id}`} defaultValue={creatureOf(point.creature)?.key} />
      </div>
      <div className="field">
        <label htmlFor={`point-notes-${point.id}`}>Note (facultative)</label>
        <textarea id={`point-notes-${point.id}`} name="notes" rows={2} defaultValue={point.notes} maxLength={POINT_NOTES_MAX} />
      </div>
      <SpotHint spot={spot} placing="Un clic sur la carte le déplace." />
      <div className="map-point-actions">
        <button className="btn btn-small" type="submit" disabled={pending}>
          Enregistrer
        </button>
        <button className="btn btn-small btn-ghost" type="button" onClick={onDone}>
          Annuler
        </button>
      </div>
      <Status state={state} />
    </form>
  );
}

/**
 * Shrinks an image file to a JPEG of at most MAP_MAX_SIDE pixels a side and
 * MAP_MAX_BYTES, keeping its proportions. Rejects what the browser can't read.
 */
async function shrinkToJpeg(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error("no size");
    let scale = Math.min(1, MAP_MAX_SIDE / Math.max(width, height));
    for (;;) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.7, 0.55]) {
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", quality),
        );
        if (blob.size <= MAP_MAX_BYTES) return { blob, width: canvas.width, height: canvas.height };
      }
      scale *= 0.75;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Choosing the image of the map: shrunk by the page, then sent. */
function MapImageForm({ hasImage }: { hasImage: boolean }) {
  const [state, action, pending] = useActionState(saveMap, null);
  const [chosen, setChosen] = useState<{ blob: Blob; width: number; height: number } | null>(null);
  const [reading, setReading] = useState(false);
  const [unreadable, setUnreadable] = useState(false);

  async function choose(file: File | undefined) {
    setUnreadable(false);
    setChosen(null);
    if (!file) return;
    setReading(true);
    try {
      setChosen(await shrinkToJpeg(file));
    } catch {
      setUnreadable(true);
    } finally {
      setReading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen) return;
    const formData = new FormData();
    formData.set("map", chosen.blob, "carte.jpg");
    formData.set("width", String(chosen.width));
    formData.set("height", String(chosen.height));
    startTransition(() => action(formData));
  }

  return (
    <form onSubmit={submit}>
      <div className="field">
        <label htmlFor="map-image">{hasImage ? "Nouvelle image de la carte" : "Image de la carte"}</label>
        <input
          id="map-image"
          type="file"
          accept="image/*"
          onChange={(event) => void choose(event.target.files?.[0])}
          aria-describedby="map-image-hint"
        />
        <span id="map-image-hint" className="small muted">
          {reading
            ? "Lecture de l'image…"
            : chosen
              ? `Prête : ${chosen.width} × ${chosen.height} pixels.`
              : `Réduite à ${MAP_MAX_SIDE} pixels de côté au plus.`}
        </span>
        {unreadable && (
          <span className="small minus" role="alert">
            Ce fichier n&apos;est pas une image que le navigateur sait lire.
          </span>
        )}
      </div>
      <button className="btn" type="submit" disabled={!chosen || pending}>
        Enregistrer la carte
      </button>
      <Status state={state} />
    </form>
  );
}

type MapLayers = {
  points: MapPointView[];
  draft: Spot | null;
  editing: { id: number; spot: Spot } | null;
  focused: number | null;
  onClick: (spot: Spot) => void;
  onDraftMove: (spot: Spot) => void;
  onEditMove: (spot: Spot) => void;
};

/**
 * Draws the map in `frame` with Leaflet (loaded in the browser only): the
 * image, whose pixels are its coordinates, and a marker per point. Returns
 * what the list needs to bring a point into view.
 */
function useMap(frame: React.RefObject<HTMLDivElement | null>, image: MapImage | null, layers: MapLayers) {
  const state = useRef<{ L: typeof Leaflet; map: Leaflet.Map; markers: Leaflet.LayerGroup } | null>(null);
  const [ready, setReady] = useState(0);
  // The latest handlers, for the listeners set once on the map.
  const latest = useRef(layers);
  useEffect(() => {
    latest.current = layers;
  });

  const width = image?.width ?? 0;
  const height = image?.height ?? 0;
  const toLatLng = (spot: Spot): Leaflet.LatLngTuple => [-spot.y * height, spot.x * width];
  const toSpot = (at: Leaflet.LatLng): Spot => ({
    x: Math.min(1, Math.max(0, at.lng / width)),
    y: Math.min(1, Math.max(0, -at.lat / height)),
  });
  const toSpotRef = useRef(toSpot);
  const toLatLngRef = useRef(toLatLng);
  useEffect(() => {
    toSpotRef.current = toSpot;
    toLatLngRef.current = toLatLng;
  });

  // The map and its image, made again when the image changes.
  const src = image?.src;
  useEffect(() => {
    const el = frame.current;
    if (!el || !src) return;
    let cancelled = false;
    let made: Leaflet.Map | null = null;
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
      // The frame changes size with the window: the map follows.
      const resized = new ResizeObserver(() => map.invalidateSize());
      resized.observe(el);
      map.on("unload", () => resized.disconnect());
      map.setMaxZoom(map.getZoom() + 5);
      map.on("click", (event: Leaflet.LeafletMouseEvent) => {
        const spot = toSpotRef.current(event.latlng);
        if (spot.x > 0 && spot.x < 1 && spot.y > 0 && spot.y < 1) latest.current.onClick(spot);
      });
      state.current = { L, map, markers: L.layerGroup().addTo(map) };
      setReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
      made?.remove();
      state.current = null;
    };
  }, [frame, src, width, height]);

  // The markers, drawn again when the points, the draft or the point edited change.
  const { points, draft, editing } = layers;
  useEffect(() => {
    const current = state.current;
    if (!current) return;
    const { L, markers } = current;
    markers.clearLayers();
    for (const point of points) {
      const mark = markOf(point);
      const moving = editing?.id === point.id;
      const marker = L.marker(toLatLngRef.current(moving ? editing.spot : point), {
        icon: pinIcon(L, mark === NO_CREATURE ? "✦" : mark.emoji, moving ? "map-pin map-pin-moving" : "map-pin"),
        draggable: moving,
        keyboard: true,
        title: point.name,
        riseOnHover: true,
      });
      marker.bindTooltip(textElement(point.name), { direction: "top", offset: [0, -30] });
      marker.bindPopup(popupElement(point, mark));
      if (moving) marker.on("dragend", () => latest.current.onEditMove(toSpotRef.current(marker.getLatLng())));
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", `${point.name} (${mark.label})`));
      (marker as Leaflet.Marker & { pointId?: number }).pointId = point.id;
      markers.addLayer(marker);
    }
    if (draft) {
      const marker = L.marker(toLatLngRef.current(draft), {
        icon: pinIcon(L, "＋", "map-pin map-pin-draft"),
        draggable: true,
        title: "Nouveau point",
      });
      marker.on("dragend", () => latest.current.onDraftMove(toSpotRef.current(marker.getLatLng())));
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", "Nouveau point"));
      markers.addLayer(marker);
    }
  }, [points, draft, editing, ready]);

  const api = useRef<{ focus: (point: MapPointView) => void } | null>(null);
  api.current = {
    focus(point) {
      const current = state.current;
      if (!current) return;
      const at = toLatLngRef.current(point);
      current.map.setView(at, Math.max(current.map.getZoom(), current.map.getMinZoom() + 2));
      current.markers.eachLayer((layer) => {
        if ((layer as Leaflet.Marker & { pointId?: number }).pointId === point.id) (layer as Leaflet.Marker).openPopup();
      });
    },
  };
  return api;
}

/** A pin on the map showing `emoji`. The emoji come from lib/creatures.ts, never from a member. */
function pinIcon(L: typeof Leaflet, emoji: string, className: string) {
  return L.divIcon({
    className,
    html: `<span class="map-pin-mark"><span>${emoji}</span></span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -32],
  });
}

/** A text a member typed, as an element, so Leaflet never reads it as HTML. */
function textElement(text: string, tag = "span", className?: string) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

/** What a point's popup says: its creature, name, note and author. */
function popupElement(point: MapPointView, mark: { emoji: string; label: string }) {
  const box = document.createElement("div");
  box.className = "map-popup";
  box.append(
    textElement(`${mark.emoji} ${mark.label}`, "div", "map-popup-creature"),
    textElement(point.name, "strong", "map-popup-name"),
  );
  if (point.notes) box.append(textElement(point.notes, "p", "map-popup-notes"));
  box.append(textElement(`Posé par ${point.author}`, "div", "map-popup-author"));
  return box;
}
