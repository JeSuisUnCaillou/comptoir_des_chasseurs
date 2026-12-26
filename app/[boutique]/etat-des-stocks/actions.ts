"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { attempt } from "@/lib/errors";
import { STOCK_TARGETS_MAX, readAskedLines } from "@/lib/forms";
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
  const { lines, error } = readAskedLines(formData, STOCK_TARGETS_MAX, `L'état des stocks suit au plus ${STOCK_TARGETS_MAX} lignes.`);
  if (!lines) return { ok: false, message: error };
  const result = await attempt(() => save(member, lines));
  if (!result.ok) return result;
  revalidateShop();
  // Back to the Grand livre, where its card shows the new lines.
  redirect(shopPath(member.shop.slug));
}
