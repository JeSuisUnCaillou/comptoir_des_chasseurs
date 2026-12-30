"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { CREATURE_EMOJI_MAX, CREATURE_NAME_MAX, POINT_NAME_MAX } from "@/lib/creatures";
import { attempt } from "@/lib/errors";
import { optionalId, optionalInt, optionalText, text } from "@/lib/forms";
import { shopPath } from "@/lib/paths";
import { MAP_NAME_MAX } from "@/lib/shop-map";
import {
  addCreature,
  addMapPoint,
  addShopMap,
  removeCreature,
  removeMapPoint,
  removeShopMap,
  updateCreature,
  updateMapPoint,
  updateShopMap,
} from "@/lib/shop-maps";
import { revalidateShop } from "../revalidate";

export type MapState = { ok: boolean; message: string } | null;

/** The point's fields as the form sent them. */
function readPoint(formData: FormData) {
  return {
    name: text(formData, "name", POINT_NAME_MAX + 1),
    creatureId: optionalId(formData, "creature"),
    // Empty when nobody counted them; anything else is checked by the service.
    quantity: optionalInt(formData, "quantity"),
    place: optionalText(formData, "place", 40),
    x: Number(formData.get("x") || NaN),
    y: Number(formData.get("y") || NaN),
    dwellers: readDwellers(formData),
  };
}

/**
 * A place's creatures, one `dweller` (its creature's id) and one
 * `dweller-quantity` per line; undefined when the form has no such list (a
 * point moved by dragging keeps its creatures).
 */
function readDwellers(formData: FormData) {
  if (!formData.has("dwellers")) return undefined;
  const quantities = formData.getAll("dweller-quantity");
  return formData.getAll("dweller").map((id, i) => {
    const quantity = String(quantities[i] ?? "").trim();
    return { creatureId: Number(id), quantity: quantity === "" ? null : Number(quantity) };
  });
}

/** The image the page shrank, with the size it says, or null when none was sent. */
async function readImage(formData: FormData) {
  const file = formData.get("image");
  if (!(file instanceof Blob)) return null;
  return {
    bytes: new Uint8Array(await file.arrayBuffer()),
    width: Number(formData.get("width")),
    height: Number(formData.get("height")),
  };
}

/** A member puts a point on a map of the shop. */
export async function addPoint(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const mapId = optionalId(formData, "map");
  if (!mapId) return { ok: false, message: "Cette carte n'existe plus." };
  const values = readPoint(formData);
  const result = await attempt(() => addMapPoint(member, mapId, values));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Point ajouté." };
}

/** A member changes a point: its name, creature or place. */
export async function editPoint(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const id = optionalId(formData);
  if (!id) return { ok: false, message: "Ce point n'est plus sur la carte." };
  const values = readPoint(formData);
  const result = await attempt(() => updateMapPoint(member, id, values));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Point enregistré." };
}

/** A member removes a point. */
export async function deletePoint(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const id = optionalId(formData);
  if (id) await removeMapPoint(member, id);
  revalidateShop();
  return { ok: true, message: "Point retiré." };
}

/** A member adds a map to the shop, then opens it. */
export async function addMap(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const image = await readImage(formData);
  if (!image) return { ok: false, message: "Choisis une image." };
  const result = await attempt(() => addShopMap(member, text(formData, "name", MAP_NAME_MAX + 1), image.bytes, image.width, image.height));
  if (!result.ok) return result;
  revalidateShop();
  redirect(shopPath(member.shop.slug, `/carte/${result.value}`));
}

/** A member renames a map, and may give it another image. */
export async function editMap(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const id = optionalId(formData);
  if (!id) return { ok: false, message: "Cette carte n'existe plus." };
  const image = await readImage(formData);
  const result = await attempt(() => updateShopMap(member, id, text(formData, "name", MAP_NAME_MAX + 1), image));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Carte enregistrée." };
}

/** A member removes a map with its points, then goes back to the shop's maps. */
export async function deleteMap(formData: FormData) {
  const member = await requireMember();
  const id = optionalId(formData);
  if (id) await removeShopMap(member, id);
  revalidateShop();
  redirect(shopPath(member.shop.slug, "/carte"));
}

/** The creature's fields as the form sent them. */
function readCreature(formData: FormData) {
  return {
    name: text(formData, "name", CREATURE_NAME_MAX + 1),
    emoji: text(formData, "emoji", CREATURE_EMOJI_MAX * 4),
    group: text(formData, "group", 40),
  };
}

/** A member adds a creature to the shop's list. */
export async function addCreatureAction(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const values = readCreature(formData);
  const result = await attempt(() => addCreature(member, values));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: `« ${values.name.trim()} » est dans la liste.` };
}

/** A member renames a creature, or changes its emoji or group. */
export async function editCreature(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const id = optionalId(formData);
  if (!id) return { ok: false, message: "Cette créature n'est plus dans la liste." };
  const result = await attempt(() => updateCreature(member, id, readCreature(formData)));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Créature enregistrée." };
}

/** A member removes a creature from the list; its points stay, with none. */
export async function deleteCreature(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const id = optionalId(formData);
  if (id) await removeCreature(member, id);
  revalidateShop();
  return { ok: true, message: "Créature retirée de la liste." };
}
