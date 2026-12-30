import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { byName, getDb, isUniqueViolation, schema, type Tx } from "@/lib/db";
import type { ShopMember } from "@/lib/auth/session";
import { UserError } from "@/lib/errors";
import { normalizeName, sumByProduct } from "@/lib/game-count";
import { isGerant } from "@/lib/policies";
import { activeIn, DUPLICATE_MAYBE_ARCHIVED, insertProducts, type ProductIdentity } from "@/lib/products";
import { moveStocks } from "@/lib/stock";

/**
 * Counting a chest from the game, and depositing items picked from screenshots
 * of one's own inventory: the only writers of the game names tied to merchandises.
 */

/**
 * An item of a chest counted from the game, tied by the gérant to a
 * merchandise of the shop, or to a new one to create (`newName`).
 */
export type CountLine = { counted: number; readName: string } & (
  | { productId: number }
  | { newName: string; categoryId: number }
);

type TiedLine = { productId: number; counted: number; readName: string };

type CountedProduct = { id: number; name: string; stock: number };

/**
 * Sets the stock of the counted merchandises to what the chest holds, as
 * stock movements with one reason, all together or not at all. The new
 * merchandises are created first, without prices; items tied to the same
 * new name make one. Items tied to the same merchandise add up. A
 * merchandise already at its count gets no movement. The movements are
 * marked as a regularization. Each game name tied to
 * a merchandise other than its own is remembered for the next count.
 * Gérants only. Returns the movements' ids and how many merchandises were created.
 */
export async function recordCount(member: Pick<ShopMember, "id" | "shopId" | "role">, given: CountLine[], reason: string) {
  if (!isGerant(member)) throw new UserError("Seul un gérant compte le stock depuis le jeu.");
  try {
    return await getDb().transaction(async (tx) => {
      const { lines, created } = await createMissing(tx, member.shopId, given);
      const counted = sumByProduct(lines);
      const products = await lockCounted(tx, member.shopId, [...counted.keys()]);
      await rememberAliases(tx, member.shopId, lines, products);
      const written = await settleStock(tx, member, products, counted, reason);
      return { written, created };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(DUPLICATE_MAYBE_ARCHIVED);
    throw error;
  }
}

/**
 * An item picked from screenshots of a member's own inventory, to put in the
 * chest: tied to a merchandise of the shop, or to a new one to create (`newName`).
 */
export type DepositLine = { quantity: number; readName: string } & (
  | { productId: number }
  | { newName: string; categoryId: number }
);

/**
 * Puts the items a member picked from their own inventory into the stock, as
 * stock entries with one reason, all together or not at all: the rest of the
 * stock is left as it is. The new merchandises are created first, without
 * prices; items tied to the same new name make one. Items tied to the same
 * merchandise add up. Each game name tied to a merchandise other than its
 * own is remembered, as for a count. Any member. Returns the movements' ids.
 */
export async function recordDeposit(
  member: Pick<ShopMember, "id" | "shopId">,
  given: DepositLine[],
  reason: string,
  skipped: number[] = [],
) {
  try {
    return await getDb().transaction(async (tx) => {
      const { lines } = await createMissing(
        tx,
        member.shopId,
        given.map(({ quantity, ...line }) => ({ ...line, counted: quantity })),
      );
      const quantities = sumByProduct(lines);
      const products = await lockCounted(tx, member.shopId, [...quantities.keys()]);
      await rememberAliases(tx, member.shopId, lines, products);
      await rememberSkips(tx, member, skipped, [...quantities.keys()]);
      const moves = products.map((product) => ({ productId: product.id, delta: quantities.get(product.id)! }));
      return writeMoves(tx, member, products, moves, reason, false);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(DUPLICATE_MAYBE_ARCHIVED);
    throw error;
  }
}

/** The merchandises the member left unticked at their last deposit from screenshots. */
export async function depositSkips(member: Pick<ShopMember, "id" | "shopId">) {
  const rows = await getDb()
    .select({ productId: schema.depositSkips.productId })
    .from(schema.depositSkips)
    .innerJoin(schema.products, eq(schema.products.id, schema.depositSkips.productId))
    .where(and(eq(schema.depositSkips.memberId, member.id), eq(schema.products.shopId, member.shopId)));
  return rows.map((r) => r.productId);
}

/**
 * Remembers what the member left unticked, to leave it so next time, and
 * forgets what they ticked: a merchandise both ticked and unticked is ticked.
 */
async function rememberSkips(tx: Tx, member: Pick<ShopMember, "id" | "shopId">, skipped: number[], ticked: number[]) {
  const deposited = new Set(ticked);
  if (ticked.length) {
    await tx
      .delete(schema.depositSkips)
      .where(and(eq(schema.depositSkips.memberId, member.id), inArray(schema.depositSkips.productId, ticked)));
  }
  const left = [...new Set(skipped)].filter((id) => !deposited.has(id));
  if (left.length === 0) return;
  // Only the shop's own merchandises.
  const own = await tx
    .select({ id: schema.products.id })
    .from(schema.products)
    .where(and(inArray(schema.products.id, left), eq(schema.products.shopId, member.shopId)));
  if (own.length === 0) return;
  await tx
    .insert(schema.depositSkips)
    .values(own.map(({ id }) => ({ memberId: member.id, productId: id })))
    .onConflictDoNothing();
}

/** Creates the new merchandises, one per normalized new name, and ties every line to a merchandise. */
async function createMissing(tx: Tx, shopId: number, given: CountLine[]) {
  // The first line of each normalized new name gives its name and category.
  const toCreate = new Map<string, ProductIdentity>();
  for (const line of given) {
    if ("productId" in line) continue;
    const key = normalizeName(line.newName);
    if (!toCreate.has(key)) toCreate.set(key, { name: line.newName, categoryId: line.categoryId });
  }
  const ids = await insertProducts(tx, shopId, [...toCreate.values()]);
  const created = new Map([...toCreate.keys()].map((key, i) => [key, ids[i]]));
  const lines: TiedLine[] = given.map((line) =>
    "productId" in line ? line : { productId: created.get(normalizeName(line.newName))!, counted: line.counted, readName: line.readName },
  );
  return { lines, created: created.size };
}

/** The counted merchandises, locked until the count is written; refuses one gone or archived. */
async function lockCounted(tx: Tx, shopId: number, ids: number[]): Promise<CountedProduct[]> {
  const products = ids.length
    ? await tx
        .select({ id: schema.products.id, name: schema.products.name, stock: schema.products.stock })
        .from(schema.products)
        .where(and(inArray(schema.products.id, ids), activeIn(shopId)))
        .orderBy(byName(schema.products.name))
        .for("update")
    : [];
  if (products.length !== ids.length) throw new UserError("Une marchandise n'existe plus : recharge la page.");
  return products;
}

/** Remembers each game name tied to a merchandise other than its own, for the next count. */
async function rememberAliases(tx: Tx, shopId: number, lines: Pick<TiedLine, "productId" | "readName">[], products: CountedProduct[]) {
  // One row per name, the last line tying it winning, as one insert can't touch a row twice.
  const tied = new Map<string, number>();
  for (const { productId, readName } of lines) {
    const name = normalizeName(readName);
    const product = products.find((p) => p.id === productId)!;
    if (!name || name === normalizeName(product.name)) continue;
    tied.set(name, productId);
  }
  if (tied.size === 0) return;
  await tx
    .insert(schema.productAliases)
    .values([...tied].map(([name, productId]) => ({ shopId, name, productId })))
    .onConflictDoUpdate({
      target: [schema.productAliases.shopId, schema.productAliases.name],
      set: { productId: sql`excluded.product_id` },
    });
}

/** Moves each merchandise's stock to its count; returns the movements' ids. */
async function settleStock(
  tx: Tx,
  member: Pick<ShopMember, "id" | "shopId">,
  products: CountedProduct[],
  counted: Map<number, number>,
  reason: string,
) {
  const moves = products
    .map((product) => ({ productId: product.id, delta: counted.get(product.id)! - product.stock }))
    .filter(({ delta }) => delta !== 0);
  return writeMoves(tx, member, products, moves, reason, true);
}

/** Writes the movements together; a refused one names its merchandise and rolls back the rest. Returns their ids. */
async function writeMoves(
  tx: Tx,
  member: Pick<ShopMember, "id" | "shopId">,
  products: CountedProduct[],
  moves: { productId: number; delta: number }[],
  reason: string,
  regularization: boolean,
) {
  const moved = await moveStocks(tx, member.shopId, moves, member.id, reason, { regularization });
  if (moved.ok) return moved.ids;
  const product = products.find((p) => p.id === moved.productId)!;
  throw new UserError(`${product.name} : ${moved.error}`);
}
