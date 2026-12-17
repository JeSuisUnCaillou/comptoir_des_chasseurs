import "server-only";
import { and, asc, count, eq, sql } from "drizzle-orm";
import { getDb, isUniqueViolation, schema, type Tx } from "@/lib/db";
import { UserError } from "@/lib/errors";
import type { TitleColor } from "@/lib/title-colors";

/** The longest name of a title. */
export const TITLE_NAME_MAX = 40;

const DUPLICATE = "Il y a déjà un titre à ce nom.";

/** The shop's titles, highest first, with how many of its members hold each. */
export async function shopTitles(shopId: number) {
  const t = schema.memberTitles;
  return getDb()
    .select({ id: t.id, name: t.name, color: t.color, members: count(schema.shopMembers.memberId) })
    .from(t)
    .leftJoin(schema.shopMembers, eq(schema.shopMembers.titleId, t.id))
    .where(eq(t.shopId, shopId))
    .groupBy(t.id)
    .orderBy(asc(t.position), asc(t.id));
}

/** A title of the shop, or a refusal: a form may name one of another shop. */
export async function titleOf(db: Tx | ReturnType<typeof getDb>, shopId: number, id: number) {
  const t = schema.memberTitles;
  const [title] = await db
    .select()
    .from(t)
    .where(and(eq(t.id, id), eq(t.shopId, shopId)))
    .limit(1);
  if (!title) throw new UserError("Titre inconnu.");
  return title;
}

async function refusingDuplicates<T>(write: () => Promise<T>) {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(DUPLICATE);
    throw error;
  }
}

/** Adds a title below the shop's others. */
export async function addTitle(shopId: number, name: string) {
  const t = schema.memberTitles;
  await refusingDuplicates(() =>
    getDb()
      .insert(t)
      .values({
        shopId,
        name,
        position: sql`(select coalesce(max(${t.position}), -1) + 1 from ${t} where ${t.shopId} = ${shopId})`,
      }),
  );
}

/** Puts the shop's titles in the given order, highest first: all of them, each once. */
export async function setTitleOrder(shopId: number, ids: number[]) {
  const t = schema.memberTitles;
  await getDb().transaction(async (tx) => {
    const rows = await tx.select({ id: t.id }).from(t).where(eq(t.shopId, shopId)).for("update");
    const all = new Set(rows.map((r) => r.id));
    if (ids.length !== all.size || new Set(ids).size !== ids.length || !ids.every((id) => all.has(id))) {
      throw new UserError("La liste des titres a changé : recharge la page.");
    }
    for (const [position, id] of ids.entries()) {
      await tx.update(t).set({ position }).where(eq(t.id, id));
    }
  });
}

/** Renames a title of the shop; its members keep it. */
export async function renameTitle(shopId: number, id: number, name: string) {
  const t = schema.memberTitles;
  const renamed = await refusingDuplicates(() =>
    getDb()
      .update(t)
      .set({ name })
      .where(and(eq(t.id, id), eq(t.shopId, shopId)))
      .returning({ id: t.id }),
  );
  if (renamed.length === 0) throw new UserError("Titre inconnu.");
}

/** Deletes a title of the shop; its members are left without one. */
export async function deleteTitle(shopId: number, id: number) {
  const t = schema.memberTitles;
  const deleted = await getDb()
    .delete(t)
    .where(and(eq(t.id, id), eq(t.shopId, shopId)))
    .returning({ id: t.id });
  if (deleted.length === 0) throw new UserError("Titre inconnu.");
}

/** Gives a title of the shop its badge's colour, or none. */
export async function setTitleColor(shopId: number, id: number, color: TitleColor | null) {
  const t = schema.memberTitles;
  const changed = await getDb()
    .update(t)
    .set({ color })
    .where(and(eq(t.id, id), eq(t.shopId, shopId)))
    .returning({ id: t.id });
  if (changed.length === 0) throw new UserError("Titre inconnu.");
}
