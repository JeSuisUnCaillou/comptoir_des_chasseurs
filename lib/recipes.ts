import "server-only";
import { and, asc, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb, byName, schema, type Tx } from "@/lib/db";
import type { ShopMember } from "@/lib/auth/session";
import { UserError } from "@/lib/errors";
import { MAX_QUANTITY } from "@/lib/forms";
import { canActOn } from "@/lib/policies";
import { moveStock, shiftStock } from "@/lib/stock";
import {
  FABRICATION_TIMES_MAX,
  canMake,
  fabricationReason,
  isFabricationTimes,
  archivedMessage,
  recipeName,
  type RecipeLine,
} from "@/lib/recipe-rules";

/**
 * The shop's recipes, and its fabrications: a recipe made some times, whose
 * resources leave the stock when it starts and whose products enter it when
 * it is finished.
 */

type Actor = Pick<ShopMember, "id" | "shopId" | "role">;

export type RecipeInput = { inputs: RecipeLine[]; outputs: RecipeLine[] };

/** The lines of the given recipes in the order they were written, with their merchandise's name, unit and stock now. */
async function linesOf(recipeIds: number[]) {
  if (recipeIds.length === 0) return [];
  const l = schema.recipeLines;
  const p = schema.products;
  return getDb()
    .select({
      recipeId: l.recipeId,
      productId: l.productId,
      quantity: l.quantity,
      output: l.output,
      productName: p.name,
      unit: p.unit,
      stock: p.stock,
      archived: p.archived,
    })
    .from(l)
    .innerJoin(p, eq(p.id, l.productId))
    .where(inArray(l.recipeId, recipeIds))
    .orderBy(asc(l.id));
}

type Line = Awaited<ReturnType<typeof linesOf>>[number];

/**
 * A recipe with its lines, named after its first product. A recipe with an
 * archived merchandise cannot be made until it is replaced.
 */
function withLines<R extends { id: number }>(recipe: R, lines: Line[]) {
  const own = lines.filter((line) => line.recipeId === recipe.id);
  const inputs = own.filter((line) => !line.output);
  const outputs = own.filter((line) => line.output);
  const archived = own.filter((line) => line.archived).map((line) => line.productName);
  const possible = archived.length > 0 ? 0 : canMake(inputs);
  return { ...recipe, name: recipeName(outputs), inputs, outputs, archived, possible };
}

/**
 * Every recipe of the shop, by name, its resources and products against the
 * stock, and how many times it can be made.
 */
export async function shopRecipes(shopId: number) {
  const r = schema.recipes;
  const recipes = await getDb()
    .select({ id: r.id, memberId: r.memberId })
    .from(r)
    .where(eq(r.shopId, shopId))
    .orderBy(asc(r.id));
  const lines = await linesOf(recipes.map((recipe) => recipe.id));
  return recipes
    .map((recipe) => withLines(recipe, lines))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

export type ShopRecipe = Awaited<ReturnType<typeof shopRecipes>>[number];

/** One recipe of the shop with its lines, or undefined. */
export async function recipeOf(shopId: number, id: number) {
  const r = schema.recipes;
  const [recipe] = await getDb()
    .select({ id: r.id, memberId: r.memberId })
    .from(r)
    .where(and(eq(r.id, id), eq(r.shopId, shopId)));
  if (!recipe) return undefined;
  return withLines(recipe, await linesOf([id]));
}

/** Refuses a merchandise that is not an active one of the shop, naming an archived one. */
async function checkProducts(tx: Tx, shopId: number, lines: RecipeLine[]) {
  const p = schema.products;
  const ids = [...new Set(lines.map((l) => l.productId))];
  const found = await tx
    .select({ name: p.name, archived: p.archived })
    .from(p)
    .where(and(inArray(p.id, ids), eq(p.shopId, shopId)));
  const archived = found.find((product) => product.archived);
  if (archived) throw new UserError(archivedMessage(archived.name));
  if (found.length !== ids.length) throw new UserError("Une des marchandises est inconnue.");
}

/**
 * Writes a new recipe (`id` null) or replaces the lines of one of the shop's.
 * Every member may.
 */
export async function saveRecipe(member: Actor, id: number | null, recipe: RecipeInput) {
  const r = schema.recipes;
  return getDb().transaction(async (tx) => {
    await checkProducts(tx, member.shopId, [...recipe.inputs, ...recipe.outputs]);
    let recipeId: number;
    if (id == null) {
      const [created] = await tx
        .insert(r)
        .values({ shopId: member.shopId, memberId: member.id })
        .returning({ id: r.id });
      recipeId = created.id;
    } else {
      const [updated] = await tx
        .select({ id: r.id })
        .from(r)
        .where(and(eq(r.id, id), eq(r.shopId, member.shopId)))
        .for("update");
      if (!updated) throw new UserError("Cette recette n'existe plus.");
      recipeId = updated.id;
      await tx.delete(schema.recipeLines).where(eq(schema.recipeLines.recipeId, recipeId));
    }
    await tx
      .insert(schema.recipeLines)
      .values([
        ...recipe.inputs.map((l) => ({ recipeId, ...l, output: false })),
        ...recipe.outputs.map((l) => ({ recipeId, ...l, output: true })),
      ]);
    return recipeId;
  });
}

/** Deletes a recipe of the shop; its fabrications keep their name and products. Every member may. */
export async function deleteRecipe(shopId: number, id: number) {
  await getDb()
    .delete(schema.recipes)
    .where(and(eq(schema.recipes.id, id), eq(schema.recipes.shopId, shopId)));
}

/**
 * Starts making a recipe `times` times: its resources leave the stock, all
 * of them or none, never below zero, and the fabrication is under way with
 * the products it is to make. Every member may. Returns its id.
 */
export async function startFabrication(member: Actor, recipeId: number, times: number) {
  if (!isFabricationTimes(times)) {
    throw new UserError(`Le nombre de fois doit être un nombre entier entre 1 et ${FABRICATION_TIMES_MAX}.`);
  }
  const recipe = await recipeOf(member.shopId, recipeId);
  if (!recipe) throw new UserError("Cette recette n'existe plus.");
  if (recipe.archived.length > 0) throw new UserError(archivedMessage(recipe.archived[0]));
  for (const line of [...recipe.inputs, ...recipe.outputs]) {
    if (line.quantity * times > MAX_QUANTITY) throw new UserError("C'est trop de fois pour cette recette.");
  }
  return getDb().transaction(async (tx) => {
    const [fabrication] = await tx
      .insert(schema.fabrications)
      .values({ shopId: member.shopId, recipeId, name: recipe.name, times, memberId: member.id })
      .returning({ id: schema.fabrications.id });
    const reason = fabricationReason(recipe.name, times);
    for (const line of recipe.inputs) {
      const needed = line.quantity * times;
      const moved = await moveStock(tx, member.shopId, line.productId, -needed, member.id, reason, null, {
        fabricationId: fabrication.id,
      });
      // Throwing rolls back every resource already taken.
      if (!moved.ok) {
        const [left] = await tx
          .select({ stock: schema.products.stock })
          .from(schema.products)
          .where(eq(schema.products.id, line.productId));
        throw new UserError(
          `Pas assez de ${line.productName} : il en faut ${needed}, il en reste ${left?.stock ?? 0}.`,
        );
      }
    }
    await tx.insert(schema.fabricationProducts).values(
      recipe.outputs.map((l) => ({
        fabricationId: fabrication.id,
        productId: l.productId,
        quantity: l.quantity * times,
      })),
    );
    return fabrication.id;
  });
}

/**
 * The shop's fabrications under way, oldest first, or only a member's: what
 * they took from the stock and the products they are to make.
 */
export async function fabricationsUnderWay(shopId: number, memberId?: number) {
  const f = schema.fabrications;
  const fabrications = await getDb()
    .select({
      id: f.id,
      name: f.name,
      times: f.times,
      memberId: f.memberId,
      member: schema.members.name,
      createdAt: f.createdAt,
    })
    .from(f)
    .innerJoin(schema.members, eq(schema.members.id, f.memberId))
    .where(
      and(
        eq(f.shopId, shopId),
        isNull(f.finishedAt),
        isNull(f.cancelledAt),
        memberId == null ? undefined : eq(f.memberId, memberId),
      ),
    )
    .orderBy(asc(f.createdAt), asc(f.id));
  const ids = fabrications.map((x) => x.id);
  if (ids.length === 0) return [];
  const p = schema.products;
  const m = schema.stockMovements;
  const [taken, products] = await Promise.all([
    getDb()
      .select({
        fabricationId: m.fabricationId,
        productId: m.productId,
        quantity: sql<number>`-${m.delta}`.mapWith(Number),
        productName: p.name,
        unit: p.unit,
      })
      .from(m)
      .innerJoin(p, eq(p.id, m.productId))
      .where(and(inArray(m.fabricationId, ids), lt(m.delta, 0), isNull(m.cancelledAt)))
      .orderBy(byName(p.name)),
    getDb()
      .select({
        fabricationId: schema.fabricationProducts.fabricationId,
        productId: schema.fabricationProducts.productId,
        quantity: schema.fabricationProducts.quantity,
        productName: p.name,
        unit: p.unit,
      })
      .from(schema.fabricationProducts)
      .innerJoin(p, eq(p.id, schema.fabricationProducts.productId))
      .where(inArray(schema.fabricationProducts.fabricationId, ids))
      .orderBy(byName(p.name)),
  ]);
  return fabrications.map((x) => ({
    ...x,
    taken: taken.filter((t) => t.fabricationId === x.id),
    products: products.filter((t) => t.fabricationId === x.id),
  }));
}

export type FabricationUnderWay = Awaited<ReturnType<typeof fabricationsUnderWay>>[number];

/** How many fabrications a member has under way in the shop, for the « À régler » notice. */
export async function fabricationCount(shopId: number, memberId: number) {
  const f = schema.fabrications;
  const [row] = await getDb()
    .select({ total: sql<number>`count(*)::int` })
    .from(f)
    .where(and(eq(f.shopId, shopId), eq(f.memberId, memberId), isNull(f.finishedAt), isNull(f.cancelledAt)));
  return row.total;
}

/** Locks a fabrication of the shop still under way, or refuses. */
async function lockUnderWay(tx: Tx, shopId: number, id: number) {
  const f = schema.fabrications;
  const [fabrication] = await tx
    .select()
    .from(f)
    .where(and(eq(f.id, id), eq(f.shopId, shopId)))
    .for("update");
  if (!fabrication) throw new UserError("Cette fabrication n'existe pas.");
  if (fabrication.finishedAt) throw new UserError("Cette fabrication est déjà posée dans l'inventaire.");
  if (fabrication.cancelledAt) throw new UserError("Cette fabrication a été annulée.");
  return fabrication;
}

/**
 * Finishes a fabrication under way: what it made enters the stock,
 * `quantities` mapping each of its products to the units made (0 or more,
 * the recipe's by default). Every member may.
 */
export async function finishFabrication(member: Actor, id: number, quantities: Map<number, number>) {
  await getDb().transaction(async (tx) => {
    const fabrication = await lockUnderWay(tx, member.shopId, id);
    const products = await tx
      .select({ productId: schema.fabricationProducts.productId, quantity: schema.fabricationProducts.quantity })
      .from(schema.fabricationProducts)
      .where(eq(schema.fabricationProducts.fabricationId, id));
    const reason = fabricationReason(fabrication.name, fabrication.times);
    for (const product of products) {
      const made = quantities.get(product.productId) ?? product.quantity;
      if (!Number.isInteger(made) || made < 0 || made > MAX_QUANTITY) {
        throw new UserError("Une quantité fabriquée doit être un nombre entier entre 0 et 1 000 000.");
      }
      if (made === 0) continue;
      const moved = await moveStock(tx, member.shopId, product.productId, made, member.id, reason, null, {
        fabricationId: id,
      });
      if (!moved.ok) throw new UserError(moved.error);
    }
    await tx
      .update(schema.fabrications)
      .set({ finishedAt: new Date(), finishedBy: member.id })
      .where(eq(schema.fabrications.id, id));
  });
}

/**
 * Cancels a fabrication under way: the resources it took come back to the
 * stock, and its movements stay, cancelled. Gérants, or who started it.
 */
export async function cancelFabrication(member: Actor, id: number) {
  const m = schema.stockMovements;
  await getDb().transaction(async (tx) => {
    const fabrication = await lockUnderWay(tx, member.shopId, id);
    if (!canActOn(member, fabrication)) {
      throw new UserError("Seul un gérant peut annuler la fabrication d'un autre membre.");
    }
    const moves = await tx
      .select()
      .from(m)
      .where(and(eq(m.fabricationId, id), isNull(m.cancelledAt)))
      .orderBy(desc(m.id))
      .for("update");
    const now = new Date();
    for (const move of moves) {
      const refused = await shiftStock(tx, member.shopId, move.productId, -move.delta);
      if (refused) throw new UserError(`Impossible d'annuler : ${refused}.`);
      await tx.update(m).set({ cancelledAt: now, cancelledBy: member.id }).where(eq(m.id, move.id));
    }
    await tx
      .update(schema.fabrications)
      .set({ cancelledAt: now, cancelledBy: member.id })
      .where(eq(schema.fabrications.id, id));
  });
}
