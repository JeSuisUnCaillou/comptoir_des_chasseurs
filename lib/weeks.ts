import "server-only";
import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { addDays, parisDay } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import { entryOf } from "@/lib/register";

/**
 * The shops' weeks run on their own, Monday 00:00 to Sunday 24:00 in Paris:
 * nothing is declared. A week counts the lines written in it, by their date.
 */

/** One week of the shop, in septims unless said otherwise; money waiting for the till left out. */
export type WeekFigures = {
  /** Its Monday, "YYYY-MM-DD". */
  monday: string;
  sales: number;
  buybacks: number;
  /** Sales minus buybacks. */
  margin: number;
  inflows: number;
  outflows: number;
  /** What the till held at the end of the week, Sunday 24:00. */
  treasury: number;
  /** Sale entries: one per customer served, however many lines. */
  salesCount: number;
  /** Members who wrote a line or moved stock by hand that week. */
  activeMembers: number;
};

/** The Paris week of a timestamp column, as its Monday "YYYY-MM-DD". */
function weekColumn(createdAt: typeof schema.transactions.createdAt | typeof schema.stockMovements.createdAt) {
  return sql<string>`to_char(date_trunc('week', ${createdAt} at time zone 'Europe/Paris'), 'YYYY-MM-DD')`;
}

function sumKind(kind: "vente" | "rachat" | "entree" | "sortie") {
  const t = schema.transactions;
  return sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = ${kind}), 0)::int`;
}

/**
 * The `count` weeks ending with the one starting on `lastMonday`, oldest
 * first, every week there even when nothing was written in it.
 */
export async function weekHistory(shopId: number, lastMonday: string, count = 12): Promise<WeekFigures[]> {
  const t = schema.transactions;
  const m = schema.stockMovements;
  const firstMonday = addDays(lastMonday, -7 * (count - 1));
  const from = parisDay(firstMonday)!;
  const to = parisDay(lastMonday, 7)!;
  const db = getDb();
  const week = weekColumn(t.createdAt);
  const moveWeek = weekColumn(m.createdAt);
  const [money, writers, movers] = await Promise.all([
    // Every week since the opening, for what the till held at the end of each.
    db
      .select({
        week,
        sales: sumKind("vente"),
        buybacks: sumKind("rachat"),
        inflows: sumKind("entree"),
        outflows: sumKind("sortie"),
        salesCount: sql<number>`count(distinct ${entryOf(t)}) filter (where ${t.kind} = 'vente')::int`,
      })
      .from(t)
      .where(and(eq(t.shopId, shopId), isNull(t.cancelledAt), eq(t.tillPending, false), lt(t.createdAt, to)))
      .groupBy(week)
      .orderBy(week),
    db
      .selectDistinct({ week, memberId: t.memberId })
      .from(t)
      .where(and(eq(t.shopId, shopId), isNull(t.cancelledAt), gte(t.createdAt, from), lt(t.createdAt, to))),
    db
      .selectDistinct({ week: moveWeek, memberId: m.memberId })
      .from(m)
      .where(
        and(
          eq(m.shopId, shopId),
          isNull(m.transactionId),
          isNull(m.cancelledAt),
          gte(m.createdAt, from),
          lt(m.createdAt, to),
        ),
      ),
  ]);

  const active = new Map<string, Set<number>>();
  for (const { week: w, memberId } of [...writers, ...movers]) {
    if (!active.has(w)) active.set(w, new Set());
    active.get(w)!.add(memberId);
  }
  const byWeek = new Map(money.map((row) => [row.week, row]));
  let treasury = 0;
  for (const row of money) if (row.week < firstMonday) treasury += row.sales + row.inflows - row.buybacks - row.outflows;

  return Array.from({ length: count }, (_, i) => {
    const monday = addDays(firstMonday, 7 * i);
    const row = byWeek.get(monday) ?? { sales: 0, buybacks: 0, inflows: 0, outflows: 0, salesCount: 0 };
    treasury += row.sales + row.inflows - row.buybacks - row.outflows;
    return {
      monday,
      sales: row.sales,
      buybacks: row.buybacks,
      margin: row.sales - row.buybacks,
      inflows: row.inflows,
      outflows: row.outflows,
      treasury,
      salesCount: row.salesCount,
      activeMembers: active.get(monday)?.size ?? 0,
    };
  });
}

/** What one member did in a week: septims of their sales and buybacks, units they moved by hand. */
export type WeekPerson = {
  memberId: number;
  name: string;
  /** Sales whose septims are in the till, and those still waiting for it. */
  sales: number;
  pendingSales: number;
  buybacks: number;
  pendingBuybacks: number;
  /** Units put in and taken out of the stock by hand (hunts, losses, fabrications…). */
  unitsIn: number;
  unitsOut: number;
};

/** Each member who wrote a line or moved stock by hand between two instants, by name. */
export async function weekPeople(shopId: number, from: Date, to: Date): Promise<WeekPerson[]> {
  const t = schema.transactions;
  const m = schema.stockMovements;
  const db = getDb();
  const sumOf = (kind: "vente" | "rachat", pending: boolean) =>
    sql<number>`coalesce(sum(${t.amount}) filter (where ${t.kind} = ${kind} and ${t.tillPending} = ${pending}), 0)::int`;
  const [money, moves] = await Promise.all([
    db
      .select({
        memberId: t.memberId,
        name: schema.members.name,
        sales: sumOf("vente", false),
        pendingSales: sumOf("vente", true),
        buybacks: sumOf("rachat", false),
        pendingBuybacks: sumOf("rachat", true),
      })
      .from(t)
      .innerJoin(schema.members, eq(schema.members.id, t.memberId))
      .where(and(eq(t.shopId, shopId), isNull(t.cancelledAt), gte(t.createdAt, from), lt(t.createdAt, to)))
      .groupBy(t.memberId, schema.members.name),
    db
      .select({
        memberId: m.memberId,
        name: schema.members.name,
        unitsIn: sql<number>`coalesce(sum(greatest(${m.delta}, 0)), 0)::int`,
        unitsOut: sql<number>`coalesce(sum(greatest(-${m.delta}, 0)), 0)::int`,
      })
      .from(m)
      .innerJoin(schema.members, eq(schema.members.id, m.memberId))
      .where(
        and(
          eq(m.shopId, shopId),
          isNull(m.transactionId),
          isNull(m.cancelledAt),
          gte(m.createdAt, from),
          lt(m.createdAt, to),
        ),
      )
      .groupBy(m.memberId, schema.members.name),
  ]);
  const people = new Map<number, WeekPerson>();
  const person = (memberId: number, name: string) => {
    if (!people.has(memberId)) {
      people.set(memberId, {
        memberId,
        name,
        sales: 0,
        pendingSales: 0,
        buybacks: 0,
        pendingBuybacks: 0,
        unitsIn: 0,
        unitsOut: 0,
      });
    }
    return people.get(memberId)!;
  };
  for (const row of money) Object.assign(person(row.memberId, row.name), row);
  for (const row of moves) Object.assign(person(row.memberId, row.name), row);
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** The merchandise sold most between two instants, by septims: lines not cancelled, in the till or not. */
export async function topSales(shopId: number, from: Date, to: Date, limit = 5) {
  const t = schema.transactions;
  const amount = sql<number>`sum(${t.amount})::int`;
  // A merchandise by its name today, whatever it was called when sold; a free article by its text.
  const label = sql<string>`coalesce(${schema.products.name}, ${t.label})`;
  return getDb()
    .select({ label, quantity: sql<number>`sum(${t.quantity})::int`, amount })
    .from(t)
    .leftJoin(schema.products, eq(schema.products.id, t.productId))
    .where(
      and(eq(t.shopId, shopId), eq(t.kind, "vente"), isNull(t.cancelledAt), gte(t.createdAt, from), lt(t.createdAt, to)),
    )
    .groupBy(label)
    .orderBy(desc(amount), label)
    .limit(limit);
}
