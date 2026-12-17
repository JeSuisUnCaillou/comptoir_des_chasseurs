"use server";

import { redirect } from "next/navigation";
import { shopPath } from "@/lib/paths";
import { revalidateShop } from "../revalidate";
import { requireMember } from "@/lib/auth/session";
import {
  addLineChoice as acceptToo,
  createContract as create,
  deleteContract as remove,
  editContractLine as change,
  removeContractLine as unask,
  removeLineChoice as unacceptToo,
  saveContract as save,
  saveContractLine as ask,
  cancelDelivery as undeliver,
  deliverContract,
  putBackGoods,
  receivePayment as receive,
  takeGoods,
} from "@/lib/contracts";
import { optionalDay } from "@/lib/dates";
import { attempt } from "@/lib/errors";
import {
  CONTRACT_CLIENT_MAX,
  CONTRACT_LINES_MAX,
  CONTRACT_LINE_CHOICES_MAX,
  CONTRACT_NAME_MAX,
  PRICE_ERROR,
  QUANTITY_ERROR,
  isAmount,
  isQuantity,
  optionalId,
  optionalInt,
  text,
} from "@/lib/forms";

// `at` changes on every success, so a form can clear itself by key.
export type ContractFormState = { ok: boolean; message: string; at?: number } | null;

/**
 * The merchandises asked on line `index` of a form: its `productId-<index>`
 * fields, in order (the first is its own, the others are also taken).
 */
function lineProducts(formData: FormData, index: number) {
  return formData.getAll(`productId-${index}`).map((v) => Number(v));
}

/** Wrong merchandises on a line, or undefined. */
function productsError(products: number[]) {
  if (products.length === 0 || products.some((p) => !Number.isInteger(p) || p < 1)) return "Choisis une marchandise sur chaque ligne.";
  if (products.length > CONTRACT_LINE_CHOICES_MAX) return `Une ligne accepte au plus ${CONTRACT_LINE_CHOICES_MAX} marchandises.`;
}

/**
 * The lines a new contract asks for: one quantity field per line, in order,
 * and its merchandises (`lineProducts`); or the message saying what is wrong with them.
 */
function readLines(formData: FormData) {
  const quantities = formData.getAll("quantity").map((v) => Number(v));
  if (quantities.length > CONTRACT_LINES_MAX) return { error: `Un contrat demande au plus ${CONTRACT_LINES_MAX} marchandises.` };
  const lines = quantities.map((quantity, i) => ({ productIds: lineProducts(formData, i), quantity }));
  for (const line of lines) {
    const error = productsError(line.productIds);
    if (error) return { error };
  }
  if (!quantities.every(isQuantity)) return { error: QUANTITY_ERROR };
  return { lines };
}

/** Writes a new contract with its merchandises, or changes the one the form carries the id of. */
export async function saveContract(_prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  // Every member writes contracts; changing one is for gérants and who wrote it (`lib/contracts.ts` checks it).
  const member = await requireMember();
  const id = optionalId(formData);
  const dueOn = optionalDay(text(formData, "dueOn", 10));
  const price = optionalInt(formData, "price");
  const values = {
    name: text(formData, "name", CONTRACT_NAME_MAX),
    client: text(formData, "client", CONTRACT_CLIENT_MAX),
    dueOn: dueOn ?? null,
    price,
    deliverableByAll: formData.get("deliverableByAll") === "on",
  };
  if (Number.isNaN(id)) return { ok: false, message: "Contrat inconnu." };
  if (!values.name) return { ok: false, message: "Donne un nom au contrat." };
  if (dueOn === undefined) return { ok: false, message: "L'échéance n'est pas une date." };
  if (price != null && !isAmount(price)) {
    return { ok: false, message: PRICE_ERROR };
  }

  if (id != null) {
    const result = await attempt(() => save(member, id, values));
    if (!result.ok) return result;
    revalidateShop();
    return { ok: true, message: "Contrat enregistré." };
  }
  const { lines, error } = readLines(formData);
  if (!lines) return { ok: false, message: error };
  const result = await attempt(() => create(member, values, lines));
  if (!result.ok) return result;
  revalidateShop();
  // A new contract shows among the others, its merchandises against the stock.
  redirect(shopPath(member.shop.slug, "/contrats"));
}

/** Asks a merchandise in a contract, or changes how much of it. */
export async function saveContractLine(_prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  const member = await requireMember();
  const contractId = optionalId(formData, "contractId");
  const productIds = lineProducts(formData, 0);
  const quantity = Number(formData.get("quantity"));
  if (!contractId) return { ok: false, message: "Contrat inconnu." };
  const error = productsError(productIds);
  if (error) return { ok: false, message: error };
  if (!isQuantity(quantity)) return { ok: false, message: QUANTITY_ERROR };
  const result = await attempt(() => ask(member, contractId, { productIds, quantity }));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Marchandise enregistrée.", at: Date.now() };
}

/** Changes a line of a contract in place: its own merchandise and the quantity asked (« Modifier » on the line). */
export async function editContractLine(_prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  const member = await requireMember();
  const contractId = optionalId(formData, "contractId");
  const lineId = optionalId(formData, "lineId");
  const productId = optionalId(formData, "productId");
  const quantity = Number(formData.get("quantity"));
  if (!contractId || !lineId) return { ok: false, message: "Contrat inconnu." };
  if (!productId) return { ok: false, message: "Choisis une marchandise." };
  if (!isQuantity(quantity)) return { ok: false, message: QUANTITY_ERROR };
  const result = await attempt(() => change(member, contractId, lineId, { productId, quantity }));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Ligne enregistrée.", at: Date.now() };
}

export async function removeContractLine(formData: FormData) {
  const member = await requireMember();
  const lineId = optionalId(formData);
  const contractId = optionalId(formData, "contractId");
  if (!lineId || !contractId) return;
  // A delivered contract's merchandises don't change: its page shows no button for it.
  const result = await attempt(() => unask(member, contractId, lineId));
  if (result.ok) revalidateShop();
}

/** A line of a contract takes another merchandise too (« Accepter aussi » on its page). */
export async function addLineChoice(_prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  const member = await requireMember();
  const contractId = optionalId(formData, "contractId");
  const lineId = optionalId(formData, "lineId");
  const productId = optionalId(formData, "productId");
  if (!contractId || !lineId) return { ok: false, message: "Contrat inconnu." };
  if (!productId) return { ok: false, message: "Choisis une marchandise." };
  const result = await attempt(() => acceptToo(member, contractId, lineId, productId));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Marchandise acceptée.", at: Date.now() };
}

/** Takes off a line of a contract a merchandise it took too. */
export async function removeLineChoice(formData: FormData) {
  const member = await requireMember();
  const contractId = optionalId(formData, "contractId");
  const lineId = optionalId(formData, "lineId");
  const productId = optionalId(formData, "productId");
  if (!contractId || !lineId || !productId) return;
  const result = await attempt(() => unacceptToo(member, contractId, lineId, productId));
  if (result.ok) revalidateShop();
}

/**
 * The steps of a contract after it is written: take its merchandises out of
 * the stock or put them back, deliver it (a sale whose septims wait), say its
 * septims are in, or undo its delivery.
 */
export async function contractStep(_prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  const step = formData.get("step");
  // Taking, putting back and delivering are also for the member who wrote the contract, and every member when it is deliverable by all (`canDeliver`, checked by the service).
  const byDeliverer = step === "livrer" || step === "prendre" || step === "reposer";
  const member = await requireMember(byDeliverer ? undefined : ["gerant"]);
  const id = optionalId(formData);
  if (!id) return { ok: false, message: "Contrat inconnu." };
  const steps: Record<string, () => Promise<unknown>> = {
    livrer: () => deliverContract(member, id),
    prendre: () => takeGoods(member, id),
    reposer: () => putBackGoods(member, id),
    payer: () => receive(member, id),
    annuler: () => undeliver(member, id),
  };
  const run = typeof step === "string" && Object.hasOwn(steps, step) ? steps[step] : null;
  if (!run) return { ok: false, message: "Étape inconnue." };
  const result = await attempt(run);
  if (!result.ok) return result;
  revalidateShop();
  // Done from its card or its page: that page shows its new state.
  if (step === "livrer") return { ok: true, message: "Contrat livré.", at: Date.now() };
  // Taken, put back or undelivered: the card or page shows its new state, nothing more to say.
  if (byDeliverer || step === "annuler") return null;
  redirect(shopPath(member.shop.slug, "/contrats"));
}

export async function deleteContract(formData: FormData) {
  const member = await requireMember(["gerant"]);
  const id = optionalId(formData);
  if (id) await remove(member, id);
  revalidateShop();
  redirect(shopPath(member.shop.slug, "/contrats"));
}
