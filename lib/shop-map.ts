/**
 * The image of a shop's map, shared by the page that shrinks the uploaded
 * image and the service that stores it. Pure: usable from client components.
 */

/** Longest side of a stored map, in pixels: enough to read its roads and names zoomed in. */
export const MAP_MAX_SIDE = 4096;

/**
 * Heaviest stored map, in bytes. The upload goes through a Server Action,
 * whose body Vercel caps at 4.5 MB (next.config.ts allows 4 MB).
 */
export const MAP_MAX_BYTES = 3_500_000;

/** Where the map image of the shop `slug` is served; `version` changes with each upload. */
export function shopMapImagePath(slug: string, version: number) {
  return `/${slug}/carte/image?v=${version}`;
}
