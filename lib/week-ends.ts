import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import type { ShopMember } from "@/lib/auth/session";
import { formatParisMinute } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { isGerant } from "@/lib/policies";

export type WeekEnd = { declaredAt: Date; by: string };

/** The shop's latest declared end of the week, with who declared it; null before the first. */
export async function lastWeekEnd(shopId: number): Promise<WeekEnd | null> {
  const w = schema.weekEnds;
  const [row] = await getDb()
    .select({ declaredAt: w.declaredAt, by: schema.members.name })
    .from(w)
    .innerJoin(schema.members, eq(schema.members.id, w.memberId))
    .where(eq(w.shopId, shopId))
    .orderBy(desc(w.declaredAt), desc(w.id))
    .limit(1);
  return row ?? null;
}

/** The shop's declared ends of the week, with who declared each, oldest first. */
export async function weekEndList(shopId: number): Promise<WeekEnd[]> {
  const w = schema.weekEnds;
  return getDb()
    .select({ declaredAt: w.declaredAt, by: schema.members.name })
    .from(w)
    .innerJoin(schema.members, eq(schema.members.id, w.memberId))
    .where(eq(w.shopId, shopId))
    .orderBy(asc(w.declaredAt), asc(w.id));
}

/** When the shop's weeks were declared ended, oldest first. */
export async function weekEndDates(shopId: number): Promise<Date[]> {
  const w = schema.weekEnds;
  const rows = await getDb()
    .select({ declaredAt: w.declaredAt })
    .from(w)
    .where(eq(w.shopId, shopId))
    .orderBy(asc(w.declaredAt), asc(w.id));
  return rows.map((r) => r.declaredAt);
}

/**
 * Ends the shop's week `at` a past instant, now when none: the Grand livre's
 * tiles count again from zero from then. An instant of the last minute (the
 * window's default, to the minute) is now, to the second. A gérant only; it
 * must follow the previous end of the week.
 */
export async function declareWeekEnd(member: Pick<ShopMember, "id" | "role" | "shopId">, asked?: Date) {
  if (!isGerant(member)) throw new UserError("Seul un gérant peut déclarer la fin de semaine.");
  if (asked && asked.getTime() > Date.now()) throw new UserError("La fin de semaine ne peut pas être dans le futur.");
  const at = asked && Date.now() - asked.getTime() >= 60_000 ? asked : undefined;
  if (at) {
    const previous = await lastWeekEnd(member.shopId);
    if (previous && at <= previous.declaredAt) {
      throw new UserError(
        `La fin de semaine doit suivre la précédente, du ${formatParisMinute(previous.declaredAt)}.`,
      );
    }
  }
  await getDb()
    .insert(schema.weekEnds)
    .values({ shopId: member.shopId, memberId: member.id, ...(at && { declaredAt: at }) });
}
