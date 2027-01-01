import "server-only";
import { and, eq, gte, inArray, isNull, lt, sql, type AnyColumn } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { containing, getDb, schema } from "@/lib/db";
import type { Product, TransactionKind } from "@/lib/db/schema";
import { buyTotal, sellTotal } from "@/lib/pricing";
import { CASH_KINDS } from "@/lib/transaction-kinds";
import { movementEntryKey, movementStateColumns } from "@/lib/stock";
import {
  countsInActivity,
  entryKeyColumn,
  entryStateColumns,
  entrySumColumn,
  pendingEntryColumns,
  stockBackOf,
  stockMovedColumns,
} from "@/lib/register";

export type HandStock = {
  /** Units put in and taken out. */
  unitsIn: number;
  unitsOut: number;
  /** Goods put in minus goods taken out, at their buyback price. */
  value: number;
  /** Movements left out because their merchandise has no buyback price. */
  unpriced: number;
};

const priceColumns = {
  sellPrice: schema.products.sellPrice,
  sellQty: schema.products.sellQty,
  bulkMin: schema.products.bulkMin,
  bulkPrice: schema.products.bulkPrice,
  bulkQty: schema.products.bulkQty,
  buyPrice: schema.products.buyPrice,
  buyQty: schema.products.buyQty,
};

type PriceFields = Pick<Product, keyof typeof priceColumns>;
/** The product's prices through a left join: null when the line has no product. */
type JoinedPrices = { [K in keyof PriceFields]: PriceFields[K] | null };

/** What `quantity` units sell for at today's tariff, wholesale included; null without a sale price. */
function goodsValue(p: JoinedPrices, quantity: number) {
  const { buyQty, sellQty, bulkQty } = p;
  if (buyQty == null || sellQty == null || bulkQty == null) return null;
  return sellTotal({ ...p, buyQty, sellQty, bulkQty }, quantity)?.value ?? null;
}

/** What `quantity` units cost the shop at today's buyback price; null without one. */
function buyCost(p: JoinedPrices, quantity: number) {
  const { buyQty, sellQty, bulkQty } = p;
  if (buyQty == null || sellQty == null || bulkQty == null) return null;
  return buyTotal({ ...p, buyQty, sellQty, bulkQty }, quantity)?.value ?? null;
}

/**
 * The shop's movements by hand between two instants, as `memberHandStock` and
 * `memberShares` count them, stock regularizations included: they count for
 * no member. Without the merchandises outside the members' activity.
 */
function handStock(shopId: number, from: Date, to: Date) {
  const m = schema.stockMovements;
  return and(
    eq(m.shopId, shopId),
    isNull(m.transactionId),
    // Merchandises taken out for a contract leave with its sale, not by hand.
    isNull(m.contractId),
    // A fabrication's movements are counted by `memberFabrications`.
    isNull(m.fabricationId),
    // Merchandises outside the members' activity count nowhere.
    countsInActivity(m.productId),
    isNull(m.cancelledAt),
    gte(m.createdAt, from),
    lt(m.createdAt, to),
  );
}

/**
 * The stock a member moved by hand on the shop's Inventaire between two
 * instants (hunts, transformations, losses…), without the movements of sales
 * and buybacks, of contracts and fabrications, nor the cancelled ones, nor
 * the stock regularizations, which count for no member, nor the merchandises
 * outside the members' activity, and what it is worth at today's buyback
 * prices: what the shop would have paid the member for it.
 */
export async function memberHandStock(shopId: number, memberId: number, from: Date, to: Date): Promise<HandStock> {
  const m = schema.stockMovements;
  const moves = await getDb()
    .select({ delta: m.delta, ...priceColumns })
    .from(m)
    .innerJoin(schema.products, eq(schema.products.id, m.productId))
    .where(and(handStock(shopId, from, to), eq(m.memberId, memberId), eq(m.regularization, false)));
  const result: HandStock = { unitsIn: 0, unitsOut: 0, value: 0, unpriced: 0 };
  for (const move of moves) {
    if (move.delta > 0) result.unitsIn += move.delta;
    else result.unitsOut -= move.delta;
    const value = buyCost(move, Math.abs(move.delta));
    if (value == null) result.unpriced++;
    else result.value += Math.sign(move.delta) * value;
  }
  return result;
}

export type FabricationGain = {
  /** Fabrications counted. */
  count: number;
  /** Their products, at today's sale prices. */
  made: number;
  /** Their resources, at today's buyback prices. */
  cost: number;
  /** What they gained: `made` − `cost`. */
  gain: number;
  /** Movements left out because their merchandise has no price on that side. */
  unpriced: number;
};

/**
 * The fabrications a member started that were laid in the stock between two
 * instants, whoever laid them, and what they gained: their products at
 * today's sale prices, wholesale included, minus their resources at today's
 * buyback prices.
 */
export async function memberFabrications(shopId: number, memberId: number, from: Date, to: Date): Promise<FabricationGain> {
  const f = schema.fabrications;
  const m = schema.stockMovements;
  const [fabrications, moves] = await Promise.all([
    getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(f)
      .where(and(eq(f.shopId, shopId), eq(f.memberId, memberId), gte(f.finishedAt, from), lt(f.finishedAt, to))),
    getDb()
      .select({ delta: m.delta, ...priceColumns })
      .from(m)
      .innerJoin(f, eq(f.id, m.fabricationId))
      .innerJoin(schema.products, eq(schema.products.id, m.productId))
      .where(
        and(
          eq(f.shopId, shopId),
          eq(f.memberId, memberId),
          gte(f.finishedAt, from),
          lt(f.finishedAt, to),
          isNull(m.cancelledAt),
        ),
      ),
  ]);
  const result: FabricationGain = { count: fabrications[0]?.count ?? 0, made: 0, cost: 0, gain: 0, unpriced: 0 };
  for (const move of moves) {
    const units = Math.abs(move.delta);
    const value = move.delta > 0 ? goodsValue(move, units) : buyCost(move, units);
    if (value == null) result.unpriced++;
    else if (move.delta > 0) result.made += value;
    else result.cost += value;
  }
  result.gain = result.made - result.cost;
  return result;
}

/**
 * One line of a member's activity: a register line (sale, buyback, cash
 * movement) or a stock movement made by hand on the Inventaire, which has no
 * money. The stock movements of register lines are left out: their line says it.
 */
export type ActivityLine = {
  source: "ligne" | "stock";
  id: number;
  /** The register line's kind, or "stock". */
  kind: TransactionKind | "stock";
  label: string;
  /** Units: positive for a register line, signed (+ in, − out) for a stock movement. */
  quantity: number;
  amount: number;
  /** Who paid or was paid, or the reason of a stock movement. */
  detail: string | null;
  notes: string | null;
  /** A sale or buyback whose septims are not in the till yet. */
  tillPending: boolean;
  /** Who wrote it. */
  memberId: number;
  memberName: string;
  /** The same for every line of one entry: see `entryKeyColumn` and `movementEntryKey`. */
  entryKey: string | null;
  /** What settling it settles with it: see `pendingEntryColumns`. */
  entryLines: number;
  pendingTotal: number;
  entryItems: string;
  /** The septims of its whole entry: see `entrySumColumn`. */
  entrySum: number | null;
  createdAt: Date;
  cancelledAt: Date | null;
  cancelledBy: string | null;
  /** Who last changed its septims, or a stock movement's units. */
  editedBy: string | null;
  /** For its buttons (`ButtonLine`); `stockBack` is 0 for a stock movement. */
  productId: number | null;
  stockBack: number;
  entryActiveItems: string;
  entryCancelledItems: string;
  /** A stock movement of a fabrication: it changes with its fabrication, never by hand. */
  locked: boolean;
  /** A stock movement marked as a stock regularization. */
  regularization: boolean;
  /** Its merchandise is outside the members' activity, and it is not a fabrication's: not in its totals. */
  outsideActivity: boolean;
};

const canceller = alias(schema.members, "canceller");
const editor = alias(schema.members, "editor");

/** What the Recherche's "Opération" filter keeps: a kind of register line, the stock movements, or the lines waiting for the till. */
export const ACTIVITY_OPERATIONS = ["vente", "rachat", "caisse", "stock", "attente"] as const;
export type ActivityOperation = (typeof ACTIVITY_OPERATIONS)[number];

/**
 * Which activity lines: one member's or everyone's, between two instants or
 * ever, only those with `q` in their written texts (see `searchActivity`),
 * and only those of one operation.
 */
export type ActivityFilter = { memberId?: number; from?: Date; to?: Date; q?: string; operation?: ActivityOperation };

/** Both kinds of activity lines as one SQL source; columns come from the schema so tsc checks them. */
function activitySource(shopId: number, { memberId, from, to, q, operation }: ActivityFilter) {
  const t = schema.transactions;
  const m = schema.stockMovements;
  const p = schema.products;
  const author = schema.members;
  const entry = pendingEntryColumns();
  const state = entryStateColumns();
  const stock = stockMovedColumns();
  const moves = movementStateColumns();
  const pattern = q ? containing(q) : null;
  // Which register lines the operation keeps; the stock movements are kept by "stock" alone.
  const lineKinds =
    operation == null
      ? sql`true`
      : operation === "stock"
        ? sql`false`
        : operation === "attente"
          ? // As the register's filter: cancelled lines waiting for the till stay listed.
            sql`${t.tillPending}`
          : operation === "caisse"
            ? inArray(t.kind, [...CASH_KINDS])
            : sql`${t.kind} = ${operation}`;
  const stockKept = operation == null || operation === "stock" ? sql`true` : sql`false`;
  // One condition per table, `true` where nothing narrows it.
  const where = (member: AnyColumn, created: AnyColumn, texts: AnyColumn[]) => sql.join(
    [
      memberId == null ? sql`true` : sql`${member} = ${memberId}`,
      from == null ? sql`true` : sql`${created} >= ${from.toISOString()}::timestamptz`,
      to == null ? sql`true` : sql`${created} < ${to.toISOString()}::timestamptz`,
      pattern == null ? sql`true` : sql`(${sql.join(texts.map((c) => sql`${c} ilike ${pattern}`), sql` or `)})`,
    ],
    sql` and `,
  );
  return sql`
    select 'ligne' as source, ${t.id} as id, ${t.kind}::text as kind, ${t.label} as label,
      ${t.quantity} as quantity, ${t.amount} as amount, ${t.counterparty} as detail, ${t.notes} as notes,
      ${t.memberId} as member_id, ${author.name} as member_name,
      ${t.tillPending} as till_pending, ${t.createdAt} as created_at, ${t.cancelledAt} as cancelled_at, ${canceller.name} as cancelled_by,
      ${entry.entryLines} as entry_lines, ${entry.pendingTotal} as pending_total, ${entry.entryItems} as entry_items,
      ${entryKeyColumn()} as entry_key, ${entrySumColumn()} as entry_sum,
      ${editor.name} as edited_by, ${t.productId} as product_id, ${stock.stockMoved} as stock_moved, ${stock.stockMoves} as stock_moves,
      ${state.entryActiveItems} as entry_active_items, ${state.entryCancelledItems} as entry_cancelled_items,
      false as locked, false as regularization,
      not ${countsInActivity(t.productId)} as outside_activity
    from ${t}
    join ${author} on ${author.id} = ${t.memberId}
    left join ${schema.members} ${canceller} on ${canceller.id} = ${t.cancelledBy}
    left join ${schema.members} ${editor} on ${editor.id} = ${t.editedBy}
    where ${t.shopId} = ${shopId} and ${lineKinds} and ${where(t.memberId, t.createdAt, [t.label, t.counterparty, t.notes])}
    union all
    select 'stock', ${m.id}, 'stock', ${p.name}, ${m.delta}, 0, ${m.reason}, null, ${m.memberId}, ${author.name},
      false, ${m.createdAt}, ${m.cancelledAt}, ${canceller.name},
      0, 0, '', ${movementEntryKey()}, null,
      ${editor.name}, ${m.productId}, 0, 0, ${moves.entryActiveItems}, ${moves.entryCancelledItems},
      ${m.fabricationId} is not null or ${m.contractId} is not null, ${m.regularization},
      -- A fabrication's movements count in its gain, whatever their merchandise.
      not ${countsInActivity(m.productId)} and ${m.fabricationId} is null
    from ${m}
    join ${p} on ${p.id} = ${m.productId}
    join ${author} on ${author.id} = ${m.memberId}
    left join ${schema.members} ${canceller} on ${canceller.id} = ${m.cancelledBy}
    left join ${schema.members} ${editor} on ${editor.id} = ${m.editedBy}
    where ${m.shopId} = ${shopId} and ${m.transactionId} is null and ${stockKept} and ${where(m.memberId, m.createdAt, [p.name, m.reason])}`;
}

/** Activity lines, newest first. */
async function activityLines(
  shopId: number,
  filter: ActivityFilter,
  { limit, offset = 0 }: { limit: number; offset?: number },
): Promise<ActivityLine[]> {
  const rows = await getDb().execute<Record<string, unknown>>(sql`
    select * from (${activitySource(shopId, filter)}) a
    order by created_at desc, source, id desc
    limit ${limit} offset ${offset}`);
  return rows.map((r) => ({
    source: r.source as ActivityLine["source"],
    id: Number(r.id),
    kind: r.kind as ActivityLine["kind"],
    label: String(r.label),
    quantity: Number(r.quantity),
    amount: Number(r.amount),
    detail: (r.detail as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    memberId: Number(r.member_id),
    memberName: String(r.member_name),
    tillPending: r.till_pending === true,
    entryLines: Number(r.entry_lines),
    pendingTotal: Number(r.pending_total),
    entryItems: String(r.entry_items ?? ""),
    entryKey: (r.entry_key as string | null) ?? null,
    entrySum: r.entry_sum == null ? null : Number(r.entry_sum),
    createdAt: new Date(r.created_at as string),
    cancelledAt: r.cancelled_at ? new Date(r.cancelled_at as string) : null,
    cancelledBy: (r.cancelled_by as string | null) ?? null,
    editedBy: (r.edited_by as string | null) ?? null,
    productId: r.product_id == null ? null : Number(r.product_id),
    stockBack:
      r.source === "ligne"
        ? stockBackOf(
            { kind: r.kind as TransactionKind, productId: r.product_id == null ? null : Number(r.product_id), quantity: Number(r.quantity) },
            Number(r.stock_moved),
            Number(r.stock_moves),
          )
        : 0,
    entryActiveItems: String(r.entry_active_items ?? ""),
    entryCancelledItems: String(r.entry_cancelled_items ?? ""),
    locked: r.locked === true,
    regularization: r.regularization === true,
    outsideActivity: r.outside_activity === true,
  }));
}

async function activityCount(shopId: number, filter: ActivityFilter) {
  const [row] = await getDb().execute<{ total: number }>(
    sql`select count(*)::int as total from (${activitySource(shopId, filter)}) a`,
  );
  return row.total;
}

/** A member's activity in the shop between two instants, newest first. */
export function memberActivity(
  shopId: number,
  memberId: number,
  from: Date,
  to: Date,
  page: { limit: number; offset?: number },
): Promise<ActivityLine[]> {
  return activityLines(shopId, { memberId, from, to }, page);
}

/** Number of lines of a member's activity in the shop between two instants. */
export function memberActivityCount(shopId: number, memberId: number, from: Date, to: Date) {
  return activityCount(shopId, { memberId, from, to });
}

/**
 * Every member's activity lines in the shop, newest first, with `q` (if any)
 * in what was written on them: a register line's article, label, client or
 * seller and notes, a stock movement's merchandise and reason. The stock
 * movements of register lines are left out, as in a member's activity: their
 * line says it.
 */
export function searchActivity(
  shopId: number,
  filter: ActivityFilter,
  page: { limit: number; offset?: number },
) {
  return activityLines(shopId, filter, page);
}

/** Number of lines `searchActivity` finds. */
export function searchActivityCount(shopId: number, filter: ActivityFilter) {
  return activityCount(shopId, filter);
}

/**
 * A member's part of the shop's sales, buybacks and hand stock-ins over a
 * period, from 0 to 1. `contracts` is the part of the shop's sales from the
 * contracts the member delivered: within `sales`.
 */
export type MemberShare = { sales: number; contracts: number; buybacks: number; stockIn: number };

/** The part of a member who did none of it. */
export const NO_SHARE: MemberShare = { sales: 0, contracts: 0, buybacks: 0, stockIn: 0 };

/**
 * Each member's part, between two instants, of the septims of the shop's
 * sales and of its buybacks (cancelled lines left out, those still waiting
 * for the till counted), and of the units put in the stock by hand, as
 * `memberHandStock` counts them: a member's part of the members' stock-ins,
 * the stock regularizations left out. The merchandises outside the members'
 * activity count nowhere. A member with none of it is left out.
 * `regularization` is the regularizations' part of all the stock-ins,
 * theirs included, and whether anything came in at all.
 */
export async function memberShares(
  shopId: number,
  from: Date,
  to: Date,
): Promise<{ members: Map<number, MemberShare>; regularization: { share: number; any: boolean } }> {
  const t = schema.transactions;
  const m = schema.stockMovements;
  const [money, stock] = await Promise.all([
    getDb()
      .select({
        memberId: t.memberId,
        sales: sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = 'vente'), 0)::float8`,
        contracts: sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = 'vente' and ${t.contractId} is not null), 0)::float8`,
        buybacks: sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = 'rachat'), 0)::float8`,
      })
      .from(t)
      .where(
        and(eq(t.shopId, shopId), isNull(t.cancelledAt), gte(t.createdAt, from), lt(t.createdAt, to), countsInActivity(t.productId)),
      )
      .groupBy(t.memberId),
    getDb()
      .select({ memberId: m.memberId, regularization: m.regularization, units: sql<number>`sum(${m.delta})::float8` })
      .from(m)
      .where(and(handStock(shopId, from, to), sql`${m.delta} > 0`))
      .groupBy(m.memberId, m.regularization),
  ]);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const sales = sum(money.map((row) => row.sales));
  const buybacks = sum(money.map((row) => row.buybacks));
  // A regularization can be far bigger than the members' stock-ins: their parts leave it out.
  const stockIn = sum(stock.filter((row) => !row.regularization).map((row) => row.units));
  const regularized = sum(stock.filter((row) => row.regularization).map((row) => row.units));
  const part = (value: number, of: number) => (of > 0 ? value / of : 0);
  const shares = new Map<number, MemberShare>();
  const of = (id: number) => shares.get(id) ?? NO_SHARE;
  for (const row of money) {
    shares.set(row.memberId, {
      ...of(row.memberId),
      sales: part(row.sales, sales),
      contracts: part(row.contracts, sales),
      buybacks: part(row.buybacks, buybacks),
    });
  }
  for (const row of stock) {
    if (!row.regularization) shares.set(row.memberId, { ...of(row.memberId), stockIn: part(row.units, stockIn) });
  }
  const regularization = { share: part(regularized, stockIn + regularized), any: stockIn + regularized > 0 };
  return { members: shares, regularization };
}
