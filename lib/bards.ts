import "server-only";
import { eq, sql } from "drizzle-orm";
import type { DiscordUser } from "@/lib/auth/discord";
import { getDb, schema } from "@/lib/db";
import type { Bard } from "@/lib/db/schema";

/**
 * The bards of Libre-Ciel: their accounts, apart from the shops' members.
 */

/** The bard of this Discord account, made at their first sign-in; their name follows Discord's. */
export async function bardFromDiscord(user: DiscordUser): Promise<Bard> {
  const [bard] = await getDb()
    .insert(schema.bards)
    .values({ discordId: user.id, name: user.name })
    .onConflictDoUpdate({ target: schema.bards.discordId, set: { name: sql`excluded.name` } })
    .returning();
  return bard;
}

export async function bardById(id: number): Promise<Bard | null> {
  const [bard] = await getDb().select().from(schema.bards).where(eq(schema.bards.id, id)).limit(1);
  return bard ?? null;
}
