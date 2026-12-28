import "server-only";
import { and, count, desc, eq, gte, inArray, isNull, lt, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema, type Tx } from "@/lib/db";
import type { TransactionKind } from "@/lib/db/schema";
import { daysBetween, parisToday } from "@/lib/dates";
import { stockDelta } from "@/lib/transaction-kinds";
import { weekEndList } from "@/lib/week-ends";
import { weekList, type WeekSpan } from "@/lib/weeks";

export type RegisterFilter = {
  kinds?: TransactionKind[];
  from?: Date;
  to?: Date;
  memberId?: number;
  /** Only the lines waiting for the till. */
  tillPending?: boolean;
  /** Only the lines not cancelled. */
  live?: boolean;
  /** Without the lines of merchandises outside the members' activity (`products.outsideActivity`). */
  activity?: boolean;
};

const canceller = alias(schema.members, "canceller");
const editor = alias(schema.members, "editor");
const sameEntry = alias(schema.transactions, "same_entry");

type EntryColumns = Record<"shopId" | "memberId" | "kind" | "createdAt" | "tillPending" | "cancelledAt", AnyColumn>;

/**
 * What makes lines one entry: `recordLines` (lib/transactions.ts) writes them in one database
 * transaction, so they share their shop, their author, their kind and their
 * instant (now() is the start of the transaction). The instant stays in SQL, which
 * keeps its microseconds. Settling, saying what settling settles and showing
 * an entry as one block all read it from here.
 */
export function entryOf(rows: EntryColumns) {
  return sql`(${rows.shopId}, ${rows.memberId}, ${rows.kind}, ${rows.createdAt})`;
}

/** The lines of `rows` still waiting for the till in the entry `line` (an `entryOf`). */
function pendingOfSameEntry(rows: EntryColumns, line: SQL) {
  return sql`${entryOf(rows)} = ${line} and ${rows.tillPending} and ${rows.cancelledAt} is null`;
}

/** The same text for every line of one entry, to show them together. */
export function entryKeyColumn() {
  return sql<string>`${entryOf(schema.transactions)}::text`;
}

/**
 * For a line waiting for the till, what `settleEntry` would settle with it:
 * the number of lines of its entry still waiting, their total, and one
 * "quantity × label" per line. Correlated on the outer `transactions` row, so
 * the confirmation can say what one click settles.
 */
export function pendingEntryColumns() {
  const t = schema.transactions;
  const s = sameEntry;
  const from = sql`from ${schema.transactions} ${s}
    where ${pendingOfSameEntry(s, entryOf(t))}`;
  const pending = sql`${t.tillPending} and ${t.cancelledAt} is null`;
  return {
    entryLines: sql<number>`case when ${pending} then (select count(*)::int ${from}) else 0 end`,
    pendingTotal: sql<number>`case when ${pending} then (select coalesce(sum(${s.amount}), 0)::int ${from}) else 0 end`,
    entryItems: sql<string>`case when ${pending} then (select string_agg(${s.quantity} || ' × ' || ${s.label}, E'\n' order by ${s.id}) ${from}) else '' end`,
  };
}

/**
 * For a line of an entry of several lines, the septims of the whole entry, its
 * cancelled lines left out, whatever page its lines fall on; null for a line
 * alone, or when every line is cancelled. Unsigned, like `amount`.
 */
export function entrySumColumn() {
  const t = schema.transactions;
  const s = sameEntry;
  return sql<number | null>`(select case when count(*) > 1 and count(*) filter (where ${s.cancelledAt} is null) > 0
      then (sum(${s.amount}) filter (where ${s.cancelledAt} is null))::int end
    from ${schema.transactions} ${s} where ${entryOf(s)} = ${entryOf(t)})`;
}

/** Every line of the entry holding line `id` (see `entryOf`). */
export function sameEntryAs(id: number) {
  const t = schema.transactions;
  const s = sameEntry;
  return sql`${entryOf(t)} = (select ${s.shopId}, ${s.memberId}, ${s.kind}, ${s.createdAt}
    from ${schema.transactions} ${s} where ${s.id} = ${id})`;
}

/**
 * For each line, its whole entry, whatever page its lines fall on: one
 * "quantity × label" per line still counted and per line cancelled, so one
 * click can cancel or restore them all and its confirmation can say which.
 */
export function entryStateColumns() {
  const t = schema.transactions;
  const s = sameEntry;
  const from = sql`from ${schema.transactions} ${s} where ${entryOf(s)} = ${entryOf(t)}`;
  const items = (cancelled: boolean) =>
    sql<string>`coalesce((select string_agg(${s.quantity} || ' × ' || ${s.label}, E'\n' order by ${s.id}) ${from}
      and ${s.cancelledAt} is ${cancelled ? sql`not null` : sql`null`}), '')`;
  return {
    entryActiveItems: items(false),
    entryCancelledItems: items(true),
  };
}

/**
 * A register line or a stock movement of this merchandise counts in the
 * members' activity: no merchandise (a cash movement), or one not set outside it.
 */
export function countsInActivity(productId: AnyColumn) {
  const p = schema.products;
  return sql`not exists (select 1 from ${p} where ${p.id} = ${productId} and ${p.outsideActivity})`;
}

/** The shop's lines matching the filter. */
function conditions(shopId: number, filter: RegisterFilter) {
  const t = schema.transactions;
  const where: SQL[] = [eq(t.shopId, shopId)];
  if (filter.kinds?.length) where.push(inArray(t.kind, filter.kinds));
  if (filter.from) where.push(gte(t.createdAt, filter.from));
  if (filter.to) where.push(lt(t.createdAt, filter.to));
  if (filter.memberId) where.push(eq(t.memberId, filter.memberId));
  if (filter.tillPending) where.push(eq(t.tillPending, true));
  if (filter.live) where.push(isNull(t.cancelledAt));
  if (filter.activity) where.push(countsInActivity(t.productId));
  return where;
}

/**
 * What the line's stock movements moved (their sum) and how many there are,
 * read by `cancelStockDelta`. The one place that says which movements belong
 * to a line: the confirmation reads it as columns of the register, the
 * cancellation through `stockHeldByLine`, so both announce and do the same.
 */
export function stockMovedColumns() {
  const m = schema.stockMovements;
  const t = schema.transactions;
  const of = sql`from ${m} where ${m.transactionId} = ${t.id} and ${m.productId} = ${t.productId}`;
  return {
    stockMoved: sql<number>`(select coalesce(sum(${m.delta}), 0)::int ${of})`,
    stockMoves: sql<number>`(select count(*)::int ${of})`,
  };
}

/** `stockMovedColumns` for one line, read inside the transaction that cancels it. */
export async function stockHeldByLine(tx: Tx, lineId: number) {
  const t = schema.transactions;
  const [held] = await tx.select(stockMovedColumns()).from(t).where(eq(t.id, lineId));
  return held ?? { stockMoved: 0, stockMoves: 0 };
}

/**
 * What cancelling a line still counted does to the stock: it gives back what
 * the line holds. That is what its stock movements moved (`moved`, their sum:
 * a sale beyond the stock takes less than it sells), plus, for a line
 * imported from the old app, the movement it never wrote: its quantity.
 * A line written here starts with one movement, and each cancellation and
 * each restoration adds one, so a line still counted has an odd number of
 * them (`moves`) when written here, an even number when imported. Used by
 * `cancelLines` and by the confirmation that announces it.
 */
export function cancelStockDelta(kind: TransactionKind, quantity: number, moved: number, moves: number) {
  const unwritten = moves % 2 === 0 ? stockDelta(kind, quantity) : 0;
  return -(moved + unwritten);
}

/** Units cancelling the line puts back in stock (or takes out, for a buyback), from `stockMovedColumns`. */
export function stockBackOf(
  line: { kind: TransactionKind; productId: number | null; quantity: number },
  moved: number,
  moves: number,
) {
  return line.productId == null ? 0 : Math.abs(cancelStockDelta(line.kind, line.quantity, moved, moves));
}

export async function registerEntries(
  shopId: number,
  filter: RegisterFilter,
  { limit, offset = 0 }: { limit: number; offset?: number },
) {
  const t = schema.transactions;
  const where = conditions(shopId, filter);
  return getDb()
    .select({
      id: t.id,
      kind: t.kind,
      label: t.label,
      productId: t.productId,
      quantity: t.quantity,
      amount: t.amount,
      counterparty: t.counterparty,
      notes: t.notes,
      tillPending: t.tillPending,
      createdAt: t.createdAt,
      cancelledAt: t.cancelledAt,
      member: schema.members.name,
      memberId: t.memberId,
      cancelledBy: canceller.name,
      editedBy: editor.name,
      entryKey: entryKeyColumn(),
      entrySum: entrySumColumn(),
      ...stockMovedColumns(),
      ...pendingEntryColumns(),
      ...entryStateColumns(),
    })
    .from(t)
    .innerJoin(schema.members, eq(schema.members.id, t.memberId))
    .leftJoin(canceller, eq(canceller.id, t.cancelledBy))
    .leftJoin(editor, eq(editor.id, t.editedBy))
    .where(and(...where))
    .orderBy(desc(t.createdAt), desc(t.id))
    .limit(limit)
    .offset(offset)
    .then((rows) =>
      rows.map(({ stockMoved, stockMoves, ...row }) => ({
        ...row,
        stockBack: stockBackOf(row, stockMoved, stockMoves),
      })),
    );
}

export type RegisterEntry = Awaited<ReturnType<typeof registerEntries>>[number];

/**
 * The lines still counted of the entry holding line `id`, in the order they
 * were written, for editing their septims; empty when there is none in the shop.
 */
export async function entryLines(shopId: number, id: number) {
  const t = schema.transactions;
  return getDb()
    .select({
      id: t.id,
      kind: t.kind,
      label: t.label,
      productId: t.productId,
      quantity: t.quantity,
      amount: t.amount,
      counterparty: t.counterparty,
      notes: t.notes,
      tillPending: t.tillPending,
      createdAt: t.createdAt,
      member: schema.members.name,
      memberId: t.memberId,
    })
    .from(t)
    .innerJoin(schema.members, eq(schema.members.id, t.memberId))
    .where(and(eq(t.shopId, shopId), sameEntryAs(id), isNull(t.cancelledAt)))
    .orderBy(t.id);
}

export type EntryLine = Awaited<ReturnType<typeof entryLines>>[number];

/** Number of lines (cancelled ones included) matching the filter. */
export async function registerCount(shopId: number, filter: RegisterFilter = {}) {
  const [row] = await getDb()
    .select({ total: count() })
    .from(schema.transactions)
    .where(and(...conditions(shopId, filter)));
  return row.total;
}

/**
 * The septims of the entry holding line `id` of the shop are now in the till,
 * or out of it: every line of that entry waiting for the till counts in it
 * from now on (see `pendingOfSameEntry`).
 */
export async function settleEntry(shopId: number, id: number) {
  const t = schema.transactions;
  const line = getDb()
    .select({ shopId: t.shopId, memberId: t.memberId, kind: t.kind, createdAt: t.createdAt })
    .from(t)
    .where(and(eq(t.id, id), eq(t.shopId, shopId)));
  await getDb()
    .update(t)
    .set({ tillPending: false })
    .where(pendingOfSameEntry(t, sql`(${line})`));
}

/**
 * Every line of the member waiting for the till, cancelled ones left out, is
 * now in it or out of it. Returns how many lines, and their net (money in
 * minus money out, as `toSettle` counts it).
 */
export async function settleAllPending(tx: Tx, shopId: number, memberId: number) {
  const t = schema.transactions;
  const settled = await tx
    .update(t)
    .set({ tillPending: false })
    .where(and(...conditions(shopId, { memberId, tillPending: true, live: true })))
    .returning({ kind: t.kind, amount: t.amount });
  const sums: TillSums = { sales: 0, buybacks: 0, inflows: 0, outflows: 0 };
  for (const line of settled) {
    const field = (Object.keys(TILL_FIELDS) as (keyof TillSums)[]).find((f) => TILL_FIELDS[f] === line.kind)!;
    sums[field] += line.amount;
  }
  return { lines: settled.length, net: toSettle(tillOf(sums)).net };
}

/**
 * The purchase holding line `id` of the shop is in the chest: its lines no
 * longer remind anyone to put their merchandise there.
 */
export async function clearStockReminder(shopId: number, id: number) {
  const t = schema.transactions;
  const line = getDb()
    .select({ shopId: t.shopId, memberId: t.memberId, kind: t.kind, createdAt: t.createdAt })
    .from(t)
    .where(and(eq(t.id, id), eq(t.shopId, shopId)));
  await getDb()
    .update(t)
    .set({ stockReminder: false })
    .where(sql`${entryOf(t)} = (${line}) and ${t.stockReminder}`);
}

/** A purchase whose merchandise its author asked to be reminded to put in the chest. */
export type StockReminder = {
  /** Its first line, which the « C'est déposé » button names. */
  id: number;
  createdAt: Date;
  counterparty: string | null;
  items: { label: string; quantity: number }[];
};

/** The member's purchase lines still to put in the chest, cancelled ones left out. */
function reminderOf(shopId: number, memberId: number) {
  const t = schema.transactions;
  return and(eq(t.shopId, shopId), eq(t.memberId, memberId), eq(t.stockReminder, true), isNull(t.cancelledAt));
}

/** The member's purchases still to put in the chest, oldest first, cancelled lines left out. */
export async function stockReminders(shopId: number, memberId: number): Promise<StockReminder[]> {
  const t = schema.transactions;
  const rows = await getDb()
    .select({
      id: t.id,
      createdAt: t.createdAt,
      counterparty: t.counterparty,
      label: t.label,
      quantity: t.quantity,
      entryKey: entryKeyColumn(),
    })
    .from(t)
    .where(reminderOf(shopId, memberId))
    .orderBy(t.createdAt, t.id);
  const entries = new Map<string, StockReminder>();
  for (const { entryKey, label, quantity, ...line } of rows) {
    const entry = entries.get(entryKey) ?? { ...line, items: [] };
    entry.items.push({ label, quantity });
    entries.set(entryKey, entry);
  }
  return [...entries.values()];
}

/** How many lines of the member's purchases are still to put in the chest. */
export async function stockReminderCount(shopId: number, memberId: number) {
  const t = schema.transactions;
  const [row] = await getDb()
    .select({ total: count() })
    .from(t)
    .where(reminderOf(shopId, memberId));
  return row.total;
}

export type Till = {
  sales: number;
  buybacks: number;
  inflows: number;
  outflows: number;
  /** What the till holds: sales and inflows minus buybacks and outflows. */
  balance: number;
  /** Sales minus buybacks, cash movements left out. */
  margin: number;
};

/** What waiting money asks of its authors: septims to put in the till, septims to take from it. */
export function toSettle(waiting: Till) {
  const deposit = waiting.sales + waiting.inflows;
  const take = waiting.buybacks + waiting.outflows;
  return { deposit, take, net: deposit - take };
}

/** Whether any money is written but waiting for the till (see pendingTotals). */
export function hasPending(waiting: Till) {
  return waiting.sales + waiting.inflows + waiting.buybacks + waiting.outflows > 0;
}

type TillSums = Omit<Till, "balance" | "margin">;

function tillOf({ sales, buybacks, inflows, outflows }: TillSums): Till {
  return {
    sales,
    buybacks,
    inflows,
    outflows,
    balance: sales + inflows - buybacks - outflows,
    margin: sales - buybacks,
  };
}

const TILL_FIELDS: Record<keyof TillSums, TransactionKind> = {
  sales: "vente",
  buybacks: "rachat",
  inflows: "entree",
  outflows: "sortie",
};

/** Sum of the amounts of one kind, from a date when given. */
function sumOf(kind: TransactionKind, since?: Date) {
  const t = schema.transactions;
  return since
    ? sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = ${kind} and ${t.createdAt} >= ${since.toISOString()}::timestamptz), 0)::int`
    : sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = ${kind}), 0)::int`;
}

function tillColumns<P extends string>(prefix: P, since?: Date) {
  return Object.fromEntries(
    Object.entries(TILL_FIELDS).map(([field, kind]) => [`${prefix}_${field}`, sumOf(kind, since)]),
  ) as Record<`${P}_${keyof TillSums}`, SQL<number>>;
}

function tillFrom<P extends string>(row: Record<string, number>, prefix: P): Till {
  const pick = (field: keyof TillSums) => row[`${prefix}_${field}`];
  return tillOf({ sales: pick("sales"), buybacks: pick("buybacks"), inflows: pick("inflows"), outflows: pick("outflows") });
}

/** Lines not cancelled, whose money is in the till, or still waiting for it when `pending`. */
function live(pending = false) {
  const t = schema.transactions;
  return [isNull(t.cancelledAt), eq(t.tillPending, pending)];
}

/** Money in and out of the till, ignoring cancelled lines and those waiting for the till. */
export async function tillTotals(shopId: number, filter: RegisterFilter = {}): Promise<Till> {
  return totalsOf(shopId, filter, false);
}

/** The money of the lines waiting for the till: not counted in it yet. */
export async function pendingTotals(shopId: number, filter: RegisterFilter = {}): Promise<Till> {
  return totalsOf(shopId, filter, true);
}

async function totalsOf(shopId: number, filter: RegisterFilter, pending: boolean) {
  const t = schema.transactions;
  const [row] = await getDb()
    .select(tillColumns("all"))
    .from(t)
    .where(and(...live(pending), ...conditions(shopId, filter)));
  return tillFrom(row, "all");
}

/**
 * The shop's till since the start of the week going on (`week`, see
 * shopWeeks) and since the opening (`all`), with that week and the end
 * declared where it started. `days` and
 * `allDays` say for how many calendar days in Paris each counts: 0 from
 * today, null in the shop's first week or before the first line.
 */
export async function tillSummary(shop: { id: number; createdAt: Date }, now = new Date()) {
  const t = schema.transactions;
  const weeks = await shopWeeks(shop, now);
  const current = weeks.at(-1)!;
  const since = current.number > 1 ? current.from : undefined;
  const [{ first, ...sums }] = await getDb()
    .select({
      ...tillColumns("week", since),
      ...tillColumns("all"),
      first: sql<Date | null>`min(${t.createdAt})`.mapWith(t.createdAt),
    })
    .from(t)
    .where(and(eq(t.shopId, shop.id), ...live()));
  const daysSince = (from: Date | null | undefined) =>
    from ? daysBetween(parisToday(from), parisToday(now)) : null;
  return {
    week: tillFrom(sums, "week"),
    all: tillFrom(sums, "all"),
    current,
    // The end declared where it started, if any.
    started: weeks.at(-2)?.declared ?? null,
    days: daysSince(since),
    allDays: daysSince(first),
  };
}

/**
 * The weeks of the shop, Monday to Sunday in Paris (see weekList), oldest
 * first, the last one going on. Week 1 holds the opening, or earlier its
 * first line (imported from the old app) or its first declared end of the week.
 */
export async function shopWeeks(shop: { id: number; createdAt: Date }, now = new Date()) {
  const t = schema.transactions;
  const [ends, [{ first }]] = await Promise.all([
    weekEndList(shop.id),
    getDb()
      .select({ first: sql<Date | null>`min(${t.createdAt})`.mapWith(t.createdAt) })
      .from(t)
      .where(eq(t.shopId, shop.id)),
  ]);
  const opened = new Date(
    Math.min(
      shop.createdAt.getTime(),
      first?.getTime() ?? Infinity,
      ...ends.map((e) => e.declaredAt.getTime()),
    ),
  );
  return weekList(opened, ends, now);
}

/** A week of the shop with its till: its own sums, and the till at its start and end. */
export type WeekTill = WeekSpan & { till: Till; tillBefore: number; tillAfter: number };

/**
 * Every week of the shop (see shopWeeks), the latest first, with what its
 * lines brought to the till. A line written at the instant a week stops
 * counts in the next one, as on the Grand livre's tiles. The till at a week's
 * start and end is the register's today: lines still waiting for the till
 * count in none.
 */
export async function weekTills(shop: { id: number; createdAt: Date }): Promise<WeekTill[]> {
  const t = schema.transactions;
  const weeks = await shopWeeks(shop);
  // The instants the weeks stopped, in order: a line's week is 1 + how many of them it follows.
  const stops = `{${weeks.flatMap((w) => (w.to ? [`"${w.to.toISOString()}"`] : [])).join(",")}}`;
  const number = sql<number>`(width_bucket(${t.createdAt}, ${stops}::timestamptz[]) + 1)::int`;
  const rows = await getDb()
    .select({ number, ...tillColumns("week") })
    .from(t)
    .where(and(eq(t.shopId, shop.id), ...live()))
    .groupBy(sql`1`);
  const byNumber = new Map(rows.map(({ number, ...sums }) => [number, sums]));
  let balance = 0;
  const list = weeks.map((week) => {
    const sums = byNumber.get(week.number);
    const till = sums ? tillFrom(sums, "week") : tillOf({ sales: 0, buybacks: 0, inflows: 0, outflows: 0 });
    const tillBefore = balance;
    balance += till.balance;
    return { ...week, till, tillBefore, tillAfter: balance };
  });
  return list.reverse();
}

/** What the shop bought and sold of one merchandise, lines still counted: units and septims of each. */
export async function productTotals(shopId: number, productId: number) {
  const t = schema.transactions;
  const rows = await getDb()
    .select({
      kind: t.kind,
      quantity: sql<number>`coalesce(sum(${t.quantity}), 0)::int`,
      amount: sql<number>`coalesce(sum(${t.amount}), 0)::int`,
    })
    .from(t)
    .where(and(eq(t.shopId, shopId), eq(t.productId, productId), isNull(t.cancelledAt)))
    .groupBy(t.kind);
  const of = (kind: TransactionKind) => rows.find((r) => r.kind === kind) ?? { quantity: 0, amount: 0 };
  return { bought: of("rachat"), sold: of("vente") };
}
