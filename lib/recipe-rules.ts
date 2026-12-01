import { isQuantity } from "@/lib/forms";

/**
 * The rules of a recipe, without the database: how many times the stock lets
 * it be made, and what its fabrication's stock movements say.
 */

/** A merchandise of a recipe and how much of it, for one fabrication. */
export type RecipeLine = { productId: number; quantity: number };

/** Resources, or products, of one recipe. */
export const RECIPE_LINES_MAX = 25;
/** Times one fabrication may make its recipe. */
export const FABRICATION_TIMES_MAX = 1000;

/** A recipe goes by its first product (the first written). */
export function recipeName(outputs: { productName: string }[]) {
  return outputs[0]?.productName ?? "Recette";
}

/** How many times the stock lets a recipe be made: the scarcest resource decides. */
export function canMake(inputs: { quantity: number; stock: number }[]) {
  if (inputs.length === 0) return 0;
  return Math.min(...inputs.map((l) => Math.floor(l.stock / l.quantity)));
}

/** Why a recipe holding an archived merchandise is refused. */
export function archivedMessage(product: string) {
  return `${product} est archivée : remplace-la dans la recette.`;
}

/** What a fabrication is called: « Armure de cuir × 3 », the name alone for once. */
export function fabricationTitle(name: string, times: number) {
  return `${name}${times > 1 ? ` × ${times}` : ""}`;
}

/** The reason of a fabrication's stock movements: « Fabrication : Armure de cuir × 3 ». */
export function fabricationReason(name: string, times: number) {
  return `Fabrication : ${fabricationTitle(name, times)}`;
}

/** Whether a fabrication may make its recipe that many times. */
export function isFabricationTimes(times: number) {
  return Number.isInteger(times) && times >= 1 && times <= FABRICATION_TIMES_MAX;
}

/**
 * A recipe's resources and products as a form sends them (one productId and
 * one quantity per line, in order), or what is wrong with them.
 */
export function recipeLines(
  side: "ressources" | "produits",
  productIds: unknown[],
  quantities: unknown[],
): { lines: RecipeLine[]; error?: undefined } | { lines?: undefined; error: string } {
  const label = side === "ressources" ? "ressource" : "produit";
  if (productIds.length !== quantities.length) return { error: "Formulaire incomplet, recharge la page." };
  if (productIds.length === 0) return { error: `Ajoute au moins un${side === "ressources" ? "e" : ""} ${label}.` };
  if (productIds.length > RECIPE_LINES_MAX) return { error: `Pas plus de ${RECIPE_LINES_MAX} ${side}.` };
  const lines: RecipeLine[] = [];
  for (let i = 0; i < productIds.length; i++) {
    const productId = productIds[i] === "" ? NaN : Number(productIds[i]);
    const quantity = Number(quantities[i]);
    if (!Number.isInteger(productId)) return { error: `Choisis la marchandise de chaque ${label}.` };
    if (!isQuantity(quantity))
      return { error: `La quantité de chaque ${label} doit être un nombre entier d'au moins 1.` };
    if (lines.some((l) => l.productId === productId)) {
      return { error: `Une marchandise est deux fois dans les ${side} : additionne ses quantités.` };
    }
    lines.push({ productId, quantity });
  }
  return { lines };
}
