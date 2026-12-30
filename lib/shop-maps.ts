import "server-only";
import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { ShopMember } from "@/lib/auth/session";
import { byName, getDb, isUniqueViolation, schema, type Tx } from "@/lib/db";
import {
  CREATURE_EMOJI_MAX,
  CREATURE_GROUPS,
  CREATURE_NAME_MAX,
  DEFAULT_CREATURES,
  POINT_NAME_MAX,
  POINT_QUANTITY_MAX,
  type Creature,
  type CreatureGroup,
  type Dweller,
} from "@/lib/creatures";
import { drawnMarkCode, drawnMarkOf } from "@/lib/creature-marks";
import { UserError } from "@/lib/errors";
import { placeOf } from "@/lib/places";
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

/** How many of a point's latest contributors, besides its author, the map names. */
export const POINT_CONTRIBUTORS_SHOWN = 2;

/**
 * The points of a map of the shop, with their author's name and the names of
 * the latest members who changed or moved them since, latest first.
 */
export async function mapPointList(shopId: number, mapId: number) {
  const p = schema.mapPoints;
  const c = schema.mapPointContributions;
  const d = schema.mapPointCreatures;
  const [points, contributions, dwelling] = await Promise.all([
    mapPointRows(shopId, mapId),
    getDb()
      .select({ pointId: c.pointId, name: schema.members.name })
      .from(c)
      .innerJoin(p, eq(p.id, c.pointId))
      .innerJoin(schema.members, eq(schema.members.id, c.memberId))
      .where(and(eq(p.shopId, shopId), eq(p.mapId, mapId), ne(c.memberId, p.memberId)))
      .orderBy(desc(c.changedAt)),
    getDb()
      .select({ pointId: d.pointId, creatureId: d.creatureId, quantity: d.quantity })
      .from(d)
      .innerJoin(p, eq(p.id, d.pointId))
      .innerJoin(schema.mapCreatures, eq(schema.mapCreatures.id, d.creatureId))
      .where(and(eq(p.shopId, shopId), eq(p.mapId, mapId)))
      // A place lists its creatures by name, the same way at each visit.
      .orderBy(byName(schema.mapCreatures.name)),
  ]);
  const contributors = new Map<number, string[]>();
  for (const { pointId, name } of contributions) {
    const names = contributors.get(pointId) ?? [];
    if (names.length < POINT_CONTRIBUTORS_SHOWN) contributors.set(pointId, [...names, name]);
  }
  const dwellers = new Map<number, Dweller[]>();
  for (const { pointId, ...dweller } of dwelling) dwellers.set(pointId, [...(dwellers.get(pointId) ?? []), dweller]);
  return points.map((point) => ({
    ...point,
    contributors: contributors.get(point.id) ?? [],
    dwellers: dwellers.get(point.id) ?? [],
  }));
}

function mapPointRows(shopId: number, mapId: number) {
  const p = schema.mapPoints;
  return getDb()
    .select({
      id: p.id,
      name: p.name,
      creatureId: p.creatureId,
      quantity: p.quantity,
      place: p.place,
      x: p.x,
      y: p.y,
      author: schema.members.name,
    })
    .from(p)
    .innerJoin(schema.members, eq(schema.members.id, p.memberId))
    .where(and(eq(p.shopId, shopId), eq(p.mapId, mapId)))
    .orderBy(asc(p.id));
}

export type MapPointEntry = Awaited<ReturnType<typeof mapPointList>>[number];

export type MapPointValues = {
  name: string;
  creatureId: number | null;
  quantity: number | null;
  place: string | null;
  x: number;
  y: number;
  /** The creatures of a place; undefined keeps those it has (a point moved by dragging). */
  dwellers?: Dweller[];
};

/**
 * The point's values as a member typed them, checked; throws UserError when
 * one is wrong. A point is a creature with how many of them, or a kind of
 * place, never both, and may have a name; with neither, the name is needed.
 */
async function checked(shopId: number, values: MapPointValues): Promise<MapPointValues> {
  const name = values.name.trim();
  // Only a place lists creatures: anything else loses them.
  const dwellers = values.place === null ? [] : values.dwellers;
  if (values.creatureId !== null) {
    if (!Number.isInteger(values.creatureId)) throw new UserError("Choisis une créature de la liste.");
    const c = schema.mapCreatures;
    const [creature] = await getDb()
      .select({ id: c.id })
      .from(c)
      .where(and(eq(c.id, values.creatureId), eq(c.shopId, shopId)));
    if (!creature) throw new UserError("Choisis une créature de la liste.");
  }
  if (values.place !== null && !placeOf(values.place)) throw new UserError("Choisis un lieu de la liste.");
  if (values.place !== null && values.creatureId !== null) {
    throw new UserError("Un point est une créature ou un lieu, pas les deux.");
  }
  if (!name && values.creatureId === null && values.place === null) {
    throw new UserError("Donne un nom au point, ou choisis une créature ou un lieu.");
  }
  if (name.length > POINT_NAME_MAX) throw new UserError(`Le nom dépasse ${POINT_NAME_MAX} caractères.`);
  const quantity = values.creatureId === null ? null : values.quantity;
  checkQuantity(quantity);
  const inside = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!inside(values.x) || !inside(values.y)) throw new UserError("Clique sur la carte pour placer le point.");
  if (dwellers?.length) await checkDwellers(shopId, dwellers);
  return { ...values, name, quantity, dwellers };
}

/** A place's creatures, checked: each once, from the shop's list, counted from 1 to POINT_QUANTITY_MAX. */
async function checkDwellers(shopId: number, dwellers: Dweller[]) {
  const ids = dwellers.map((d) => d.creatureId);
  if (new Set(ids).size !== ids.length) throw new UserError("Une créature n'est qu'une fois dans un lieu.");
  const c = schema.mapCreatures;
  const known = await getDb()
    .select({ id: c.id })
    .from(c)
    .where(and(eq(c.shopId, shopId), inArray(c.id, ids.filter(Number.isInteger))));
  if (known.length !== ids.length) throw new UserError("Choisis les créatures du lieu dans la liste.");
  for (const { quantity } of dwellers) checkQuantity(quantity);
}

/** How many creatures a point or a place counts, if counted: from 1 to POINT_QUANTITY_MAX. */
function checkQuantity(quantity: number | null) {
  if (quantity !== null && !(Number.isInteger(quantity) && quantity >= 1 && quantity <= POINT_QUANTITY_MAX)) {
    throw new UserError(`Le nombre de créatures va de 1 à ${POINT_QUANTITY_MAX}.`);
  }
}

/** Writes a place's creatures in place of those it had; nothing when they were not sent. */
async function writeDwellers(tx: Tx, pointId: number, dwellers: Dweller[] | undefined) {
  if (!dwellers) return;
  const d = schema.mapPointCreatures;
  await tx.delete(d).where(eq(d.pointId, pointId));
  if (dwellers.length) await tx.insert(d).values(dwellers.map((dweller) => ({ ...dweller, pointId })));
}

/** Any member puts a point on a map of the shop. */
export async function addMapPoint(member: Actor, mapId: number, values: MapPointValues) {
  const point = await checked(member.shopId, values);
  const m = schema.shopMaps;
  const [map] = await getDb()
    .select({ id: m.id })
    .from(m)
    .where(and(eq(m.id, mapId), eq(m.shopId, member.shopId)));
  if (!map) throw new UserError("Cette carte n'existe plus.");
  const { dwellers, ...fields } = point;
  await getDb().transaction(async (tx) => {
    const [added] = await tx
      .insert(schema.mapPoints)
      .values({ ...fields, mapId, shopId: member.shopId, memberId: member.id })
      .returning({ id: schema.mapPoints.id });
    await writeDwellers(tx, added.id, dwellers);
  });
}

/** Any member renames, reclasses or moves a point of the shop's maps, and counts among its contributors. */
export async function updateMapPoint(member: Actor, id: number, values: MapPointValues) {
  const p = schema.mapPoints;
  const c = schema.mapPointContributions;
  const { dwellers, ...point } = await checked(member.shopId, values);
  await getDb().transaction(async (tx) => {
    const [updated] = await tx
      .update(p)
      .set(point)
      .where(and(eq(p.id, id), eq(p.shopId, member.shopId)))
      .returning({ author: p.memberId });
    if (!updated) throw new UserError("Ce point n'est plus sur la carte.");
    await writeDwellers(tx, id, dwellers);
    // Its author's changes add nothing to who made it; another member's date from their last one.
    if (updated.author === member.id) return;
    const changedAt = new Date();
    await tx
      .insert(c)
      .values({ pointId: id, memberId: member.id, changedAt })
      .onConflictDoUpdate({ target: [c.pointId, c.memberId], set: { changedAt } });
  });
}

/** Any member removes a point of the shop's maps. */
export async function removeMapPoint(member: Actor, id: number) {
  const p = schema.mapPoints;
  await getDb()
    .delete(p)
    .where(and(eq(p.id, id), eq(p.shopId, member.shopId)));
}

/**
 * The shop's creatures by group (in CREATURE_GROUPS' order), then by name,
 * with how many points each classes and how many places list it.
 */
export async function creatureList(shopId: number): Promise<(Creature & { points: number; places: number })[]> {
  const c = schema.mapCreatures;
  const p = schema.mapPoints;
  const d = schema.mapPointCreatures;
  const listed = getDb()
    .select({ creatureId: d.creatureId, places: count().as("places") })
    .from(d)
    .innerJoin(p, eq(p.id, d.pointId))
    .where(eq(p.shopId, shopId))
    .groupBy(d.creatureId)
    .as("listed");
  const counts = getDb()
    .select({ creatureId: p.creatureId, points: count().as("points") })
    .from(p)
    .where(eq(p.shopId, shopId))
    .groupBy(p.creatureId)
    .as("counts");
  const rows = await getDb()
    .select({
      id: c.id,
      name: c.name,
      emoji: c.emoji,
      group: c.group,
      points: sql<number>`coalesce(${counts.points}, 0)::int`,
      places: sql<number>`coalesce(${listed.places}, 0)::int`,
    })
    .from(c)
    .leftJoin(counts, eq(counts.creatureId, c.id))
    .leftJoin(listed, eq(listed.creatureId, c.id))
    .where(eq(c.shopId, shopId))
    .orderBy(byName(c.name), asc(c.id));
  const order = (group: string) => CREATURE_GROUPS.indexOf(group as CreatureGroup);
  return rows
    .map((row) => ({ ...row, group: row.group as CreatureGroup }))
    .sort((a, b) => order(a.group) - order(b.group));
}

/** Gives a shop the list of creatures it starts with (a new shop, inside its opening transaction). */
export async function insertDefaultCreatures(tx: Tx, shopId: number) {
  await tx.insert(schema.mapCreatures).values(DEFAULT_CREATURES.map((c) => ({ ...c, shopId })));
}

export type CreatureValues = { name: string; emoji: string; group: string };

/** A creature's values as a member typed them, checked; throws UserError when one is wrong. */
function checkedCreature(values: CreatureValues): Omit<Creature, "id"> {
  const name = values.name.trim();
  const typed = values.emoji.trim();
  const drawn = drawnMarkOf(typed);
  const emoji = drawn ? drawnMarkCode(drawn) : typed;
  if (!name) throw new UserError("Donne un nom à la créature.");
  if (name.length > CREATURE_NAME_MAX) throw new UserError(`Le nom de la créature dépasse ${CREATURE_NAME_MAX} caractères.`);
  if (!emoji) throw new UserError("Donne un emoji à la créature.");
  if (!drawn && /^:[^:\s]+:$/.test(emoji)) throw new UserError(`Aucun dessin ne s'appelle ${emoji}.`);
  if ([...emoji].length > CREATURE_EMOJI_MAX) throw new UserError("Un emoji suffit pour la créature.");
  if (!CREATURE_GROUPS.includes(values.group as CreatureGroup)) throw new UserError("Choisis le groupe de la créature.");
  return { name, emoji, group: values.group as CreatureGroup };
}

/** Runs a write of a creature's name, refusing one the shop's list already has. */
async function claimingName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(`La liste a déjà une créature « ${name.trim()} ».`);
    throw error;
  }
}

/** Any member adds a creature to the shop's list. */
export async function addCreature(member: Actor, values: CreatureValues) {
  const creature = checkedCreature(values);
  await claimingName(creature.name, () => getDb().insert(schema.mapCreatures).values({ ...creature, shopId: member.shopId }));
}

/** Any member renames a creature of the shop's list, or changes its emoji or group. */
export async function updateCreature(member: Actor, id: number, values: CreatureValues) {
  const creature = checkedCreature(values);
  const c = schema.mapCreatures;
  const updated = await claimingName(creature.name, () =>
    getDb()
      .update(c)
      .set(creature)
      .where(and(eq(c.id, id), eq(c.shopId, member.shopId)))
      .returning({ id: c.id }),
  );
  if (updated.length === 0) throw new UserError("Cette créature n'est plus dans la liste.");
}

/**
 * Any member removes a creature from the shop's list; its points stay,
 * classed under none, and those it named take its name.
 */
export async function removeCreature(member: Actor, id: number) {
  const c = schema.mapCreatures;
  const p = schema.mapPoints;
  await getDb().transaction(async (tx) => {
    const [creature] = await tx
      .select({ name: c.name })
      .from(c)
      .where(and(eq(c.id, id), eq(c.shopId, member.shopId)));
    if (!creature) return;
    // A point it named takes its name; all lose their count, then the creature (on delete set null).
    await tx
      .update(p)
      .set({ name: creature.name })
      .where(and(eq(p.shopId, member.shopId), eq(p.creatureId, id), eq(p.name, "")));
    await tx
      .update(p)
      .set({ quantity: null })
      .where(and(eq(p.shopId, member.shopId), eq(p.creatureId, id)));
    await tx.delete(c).where(eq(c.id, id));
  });
}
