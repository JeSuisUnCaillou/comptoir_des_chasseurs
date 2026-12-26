"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { attempt } from "@/lib/errors";
import { CONTRACT_LINE_CHOICES_MAX, QUANTITY_ERROR, STOCK_TARGETS_MAX, isQuantity } from "@/lib/forms";
import { shopPath } from "@/lib/paths";
import { saveStockTargets as save } from "@/lib/stock-targets";
import { revalidateShop } from "../revalidate";

export type StockTargetsState = { ok: boolean; message: string } | null;

/**
 * Replaces the shop's État des stocks with the lines of the form: one
 * quantity field per line, in order, and its merchandises as
 * `productId-<index>` fields. Gérants only.
 */
export async function saveStockTargets(_prev: StockTargetsState, formData: FormData): Promise<StockTargetsState> {
  const member = await requireMember(["gerant"]);
  const quantities = formData.getAll("quantity").map((v) => Number(v));
  if (quantities.length > STOCK_TARGETS_MAX) return { ok: false, message: `L'état des stocks suit au plus ${STOCK_TARGETS_MAX} lignes.` };
  const lines = quantities.map((quantity, i) => ({
    productIds: formData.getAll(`productId-${i}`).map((v) => Number(v)),
    quantity,
  }));
  for (const { productIds } of lines) {
    if (productIds.length === 0 || productIds.some((p) => !Number.isInteger(p) || p < 1)) {
      return { ok: false, message: "Choisis une marchandise sur chaque ligne." };
    }
    if (productIds.length > CONTRACT_LINE_CHOICES_MAX) {
      return { ok: false, message: `Une ligne compte au plus ${CONTRACT_LINE_CHOICES_MAX} marchandises.` };
    }
  }
  if (!quantities.every(isQuantity)) return { ok: false, message: QUANTITY_ERROR };
  const result = await attempt(() => save(member, lines));
  if (!result.ok) return result;
  revalidateShop();
  // Back to the Grand livre, where its card shows the new lines.
  redirect(shopPath(member.shop.slug));
}
