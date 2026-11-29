import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { ShopMember } from "@/lib/auth/session";
import { getDb, schema, type Tx } from "@/lib/db";
import { creatureOf, POINT_NAME_MAX } from "@/lib/creatures";
import { UserError } from "@/lib/errors";
import { BUILTIN_MAPS, MAP_MAX_BYTES, MAP_MAX_SIDE, MAP_NAME_MAX, type BuiltinMap } from "@/lib/shop-map";

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

type Actor = Pick<ShopMember, "id" | "shopId">;

/** The maps of the shop, oldest first, without their bytes. */
export async function shopMapList(shopId: number) {
  const m = schema.shopMaps;
  const maps = await getDb()
    .select({ id: m.id, name: m.name, builtin: m.builtin, width: m.width, height: m.height, updatedAt: m.updatedAt })
    .from(m)
    .where(eq(m.shopId, shopId))
    .orderBy(asc(m.createdAt), asc(m.id));
  return maps.map(({ updatedAt, ...map }) => ({ ...map, version: updatedAt.getTime() }));
}

export type ShopMapEntry = Awaited<ReturnType<typeof shopMapList>>[number];

/** The uploaded image of a map of the shop, with its bytes, or undefined. */
export async function shopMapImage(shopId: number, mapId: number) {
  const m = schema.shopMaps;
  const [map] = await getDb()
    .select({ contentType: m.contentType, data: m.data })
    .from(m)
    .where(and(eq(m.id, mapId), eq(m.shopId, shopId)))
    .limit(1);
  return map?.data && map.contentType ? { contentType: map.contentType, data: map.data } : undefined;
}

/** Gives a shop the maps the app ships (a new shop, inside its opening transaction). */
export async function insertBuiltinMaps(tx: Tx, shopId: number) {
  for (const [key, map] of Object.entries(BUILTIN_MAPS)) {
    await tx.insert(schema.shopMaps).values({ shopId, name: map.name, builtin: key as BuiltinMap, width: map.width, height: map.height });
  }
}

/** A map's name as typed, checked. */
function mapName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new UserError("Donne un nom à la carte.");
  if (trimmed.length > MAP_NAME_MAX) throw new UserError(`Le nom de la carte dépasse ${MAP_NAME_MAX} caractères.`);
  return trimmed;
}

/**
 * An uploaded image, checked. The page has already shrunk it to a JPEG of at
 * most MAP_MAX_SIDE pixels a side and says its size: anything else is refused,
 * so the database only holds JPEGs of a bounded weight.
 */
function mapImage(bytes: Uint8Array, width: number, height: number) {
  if (bytes.length === 0) throw new UserError("Choisis une image.");
  if (bytes.length > MAP_MAX_BYTES) throw new UserError("Cette image est trop lourde, même réduite : essaie une image plus petite.");
  if (!JPEG_SIGNATURE.every((b, i) => bytes[i] === b)) throw new UserError("Ce fichier n'est pas une image que la page a pu lire.");
  const side = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAP_MAX_SIDE;
  if (!side(width) || !side(height)) throw new UserError(`L'image doit faire au plus ${MAP_MAX_SIDE} pixels de côté.`);
  return { contentType: "image/jpeg", data: Buffer.from(bytes), width, height };
}

/** Any member adds a map to the shop, with its name and image. Returns its id. */
export async function addShopMap(member: Actor, name: string, bytes: Uint8Array, width: number, height: number) {
  const values = { name: mapName(name), ...mapImage(bytes, width, height) };
  const [map] = await getDb()
    .insert(schema.shopMaps)
    .values({ shopId: member.shopId, ...values })
    .returning({ id: schema.shopMaps.id });
  return map.id;
}

/**
 * Any member renames a map of the shop, and may give it another image: its
 * points keep their place, in proportion of the image.
 */
export async function updateShopMap(
  member: Actor,
  mapId: number,
  name: string,
  image: { bytes: Uint8Array; width: number; height: number } | null,
) {
  const m = schema.shopMaps;
  const values = image
    ? { name: mapName(name), builtin: null, updatedAt: new Date(), ...mapImage(image.bytes, image.width, image.height) }
    : { name: mapName(name) };
  const updated = await getDb()
    .update(m)
    .set(values)
    .where(and(eq(m.id, mapId), eq(m.shopId, member.shopId)))
    .returning({ id: m.id });
  if (updated.length === 0) throw new UserError("Cette carte n'existe plus.");
}

/** Any member removes a map of the shop, with its points. */
export async function removeShopMap(member: Actor, mapId: number) {
  const m = schema.shopMaps;
  await getDb()
    .delete(m)
    .where(and(eq(m.id, mapId), eq(m.shopId, member.shopId)));
}

/** The points of a map of the shop, by name, with their author's name. */
export async function mapPointList(shopId: number, mapId: number) {
  const p = schema.mapPoints;
  return getDb()
    .select({ id: p.id, name: p.name, creature: p.creature, x: p.x, y: p.y, author: schema.members.name })
    .from(p)
    .innerJoin(schema.members, eq(schema.members.id, p.memberId))
    .where(and(eq(p.shopId, shopId), eq(p.mapId, mapId)))
    .orderBy(asc(sql`lower(${p.name})`), asc(p.id));
}

export type MapPointEntry = Awaited<ReturnType<typeof mapPointList>>[number];

export type MapPointValues = { name: string; creature: string | null; x: number; y: number };

/** The point's values as a member typed them, checked; throws UserError when one is wrong. */
function checked(values: MapPointValues): MapPointValues {
  const name = values.name.trim();
  if (!name) throw new UserError("Donne un nom au point.");
  if (name.length > POINT_NAME_MAX) throw new UserError(`Le nom dépasse ${POINT_NAME_MAX} caractères.`);
  if (values.creature !== null && !creatureOf(values.creature)) throw new UserError("Choisis une créature de la liste.");
  const inside = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!inside(values.x) || !inside(values.y)) throw new UserError("Clique sur la carte pour placer le point.");
  return { ...values, name };
}

/** Any member puts a point on a map of the shop. */
export async function addMapPoint(member: Actor, mapId: number, values: MapPointValues) {
  const point = checked(values);
  const m = schema.shopMaps;
  const [map] = await getDb()
    .select({ id: m.id })
    .from(m)
    .where(and(eq(m.id, mapId), eq(m.shopId, member.shopId)));
  if (!map) throw new UserError("Cette carte n'existe plus.");
  await getDb()
    .insert(schema.mapPoints)
    .values({ ...point, mapId, shopId: member.shopId, memberId: member.id });
}

/** Any member renames, reclasses or moves a point of the shop's maps. */
export async function updateMapPoint(member: Actor, id: number, values: MapPointValues) {
  const p = schema.mapPoints;
  const updated = await getDb()
    .update(p)
    .set(checked(values))
    .where(and(eq(p.id, id), eq(p.shopId, member.shopId)))
    .returning({ id: p.id });
  if (updated.length === 0) throw new UserError("Ce point n'est plus sur la carte.");
}

/** Any member removes a point of the shop's maps. */
export async function removeMapPoint(member: Actor, id: number) {
  const p = schema.mapPoints;
  await getDb()
    .delete(p)
    .where(and(eq(p.id, id), eq(p.shopId, member.shopId)));
}
