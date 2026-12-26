/** Reading the fields of a submitted form, the same way in every Server Action. */

import { memberRole, type MemberRole } from "@/lib/db/schema";

/** A text field, trimmed and cut to `max` characters; "" when missing. */
export function text(formData: FormData, key: string, max: number) {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

/** Like `text`, but null when empty. */
export function optionalText(formData: FormData, key: string, max: number) {
  return text(formData, key, max) || null;
}

/** A whole number 0 or more; null when empty, NaN when it is something else. */
export function optionalInt(formData: FormData, key: string) {
  const raw = String(formData.get(key) ?? "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

/** The id of a row: a whole number 1 or more; null when empty, NaN when it is something else. */
export function optionalId(formData: FormData, key = "id") {
  const n = optionalInt(formData, key);
  return n === 0 ? NaN : n;
}

/** The most of one merchandise a line, a movement or an offer may count. */
export const MAX_QUANTITY = 1_000_000;

/** The one message for a quantity that is not a whole number from 1 to MAX_QUANTITY. */
export const QUANTITY_ERROR = "La quantité doit être un nombre entier entre 1 et 1 000 000.";

/** A quantity of merchandise: a whole number from 1 to MAX_QUANTITY. */
export function isQuantity(n: number) {
  return Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY;
}

/** What a count must be, for its messages: a whole number from 0 to MAX_QUANTITY. */
export const COUNT_RANGE = "un nombre entier entre 0 et 1 000 000";

/** A count of merchandise, where none is a count too: a whole number from 0 to MAX_QUANTITY. */
export function isCount(n: number) {
  return Number.isInteger(n) && n >= 0 && n <= MAX_QUANTITY;
}

/** The most septims one line of the register, a movement or a count may hold. */
export const MAX_AMOUNT = 100_000_000;

/** An amount of septims: a whole number from `least` to MAX_AMOUNT. */
export function isAmount(n: number, least: 0 | 1 = 0) {
  return Number.isInteger(n) && n >= least && n <= MAX_AMOUNT;
}

/** The one message for an amount that is not a whole number from `least` to MAX_AMOUNT. */
export function amountError(least: 0 | 1 = 0) {
  return `Le montant doit être un nombre entier entre ${least} et 100 000 000 septims.`;
}

/** The one message for a price that is not a whole number from 0 to MAX_AMOUNT. */
export const PRICE_ERROR = "Le prix doit être un nombre entier entre 0 et 100 000 000 septims.";

/** The longest name and client a contract keeps. */
export const CONTRACT_NAME_MAX = 100;
export const CONTRACT_CLIENT_MAX = 100;
/** The most lines the État des stocks of a shop follows. */
export const STOCK_TARGETS_MAX = 50;
/** The most merchandises a contract is written with at once. */
export const CONTRACT_LINES_MAX = 25;
/** The most merchandises one contract line takes (« Smilodon ou Smilodon des Neiges »). */
export const CONTRACT_LINE_CHOICES_MAX = 5;

/** A checkbox: true when ticked. */
export function checked(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

/** A member's role in a shop; null when it is not one. */
export function readRole(formData: FormData): MemberRole | null {
  const role = String(formData.get("role")) as MemberRole;
  return memberRole.enumValues.includes(role) ? role : null;
}

/**
 * Reads a merchandise's name, category and unit from a form, the same way for
 * every form that creates one. `error` says what is wrong, if anything.
 */
export function readProductIdentity(formData: FormData) {
  return productIdentity(formData.get("name"), formData.get("categoryId"), formData.get("unit"));
}

/**
 * `readProductIdentity` from the fields' raw values, for a form with several
 * merchandises (a purchase, one per line).
 */
export function productIdentity(rawName: unknown, rawCategory: unknown, rawUnit: unknown) {
  const name = String(rawName ?? "").trim().slice(0, 100);
  const category = String(rawCategory ?? "").trim();
  const categoryId = Number(category);
  const unit = String(rawUnit ?? "").trim().slice(0, 30) || "pièce";
  const error = !name
    ? "Le nom est obligatoire."
    : category === "" || !Number.isInteger(categoryId) || categoryId < 1
      ? "Choisis une catégorie."
      : undefined;
  return { name, categoryId: error ? 0 : categoryId, unit, error };
}

/** A quantity a price is given for: 1 when left empty. */
function perQty(formData: FormData, key: string) {
  const n = optionalInt(formData, key);
  return n == null ? 1 : n;
}

/**
 * Reads a merchandise's prices from a form, the same way for every form that
 * sets them. The leather batch only counts for hides, which the service
 * checks against the category. `error` says what is wrong, if anything.
 */
export function readProductPrices(formData: FormData) {
  const prices = {
    buyPrice: optionalInt(formData, "buyPrice"),
    buyQty: perQty(formData, "buyQty"),
    sellPrice: optionalInt(formData, "sellPrice"),
    sellQty: perQty(formData, "sellQty"),
    bulkMin: optionalInt(formData, "bulkMin"),
    bulkPrice: optionalInt(formData, "bulkPrice"),
    bulkQty: perQty(formData, "bulkQty"),
    hidesPerBatch: optionalInt(formData, "hidesPerBatch"),
    leatherPerBatch: optionalInt(formData, "leatherPerBatch"),
  };
  // One field per privileged group, named after the group's id: empty, the group gets the usual price.
  const privileged = [...formData.keys()]
    .filter((key) => PRIVILEGED_FIELD.test(key))
    .map((key) => ({ groupId: Number(key.slice(PRIVILEGED_PREFIX.length)), buyPrice: optionalInt(formData, key) }));
  const numbers = [...Object.values(prices), ...privileged.map((p) => p.buyPrice)].filter((v) => typeof v === "number");
  const amounts = [prices.buyPrice, prices.sellPrice, prices.bulkPrice, ...privileged.map((p) => p.buyPrice)];
  const counts = [prices.bulkMin, prices.hidesPerBatch, prices.leatherPerBatch];
  const error = numbers.some((n) => Number.isNaN(n))
    ? "Les prix et quantités doivent être des nombres entiers positifs."
    : amounts.some((n) => n != null && !isAmount(n))
      ? PRICE_ERROR
      : [prices.buyQty, prices.sellQty, prices.bulkQty].some((n) => !isQuantity(n))
        ? QUANTITY_ERROR
        : counts.some((n) => n != null && !isCount(n))
          ? `Les quantités doivent être ${COUNT_RANGE}.`
          : (prices.hidesPerBatch == null) !== (prices.leatherPerBatch == null)
            ? "Remplis les peaux et les cuirs, ou laisse les deux vides."
            : undefined;
  return { prices, privileged, error };
}

/** The longest name a privileged group may have. */
export const GROUP_NAME_MAX = 60;

/** The longest game name a merchandise's form takes (Noms alternatifs). */
export const ALIAS_MAX = 100;

/** A merchandise's game names as its form sends them, at most 50, normalized later by the service. */
export function readAliases(formData: FormData) {
  return formData.getAll("alias").slice(0, 50).map((v) => String(v).slice(0, ALIAS_MAX));
}

/** The name of a merchandise's price field for a privileged group: "privileged-3". */
export const PRIVILEGED_PREFIX = "privileged-";
const PRIVILEGED_FIELD = /^privileged-[1-9][0-9]{0,8}$/;

export type DiscordInput = { id: string } | { username: string } | null;

/**
 * An account's Discord as the super admin typed it: nothing (unlink), its
 * numeric id (« Copier l'identifiant de l'utilisateur » on Discord), or its
 * username, with or without its @. Undefined when it is neither.
 */
export function discordInput(formData: FormData, key: string): DiscordInput | undefined {
  const value = text(formData, key, 60).replace(/^@/, "").toLowerCase();
  if (!value) return null;
  if (/^\d{15,21}$/.test(value)) return { id: value };
  if (/^[a-z0-9_.]{2,32}$/.test(value)) return { username: value };
  return undefined;
}

/**
 * The lines of a form of `NewContractLines` (a new contract, the État des
 * stocks): one quantity field per line, in order, and its merchandises as
 * `productId-<index>` fields, its own first. At most `max` lines (`tooMany`
 * says so) and CONTRACT_LINE_CHOICES_MAX merchandises each; or the message
 * saying what is wrong with them.
 */
export function readAskedLines(
  formData: FormData,
  max: number,
  tooMany: string,
): { lines: { productIds: number[]; quantity: number }[]; error?: undefined } | { lines?: undefined; error: string } {
  const quantities = formData.getAll("quantity").map((v) => Number(v));
  if (quantities.length > max) return { error: tooMany };
  const lines = quantities.map((quantity, i) => ({ productIds: lineProducts(formData, i), quantity }));
  for (const line of lines) {
    const error = lineProductsError(line.productIds);
    if (error) return { error };
  }
  if (!quantities.every(isQuantity)) return { error: QUANTITY_ERROR };
  return { lines };
}

/** The merchandises asked on line `index` of such a form, in order. */
export function lineProducts(formData: FormData, index: number) {
  return formData.getAll(`productId-${index}`).map((v) => Number(v));
}

/** Wrong merchandises on a line, or undefined. */
export function lineProductsError(products: number[]) {
  if (products.length === 0 || products.some((p) => !Number.isInteger(p) || p < 1)) return "Choisis une marchandise sur chaque ligne.";
  if (products.length > CONTRACT_LINE_CHOICES_MAX) return `Une ligne accepte au plus ${CONTRACT_LINE_CHOICES_MAX} marchandises.`;
}
