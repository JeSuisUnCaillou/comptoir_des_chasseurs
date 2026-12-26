import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { byName, getDb, schema } from "@/lib/db";
import type { AskedLine, ContractLine } from "@/lib/contracts";
import { UserError } from "@/lib/errors";
import { CONTRACT_LINE_CHOICES_MAX, STOCK_TARGETS_MAX } from "@/lib/forms";
import { activeIn } from "@/lib/products";

/**
 * A line of the État des stocks: its merchandises (`choices`, in order) and
 * their stock added up, against the stock wanted (`quantity`). Shaped like a
 * contract line, so the card draws it the same way.
 */
export type StockTarget = ContractLine;

/** The shop's État des stocks, by name of each line's first merchandise. */
export async function stockTargets(shopId: number): Promise<StockTarget[]> {
  const t = schema.stockTargets;
  const tp = schema.stockTargetProducts;
  const p = schema.products;
  const rows = await getDb()
    .select({
      id: t.id,
      quantity: t.quantity,
      productId: tp.productId,
      name: p.name,
      unit: p.unit,
      stock: p.stock,
    })
    .from(t)
    .innerJoin(tp, eq(tp.targetId, t.id))
    .innerJoin(p, eq(p.id, tp.productId))
    .where(eq(t.shopId, shopId))
    .orderBy(asc(t.id), asc(tp.position));
  const lines = new Map<number, StockTarget>();
  for (const { id, quantity, productId, name, unit, stock } of rows) {
    const line = lines.get(id);
    if (!line) {
      lines.set(id, { id, productId, quantity, productName: name, unit, stock, choices: [{ productId, name, unit, stock }] });
      continue;
    }
    line.choices.push({ productId, name, unit, stock });
    line.productName += ` ou ${name}`;
    line.stock += stock;
  }
  const collator = new Intl.Collator("fr", { sensitivity: "base" });
  return [...lines.values()].sort((a, b) => collator.compare(a.choices[0].name, b.choices[0].name));
}

/**
 * Replaces the shop's État des stocks with `lines`: each the merchandises it
 * counts, in order, and the stock wanted of them. A merchandise is on one
 * line at most; each is an active merchandise of the shop, or one already
 * followed and archived since.
 */
export async function saveStockTargets(member: { shopId: number }, lines: AskedLine[]) {
  if (lines.length > STOCK_TARGETS_MAX) throw new UserError(`L'état des stocks suit au plus ${STOCK_TARGETS_MAX} lignes.`);
  if (lines.some((l) => l.productIds.length > CONTRACT_LINE_CHOICES_MAX)) {
    throw new UserError(`Une ligne compte au plus ${CONTRACT_LINE_CHOICES_MAX} marchandises.`);
  }
  const ids = lines.flatMap((l) => l.productIds);
  if (new Set(ids).size !== ids.length) throw new UserError("Une marchandise est sur deux lignes.");
  const t = schema.stockTargets;
  const tp = schema.stockTargetProducts;
  const p = schema.products;
  await getDb().transaction(async (tx) => {
    if (ids.length > 0) {
      const [active, followed] = await Promise.all([
        tx.select({ id: p.id }).from(p).where(and(inArray(p.id, ids), activeIn(member.shopId))),
        tx
          .select({ id: tp.productId })
          .from(tp)
          .innerJoin(t, eq(t.id, tp.targetId))
          .where(and(eq(t.shopId, member.shopId), inArray(tp.productId, ids))),
      ]);
      const known = new Set([...active, ...followed].map((r) => r.id));
      if (!ids.every((id) => known.has(id))) throw new UserError("Marchandise inconnue.");
    }
    await tx.delete(t).where(eq(t.shopId, member.shopId));
    for (const { productIds, quantity } of lines) {
      const [line] = await tx.insert(t).values({ shopId: member.shopId, quantity }).returning({ id: t.id });
      await tx.insert(tp).values(productIds.map((productId, position) => ({ targetId: line.id, productId, position })));
    }
  });
}

/** The merchandises lines of the État des stocks count that are archived since: kept on offer when editing them (one line each at most). */
export async function archivedTargetProducts(shopId: number) {
  const t = schema.stockTargets;
  const tp = schema.stockTargetProducts;
  const p = schema.products;
  return getDb()
    .select({
      id: p.id,
      name: p.name,
      unit: p.unit,
      stock: p.stock,
      buyPrice: p.buyPrice,
      buyQty: p.buyQty,
      sellPrice: p.sellPrice,
      sellQty: p.sellQty,
      bulkMin: p.bulkMin,
      bulkPrice: p.bulkPrice,
      bulkQty: p.bulkQty,
    })
    .from(tp)
    .innerJoin(t, eq(t.id, tp.targetId))
    .innerJoin(p, eq(p.id, tp.productId))
    .where(and(eq(t.shopId, shopId), eq(p.archived, true)))
    .orderBy(byName(p.name));
}
