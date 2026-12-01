"use server";

import { redirect } from "next/navigation";
import { revalidateShop } from "./revalidate";
import { requireMember } from "@/lib/auth/session";
import { parisDateTime, parisDateTimeValue } from "@/lib/dates";
import { attempt } from "@/lib/errors";
import { shopPath } from "@/lib/paths";
import { endShopSetup, recordOpeningTill } from "@/lib/shop-setup";
import { declareWeekEnd as declare } from "@/lib/week-ends";

export type WeekEndState = { ok: boolean; message: string } | null;

/** Ends the shop's week, now or at the past date and hour asked: the Grand livre's tiles start again from zero. A gérant only. */
export async function declareWeekEnd(_prev: WeekEndState, formData: FormData): Promise<WeekEndState> {
  const member = await requireMember();
  const raw = String(formData.get("at") ?? "");
  // Empty, or left at the current minute (the window's default), the end of the week is now, to the second.
  let at: Date | undefined;
  if (raw !== "" && raw !== parisDateTimeValue(new Date())) {
    at = parisDateTime(raw);
    if (!at) return { ok: false, message: "La date et l'heure ne sont pas valides." };
  }
  const result = await attempt(() => declare(member, at));
  if (!result.ok) return { ok: false, message: result.message };
  revalidateShop();
  return { ok: true, message: "La fin de semaine est déclarée : les chiffres repartent de zéro." };
}

export type ShopSetupState = { ok: boolean; message: string } | null;

/** Step 1 of setting up a new shop: a gérant writes what its till holds. */
export async function setOpeningTill(_prev: ShopSetupState, formData: FormData): Promise<ShopSetupState> {
  const member = await requireMember(["gerant"]);
  const amount = Number(formData.get("amount"));
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, message: "Le montant doit être un nombre entier d'au moins 1 septim." };
  }
  const result = await attempt(() => recordOpeningTill(member, amount));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "La caisse de départ est inscrite au registre." };
}

/** A gérant skips setting up the shop: the Grand livre no longer offers it. */
export async function skipShopSetup() {
  const member = await requireMember(["gerant"]);
  await endShopSetup(member.shopId);
  revalidateShop();
  redirect(shopPath(member.shop.slug));
}
