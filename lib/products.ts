import "server-only";
import { and, asc, eq, exists, getTableColumns, ilike, inArray, ne, notInArray, or } from "drizzle-orm";
import { byName, containing, getDb, isUniqueViolation, schema, type Tx } from "@/lib/db";
import { categoryOf } from "@/lib/categories";
import { UserError } from "@/lib/errors";
import { normalizeName } from "@/lib/game-count";
import { setPrivilegedPrices, withPrivilegedPrices, type PrivilegedInput, type ShopProduct } from "@/lib/privileged-groups";

/** The shop's catalogue: its merchandises and their prices. */

const DUPLICATE_PRODUCT_NAME = "Il y a déjà une marchandise à ce nom.";
/** A merchandise created where the archived ones are not shown. */
export const DUPLICATE_MAYBE_ARCHIVED = `${DUPLICATE_PRODUCT_NAME} Elle est peut-être archivée : regarde dans « Gérer les marchandises ».`;

/** A merchandise's columns, with its category's name and whether it holds hides or meats. */
const withCategory = {
  ...getTableColumns(schema.products),
  categoryName: schema.productCategories.name,
  hides: schema.productCategories.hides,
  meat: schema.productCategories.meat,
  categoryPosition: schema.productCategories.position,
};

/** What a new merchandise needs before it has prices. */
export type ProductIdentity = { name: string; categoryId: number; unit?: string };

/**
 * Creates a merchandise without prices inside `tx`, refusing a category of
 * another shop. A name already taken fails the insert: the caller turns it
 * into DUPLICATE_MAYBE_ARCHIVED once the transaction is rolled back.
 */
export async function insertProduct(tx: Tx, shopId: number, identity: ProductIdentity) {
  const [id] = await insertProducts(tx, shopId, [identity]);
  return id;
}

/**
 * Creates several merchandises without prices inside `tx`, in one insert,
 * refusing a category of another shop. Returns their ids in the given order.
 */
export async function insertProducts(tx: Tx, shopId: number, identities: ProductIdentity[]) {
  if (identities.length === 0) return [];
  const categoryIds = [...new Set(identities.map((i) => i.categoryId))];
  const c = schema.productCategories;
  const own = await tx
    .select({ id: c.id })
    .from(c)
    .where(and(inArray(c.id, categoryIds), eq(c.shopId, shopId)));
  if (own.length !== categoryIds.length) throw new UserError("Catégorie inconnue.");
  const rows = await tx
    .insert(schema.products)
    .values(identities.map((identity) => ({ ...identity, shopId })))
    .returning({ id: schema.products.id, name: schema.products.name });
  const ids = new Map(rows.map((r) => [r.name, r.id]));
  return identities.map((i) => ids.get(i.name)!);
}

export type CategorizedProduct = Awaited<ReturnType<typeof activeProducts>>[number];

/** The shop's merchandises still sold, each with the game names tied to it (`aliases`, normalized) for searches. */
export async function activeProducts(shopId: number) {
  const [products, aliases] = await Promise.all([
    getDb()
      .select(withCategory)
      .from(schema.products)
      .innerJoin(schema.productCategories, eq(schema.productCategories.id, schema.products.categoryId))
      .where(and(eq(schema.products.shopId, shopId), eq(schema.products.archived, false)))
      .orderBy(byName(schema.products.name), asc(schema.products.id)),
    productAliases(shopId),
  ]);
  const priced = await withPrivilegedPrices(products);
  return priced.map((p) => ({
    ...p,
    aliases: aliases.filter((a) => a.productId === p.id).map((a) => a.name),
  }));
}

/**
 * A merchandise of the outer query (`products`) answers a search: its name
 * contains `q`, or one of the game names tied to it does (see matchesSearch,
 * lib/product-search.ts, the same rule for lists filtered in the browser).
 */
export function productNameMatches(q: string) {
  const byOwnName = ilike(schema.products.name, containing(q));
  const key = normalizeName(q);
  if (!key) return byOwnName;
  const a = schema.productAliases;
  return or(
    byOwnName,
    exists(
      getDb()
        .select({ one: a.productId })
        .from(a)
        .where(and(eq(a.productId, schema.products.id), ilike(a.name, containing(key)))),
    ),
  )!;
}

/**
 * The shop's merchandise that may still be sold, bought or moved:
 * of this shop, and not archived. Every write about a merchandise checks it here.
 */
export function activeIn(shopId: number) {
  return and(eq(schema.products.shopId, shopId), eq(schema.products.archived, false));
}

/** What Gérer les marchandises sets on a merchandise. */
type ProductValues = Omit<
  typeof schema.products.$inferInsert,
  "id" | "shopId" | "stock" | "createdAt" | "category" | "leather"
> & { categoryId: number };

/** A merchandise's prices, without its name, category, unit, archiving or being outside the activity. */
export type ProductPrices = Omit<ProductValues, "name" | "categoryId" | "unit" | "archived" | "outsideActivity">;

/** The prices as saved: only a merchandise of the hides' category turns into leather by batches. */
export function batchFor<P extends ProductPrices>(category: { hides: boolean }, prices: P): P {
  return category.hides ? prices : { ...prices, hidesPerBatch: null, leatherPerBatch: null };
}

/** Creates a merchandise of the shop, or updates it when `id` is given. */
export async function saveProduct(
  shopId: number,
  id: number | null,
  given: ProductValues,
  privileged: PrivilegedInput,
  aliases: string[],
) {
  const values = batchFor(await categoryOf(getDb(), shopId, given.categoryId), given);
  try {
    await getDb().transaction(async (tx) => {
      const [saved] =
        id != null
          ? await tx
              .update(schema.products)
              .set(values)
              .where(and(eq(schema.products.id, id), eq(schema.products.shopId, shopId)))
              .returning({ id: schema.products.id })
          : await tx.insert(schema.products).values({ ...values, shopId }).returning({ id: schema.products.id });
      if (saved) {
        await setPrivilegedPrices(tx, shopId, saved.id, privileged);
        await setProductAliases(tx, shopId, saved.id, values.name, aliases);
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(DUPLICATE_PRODUCT_NAME);
    throw error;
  }
}

/**
 * Gives a merchandise exactly these game names, normalized as counts from
 * screenshots retain them, its own name left out as they leave it
 * (lib/stock-count.ts). A name another merchandise of the shop bears is
 * refused, naming it.
 */
async function setProductAliases(tx: Tx, shopId: number, productId: number, ownName: string, given: string[]) {
  const a = schema.productAliases;
  const own = normalizeName(ownName);
  const names = [...new Set(given.map(normalizeName))].filter((n) => n && n !== own);
  if (names.length > 0) {
    const [taken] = await tx
      .select({ name: a.name, product: schema.products.name })
      .from(a)
      .innerJoin(schema.products, eq(schema.products.id, a.productId))
      .where(and(eq(a.shopId, shopId), inArray(a.name, names), ne(a.productId, productId)))
      .limit(1);
    if (taken) throw new UserError(`« ${taken.name} » est déjà un nom alternatif de ${taken.product}.`);
  }
  await tx
    .delete(a)
    .where(and(eq(a.shopId, shopId), eq(a.productId, productId), names.length > 0 ? notInArray(a.name, names) : undefined));
  if (names.length > 0) {
    await tx.insert(a).values(names.map((name) => ({ shopId, name, productId }))).onConflictDoNothing();
  }
}

/** The game names the shop tied to one of its merchandises, normalized, by name: Modifier shows them. */
export async function aliasesOf(shopId: number, productId: number) {
  return (await productAliases(shopId, productId)).map((a) => a.name).sort();
}

/** Archives a merchandise of the shop, or brings it back. */
export async function setProductArchived(shopId: number, id: number, archived: boolean) {
  await getDb()
    .update(schema.products)
    .set({ archived })
    .where(and(eq(schema.products.id, id), eq(schema.products.shopId, shopId)));
}

/** The shop's archived merchandises, by name: Gérer les marchandises lists them to bring one back. */
export async function archivedProducts(shopId: number) {
  return getDb()
    .select(withCategory)
    .from(schema.products)
    .innerJoin(schema.productCategories, eq(schema.productCategories.id, schema.products.categoryId))
    .where(and(eq(schema.products.shopId, shopId), eq(schema.products.archived, true)))
    .orderBy(byName(schema.products.name), asc(schema.products.id));
}

/** A merchandise of the shop with its category and prices, archived or not: its page shows it (no game names: Modifier shows them). */
export async function productSheet(shopId: number, id: number): Promise<CategorizedProduct | undefined> {
  const [product] = await getDb()
    .select(withCategory)
    .from(schema.products)
    .innerJoin(schema.productCategories, eq(schema.productCategories.id, schema.products.categoryId))
    .where(and(eq(schema.products.id, id), eq(schema.products.shopId, shopId)))
    .limit(1);
  if (!product) return undefined;
  const [priced] = await withPrivilegedPrices([product]);
  return { ...priced, aliases: [] };
}

/** A merchandise of the shop, archived or not, or undefined. */
export async function productOf(shopId: number, id: number): Promise<ShopProduct | undefined> {
  const [product] = await getDb()
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.id, id), eq(schema.products.shopId, shopId)))
    .limit(1);
  return product && (await withPrivilegedPrices([product]))[0];
}

/** The game's names the shop tied to its merchandises, or to one of them, normalized. */
async function productAliases(shopId: number, productId?: number) {
  const a = schema.productAliases;
  return getDb()
    .select({ name: a.name, productId: a.productId })
    .from(a)
    .where(and(eq(a.shopId, shopId), productId == null ? undefined : eq(a.productId, productId)));
}

/** The shop's merchandises not archived whose name or game names contain `q`, by name: Recherche lists them. */
export async function productsMatching(shopId: number, q: string, limit: number) {
  return getDb()
    .select({ id: schema.products.id, name: schema.products.name })
    .from(schema.products)
    .where(and(activeIn(shopId), productNameMatches(q)))
    .orderBy(asc(byName(schema.products.name)))
    .limit(limit);
}
