"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { Lock, Pencil } from "lucide-react";
import { startTransition, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { editPoint } from "@/app/[boutique]/carte/actions";
import { creatureChoice, PlaceSymbol } from "@/components/choice-mark";
import { drawnMarkOf } from "@/lib/creature-marks";
import { MapFilter } from "@/components/map-filter";
import { EditPointCard, NewPointCard, PointInfoCard, type MapPointView, type Spot } from "@/components/map-point-cards";
import { AUTO_LOCK_MINUTES, useAutoLock } from "@/components/use-auto-lock";
import { countedName, NO_CREATURE, pointTitle, type Creature } from "@/lib/creatures";
import { PLACES, placeOf, placeValue, type Place } from "@/lib/places";


export type MapImage = { src: string; width: number; height: number };

/**
 * What the card over the map is doing: placing a new point, or editing one
 * (unlocked), or saying who made one (locked).
 */
type Editor = { kind: "new"; spot: Spot } | { kind: "edit"; id: number; spot: Spot } | { kind: "info"; id: number };

/** The filter's key for the points that are neither a creature nor a place. */
const NONE = "aucune";

/**
 * A map of the shop: its image, which one zooms and drags, with the points the
 * members put on it and a filter by creature or place. It opens locked: it only zooms
 * and drags, so nothing changes by mistake, and a click on a point says who
 * made it; « Modifier la carte » unlocks it.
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
  heading,
  action,
}: {
  mapId: number;
  image: MapImage;
  points: MapPointView[];
  creatures: Creature[];
  /** The page's title and its maps' tabs, at the start of the bar above the map. */
  heading?: ReactNode;
  /** A link out of the map, in the bar after the maps' tabs (« Déposer du stock »). */
  action?: ReactNode;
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
  // The filter's keys for a point: its creature's id, or its place's value and the ids of the creatures it holds, or NONE.
  const keysOf = (point: MapPointView) => {
    const place = placeOf(point.place);
    if (!place) return [String(creatureOf(point)?.id ?? NONE)];
    return [placeValue(place), ...point.dwellers.filter((d) => byId.has(d.creatureId)).map((d) => String(d.creatureId))];
  };
  // The creatures and places the map holds, with how many points each (a place counts for each of its creatures).
  const counts = new Map<string, number>();
  for (const p of points) for (const key of keysOf(p)) counts.set(key, (counts.get(key) ?? 0) + 1);
  const filterOptions = [
    ...creatures.map(creatureChoice),
    ...PLACES.map((p) => ({ id: placeValue(p), name: p.name, mark: <PlaceSymbol place={p} /> })),
    { id: NONE, name: `${NO_CREATURE.emoji} ${NO_CREATURE.name}`, mark: NO_CREATURE.emoji, label: NO_CREATURE.name },
  ]
    .filter((o) => counts.has(o.id))
    .map((o) => ({ ...o, count: counts.get(o.id)! }));
  // A kind with no point left (its last one removed or reclassed) leaves the filter.
  const filter = chosenFilter.filter((key) => counts.has(key));
  if (filter.length !== chosenFilter.length) setFilter(filter);
  const filterKey = filter.join(" ");
  const visible = filter.length === 0 ? points : points.filter((p) => keysOf(p).some((key) => filter.includes(key)));
  const edited = editor?.kind === "edit" ? points.find((p) => p.id === editor.id) : undefined;
  const described = editor?.kind === "info" ? points.find((p) => p.id === editor.id) : undefined;
  // The point being edited stays on the map whatever the filter.
  const shown = useMemo(
    () => {
      const list = edited && !visible.includes(edited) ? [...visible, edited] : visible;
      return list.map((p) => {
        const dwellers = p.dwellers.flatMap((d) => {
          const creature = byId.get(d.creatureId);
          return creature ? [{ creature, quantity: d.quantity }] : [];
        });
        return {
          ...p,
          title: titleOf(p),
          mark: creatureOf(p),
          placeMark: placeOf(p.place),
          dwellerLines: dwellers.map(({ creature, quantity }) => countedName(creature, quantity)),
          dwellerTotal: dwellers.reduce((n, d) => n + (d.quantity ?? 0), 0),
          // Under a filter by creature, a place shows those of its creatures that the filter asks for.
          dwellerMarks: dwellers.filter(({ creature }) => filter.includes(String(creature.id))),
        };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, filterKey, edited, byId],
  );

  const frame = useRef<HTMLDivElement>(null);
  useMap(frame, image, {
    points: shown,
    // The card saying who made a point moves no pin: the pins stay as drawn, with the tooltip the click opened.
    editor: editor?.kind === "info" ? null : editor,
    redraw,
    unlocked,
    onMapClick: (spot, at) => {
      if (!unlocked) {
        setEditor(null);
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
      setNotice(null);
      setLockedAt(null);
      if (!unlocked) return setEditor({ kind: "info", id: point.id });
      setEditor({ kind: "edit", id: point.id, spot: { x: point.x, y: point.y } });
    },
    onMove: (spot) => setEditor((current) => (current && current.kind !== "info" ? { ...current, spot } : current)),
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
        {heading}
        {action}
        {/* Both lines take their room, the other one hidden: the bar keeps its height when the map locks or unlocks. */}
        <p className="small muted map-help">
          <span className={unlocked ? "map-help-off" : undefined}>
            {points.length} {points.length > 1 ? "points" : "point"}. Un lieu manque ou te semble faux ? Corrige-le.
          </span>
          <span className={unlocked ? undefined : "map-help-off"}>Clique pour ajouter ou modifier un point.</span>
        </p>
        <MapFilter options={filterOptions} total={points.length} chosen={filter} onChange={setFilter} />
      </div>
      <div className="map-stage">
        <div
          ref={frame}
          className="map-frame"
          data-testid="carte"
          // The image's proportions, which the frame keeps on a phone (globals.css).
          style={{ "--map-ratio": `${image.width} / ${image.height}` } as CSSProperties}
        />
        <button
          className={unlocked ? "btn btn-small map-lock" : "btn btn-small btn-primary map-lock"}
          type="button"
          onClick={() => setLock(!unlocked)}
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
        {described && (
          <PointInfoCard
            key={described.id}
            point={described}
            title={titleOf(described)}
            creatures={creatures}
            // Unlocks the map, as « Modifier la carte » does, with this point's card open to change it.
            onEdit={() => {
              setLock(true);
              setEditor({ kind: "edit", id: described.id, spot: { x: described.x, y: described.y } });
            }}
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

/**
 * A point as drawn: with what it is called and its creature, if any; a
 * place, with its creatures (a line each, how many in all, and those the
 * filter asks for).
 */
type DrawnPoint = MapPointView & {
  title: string;
  mark: Creature | undefined;
  placeMark: Place | undefined;
  dwellerLines: string[];
  dwellerTotal: number;
  dwellerMarks: { creature: Creature; quantity: number | null }[];
};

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
      // The whole image, or, when the frame's shape is close to it, the frame filled edge to edge (Caillou, 2026-12-03).
      const fit = initialZoom(el.clientWidth, el.clientHeight, width, height);
      map.setMinZoom(fit.whole - 0.5);
      map.setMaxZoom(fit.whole + 5);
      // Exactly that zoom, not rounded to a quarter: the buttons and the wheel round it afterwards.
      map.options.zoomSnap = 0;
      map.setView(bounds.getCenter(), fit.zoom, { animate: false });
      map.options.zoomSnap = 0.25;
      // The frame changes size with the window: the map follows.
      resized = new ResizeObserver(() => map.invalidateSize());
      resized.observe(el);
      map.on("click", (event: Leaflet.LeafletMouseEvent) => {
        const spot = convert.current.toSpot(event.latlng);
        latest.current.onMapClick(spot, { x: event.containerPoint.x, y: event.containerPoint.y });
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
          ? placeIcon(L, point, moving ? "map-place map-place-moving" : "map-place")
          : pinIcon(L, point.mark?.emoji ?? NO_CREATURE.emoji, moving ? "map-pin map-pin-moving" : "map-pin", point.quantity),
        draggable: unlocked,
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: moving ? 1000 : 0,
      });
      const title = point.title;
      const label = textElement(title);
      // A place shows its name beside its symbol, as those drawn on the map do; a pin, on hover.
      // On hover, a place lists its creatures under its name.
      if (point.dwellerLines.length > 0) {
        marker.on("mouseover", () => {
          label.replaceChildren(textElement(title), ...point.dwellerLines.map((line) => textElement(line, "map-place-dweller-line")));
          marker.getTooltip()?.getElement()?.classList.add("map-place-label-open");
          marker.getTooltip()?.update();
        });
        marker.on("mouseout", () => {
          label.replaceChildren(document.createTextNode(title));
          marker.getTooltip()?.getElement()?.classList.remove("map-place-label-open");
          marker.getTooltip()?.update();
        });
      }
      marker.bindTooltip(
        label,
        point.placeMark
          ? // Clear of the count on the symbol's shoulder, when it has one.
            { permanent: true, direction: "right", offset: [point.dwellerTotal > 0 ? 24 : 12, 0], className: "map-place-label" }
          : { direction: "top", offset: [0, -30] },
      );
      // Locked, a click opens a card saying who made it; unlocked, the card that changes it.
      marker.on("click", () => latest.current.onPointClick(point));
      marker.on("dragend", () => latest.current.onDrag(point, convert.current.toSpot(marker.getLatLng())));
      const named = point.dwellerLines.length > 0 ? `${title} : ${point.dwellerLines.join(", ")}` : title;
      marker.on("add", () => marker.getElement()?.setAttribute("aria-label", named));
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
 * The zoom showing the whole image in a frame (Leaflet's simple projection: 1
 * pixel of the image at zoom 0), and the one the map opens at: the frame
 * filled, cutting off a little of the image, when no more than a third of it
 * falls outside; the whole image otherwise (a tall phone and a wide map).
 */
function initialZoom(frameWidth: number, frameHeight: number, width: number, height: number) {
  const contain = Math.min(frameWidth / width, frameHeight / height);
  const cover = Math.max(frameWidth / width, frameHeight / height);
  const whole = Math.log2(contain);
  return { whole, zoom: cover / contain <= 1.5 ? Math.log2(cover) : whole };
}

/**
 * A pin on the map showing `emoji`, or the mark drawn for the app it names,
 * with how many creatures when counted. A member typed the emoji (the shop's
 * creatures), so it is escaped; a drawn mark's SVG is ours.
 */
function pinIcon(L: typeof Leaflet, emoji: string, className: string, quantity?: number | null) {
  const count = quantity ? `<span class="map-pin-count">${Math.trunc(Number(quantity))}</span>` : "";
  return L.divIcon({
    className,
    html: `<span class="map-pin-mark"><span>${markHtml(emoji)}</span></span>${count}`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  });
}

/** A text a member typed, as an element, so Leaflet never reads it as HTML. */
function textElement(text: string, className?: string) {
  const el = document.createElement("span");
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

/** A creature's mark as HTML: the app's drawing its emoji field names (our SVG), or the emoji a member typed, escaped. */
function markHtml(emoji: string) {
  return drawnMarkOf(emoji)?.svg ?? escapeHtml(emoji);
}

/** A text as HTML that shows it as is. */
function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

/**
 * A place's symbol on the map, with how many creatures it holds in all on
 * its shoulder, or, under a filter by creature, those the filter asks for
 * below it, each with its mark and its count. The symbols are drawn in
 * lib/places.ts; a creature's emoji is typed by a member, so it is escaped.
 */
function placeIcon(L: typeof Leaflet, point: DrawnPoint, className: string) {
  const marks = point.dwellerMarks.map(
    ({ creature, quantity }) =>
      `<span class="map-place-dweller">${markHtml(creature.emoji)}${quantity ? `<b>${Math.trunc(Number(quantity))}</b>` : ""}</span>`,
  );
  const extra =
    marks.length > 0
      ? `<span class="map-place-dwellers">${marks.join("")}</span>`
      : point.dwellerTotal > 0
        ? `<span class="map-pin-count map-place-count">${Math.trunc(point.dwellerTotal)}</span>`
        : "";
  return L.divIcon({
    className,
    html: `<span class="map-place-mark">${point.placeMark!.svg}</span>${extra}`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
