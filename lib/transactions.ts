import "server-only";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import type { ShopMember } from "@/lib/auth/session";
import { getDb, isUniqueViolation, schema, type Tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { amountError, isAmount } from "@/lib/forms";
import { contactSide } from "@/lib/contact-kind";
import { canActOn } from "@/lib/policies";
import { activeIn, DUPLICATE_MAYBE_ARCHIVED, insertProduct, type ProductIdentity } from "@/lib/products";
import { splitPrice } from "@/lib/pricing";
import { moveStock } from "@/lib/stock";
import {
  cancelStockDelta,
  clearStockReminder,
  sameEntryAs,
  settleAllPending,
  settleEntry,
  stockHeldByLine,
  tillTotals,
} from "@/lib/register";
import { contactNamed, createContactFromTransaction } from "@/lib/suppliers";
import { gapToCount, isCashKind, LABEL_MAX, lineMessage, stockDelta } from "@/lib/transaction-kinds";

/** Writing the register: sales, buybacks, cash movements, and undoing them. */

type Actor = Pick<ShopMember, "id" | "role" | "shopId">;

export type TransactionLine = {
  /** null for an article that is not in stock, written under its label, or for `newProduct`. */
  productId: number | null;
  /** On a purchase, a merchandise the shop does not know yet: created without prices, then bought into stock. */
  newProduct?: ProductIdentity;
  /** The typed label; a stocked merchandise is written under its own name. */
  label: string;
  quantity: number;
  amount: number;
  /**
   * On a sale, the movement that already took this merchandise out of the
   * stock (a contract's merchandises taken out): the line takes it over
   * instead of moving the stock again.
   */
  takenMovementId?: number;
};

export type LinesEntry = {
  kind: "vente" | "rachat";
  counterparty: string | null;
  notes: string | null;
  /** The member has not yet put the septims in the till, or taken them out. */
  tillPending: boolean;
  /** On a purchase, remind the member to put the merchandise in the chest. */
  stockReminder?: boolean;
  lines: TransactionLine[];
};

/**
 * Records a sale or a purchase of one or more merchandises: one register line
 * each, sharing the client and the notes, written all together or not at
 * all, with their stock movements. Returns the ids of the new lines.
 */
export async function recordLines(member: Actor, entry: LinesEntry) {
  try {
    return await getDb().transaction((tx) => recordLinesIn(tx, member, entry));
  } catch (error) {
    // A new merchandise named like one the shop already has, maybe archived.
    if (isUniqueViolation(error)) throw new UserError(DUPLICATE_MAYBE_ARCHIVED);
    throw error;
  }
}

/** `recordLines` inside a transaction of the caller's (a contract's delivery). */
export async function recordLinesIn(
  tx: Tx,
  member: Actor,
  { kind, counterparty: typedName, notes, tillPending, stockReminder = false, lines }: LinesEntry,
) {
  const at = (i: number, message: string) => lineMessage(lines.length, i, message);
  // A known contact is written as they spell their name; an unknown name becomes a contact, below.
  const known = typedName && (await contactNamed(tx, member.shopId, typedName));
  const counterparty = known || typedName;
  const written: number[] = [];
  // Each line with the merchandise it moves, new ones included, for the contact's offers.
  const tied: TransactionLine[] = [];
  for (const [i, { newProduct, productId: chosen, quantity, amount, label: typed, takenMovementId }] of lines.entries()) {
    let productId = chosen;
    let label = typed;
    if (newProduct) {
      if (kind !== "rachat") throw new UserError(at(i, "Une nouvelle marchandise s'achète, elle ne se vend pas."));
      // Named like a merchandise of an earlier line: say so, rather than « already exists ».
      if (tied.some((l) => l.productId != null && l.label === newProduct.name)) {
        throw new UserError(at(i, "Cette marchandise est déjà sur une autre ligne de l'achat."));
      }
      productId = await insertProduct(tx, member.shopId, newProduct);
      label = newProduct.name;
    } else if (productId != null) {
      const [product] = await tx
        .select({ name: schema.products.name })
        .from(schema.products)
        .where(
          and(eq(schema.products.id, productId), activeIn(member.shopId)),
        )
        .limit(1);
      if (!product) throw new UserError(at(i, "Marchandise inconnue."));
      label = product.name;
    }
    if (!label) throw new UserError(at(i, "Choisis une marchandise."));
    const [line] = await tx
      .insert(schema.transactions)
      .values({
        shopId: member.shopId,
        kind,
        productId,
        label,
        quantity,
        amount,
        counterparty,
        notes,
        tillPending,
        // A reminder for merchandise only: a purchase line without one has nothing to put in the chest.
        stockReminder: stockReminder && kind === "rachat" && productId != null,
        memberId: member.id,
      })
      .returning({ id: schema.transactions.id });
    if (productId != null && takenMovementId != null && kind === "vente") {
      // Already out of the stock: cancelling the line gives back what that movement took.
      await tx.update(schema.stockMovements).set({ transactionId: line.id }).where(eq(schema.stockMovements.id, takenMovementId));
    } else if (productId != null) {
      // A sale goes through even without enough stock: only what is left
      // leaves it, so the stock stops at zero. The movement is written even
      // when nothing leaves, so that cancelling the line knows it.
      const delta = stockDelta(kind, quantity);
      const reason = `${kind === "vente" ? "Vente" : "Achat"}${counterparty ? ` · ${counterparty}` : ""}`;
      // Throwing rolls back every line with its movement.
      const moved = await moveStock(tx, member.shopId, productId, delta, member.id, reason, line.id, {
        clamp: true,
      });
      if (!moved.ok) throw new UserError(at(i, moved.error));
    }
    written.push(line.id);
    tied.push({ productId, quantity, amount, label });
  }
  if (typedName && !known) {
    await createContactFromTransaction(tx, member.shopId, { name: typedName, notes, side: contactSide(kind), lines: tied });
  }
  return written;
}

/** Money in or out of the till alone, with no merchandise. Returns the new line's id. */
export async function recordCashLine(
  member: Actor,
  values: {
    kind: "entree" | "sortie";
    label: string;
    amount: number;
    counterparty: string | null;
    notes: string | null;
    /** The member has not yet put the septims in the till, or taken them out. */
    tillPending: boolean;
  },
) {
  const [line] = await getDb()
    .insert(schema.transactions)
    .values({ ...values, shopId: member.shopId, productId: null, quantity: 1, memberId: member.id })
    .returning({ id: schema.transactions.id });
  return line.id;
}

/**
 * What was counted in the coffer becomes the cash movement that brings the
 * till to it, from the till as it is now. Counted, the septims are in the
 * till: never pending. Returns the new line's id.
 */
export async function recordCountedCash(
  member: Actor,
  values: { counted: number; label: string; counterparty: string | null; notes: string | null },
) {
  const { counted, ...rest } = values;
  const gap = gapToCount((await tillTotals(member.shopId)).balance, counted);
  if (!gap) throw new UserError("La caisse est juste : rien à inscrire.");
  return recordCashLine(member, { ...rest, ...gap, tillPending: false });
}

/**
 * The septims of the entry holding line `id`, waiting for the till, are now
 * in it or out of it. Gérants, or the member who wrote it.
 */
export async function settleLine(member: Actor, id: number) {
  const t = schema.transactions;
  const [line] = await getDb()
    .select({ memberId: t.memberId })
    .from(t)
    .where(and(eq(t.id, id), eq(t.shopId, member.shopId), eq(t.tillPending, true), isNull(t.cancelledAt)))
    .limit(1);
  if (!line) throw new UserError("Cette ligne a déjà été réglée ou annulée.");
  if (!canActOn(member, line)) {
    throw new UserError("Seul un gérant peut valider la ligne de quelqu'un d'autre.");
  }
  await settleEntry(member.shopId, id);
}

/**
 * Every line the member wrote that waits for the till, cancelled ones left
 * out, is now in it or out of it, all at once. `expectedNet` is the net they
 * confirmed (money in minus money out): if a line came or went since, nothing
 * is settled. Returns the number of lines settled.
 */
export async function settleAllOf(member: Actor, expectedNet: number) {
  return getDb().transaction(async (tx) => {
    const { lines, net } = await settleAllPending(tx, member.shopId, member.id);
    if (lines === 0) throw new UserError("Rien à régler : tous tes septims sont déjà en caisse.");
    if (net !== expectedNet) {
      throw new UserError("Tes écritures à régler ont changé entre-temps : recharge la page pour voir le nouveau total.");
    }
    return lines;
  });
}

/**
 * The merchandise of the purchase holding line `id` is in the chest: its
 * reminder goes. Gérants, or the member who wrote it.
 */
export async function markStockDeposited(member: Actor, id: number) {
  const t = schema.transactions;
  const [line] = await getDb()
    .select({ memberId: t.memberId })
    .from(t)
    .where(and(eq(t.id, id), eq(t.shopId, member.shopId), eq(t.stockReminder, true), isNull(t.cancelledAt)))
    .limit(1);
  if (!line) throw new UserError("Cet achat est déjà déposé, ou annulé.");
  if (!canActOn(member, line)) {
    throw new UserError("Seul un gérant peut le dire pour l'achat de quelqu'un d'autre.");
  }
  await clearStockReminder(member.shopId, id);
}

type Line = typeof schema.transactions.$inferSelect;

/** What a line of an entry may change after it was written. */
export type LineEdit = { label: string; amount: number };

/**
 * Changes the label and the septims of lines still counted of the entry
 * holding line `id`: `edits` maps a line's id to its new label and septims.
 * All of them or none, and the stock does not move. Each changed line keeps
 * who changed it. Gérants, or the member who wrote it.
 */
export async function editEntryLines(member: Actor, id: number, edits: Map<number, LineEdit>) {
  const t = schema.transactions;
  await getDb().transaction(async (tx) => {
    const lines = await tx
      .select()
      .from(t)
      .where(and(eq(t.shopId, member.shopId), sameEntryAs(id), isNull(t.cancelledAt)))
      .orderBy(asc(t.id))
      .for("update");
    if (lines.length === 0) throw new UserError("Cette écriture est introuvable ou annulée.");
    // The lines of one entry share their author.
    if (!canActOn(member, lines[0])) {
      throw new UserError("Seul un gérant peut modifier l'écriture d'un autre membre.");
    }
    const byId = new Map(lines.map((line) => [line.id, line]));
    for (const lineId of edits.keys()) {
      if (!byId.has(lineId)) throw new UserError("Une ligne a été annulée entre-temps : recharge la page.");
    }
    for (const [i, line] of lines.entries()) {
      const edit = edits.get(line.id);
      if (edit === undefined) continue;
      const label = edit.label.trim();
      const { amount } = edit;
      if (label === line.label && amount === line.amount) continue;
      if (label === "" || label.length > LABEL_MAX) {
        throw new UserError(lineMessage(lines.length, i, `Le libellé doit faire entre 1 et ${LABEL_MAX} caractères.`));
      }
      const least = isCashKind(line.kind) ? 1 : 0;
      if (!isAmount(amount, least)) throw new UserError(lineMessage(lines.length, i, amountError(least)));
      await tx.update(t).set({ label, amount, editedAt: new Date(), editedBy: member.id }).where(eq(t.id, line.id));
    }
  });
}

/**
 * Shares `price` again among the lines still counted of the entry holding
 * line `id` (a contract's delivery), in proportion to their septims
 * (`splitPrice`), inside the caller's transaction. Each changed line keeps who
 * changed it. Gérants, or the member who wrote the sale, as in the register. Going from 0 to a price, the sale waits for the till; going to
 * 0, it waits for nothing.
 */
export async function repriceEntryIn(tx: Tx, member: Actor, id: number, price: number) {
  const t = schema.transactions;
  const lines = await tx
    .select({ id: t.id, amount: t.amount, quantity: t.quantity, tillPending: t.tillPending, memberId: t.memberId })
    .from(t)
    .where(and(eq(t.shopId, member.shopId), sameEntryAs(id), isNull(t.cancelledAt)))
    .orderBy(asc(t.id))
    .for("update");
  // The lines of one entry share their author.
  if (lines.length > 0 && !canActOn(member, lines[0])) {
    throw new UserError("Seul un gérant change le prix d'un contrat livré par un autre membre.");
  }
  const before = lines.reduce((sum, l) => sum + l.amount, 0);
  const amounts = splitPrice(
    price,
    lines.map((l) => ({ quantity: l.quantity, value: l.amount })),
  );
  for (const [i, line] of lines.entries()) {
    const tillPending = price === 0 ? false : before === 0 ? true : line.tillPending;
    if (amounts[i] === line.amount && tillPending === line.tillPending) continue;
    await tx
      .update(t)
      .set({ amount: amounts[i], tillPending, editedAt: new Date(), editedBy: member.id })
      .where(eq(t.id, line.id));
  }
}

/**
 * Cancels a line, or every line still counted of its entry (`whole`), and
 * puts the stock back: all of them or none. Gérants, or the member who wrote it.
 */
export async function cancelLines(member: Actor, id: number, whole = false) {
  await changeLines(member, id, whole, "cancel");
}

/**
 * Counts a cancelled line again, or every cancelled line of its entry
 * (`whole`), as if written anew: a sale takes its goods out of the stock
 * again, as far as it holds, a buyback puts them back in. Gérants, or the
 * member who wrote it.
 */
export async function restoreLines(member: Actor, id: number, whole = false) {
  await changeLines(member, id, whole, "restore");
}

async function changeLines(member: Actor, id: number, whole: boolean, change: "cancel" | "restore") {
  const t = schema.transactions;
  const cancel = change === "cancel";
  await getDb().transaction(async (tx) => {
    const lines = await tx
      .select()
      .from(t)
      .where(
        and(
          eq(t.shopId, member.shopId),
          whole ? sameEntryAs(id) : eq(t.id, id),
          cancel ? isNull(t.cancelledAt) : isNotNull(t.cancelledAt),
        ),
      )
      .orderBy(asc(t.id))
      .for("update");
    if (lines.length === 0) {
      throw new UserError(`Cette ligne est introuvable ou déjà ${cancel ? "annulée" : "rétablie"}.`);
    }
    // The lines of one entry share their author.
    if (!canActOn(member, lines[0])) {
      throw new UserError(`Seul un gérant peut ${cancel ? "annuler" : "rétablir"} la ligne d'un autre membre.`);
    }
    if (!cancel) await assertDeliversItsContract(tx, lines[0]);
    for (const line of lines) {
      if (cancel) await cancelOne(tx, member, line, lines.length > 1);
      else await restoreOne(tx, member, line);
    }
  });
}

/**
 * The sale of a contract's delivery counts again only while it is still the
 * sale that delivers it: once the delivery is undone or written anew, the
 * contract would be counted twice. The lines of one entry share their contract.
 */
async function assertDeliversItsContract(tx: Tx, line: Line) {
  if (line.contractId == null) return;
  const c = schema.contracts;
  const t = schema.transactions;
  // Locked like a delivery, so neither waits on the other's half.
  const [contract] = await tx
    .select({ name: c.name, deliveryLineId: c.deliveryLineId })
    .from(c)
    .where(eq(c.id, line.contractId))
    .for("update");
  if (!contract) return;
  if (contract.deliveryLineId != null) {
    const [same] = await tx
      .select({ id: t.id })
      .from(t)
      .where(and(eq(t.id, contract.deliveryLineId), sameEntryAs(line.id)));
    if (same) return;
  }
  throw new UserError(
    `Cette vente livrait le contrat « ${contract.name} », remis en cours ou livré de nouveau depuis : elle ne se rétablit plus.`,
  );
}

async function cancelOne(tx: Tx, member: Actor, line: Line, several: boolean) {
  const t = schema.transactions;
  if (line.productId != null) {
    // What the line holds: a sale may have taken less than it sold.
    const { stockMoved, stockMoves } = await stockHeldByLine(tx, line.id);
    const delta = cancelStockDelta(line.kind, line.quantity, stockMoved, stockMoves);
    const reason = `Annulation ${line.kind} n°${line.id}`;
    const result = await moveStock(tx, member.shopId, line.productId, delta, member.id, reason, line.id);
    // A cancelled buyback whose goods are already gone cannot be undone; throwing keeps every line.
    if (!result.ok) {
      throw new UserError(
        `Impossible d'annuler${several ? ` ${line.label}` : ""} : la marchandise rachetée a déjà été vendue.`,
      );
    }
  }
  await tx.update(t).set({ cancelledAt: new Date(), cancelledBy: member.id }).where(eq(t.id, line.id));
}

async function restoreOne(tx: Tx, member: Actor, line: Line) {
  const t = schema.transactions;
  if (line.productId != null) {
    // Like writing it again: a sale beyond the stock takes only what is left.
    const delta = stockDelta(line.kind, line.quantity);
    const reason = `Rétablissement ${line.kind} n°${line.id}`;
    const result = await moveStock(tx, member.shopId, line.productId, delta, member.id, reason, line.id, {
      clamp: true,
    });
    if (!result.ok) throw new UserError(result.error);
  }
  await tx.update(t).set({ cancelledAt: null, cancelledBy: null }).where(eq(t.id, line.id));
}
