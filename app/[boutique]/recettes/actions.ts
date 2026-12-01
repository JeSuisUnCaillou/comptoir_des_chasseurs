"use server";

import { redirect } from "next/navigation";
import { revalidateShop } from "../revalidate";
import { requireMember } from "@/lib/auth/session";
import { attempt } from "@/lib/errors";
import { optionalId, text } from "@/lib/forms";
import { shopPath } from "@/lib/paths";
import { FABRICATION_TIMES_MAX, RECIPE_NAME_MAX, recipeLines } from "@/lib/recipe-rules";
import {
  cancelFabrication as cancel,
  deleteRecipe as remove,
  finishFabrication as finish,
  saveRecipe as save,
  startFabrication as start,
} from "@/lib/recipes";

// `at` changes on every success, so a form can clear itself by key.
export type RecipeFormState = { ok: boolean; message: string; at?: number } | null;

/** Writes a new recipe, or changes the one the form carries the id of. Every member may. */
export async function saveRecipe(_prev: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const member = await requireMember();
  const id = optionalId(formData);
  const name = text(formData, "name", RECIPE_NAME_MAX);
  if (Number.isNaN(id)) return { ok: false, message: "Recette inconnue." };
  if (!name) return { ok: false, message: "Donne un nom à la recette." };
  const inputs = recipeLines("ressources", formData.getAll("inputId"), formData.getAll("inputQuantity"));
  if (inputs.error != null) return { ok: false, message: inputs.error };
  const outputs = recipeLines("produits", formData.getAll("outputId"), formData.getAll("outputQuantity"));
  if (outputs.error != null) return { ok: false, message: outputs.error };
  const result = await attempt(() => save(member, id, { name, inputs: inputs.lines, outputs: outputs.lines }));
  if (!result.ok) return result;
  revalidateShop();
  redirect(shopPath(member.shop.slug, `/recettes?recette=${result.value}`));
}

export async function deleteRecipe(formData: FormData) {
  const member = await requireMember();
  const id = optionalId(formData);
  if (id) await remove(member.shopId, id);
  revalidateShop();
  redirect(shopPath(member.shop.slug, "/recettes"));
}

/** Step 1: takes a recipe's resources from the stock, `times` times. */
export async function startFabrication(_prev: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const member = await requireMember();
  const recipeId = optionalId(formData, "recipeId");
  const times = Number(formData.get("times"));
  if (!recipeId) return { ok: false, message: "Recette inconnue." };
  if (!Number.isInteger(times) || times < 1 || times > FABRICATION_TIMES_MAX) {
    return { ok: false, message: `Le nombre de fois doit être un nombre entier entre 1 et ${FABRICATION_TIMES_MAX}.` };
  }
  const result = await attempt(() => start(member, recipeId, times));
  if (!result.ok) return result;
  revalidateShop();
  redirect(shopPath(member.shop.slug, `/recettes?fabrication=${result.value}`));
}

/** Step 2: lays what a fabrication made in the stock, one quantity per product. */
export async function finishFabrication(_prev: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const member = await requireMember();
  const id = optionalId(formData);
  const productIds = formData.getAll("productId").map(Number);
  const quantities = formData.getAll("quantity").map((q) => (String(q).trim() === "" ? NaN : Number(q)));
  if (!id || productIds.length !== quantities.length || productIds.some((p) => !Number.isInteger(p))) {
    return { ok: false, message: "Formulaire incomplet, recharge la page." };
  }
  // The service says which quantities it accepts.
  const result = await attempt(() => finish(member, id, new Map(productIds.map((p, i) => [p, quantities[i]]))));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Posé dans l'inventaire.", at: Date.now() };
}

/** Cancels a fabrication under way: its resources come back. Gérants, or who started it. */
export async function cancelFabrication(_prev: RecipeFormState, formData: FormData): Promise<RecipeFormState> {
  const member = await requireMember();
  const id = optionalId(formData);
  if (!id) return { ok: false, message: "Fabrication inconnue." };
  const result = await attempt(() => cancel(member, id));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Fabrication annulée : les ressources sont revenues.", at: Date.now() };
}
