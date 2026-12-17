"use server";

import { redirect } from "next/navigation";
import { revalidateShop } from "../revalidate";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { attempt } from "@/lib/errors";
import { COUNT_RANGE, QUANTITY_ERROR, checked, isCount, isQuantity, readProductIdentity, readProductPrices, text } from "@/lib/forms";
import { endShopSetup } from "@/lib/shop-setup";
import { safeReturnPath } from "@/lib/auth/return-path";
import {
  cancelMovements,
  createStocked,
  editMovement,
  recordMovement as moveByHand,
  recordMovements,
  restoreMovements,
} from "@/lib/stock";
import { recordCount, recordDeposit, type CountLine, type DepositLine } from "@/lib/stock-count";
import { MAX_COUNT_LINES, NEW_PRODUCT } from "@/lib/game-count";
import { MAX_LINES, lineMessage } from "@/lib/transaction-kinds";

export type MoveState = { ok: boolean; message: string } | null;

/** A merchandise to create for an item read on screenshots, or why the form is refused. */
function newProduct(readName: string, newName: string, categoryId: number): { error: string } | { newName: string; categoryId: number } {
  if (!newName) return { error: `${readName} : donne un nom à la nouvelle marchandise.` };
  if (!Number.isInteger(categoryId)) return { error: `${readName} : choisis sa catégorie.` };
  return { newName, categoryId };
}

export async function recordMovement(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember();
  const productId = Number(formData.get("productId"));
  const direction = formData.get("direction");
  const quantity = Number(formData.get("quantity"));
  const reason = text(formData, "reason", 200);

  if (!Number.isInteger(productId) || (direction !== "in" && direction !== "out")) {
    return { ok: false, message: "Mouvement invalide." };
  }
  if (!isQuantity(quantity)) {
    return { ok: false, message: QUANTITY_ERROR };
  }
  if (!reason) return { ok: false, message: "Précise la raison." };

  const result = await moveByHand(member, productId, direction === "in" ? quantity : -quantity, reason);
  if (!result.ok) return { ok: false, message: result.error };

  revalidateShop();
  return { ok: true, message: `C'est fait, il en reste ${result.stock}.` };
}

export type CreateState = { ok: true; name: string } | { ok: false; message: string } | null;

/**
 * Creates a merchandise that does not exist yet and records its first entry in
 * stock. With « Ajouter des prix » ticked, a gérant sets its prices at once;
 * otherwise they are set later in Gérer les marchandises.
 */
export async function createAndStock(_prev: CreateState, formData: FormData): Promise<CreateState> {
  const member = await requireMember();
  const { error, ...identity } = readProductIdentity(formData);
  const quantity = Number(formData.get("quantity"));
  const reason = text(formData, "reason", 200);
  const { prices, privileged, error: priceError } = readProductPrices(formData);
  const withPrices = checked(formData, "withPrices");

  if (error) return { ok: false, message: error };
  if (!isQuantity(quantity)) {
    return { ok: false, message: QUANTITY_ERROR };
  }
  if (!reason) return { ok: false, message: "Précise la raison." };
  if (withPrices && priceError) return { ok: false, message: priceError };

  const result = await attempt(() => createStocked(member, identity, withPrices ? { prices, privileged } : null, quantity, reason));
  if (!result.ok) return result;

  revalidateShop();
  return { ok: true, name: identity.name };
}

/**
 * Several merchandises in or out of stock at once, with one reason and no
 * septims: written all together or not at all.
 */
export async function recordStockMovement(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember();
  const direction = formData.get("direction");
  const reason = text(formData, "reason", 200);
  const productIds = formData.getAll("productId").map(String);
  const quantities = formData.getAll("quantity").map(Number);

  if (direction !== "in" && direction !== "out") {
    return { ok: false, message: "Indique si la marchandise entre ou sort du stock." };
  }
  const count = productIds.length;
  if (count === 0) return { ok: false, message: "Choisis au moins une marchandise." };
  if (count > MAX_LINES) return { ok: false, message: `Pas plus de ${MAX_LINES} marchandises à la fois.` };
  if (quantities.length !== count) return { ok: false, message: "Formulaire incomplet, recharge la page." };
  const at = (i: number, message: string) => lineMessage(count, i, message);

  const lines: { productId: number; quantity: number }[] = [];
  for (let i = 0; i < count; i++) {
    const productId = productIds[i] === "" ? NaN : Number(productIds[i]);
    const quantity = quantities[i];
    if (!Number.isInteger(productId)) return { ok: false, message: at(i, "Choisis la marchandise.") };
    if (!isQuantity(quantity)) {
      return { ok: false, message: at(i, QUANTITY_ERROR) };
    }
    lines.push({ productId, quantity });
  }
  if (!reason) return { ok: false, message: "Précise la raison." };

  const result = await attempt(() => recordMovements(member, direction, lines, reason, checked(formData, "regularisation")));
  if (!result.ok) return result;
  revalidateShop();
  // Back to the Inventaire, whose history shows the new movements.
  redirect(shopPath(member.shop.slug, `/inventaire?inscrit=${result.value.join(",")}`));
}

/**
 * A chest counted from screenshots of the game: each counted merchandise's
 * stock becomes its count, through stock movements with one reason.
 */
export async function recordGameCount(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember(["gerant"]);
  const reason = text(formData, "reason", 200);
  const productIds = formData.getAll("productId").map(String);
  const counts = formData.getAll("counted").map(Number);
  const readNames = formData.getAll("readName").map(String);
  const newNames = formData.getAll("newName").map((v) => String(v).trim().slice(0, 100));
  const categoryIds = formData.getAll("categoryId").map(Number);
  const count = productIds.length;
  if (count > MAX_COUNT_LINES) return { ok: false, message: `Pas plus de ${MAX_COUNT_LINES} lignes à la fois.` };
  if ([counts, readNames, newNames, categoryIds].some((field) => field.length !== count)) {
    return { ok: false, message: "Formulaire incomplet, recharge la page." };
  }

  const lines: CountLine[] = [];
  for (let i = 0; i < count; i++) {
    // An item left on « Ignorer » changes nothing.
    if (productIds[i] === "") continue;
    const counted = counts[i];
    const readName = readNames[i].slice(0, 100);
    if (!isCount(counted)) {
      return { ok: false, message: `${readNames[i]} : le compte doit être ${COUNT_RANGE}.` };
    }
    if (productIds[i] === NEW_PRODUCT) {
      const made = newProduct(readNames[i], newNames[i], categoryIds[i]);
      if ("error" in made) return { ok: false, message: made.error };
      lines.push({ ...made, counted, readName });
      continue;
    }
    const productId = Number(productIds[i]);
    if (!Number.isInteger(productId)) return { ok: false, message: "Marchandise invalide." };
    lines.push({ productId, counted, readName });
  }
  if (lines.length === 0) return { ok: false, message: "Rattache au moins un objet du coffre à une marchandise." };
  if (!reason) return { ok: false, message: "Précise la raison." };

  const result = await attempt(() => recordCount(member, lines, reason));
  if (!result.ok) return result;
  // The stock is imported: a new shop is set up.
  await endShopSetup(member.shopId);
  revalidateShop();
  const { written, created } = result.value;
  if (written.length === 0) {
    return {
      ok: true,
      message: created
        ? `${created} marchandise${created > 1 ? "s créées" : " créée"}, sans stock : rien d'autre à changer.`
        : "Rien à changer : le stock correspond déjà au coffre.",
    };
  }
  redirect(shopPath(member.shop.slug, `/inventaire?inscrit=${written.join(",")}`));
}

/**
 * Items picked from screenshots of the member's own inventory, put into the
 * stock with one reason; the rest of the stock is left as it is.
 */
export async function recordPickedDeposit(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember();
  const reason = text(formData, "reason", 200);
  const productIds = formData.getAll("productId").map(String);
  const quantities = formData.getAll("quantity").map(Number);
  const readNames = formData.getAll("readName").map((v) => String(v).slice(0, 100));
  const newNames = formData.getAll("newName").map((v) => String(v).trim().slice(0, 100));
  const categoryIds = formData.getAll("categoryId").map(Number);
  const count = productIds.length;
  if (count === 0) return { ok: false, message: "Coche au moins un objet à déposer." };
  if (count > MAX_COUNT_LINES) return { ok: false, message: `Pas plus de ${MAX_COUNT_LINES} objets à la fois.` };
  if ([quantities, readNames, newNames, categoryIds].some((field) => field.length !== count)) {
    return { ok: false, message: "Formulaire incomplet, recharge la page." };
  }
  const lines: DepositLine[] = [];
  for (let i = 0; i < count; i++) {
    const quantity = quantities[i];
    const readName = readNames[i];
    if (!isQuantity(quantity)) return { ok: false, message: `${readName} : ${QUANTITY_ERROR}` };
    if (productIds[i] === NEW_PRODUCT) {
      const made = newProduct(readName, newNames[i], categoryIds[i]);
      if ("error" in made) return { ok: false, message: made.error };
      lines.push({ ...made, quantity, readName });
      continue;
    }
    const productId = productIds[i] === "" ? NaN : Number(productIds[i]);
    if (!Number.isInteger(productId)) return { ok: false, message: `${readName} : choisis sa marchandise.` };
    lines.push({ productId, quantity, readName });
  }
  if (!reason) return { ok: false, message: "Précise la raison." };

  // The shop's merchandises left unticked: unticked by default next time.
  const skipped = formData.getAll("skipped").map(Number).filter(Number.isInteger).slice(0, MAX_COUNT_LINES);
  const result = await attempt(() => recordDeposit(member, lines, reason, skipped));
  if (!result.ok) return result;
  revalidateShop();
  redirect(shopPath(member.shop.slug, `/inventaire?inscrit=${result.value.join(",")}`));
}

/**
 * Cancels a stock movement made by hand, or every one of its entry when the
 * form says `entier`; the stock follows. Gérants, or the member who wrote it.
 */
export async function cancelStockMovement(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { ok: false, message: "Mouvement inconnu." };
  const result = await attempt(() => cancelMovements(member, id, formData.get("entier") === "1"));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Annulé." };
}

/** Counts a cancelled stock movement again, or every cancelled one of its entry with `entier`. */
export async function restoreStockMovement(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { ok: false, message: "Mouvement inconnu." };
  const result = await attempt(() => restoreMovements(member, id, formData.get("entier") === "1"));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Rétabli." };
}

/**
 * Changes the units of the movements of a Mouvement de stock, the stock
 * following, and whether it is a regularization, then goes back where the
 * member came from (the Inventaire when nowhere). Gérants, or the member who
 * wrote it.
 */
export async function editStockMovement(_prev: MoveState, formData: FormData): Promise<MoveState> {
  const member = await requireMember();
  const id = Number(formData.get("id"));
  const lineIds = formData.getAll("lineId").map(Number);
  const quantities = formData.getAll("quantity").map((q) => (String(q).trim() === "" ? NaN : Number(q)));
  if (!Number.isInteger(id) || lineIds.length === 0 || lineIds.length !== quantities.length) {
    return { ok: false, message: "Formulaire incomplet, recharge la page." };
  }
  if (lineIds.some((lineId) => !Number.isInteger(lineId))) return { ok: false, message: "Mouvement inconnu." };
  // The service says which quantities a movement accepts.
  const result = await attempt(() =>
    editMovement(member, id, new Map(lineIds.map((lineId, i) => [lineId, quantities[i]])), checked(formData, "regularisation")),
  );
  if (!result.ok) return result;
  revalidateShop();
  const retour = formData.get("retour");
  redirect(retour ? safeReturnPath(retour) : shopPath(member.shop.slug, "/inventaire"));
}
