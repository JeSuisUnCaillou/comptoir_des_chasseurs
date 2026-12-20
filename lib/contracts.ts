import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { byName, getDb, schema, type Tx } from "@/lib/db";
import type { ShopMember } from "@/lib/auth/session";
import { UserError } from "@/lib/errors";
import { CONTRACT_LINE_CHOICES_MAX } from "@/lib/forms";
import { canActOn, canDeliver } from "@/lib/policies";
import { splitPrice, unitPrice } from "@/lib/pricing";
import { activeIn } from "@/lib/products";
import { entryOf, sameEntryAs, settleEntry } from "@/lib/register";
import { moveStock, shiftStock } from "@/lib/stock";
import { cancelLines, recordLinesIn, repriceEntryIn } from "@/lib/transactions";

/** Paid contracts per page of the Contrats page. */
export const PAID_PAGE_SIZE = 12;

export type ContractValues = { name: string; client: string; dueOn: string | null; price: number | null; deliverableByAll: boolean };

/**
 * The lines of these contracts, by name of their own merchandise: each says
 * every merchandise it takes (`choices`, its own first, then the others by
 * id), and adds up their names (« Smilodon ou Smilodon des Neiges ») and
 * their stock now.
 */
async function linesOf(contractIds: number[]) {
  if (contractIds.length === 0) return new Map<number, ContractLine[]>();
  const l = schema.contractLines;
  const a = schema.contractLineAlternatives;
  const p = schema.products;
  const db = getDb();
  const [rows, alternatives] = await Promise.all([
    db
      .select({
        id: l.id,
        contractId: l.contractId,
        productId: l.productId,
        quantity: l.quantity,
        name: p.name,
        unit: p.unit,
        stock: p.stock,
      })
      .from(l)
      .innerJoin(p, eq(p.id, l.productId))
      .where(inArray(l.contractId, contractIds))
      .orderBy(byName(p.name), asc(l.id)),
    db
      .select({
        lineId: a.lineId,
        productId: a.productId,
        name: p.name,
        unit: p.unit,
        stock: p.stock,
      })
      .from(a)
      .innerJoin(l, eq(l.id, a.lineId))
      .innerJoin(p, eq(p.id, a.productId))
      .where(inArray(l.contractId, contractIds))
      .orderBy(asc(a.id)),
  ]);
  const byContract = new Map<number, ContractLine[]>();
  for (const { contractId, id, productId, quantity, name, unit, stock } of rows) {
    const choices = [{ productId, name, unit, stock }, ...alternatives.filter((alt) => alt.lineId === id)];
    const line: ContractLine = {
      id,
      productId,
      quantity,
      productName: choices.map((c) => c.name).join(" ou "),
      unit,
      stock: choices.reduce((sum, c) => sum + c.stock, 0),
      choices: choices.map(({ productId, name, unit, stock }) => ({
        productId,
        name,
        unit,
        stock,
      })),
    };
    byContract.set(contractId, [...(byContract.get(contractId) ?? []), line]);
  }
  return byContract;
}

/** A merchandise a contract line takes, with its stock now. */
export type ContractLineChoice = {
  productId: number;
  name: string;
  unit: string;
  stock: number;
};

export type ContractLine = {
  id: number;
  /** Its own merchandise, the first of `choices`. */
  productId: number;
  quantity: number;
  /** The names of all it takes, « Smilodon ou Smilodon des Neiges ». */
  productName: string;
  unit: string;
  /** The stock of all it takes, added up. */
  stock: number;
  /** Every merchandise it takes, in the order they are taken. */
  choices: ContractLineChoice[];
};

/** The sale that delivered a contract, if any. */
const delivery = alias(schema.transactions, "delivery");

/** Another line of the delivery's sale. */
const deliveryLine = alias(schema.transactions, "delivery_line");

/** Some line of the delivery's sale still counted, waiting for the till if `pending`. */
function deliveryLineLeft(pending: boolean) {
  return sql`exists (select 1 from ${schema.transactions} ${deliveryLine}
    where ${entryOf(deliveryLine)} = ${entryOf(delivery)} and ${deliveryLine.cancelledAt} is null
    ${pending ? sql`and ${deliveryLine.tillPending}` : sql``})`;
}

/**
 * Delivered: marked so and some line of its sale still counted (cancelling
 * that sale in the register undoes the delivery; cancelling one of its lines
 * does not). Paid: delivered, and no line of its sale waits for the till; a
 * contract delivered before prices has no sale and is paid.
 */
const deliveredSql = sql<boolean>`(${schema.contracts.deliveredAt} is not null and (${schema.contracts.deliveryLineId} is null or ${deliveryLineLeft(false)}))`;
const paidSql = sql<boolean>`(${deliveredSql} and (${schema.contracts.deliveryLineId} is null or not ${deliveryLineLeft(true)}))`;

/**
 * Who took its merchandises out of the stock to deliver them, while they are
 * out: movements of the contract not cancelled (put back) nor taken over by
 * the sale that delivered it.
 */
const takenBySql = sql<string | null>`(select tm.name from stock_movements ts join members tm on tm.id = ts.member_id
  where ts.contract_id = ${schema.contracts.id} and ts.transaction_id is null and ts.cancelled_at is null
  order by ts.id limit 1)`;

const contractFields = {
  id: schema.contracts.id,
  name: schema.contracts.name,
  client: schema.contracts.client,
  dueOn: schema.contracts.dueOn,
  price: schema.contracts.price,
  memberId: schema.contracts.memberId,
  deliverableByAll: schema.contracts.deliverableByAll,
  createdAt: schema.contracts.createdAt,
  deliveredAt: schema.contracts.deliveredAt,
  deliveryLineId: schema.contracts.deliveryLineId,
  delivered: deliveredSql,
  paid: paidSql,
  takenBy: takenBySql,
};

function contracts() {
  return getDb()
    .select(contractFields)
    .from(schema.contracts)
    .leftJoin(delivery, eq(delivery.id, schema.contracts.deliveryLineId))
    .$dynamic();
}

async function withLines(contracts: Omit<ContractWithLines, "lines">[]): Promise<ContractWithLines[]> {
  const lines = await linesOf(contracts.map((c) => c.id));
  return contracts.map((c) => ({ ...c, lines: lines.get(c.id) ?? [] }));
}

export type ContractWithLines = {
  id: number;
  name: string;
  client: string;
  dueOn: string | null;
  price: number | null;
  /** Who wrote it: with the gérants, the one who may change and deliver it. */
  memberId: number;
  /** Every member may deliver it (`canDeliver`). */
  deliverableByAll: boolean;
  createdAt: Date;
  deliveredAt: Date | null;
  deliveryLineId: number | null;
  delivered: boolean;
  paid: boolean;
  /** Who took its merchandises out of the stock to deliver them, while they are out. */
  takenBy: string | null;
  lines: ContractLine[];
};

/**
 * The shop's contracts not delivered yet, with their lines: those due soonest
 * first, then those without a day, newest first.
 */
export async function openContracts(shopId: number) {
  const c = schema.contracts;
  const rows = await contracts()
    .where(and(eq(c.shopId, shopId), sql`not ${deliveredSql}`))
    .orderBy(sql`${c.dueOn} asc nulls last`, desc(c.createdAt), desc(c.id));
  return withLines(rows);
}

/** The shop's delivered contracts whose septims are still awaited, first delivered first. */
export async function unpaidContracts(shopId: number) {
  const c = schema.contracts;
  const rows = await contracts()
    .where(and(eq(c.shopId, shopId), deliveredSql, sql`not ${paidSql}`))
    .orderBy(asc(c.deliveredAt), asc(c.id));
  return withLines(rows);
}

/** At least this many contracts on the Grand livre, see `shelfContracts`. */
const SHELF_MINIMUM = 3;

/**
 * The Grand livre's contracts: every open one, then, while fewer than
 * SHELF_MINIMUM, the last delivered (paid or not) written or delivered since
 * `since` (the week's start), the last delivered first.
 */
export async function shelfContracts(shopId: number, since: Promise<Date>) {
  // Awaited only when cards are missing: a failure there surfaces where the caller awaits its source.
  since.catch(() => {});
  const open = await openContracts(shopId);
  const missing = SHELF_MINIMUM - open.length;
  if (missing <= 0) return open;
  const c = schema.contracts;
  const from = await since;
  const rows = await contracts()
    .where(and(eq(c.shopId, shopId), deliveredSql, or(gte(c.createdAt, from), gte(c.deliveredAt, from))))
    .orderBy(desc(c.deliveredAt), desc(c.id))
    .limit(missing);
  return [...open, ...(await withLines(rows))];
}

/** A page of the shop's delivered and paid contracts, latest written first (as their weeks go), and how many there are. */
export async function paidContracts(shopId: number, page: number) {
  const c = schema.contracts;
  const paid = and(eq(c.shopId, shopId), paidSql);
  const [rows, [{ total }]] = await Promise.all([
    contracts()
      .where(paid)
      .orderBy(desc(c.createdAt), desc(c.id))
      .limit(PAID_PAGE_SIZE)
      .offset((page - 1) * PAID_PAGE_SIZE),
    getDb()
      .select({ total: count() })
      .from(c)
      .leftJoin(delivery, eq(delivery.id, c.deliveryLineId))
      .where(paid),
  ]);
  return { contracts: await withLines(rows), total };
}

/** A contract of the shop with its lines, or undefined. */
export async function contractOf(shopId: number, id: number) {
  const c = schema.contracts;
  const [row] = await contracts().where(and(eq(c.id, id), eq(c.shopId, shopId)));
  if (!row) return undefined;
  const [contract] = await withLines([row]);
  return contract;
}

/** What a new contract starts from when it copies another (« Dupliquer »). */
export type ContractDraft = ContractValues & { lines: AskedLine[] };

/** A line asked of a contract: the merchandises it takes, in order, and how much of them in all. */
export type AskedLine = { productIds: number[]; quantity: number };

/**
 * A new contract filled in like the shop's contract `id`: the same values and
 * merchandises, but those no longer in `active` (archived since). Undefined if unknown.
 */
export async function contractDraft(shopId: number, id: number, active: Set<number>): Promise<ContractDraft | undefined> {
  const source = await contractOf(shopId, id);
  if (!source) return undefined;
  const { name, client, dueOn, price, deliverableByAll } = source;
  const lines = source.lines
    .map(({ choices, quantity }) => ({ productIds: choices.map((c) => c.productId).filter((id) => active.has(id)), quantity }))
    .filter((l) => l.productIds.length > 0);
  return { name, client, dueOn, price, deliverableByAll, lines };
}

/** A contract asks only for active merchandises of its shop: refuses any other. */
async function assertActive(db: Tx | ReturnType<typeof getDb>, shopId: number, ids: number[]) {
  if (ids.length === 0) return;
  const known = await db
    .select({ id: schema.products.id })
    .from(schema.products)
    .where(and(inArray(schema.products.id, ids), activeIn(shopId)));
  if (known.length !== new Set(ids).size) throw new UserError("Marchandise inconnue.");
}

/**
 * Writes a new contract of the shop with the merchandises it asks for, all at
 * once: each must be an active merchandise of the shop, asked once. Returns its id.
 */
export async function createContract(
  member: { id: number; shopId: number },
  values: ContractValues,
  lines: AskedLine[],
) {
  const ids = lines.flatMap((l) => l.productIds);
  if (new Set(ids).size !== ids.length) throw new UserError(TWICE);
  return getDb().transaction(async (tx) => {
    await assertActive(tx, member.shopId, ids);
    const [created] = await tx
      .insert(schema.contracts)
      .values({ ...values, shopId: member.shopId, memberId: member.id })
      .returning({ id: schema.contracts.id });
    for (const line of lines) await insertLine(tx, created.id, line);
    return created.id;
  });
}

const TWICE = "Une marchandise est demandée deux fois.";

/** Writes a line of a contract with the other merchandises it takes. */
async function insertLine(tx: Tx, contractId: number, { productIds: [productId, ...others], quantity }: AskedLine) {
  const [line] = await tx
    .insert(schema.contractLines)
    .values({ contractId, productId, quantity })
    .returning({ id: schema.contractLines.id });
  if (others.length > 0) {
    await tx.insert(schema.contractLineAlternatives).values(others.map((id) => ({ lineId: line.id, productId: id })));
  }
}

type Actor = Pick<ShopMember, "id" | "role" | "shopId">;
type ContractRow = Omit<ContractWithLines, "lines">;

/** A contract of the shop that `member` may change (`canActOn`): a gérant, or who wrote it. */
async function editableContract(member: Actor, id: number) {
  const contract = await contractOf(member.shopId, id);
  if (!contract) throw new UserError("Ce contrat n'existe plus.");
  if (!canActOn(member, contract)) throw new UserError("Seuls les gérants et le créateur du contrat le modifient.");
  return contract;
}

/**
 * A contract of the shop, locked until the end of the transaction, that
 * `member` may act on (`may`, `canActOn` by default: a gérant, or who wrote
 * it); `denied` otherwise.
 */
async function lockedContract(
  tx: Tx,
  member: Actor,
  id: number,
  denied: string,
  may: (member: Actor, contract: ContractRow) => boolean = canActOn,
) {
  const c = schema.contracts;
  const [locked] = await tx
    .select({ id: c.id })
    .from(c)
    .where(and(eq(c.id, id), eq(c.shopId, member.shopId)))
    .for("update");
  if (!locked) throw new UserError("Ce contrat n'existe plus.");
  const [contract] = await tx
    .select(contractFields)
    .from(c)
    .leftJoin(delivery, eq(delivery.id, c.deliveryLineId))
    .where(eq(c.id, id));
  if (!may(member, contract)) throw new UserError(denied);
  return contract;
}

/**
 * Changes the name, client, day and price of a contract of the shop. On a
 * delivered contract, a new price is shared again among the lines of its sale
 * (`repriceEntryIn`): the till follows. Gérants, or the member who wrote it.
 */
export async function saveContract(member: Actor, id: number, values: ContractValues) {
  const c = schema.contracts;
  await getDb().transaction(async (tx) => {
    const contract = await lockedContract(tx, member, id, "Seuls les gérants et le créateur du contrat le modifient.");
    await tx.update(c).set(values).where(eq(c.id, id));
    // Only a price changed here touches its sale: a line corrected in the register keeps its septims.
    if (!contract.delivered || contract.deliveryLineId == null || (values.price ?? 0) === (contract.price ?? 0)) return;
    await repriceEntryIn(tx, member, contract.deliveryLineId, values.price ?? 0);
  });
}

/** Its merchandises change only before it is delivered or taken: its sale or its movements were written with them. */
async function assertNotDelivered(member: Actor, contractId: number) {
  const contract = await editableContract(member, contractId);
  if (contract.delivered) throw new UserError("Ce contrat est livré : ses marchandises ne changent plus.");
  if (contract.takenBy) throw new UserError("Ses marchandises sont prises : repose-les d'abord.");
}

const DELIVER_DENIED = "Seuls les gérants et le créateur du contrat le livrent.";

/** The movements that took a contract's merchandises out, while they are out, locked. */
function takenMovements(tx: Tx, shopId: number, id: number) {
  const m = schema.stockMovements;
  return tx
    .select()
    .from(m)
    .where(and(eq(m.shopId, shopId), eq(m.contractId, id), isNull(m.transactionId), isNull(m.cancelledAt)))
    .orderBy(asc(m.id))
    .for("update");
}

/**
 * A member takes the merchandises of a contract of the shop out of the stock
 * to deliver them: all of them or none, never more than the stock holds.
 * Who may deliver it (`canDeliver`).
 */
export async function takeGoods(member: Actor, id: number) {
  await getDb().transaction(async (tx) => {
    const c = schema.contracts;
    // One at a time: a second click waits, then finds them taken.
    const contract = await lockedContract(tx, member, id, DELIVER_DENIED, canDeliver);
    if (contract.delivered) throw new UserError("Ce contrat est déjà livré.");
    if (contract.takenBy) throw new UserError(`Ses marchandises sont déjà prises par ${contract.takenBy}.`);
    const lines = (await linesOf([id])).get(id) ?? [];
    if (lines.length === 0) throw new UserError("Ce contrat ne demande aucune marchandise : rien à prendre.");
    const reason = `Pris pour le contrat « ${contract.name} »`;
    for (const line of lines) {
      // Its merchandises in order: the first as far as its stock goes, then the next for what is missing.
      let left = line.quantity;
      for (const choice of line.choices) {
        if (left === 0) break;
        const [locked] = await tx
          .select({ stock: schema.products.stock })
          .from(schema.products)
          .where(and(eq(schema.products.id, choice.productId), eq(schema.products.shopId, member.shopId)))
          .for("update");
        const taken = Math.min(left, Math.max(locked?.stock ?? 0, 0));
        if (taken === 0) continue;
        const moved = await moveStock(tx, member.shopId, choice.productId, -taken, member.id, reason, null, { contractId: id });
        // Throwing puts back what was already taken.
        if (!moved.ok) throw new UserError(`Pas assez de ${choice.name} en stock.`);
        left -= taken;
      }
      if (left > 0) throw new UserError(`Pas assez de ${line.productName} en stock.`);
    }
    // A sale cancelled in the register no longer delivers it: restoring it would take the merchandises twice.
    if (contract.deliveredAt != null) await tx.update(c).set({ deliveredAt: null, deliveryLineId: null }).where(eq(c.id, id));
  });
}

/** Puts the merchandises taken out for a contract of the shop back in the stock. Who may deliver it (`canDeliver`). */
export async function putBackGoods(member: Actor, id: number) {
  await getDb().transaction(async (tx) => {
    await lockedContract(tx, member, id, DELIVER_DENIED, canDeliver);
    if ((await putBackIn(tx, member, id)) === 0) throw new UserError("Ses marchandises ne sont pas prises.");
  });
}

/** Cancels the movements that took a contract's merchandises out: they are back in the stock. Returns how many. */
async function putBackIn(tx: Tx, member: Actor, id: number) {
  const moves = await takenMovements(tx, member.shopId, id);
  for (const move of moves) {
    await shiftStock(tx, member.shopId, move.productId, -move.delta);
    await tx
      .update(schema.stockMovements)
      .set({ cancelledAt: new Date(), cancelledBy: member.id })
      .where(eq(schema.stockMovements.id, move.id));
  }
  return moves.length;
}

/**
 * Asks `quantity` of merchandises of the shop in a contract of the shop,
 * any mix of them (`productIds`, taken in that order). A line whose own
 * merchandise is the first gets the new quantity and merchandises; any other
 * merchandise already asked in the contract is refused.
 */
export async function saveContractLine(member: Actor, contractId: number, asked: AskedLine) {
  const { productIds } = asked;
  if (new Set(productIds).size !== productIds.length) throw new UserError(TWICE);
  await assertNotDelivered(member, contractId);
  await getDb().transaction(async (tx) => {
    await assertActive(tx, member.shopId, productIds);
    const lines = (await linesOf([contractId])).get(contractId) ?? [];
    const same = lines.find((l) => l.productId === productIds[0]);
    const elsewhere = lines
      .filter((l) => l !== same)
      .flatMap((l) => l.choices)
      .find((c) => productIds.includes(c.productId));
    if (elsewhere) throw new UserError(`« ${elsewhere.name} » est déjà sur une autre ligne.`);
    if (same) await tx.delete(schema.contractLines).where(eq(schema.contractLines.id, same.id));
    await insertLine(tx, contractId, asked);
  });
}

/** A merchandise appears once in a whole contract. */
function assertNotInContract(lines: ContractLine[], productId: number) {
  const already = lines.flatMap((l) => l.choices).find((c) => c.productId === productId);
  if (already) throw new UserError(`« ${already.name} » est déjà dans ce contrat.`);
}

/**
 * Changes a line of a contract of the shop in place: its own merchandise and
 * the quantity asked; the others it takes too stay. A new merchandise must be
 * active and nowhere else in the contract; the same one, even archived since,
 * only changes its quantity.
 */
export async function editContractLine(
  member: Actor,
  contractId: number,
  lineId: number,
  { productId, quantity }: { productId: number; quantity: number },
) {
  await assertNotDelivered(member, contractId);
  await getDb().transaction(async (tx) => {
    const lines = (await linesOf([contractId])).get(contractId) ?? [];
    const line = lines.find((l) => l.id === lineId);
    if (!line) throw new UserError("Cette ligne n'existe plus.");
    if (productId !== line.productId) {
      await assertActive(tx, member.shopId, [productId]);
      assertNotInContract(lines, productId);
    }
    await tx.update(schema.contractLines).set({ productId, quantity }).where(eq(schema.contractLines.id, lineId));
  });
}

/** The ids of the shop's contracts, for a write that names a contract line. */
function contractsOfShop(shopId: number) {
  return getDb().select({ id: schema.contracts.id }).from(schema.contracts).where(eq(schema.contracts.shopId, shopId));
}

/** Takes a merchandise off a contract of the shop. */
export async function removeContractLine(member: Actor, contractId: number, lineId: number) {
  const shopId = member.shopId;
  await assertNotDelivered(member, contractId);
  const l = schema.contractLines;
  await getDb()
    .delete(l)
    .where(and(eq(l.id, lineId), eq(l.contractId, contractId), inArray(l.contractId, contractsOfShop(shopId))));
}

/**
 * Lets a line of a contract of the shop take another merchandise of the shop
 * too, after those it takes: never one already in the contract, nor more than
 * `CONTRACT_LINE_CHOICES_MAX` on a line.
 */
export async function addLineChoice(member: Actor, contractId: number, lineId: number, productId: number) {
  await assertNotDelivered(member, contractId);
  await getDb().transaction(async (tx) => {
    await assertActive(tx, member.shopId, [productId]);
    const lines = (await linesOf([contractId])).get(contractId) ?? [];
    const line = lines.find((l) => l.id === lineId);
    if (!line) throw new UserError("Cette ligne n'existe plus.");
    assertNotInContract(lines, productId);
    if (line.choices.length >= CONTRACT_LINE_CHOICES_MAX) {
      throw new UserError(`Une ligne accepte au plus ${CONTRACT_LINE_CHOICES_MAX} marchandises.`);
    }
    await tx.insert(schema.contractLineAlternatives).values({ lineId, productId });
  });
}

/** Takes off a line of a contract of the shop a merchandise it took too; its own stays. */
export async function removeLineChoice(member: Actor, contractId: number, lineId: number, productId: number) {
  await assertNotDelivered(member, contractId);
  const a = schema.contractLineAlternatives;
  const l = schema.contractLines;
  const ofContract = getDb()
    .select({ id: l.id })
    .from(l)
    .where(and(eq(l.id, lineId), eq(l.contractId, contractId), inArray(l.contractId, contractsOfShop(member.shopId))));
  await getDb()
    .delete(a)
    .where(and(eq(a.lineId, lineId), eq(a.productId, productId), inArray(a.lineId, ofContract)));
}

/**
 * Delivers a contract of the shop: a sale of its merchandises to its client,
 * at its price shared among them (`splitPrice`), whose septims wait for the
 * till until the shop is paid. Its merchandises must be taken out first
 * (`takeGoods`): the sale takes over their movements. All of it
 * or nothing. Gérants, the member who wrote it, and every member when it is
 * deliverable by all (`canDeliver`); its septims wait for a gérant (`receivePayment`).
 */
export async function deliverContract(member: Actor, id: number) {
  await getDb().transaction(async (tx) => {
    const c = schema.contracts;
    // One delivery at a time: a second click waits, then finds it delivered.
    const contract = await lockedContract(tx, member, id, DELIVER_DENIED, canDeliver);
    if (contract.delivered) throw new UserError("Ce contrat est déjà livré.");
    // It sells what was taken out (`takeGoods`), one line per merchandise: the sale takes over their movements.
    const taken = await takenMovements(tx, member.shopId, id);
    // It delivers only what someone holds.
    if (taken.length === 0) throw new UserError("Prends d'abord ses marchandises.");
    const p = schema.products;
    const products = await tx
      .select({ id: p.id, name: p.name, sellPrice: p.sellPrice, sellQty: p.sellQty })
      .from(p)
      .where(inArray(p.id, taken.map((m) => m.productId)))
      .orderBy(byName(p.name));
    // By name, as its contract lists them; a merchandise is taken once per contract.
    const lines = products.flatMap((product) =>
      taken
        .filter((m) => m.productId === product.id)
        .map((m) => ({
          productId: product.id,
          label: product.name,
          quantity: -m.delta,
          sellPrice: product.sellPrice,
          sellQty: product.sellQty,
          movementId: m.id,
        })),
    );
    const price = contract.price ?? 0;
    const amounts = splitPrice(
      price,
      lines.map((l) => ({ quantity: l.quantity, value: l.sellPrice == null ? null : (unitPrice(l.sellPrice, l.sellQty) ?? 0) * l.quantity })),
    );
    const [first] = await recordLinesIn(tx, member, {
      kind: "vente",
      counterparty: contract.client || null,
      notes: `Contrat « ${contract.name} »`,
      tillPending: price > 0,
      lines: lines.map((l, i) => ({
        productId: l.productId,
        label: l.label,
        quantity: l.quantity,
        amount: amounts[i],
        takenMovementId: l.movementId,
      })),
    });
    await tx.update(c).set({ deliveredAt: new Date(), deliveryLineId: first }).where(eq(c.id, id));
    await tx.update(schema.transactions).set({ contractId: id }).where(sameEntryAs(first));
  });
}

/** The septims of a delivered contract of the shop are in: its sale counts in the till. */
export async function receivePayment(member: Actor, id: number) {
  const contract = await contractOf(member.shopId, id);
  if (!contract) throw new UserError("Ce contrat n'existe plus.");
  if (!contract.delivered || contract.deliveryLineId == null) throw new UserError("Ce contrat n'est pas encore livré.");
  if (contract.paid) throw new UserError("L'argent de ce contrat est déjà en caisse.");
  // Its whole sale, even when its first line was cancelled alone in the register.
  await settleEntry(member.shopId, contract.deliveryLineId);
}

/**
 * Undoes the delivery of a contract of the shop: its sale is cancelled (its
 * merchandises go back into the stock) and it is open again.
 */
export async function cancelDelivery(member: Actor, id: number) {
  const contract = await contractOf(member.shopId, id);
  if (!contract) throw new UserError("Ce contrat n'existe plus.");
  if (contract.delivered && contract.deliveryLineId != null) await cancelLines(member, contract.deliveryLineId, true);
  const c = schema.contracts;
  await getDb()
    .update(c)
    .set({ deliveredAt: null, deliveryLineId: null })
    .where(and(eq(c.id, id), eq(c.shopId, member.shopId)));
}

/**
 * Deletes a contract of the shop; its lines go with it (on delete cascade).
 * Merchandises taken out for it go back in the stock, as when put back.
 */
export async function deleteContract(member: Actor, id: number) {
  const c = schema.contracts;
  await getDb().transaction(async (tx) => {
    // Locked like a taking, so neither waits on the other's half.
    const [locked] = await tx.select({ id: c.id }).from(c).where(and(eq(c.id, id), eq(c.shopId, member.shopId))).for("update");
    if (!locked) return;
    await putBackIn(tx, member, id);
    await tx.delete(c).where(and(eq(c.id, id), eq(c.shopId, member.shopId)));
  });
}
