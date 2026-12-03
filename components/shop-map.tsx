"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { Lock, Pencil } from "lucide-react";
import { startTransition, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { editPoint } from "@/app/[boutique]/carte/actions";
import { MapFilter } from "@/components/map-filter";
import { EditPointCard, NewPointCard, type MapPointView, type Spot } from "@/components/map-point-cards";
import { AUTO_LOCK_MINUTES, useAutoLock } from "@/components/use-auto-lock";
import { NO_CREATURE, pointTitle, type Creature } from "@/lib/creatures";
import { clusterByDistance } from "@/lib/map-clusters";
import { PLACES, placeOf, placeValue, type Place } from "@/lib/places";


export type MapImage = { src: string; width: number; height: number };

/** What the card over the map is doing: placing a new point, or editing one. */
type Editor = { kind: "new"; spot: Spot } | { kind: "edit"; id: number; spot: Spot };

/** The filter's key for the points that are neither a creature nor a place. */
const NONE = "aucune";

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
  const [lockedAt, setLockedAt] = useState<{ style: CSSProperties; n: number } | null>(null);
  // The pointer on that message keeps it on screen, to be clicked.
  const [hintHovered, setHintHovered] = useState(false);
  // The creature of the last point added: the next one likely shares it.
  const [lastCreature, setLastCreature] = useState("");
  // Bumped to draw the pins again from the points, as after a refused move.
  const [redraw, setRedraw] = useState(0);

  const byId = useMemo(() => new Map(creatures.map((c) => [c.id, c])), [creatures]);
  const creatureOf = (point: MapPointView) => (point.creatureId === null ? undefined : byId.get(point.creatureId));
  const titleOf = (point: MapPointView) => pointTitle(point, creatureOf(point), placeOf(point.place));
  // The filter's key for a point: its creature's id, its place's value, or NONE.
  const keyOf = (point: MapPointView) => {
    const place = placeOf(point.place);
    return place ? placeValue(place) : String(creatureOf(point)?.id ?? NONE);
  };
  // The creatures and places the map holds, with how many points each.
  const counts = new Map<string, number>();
  for (const p of points) counts.set(keyOf(p), (counts.get(keyOf(p)) ?? 0) + 1);
  const filterOptions = [
    ...creatures.map((c) => ({ key: String(c.id), label: `${c.emoji} ${c.name}` })),
    ...PLACES.map((p) => ({ key: placeValue(p), label: p.name })),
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
        // By the cursor, inside the frame: the point of the message as far along it
        // as the click is along the frame sits under the cursor; above it near the bottom.
        // No wider than the map, so that it stays inside it wherever the click was.
        const width = frame.current?.clientWidth || 1;
        const height = frame.current?.clientHeight ?? 0;
        const style: CSSProperties = {
          left: at.x + (frame.current?.clientLeft ?? 0),
          maxWidth: width,
          transform: `translateX(-${(at.x / width) * 100}%)`,
          ...(at.y > height - 50 ? { bottom: height - at.y + 14 } : { top: at.y + 14 }),
        };
        setLockedAt((last) => ({ style, n: (last?.n ?? 0) + 1 }));
        return;
      }
      // Beside the image, nothing to place.
      if (!(spot.x > 0 && spot.x < 1 && spot.y > 0 && spot.y < 1)) return;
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

  // Said beside the click for a moment, then gone, unless the pointer is on it.
  useEffect(() => {
    if (!lockedAt || hintHovered) return;
    const timer = window.setTimeout(() => setLockedAt(null), 2000);
    return () => window.clearTimeout(timer);
  }, [lockedAt, hintHovered]);

  // Left unlocked with nothing done on the page for a while, the map locks itself:
  // a member who comes back to it moves nothing by mistake.
  useAutoLock(unlocked, () => {
    setUnlocked(false);
    setEditor(null);
    setNotice({ ok: true, message: `Carte verrouillée après ${AUTO_LOCK_MINUTES} minutes sans activité.` });
  });

  function setLock(unlock: boolean) {
    setEditor(null);
    setNotice(null);
    setLockedAt(null);
    setHintHovered(false);
    setUnlocked(unlock);
  }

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
              ? "Clique pour ajouter ou modifier un point."
              : "Un lieu manque ou te semble faux ? Corrige-le."}
          </p>
          <button
            className={unlocked ? "btn" : "btn btn-primary map-unlock"}
            type="button"
            onClick={() => setLock(!unlocked)}
          >
            {unlocked ? (
              <>
                <Lock size={16} /> Verrouiller la carte
              </>
            ) : (
              <>
                <Pencil size={16} /> Modifier la carte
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
          // A click on the message unlocks the map, as « Modifier la carte » does.
          <p key={lockedAt.n} className="map-locked-hint small" role="status" style={lockedAt.style}>
            <button
              type="button"
              onClick={() => setLock(true)}
              onMouseEnter={() => setHintHovered(true)}
              onMouseLeave={() => setHintHovered(false)}
            >
              <Lock size={12} /> <span className="map-locked-unlock">Déverrouiller la carte</span>
            </button>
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

/** A point as drawn: with what it is called and its creature, if any. */
type DrawnPoint = MapPointView & { title: string; mark: Creature | undefined; placeMark: Place | undefined };

type MapLayers = {
  points: DrawnPoint[];
  editor: Editor | null;
  redraw: number;
  unlocked: boolean;
  /** `spot` may be beside the image; `at`: where the click was, in pixels from the frame's top left corner. */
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
  // Bumped at the end of each zoom: the points too close to tell apart group again.
  const [zoomed, setZoomed] = useState(0);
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
        latest.current.onMapClick(spot, { x: event.containerPoint.x, y: event.containerPoint.y });
      });
      map.on("zoomend", () => setZoomed((n) => n + 1));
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
    const { L, map, markers } = current;
    markers.clearLayers();
    const { toLatLng, toSpot } = convert.current;

    function drawPoint(point: DrawnPoint, at: Leaflet.LatLngExpression, moving = false) {
      const marker = L.marker(at, {
        icon: point.placeMark
          ? placeIcon(L, point.placeMark, moving ? "map-place map-place-moving" : "map-place")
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
      marker.on("dragend", () => latest.current.onDrag(point, toSpot(marker.getLatLng())));
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", title));
      markers.addLayer(marker);
    }

    // Points too close to tell apart at this zoom are drawn as one group, as on
    // the usual online maps: a bubble with how many points it holds, at their
    // average place, and beside it the icons of what they are. A click zooms in
    // until they part. At the deepest zoom, those still together spread around
    // their place, a thin line to where each really is.
    const zoom = map.getZoom();
    const deepest = zoom >= map.getMaxZoom();
    const movingId = editor?.kind === "edit" ? editor.id : null;
    const located = points
      .filter((p) => p.id !== movingId)
      .map((point) => {
        const at = map.project(toLatLng(point), zoom);
        return { point, x: at.x, y: at.y };
      });
    for (const group of clusterByDistance(located)) {
      if (group.length === 1) {
        drawPoint(group[0].point, toLatLng(group[0].point));
        continue;
      }
      const cx = group.reduce((sum, g) => sum + g.x, 0) / group.length;
      const cy = group.reduce((sum, g) => sum + g.y, 0) / group.length;
      if (deepest) {
        const radius = Math.max(30, (group.length * 38) / (2 * Math.PI));
        group.forEach(({ point }, i) => {
          const angle = (i * 2 * Math.PI) / group.length - Math.PI / 2;
          const spread = map.unproject([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)], zoom);
          markers.addLayer(L.polyline([toLatLng(point), spread], { className: "map-spread-line", interactive: false }));
          drawPoint(point, spread);
        });
        continue;
      }
      const members = group.map((g) => g.point);
      const label = `${members.length} points : ${members.map((p) => p.title).join(", ")}`;
      const marker = L.marker(map.unproject([cx, cy], zoom), {
        icon: clusterIcon(L, members),
        keyboard: true,
        riseOnHover: true,
      });
      marker.bindTooltip(listElement(members.map((p) => p.title)), { direction: "top", offset: [0, -18] });
      marker.on("click", () => {
        // As the usual online maps do: in until its points fill the frame, at least one step closer.
        const bounds = L.latLngBounds(members.map((p) => toLatLng(p)));
        const fit = map.getBoundsZoom(bounds, false, L.point(80, 80));
        map.setView(bounds.getCenter(), Math.min(map.getMaxZoom(), Math.max(fit, zoom + 1)));
      });
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", label));
      markers.addLayer(marker);
    }
    const moved = points.find((p) => p.id === movingId);
    if (moved && editor?.kind === "edit") drawPoint(moved, toLatLng(editor.spot), true);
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
  }, [points, editor, redraw, unlocked, ready, zoomed]);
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

/** At most this many icons beside a group; the others are counted in the last one. */
const CLUSTER_CELLS = 12;

/**
 * A group of points: a bubble with how many, and beside it a grid with an icon
 * per kind of point (a creature, a place, or neither), with how many creatures
 * the points count, or how many points when there is no count.
 */
function clusterIcon(L: typeof Leaflet, points: DrawnPoint[]) {
  const kinds = new Map<string, { html: string; place: boolean; points: number; quantity: number }>();
  for (const p of points) {
    const key = p.placeMark ? `lieu:${p.placeMark.key}` : `creature:${p.mark?.id ?? ""}`;
    const kind = kinds.get(key) ?? {
      html: p.placeMark ? p.placeMark.svg : `<span class="map-cluster-emoji">${escapeHtml(p.mark?.emoji ?? NO_CREATURE.emoji)}</span>`,
      place: !!p.placeMark,
      points: 0,
      quantity: 0,
    };
    kind.points += 1;
    kind.quantity += p.quantity ?? 0;
    kinds.set(key, kind);
  }
  const all = [...kinds.values()];
  const shown = all.length > CLUSTER_CELLS ? all.slice(0, CLUSTER_CELLS - 1) : all;
  const cells = shown.map((k) => {
    const count = !k.place && k.quantity > 0 ? String(k.quantity) : k.points > 1 ? `×${k.points}` : "";
    const badge = count ? `<span class="map-cluster-badge">${count}</span>` : "";
    return `<span class="map-cluster-cell">${k.html}${badge}</span>`;
  });
  if (shown.length < all.length) cells.push(`<span class="map-cluster-cell map-cluster-more">+${all.length - shown.length}</span>`);
  const columns = Math.min(cells.length, 3);
  return L.divIcon({
    className: "map-cluster",
    html: `<span class="map-cluster-count">${points.length}</span><span class="map-cluster-grid" style="grid-template-columns: repeat(${columns}, 24px)">${cells.join("")}</span>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

/** Texts members typed, one per line, as an element, so Leaflet never reads them as HTML. */
function listElement(texts: string[]) {
  const el = document.createElement("span");
  el.className = "map-cluster-list";
  for (const text of texts) el.appendChild(textElement(text));
  return el;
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
 * A place's symbol on the map (a place counts no creatures). The symbols are
 * drawn in lib/places.ts, never typed by a member.
 */
function placeIcon(L: typeof Leaflet, place: Place, className: string) {
  return L.divIcon({
    className,
    html: `<span class="map-place-mark">${place.svg}</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
