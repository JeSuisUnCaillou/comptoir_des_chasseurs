"use server";

import { requireMember } from "@/lib/auth/session";
import { POINT_NAME_MAX, POINT_NOTES_MAX } from "@/lib/creatures";
import { attempt } from "@/lib/errors";
import { optionalId, optionalText, text } from "@/lib/forms";
import { addMapPoint, removeMapPoint, saveShopMap, updateMapPoint } from "@/lib/shop-maps";
import { revalidateShop } from "../revalidate";

export type MapState = { ok: boolean; message: string } | null;

/** The point's fields as the form sent them. */
function readPoint(formData: FormData) {
  return {
    name: text(formData, "name", POINT_NAME_MAX + 1),
    creature: optionalText(formData, "creature", 40),
    notes: text(formData, "notes", POINT_NOTES_MAX + 1),
    x: Number(formData.get("x") || NaN),
    y: Number(formData.get("y") || NaN),
  };
}

/** A member puts a point on the shop's map. */
export async function addPoint(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const values = readPoint(formData);
  const result = await attempt(() => addMapPoint(member, values));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: `« ${values.name} » est sur la carte.` };
}

/** A member changes a point of the shop's map: its name, creature, note or place. */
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

/** A member removes a point of the shop's map. */
export async function deletePoint(formData: FormData) {
  const member = await requireMember();
  const id = optionalId(formData);
  if (!id) return;
  await removeMapPoint(member, id);
  revalidateShop();
}

/** A member uploads the image of the shop's map, already shrunk to a JPEG by the page. */
export async function saveMap(_prev: MapState, formData: FormData): Promise<MapState> {
  const member = await requireMember();
  const file = formData.get("map");
  const bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
  const width = Number(formData.get("width"));
  const height = Number(formData.get("height"));
  const result = await attempt(() => saveShopMap(member.shopId, bytes, width, height));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Carte enregistrée." };
}
