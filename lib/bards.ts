import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { DiscordUser } from "@/lib/auth/discord";
import { getDb, schema } from "@/lib/db";
import type { Bard } from "@/lib/db/schema";

/**
 * The bards of Libreciel: their accounts, apart from the shops' members.
 * Sending songs takes the bards' role on their Discord server, or the right
 * kept from before (an invitation link, or songs sent before any was needed);
 * Discord then signs the bard back in.
 */

/** The bard of this Discord account, made if need be, who may send songs from now on. */
async function letSend(user: DiscordUser): Promise<Bard> {
  const [bard] = await getDb()
    .insert(schema.bards)
    .values({ discordId: user.id, name: user.name, canSend: true })
    .onConflictDoUpdate({ target: schema.bards.discordId, set: { name: sql`excluded.name`, canSend: true } })
    .returning();
  return bard;
}

/**
 * The bard of this Discord account if they may send songs, their name
 * following Discord's; null otherwise. Holding the bards' role on Discord
 * gives the right (made now if need be), kept from then on.
 */
export async function signInBard(user: DiscordUser): Promise<Bard | null> {
  if (user.bardRole) return letSend(user);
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
