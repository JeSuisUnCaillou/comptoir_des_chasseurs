import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { ShopMember } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { creatureOf, POINT_NAME_MAX, POINT_NOTES_MAX } from "@/lib/creatures";
import { UserError } from "@/lib/errors";
import { MAP_MAX_BYTES, MAP_MAX_SIDE } from "@/lib/shop-map";

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

/** The shop's map image without its bytes (its size and version), or null when it has none yet. */
export async function shopMapInfo(shopId: number) {
  const m = schema.shopMaps;
  const [map] = await getDb()
    .select({ width: m.width, height: m.height, updatedAt: m.updatedAt })
    .from(m)
    .where(eq(m.shopId, shopId))
    .limit(1);
  return map ? { width: map.width, height: map.height, version: map.updatedAt.getTime() } : null;
}

/** The map image of the member's shop, with its bytes, or undefined. */
export async function shopMapImage(shopId: number) {
  const [map] = await getDb()
    .select({ contentType: schema.shopMaps.contentType, data: schema.shopMaps.data })
    .from(schema.shopMaps)
    .where(eq(schema.shopMaps.shopId, shopId))
    .limit(1);
  return map;
}

/**
 * A member sets the image of the shop's map. The page has already shrunk it
 * to a JPEG of at most MAP_MAX_SIDE pixels a side and says its size: anything
 * else is refused, so the database only holds JPEGs of a bounded weight.
 */
export async function saveShopMap(shopId: number, bytes: Uint8Array, width: number, height: number) {
  if (bytes.length === 0) throw new UserError("Choisis une image.");
  if (bytes.length > MAP_MAX_BYTES) throw new UserError("Cette image est trop lourde, même réduite : essaie une image plus petite.");
  if (!JPEG_SIGNATURE.every((b, i) => bytes[i] === b)) throw new UserError("Ce fichier n'est pas une image que la page a pu lire.");
  const side = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAP_MAX_SIDE;
  if (!side(width) || !side(height)) throw new UserError(`L'image doit faire au plus ${MAP_MAX_SIDE} pixels de côté.`);
  const values = { contentType: "image/jpeg", data: Buffer.from(bytes), width, height, updatedAt: new Date() };
  await getDb()
    .insert(schema.shopMaps)
    .values({ shopId, ...values })
    .onConflictDoUpdate({ target: schema.shopMaps.shopId, set: values });
}

/** The points of the shop's map, by name, with their author's name. */
export async function mapPointList(shopId: number) {
  const p = schema.mapPoints;
  return getDb()
    .select({
      id: p.id,
      name: p.name,
      creature: p.creature,
      notes: p.notes,
      x: p.x,
      y: p.y,
      author: schema.members.name,
    })
    .from(p)
    .innerJoin(schema.members, eq(schema.members.id, p.memberId))
    .where(eq(p.shopId, shopId))
    .orderBy(asc(sql`lower(${p.name})`), asc(p.id));
}

export type MapPointEntry = Awaited<ReturnType<typeof mapPointList>>[number];

export type MapPointValues = { name: string; creature: string | null; notes: string; x: number; y: number };

/** The point's values as a member typed them, checked; throws UserError when one is wrong. */
function checked(values: MapPointValues): MapPointValues {
  const name = values.name.trim();
  if (!name) throw new UserError("Donne un nom au point.");
  if (name.length > POINT_NAME_MAX) throw new UserError(`Le nom dépasse ${POINT_NAME_MAX} caractères.`);
  if (values.notes.length > POINT_NOTES_MAX) throw new UserError(`La note dépasse ${POINT_NOTES_MAX} caractères.`);
  if (values.creature !== null && !creatureOf(values.creature)) throw new UserError("Choisis une créature de la liste.");
  const inside = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!inside(values.x) || !inside(values.y)) throw new UserError("Clique sur la carte pour placer le point.");
  return { ...values, name };
}

type Actor = Pick<ShopMember, "id" | "shopId">;

/** Any member puts a point on the shop's map. */
export async function addMapPoint(member: Actor, values: MapPointValues) {
  await getDb()
    .insert(schema.mapPoints)
    .values({ ...checked(values), shopId: member.shopId, memberId: member.id });
}

/** Any member renames, reclasses or moves a point of the shop's map. */
export async function updateMapPoint(member: Actor, id: number, values: MapPointValues) {
  const p = schema.mapPoints;
  const updated = await getDb()
    .update(p)
    .set(checked(values))
    .where(and(eq(p.id, id), eq(p.shopId, member.shopId)))
    .returning({ id: p.id });
  if (updated.length === 0) throw new UserError("Ce point n'est plus sur la carte.");
}

/** Any member removes a point of the shop's map. */
export async function removeMapPoint(member: Actor, id: number) {
  const p = schema.mapPoints;
  await getDb()
    .delete(p)
    .where(and(eq(p.id, id), eq(p.shopId, member.shopId)));
}
