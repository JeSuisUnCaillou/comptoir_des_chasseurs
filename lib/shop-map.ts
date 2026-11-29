/**
 * The maps of a shop: the images the app ships, and the limits of an uploaded
 * one, shared by the page that shrinks it and the service that stores it.
 * Pure: usable from client components.
 */

/** Longest side of a stored map, in pixels: enough to read its roads and names zoomed in. */
export const MAP_MAX_SIDE = 4096;

/**
 * Heaviest stored map, in bytes. The upload goes through a Server Action,
 * whose body Vercel caps at 4.5 MB (next.config.ts allows 4 MB).
 */
export const MAP_MAX_BYTES = 3_500_000;

/** The longest name of a map. */
export const MAP_NAME_MAX = 40;

/**
 * The maps the app ships in public/cartes/, by the key a shop's map stores in
 * `builtin`. Every shop gets them (migration 0037, and lib/shop-maps.ts insertBuiltinMaps when
 * one opens; migration 0040 for Bruma). Bordeciel: UESP's road map
 * (SR-map-Roadmap.png), in the public domain. Bruma: the region around it on
 * UESP's Beyond Skyrim map, which Caillou captured (2026-11-29).
 */
export const BUILTIN_MAPS = {
  bordeciel: { name: "Bordeciel", src: "/cartes/bordeciel.png", width: 3150, height: 2190 },
  bruma: { name: "Bruma", src: "/cartes/bruma.jpg", width: 1664, height: 883 },
} as const;

export type BuiltinMap = keyof typeof BUILTIN_MAPS;

/** Where the image of a map is served: the shipped file, or its uploaded image whose `version` changes with each upload. */
export function mapImageSrc(slug: string, map: { id: number; builtin: string | null; version: number }) {
  const shipped = map.builtin ? BUILTIN_MAPS[map.builtin as BuiltinMap] : undefined;
  return shipped ? shipped.src : `/${slug}/carte/${map.id}/image?v=${map.version}`;
}
