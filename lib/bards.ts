import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { DiscordUser } from "@/lib/auth/discord";
import { getDb, schema } from "@/lib/db";
import type { Bard, Member } from "@/lib/db/schema";
import { UserError } from "@/lib/errors";
import { canInviteBards } from "@/lib/policies";

/**
 * The bards of Libreciel: their accounts, apart from the shops' members.
 * Sending songs takes an invitation link from the super admin; Discord then
 * signs the bard back in.
 */

export const BARD_INVITATION_SPENT = "Cette invitation n'est plus valable : elle a déjà servi, ou le lien est incomplet.";

/** The bard of this Discord account if they may send songs, their name following Discord's; null otherwise. */
export async function signInBard(user: DiscordUser): Promise<Bard | null> {
  const [bard] = await getDb()
    .update(schema.bards)
    .set({ name: user.name })
    .where(and(eq(schema.bards.discordId, user.id), eq(schema.bards.canSend, true)))
    .returning();
  return bard ?? null;
}

export async function bardById(id: number): Promise<Bard | null> {
  const [bard] = await getDb().select().from(schema.bards).where(eq(schema.bards.id, id)).limit(1);
  return bard ?? null;
}

/** The super admin makes a link for someone to send songs, named beforehand or not: its token. */
export async function createBardInvitation(superAdmin: Pick<Member, "id" | "superAdmin">, name: string | null) {
  if (!canInviteBards(superAdmin)) throw new UserError("Seul le super admin peut inviter un barde.");
  const token = randomBytes(24).toString("base64url");
  await getDb().insert(schema.bardInvitations).values({ token, name, createdBy: superAdmin.id });
  return token;
}

/** The bards' links not used yet, newest first. */
export async function pendingBardInvitations() {
  const i = schema.bardInvitations;
  return getDb()
    .select({ id: i.id, token: i.token, name: i.name, createdAt: i.createdAt })
    .from(i)
    .where(isNull(i.usedAt))
    .orderBy(desc(i.createdAt), desc(i.id));
}

/** Whether `token` is a link not used yet. */
export async function isBardInvitationOpen(token: string): Promise<boolean> {
  const i = schema.bardInvitations;
  const [row] = await getDb()
    .select({ id: i.id })
    .from(i)
    .where(and(eq(i.token, token), isNull(i.usedAt)))
    .limit(1);
  return Boolean(row);
}

/**
 * Someone takes the link with Discord: their bard (made now, or already
 * there) may send songs from then on. Refused once the link is spent.
 */
export async function takeBardInvitation(token: string, user: DiscordUser): Promise<Bard> {
  return getDb().transaction(async (tx) => {
    const i = schema.bardInvitations;
    const [claimed] = await tx
      .update(i)
      .set({ usedAt: new Date() })
      .where(and(eq(i.token, token), isNull(i.usedAt)))
      .returning({ id: i.id });
    if (!claimed) throw new UserError(BARD_INVITATION_SPENT);
    const [bard] = await tx
      .insert(schema.bards)
      .values({ discordId: user.id, name: user.name, canSend: true })
      .onConflictDoUpdate({ target: schema.bards.discordId, set: { name: sql`excluded.name`, canSend: true } })
      .returning();
    await tx.update(i).set({ usedBy: bard.id }).where(eq(i.id, claimed.id));
    return bard;
  });
}
