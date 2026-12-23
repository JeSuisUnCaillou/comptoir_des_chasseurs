"use server";

import { hashPassword, newPasswordError, normalizeUsername, usernameError } from "@/lib/auth/password";
import { revalidateShop } from "../revalidate";
import { requireMember, startSession } from "@/lib/auth/session";
import { attempt } from "@/lib/errors";
import { createEmployeeInvitation } from "@/lib/invitations";
import { invitationPath } from "@/lib/paths";
import { discordInput, optionalId, optionalText, readRole, text } from "@/lib/forms";
import { createAccount, resetAccountPassword, setAccountActive, setAccountDiscord, updateAccount } from "@/lib/members";
import { TITLE_NAME_MAX, addTitle, deleteTitle, renameTitle, setTitleColor, setTitleOrder } from "@/lib/member-titles";
import { TITLE_COLORS, readTitleColor } from "@/lib/title-colors";

export type MemberFormState = { ok: boolean; message: string } | null;

export async function createMember(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  const me = await requireMember(["gerant"]);
  const username = normalizeUsername(formData.get("username"));
  const name = text(formData, "name", 60);
  const password = String(formData.get("password") ?? "");
  const role = readRole(formData);
  if (!username || !name || !role) return { ok: false, message: "Tous les champs sont obligatoires." };
  const invalid = usernameError(username) ?? newPasswordError(password);
  if (invalid) return { ok: false, message: invalid };
  const passwordHash = await hashPassword(password);
  const result = await attempt(() => createAccount(me.shopId, { username, name, role, passwordHash }));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: `Compte « ${username} » créé. Donne-lui son mot de passe.` };
}

export async function updateMember(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  const me = await requireMember(["gerant"]);
  const id = Number(formData.get("id"));
  const name = text(formData, "name", 60);
  const role = readRole(formData);
  // No title field: the title stays; an empty one: no title.
  const titleId = formData.has("title") ? optionalId(formData, "title") : undefined;
  if (!Number.isInteger(id) || !name) return { ok: false, message: "Le nom est obligatoire." };
  if (Number.isNaN(titleId)) return { ok: false, message: "Titre inconnu." };
  const result = await attempt(() => updateAccount(me, id, name, role, titleId));
  if (!result.ok) return result;
  revalidateShop();
  return { ok: true, message: "Compte enregistré." };
}

/** A gérant deactivates an account of their shop, or reactivates it as an employé. */
export async function setMemberActive(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  const me = await requireMember(["gerant"]);
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { ok: false, message: "Membre inconnu." };
  const result = await attempt(() => setAccountActive(me, id, formData.get("active") === "true"));
  if (!result.ok) return result;
  revalidateShop();
  return null;
}

export async function resetPassword(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  const me = await requireMember(["gerant"]);
  const id = Number(formData.get("id"));
  const password = String(formData.get("password") ?? "");
  if (!Number.isInteger(id)) return { ok: false, message: "Membre inconnu." };
  const invalid = newPasswordError(password);
  if (invalid) return { ok: false, message: invalid };
  const passwordHash = await hashPassword(password);
  const result = await attempt(() => resetAccountPassword(me, id, passwordHash));
  if (!result.ok) return result;
  return { ok: true, message: "Mot de passe changé." };
}

/** The super admin links an account of the shop to a Discord id or username, or unlinks it (empty). */
export async function setMemberDiscord(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  const me = await requireMember(["gerant"]);
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { ok: false, message: "Membre inconnu." };
  const discord = discordInput(formData, "discord");
  if (discord === undefined) return { ok: false, message: "Ni un identifiant ni un nom d'utilisateur Discord." };
  const result = await attempt(() => setAccountDiscord(me, id, discord));
  if (!result.ok) return result;
  // Their own account: the change closed their sessions, this one opens again.
  if (result.value && result.value.id === me.id) await startSession(result.value);
  revalidateShop();
  return { ok: true, message: discord ? "Discord enregistré." : "Discord délié." };
}

/** A gérant creates a link that makes whoever opens it an employé of the shop, named beforehand or not. */
export async function inviteEmployee(_prev: unknown, formData: FormData): Promise<{ link: string; name: string | null }> {
  const me = await requireMember(["gerant"]);
  const name = optionalText(formData, "name", 60);
  const token = await createEmployeeInvitation(me, name);
  revalidateShop();
  return { link: invitationPath(token), name };
}

export type TitleFormState = { error: string } | { ok: string } | null;

/**
 * A gérant adds a title (no `id`), renames one, colours one (`intent` = "couleur"),
 * or deletes one (`intent` = "supprimer"), on Gérer les titres.
 */
export async function saveTitle(_prev: TitleFormState, formData: FormData): Promise<TitleFormState> {
  const me = await requireMember(["gerant"]);
  const id = optionalId(formData);
  const name = text(formData, "name", TITLE_NAME_MAX);
  if (Number.isNaN(id)) return { error: "Titre inconnu." };
  const intent = formData.get("intent");
  if (intent === "couleur") {
    const color = readTitleColor(formData.get("color"));
    if (id == null || color === undefined) return { error: "Couleur inconnue." };
    const result = await attempt(() => setTitleColor(me.shopId, id, color));
    if (!result.ok) return { error: result.message };
    revalidateShop();
    return { ok: color ? `Couleur : ${TITLE_COLORS[color]}.` : "Sans couleur." };
  }
  const deleting = intent === "supprimer";
  if (!deleting && !name) return { error: "Le nom du titre est obligatoire." };

  const result = await attempt(() =>
    id == null ? addTitle(me.shopId, name) : deleting ? deleteTitle(me.shopId, id) : renameTitle(me.shopId, id, name),
  );
  if (!result.ok) return { error: result.message };
  revalidateShop();
  return { ok: id == null ? `Titre « ${name} » ajouté.` : deleting ? "Titre supprimé." : "Titre renommé." };
}

/** A gérant puts the shop's titles in a new order, highest first; false when the list changed meanwhile. */
export async function saveTitleOrder(ids: number[]): Promise<boolean> {
  const me = await requireMember(["gerant"]);
  if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id))) return false;
  const result = await attempt(() => setTitleOrder(me.shopId, ids));
  if (result.ok) revalidateShop();
  return result.ok;
}
