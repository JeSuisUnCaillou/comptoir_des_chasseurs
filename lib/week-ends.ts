import "server-only";
import { asc, eq } from "drizzle-orm";
import type { ShopMember } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { isGerant } from "@/lib/policies";
import { cutMonday, type DeclaredEnd } from "@/lib/weeks";

/** The shop's declared ends of the week, with who declared each, in the order they were declared. */
export async function weekEndList(shopId: number): Promise<DeclaredEnd[]> {
  const w = schema.weekEnds;
  return getDb()
    .select({ declaredAt: w.declaredAt, by: schema.members.name })
    .from(w)
    .innerJoin(schema.members, eq(schema.members.id, w.memberId))
    .where(eq(w.shopId, shopId))
    .orderBy(asc(w.id));
}

/**
 * Ends the shop's week `at` a past instant, now when none, on a Sunday or the
 * Monday after (Paris): that week stops there instead of at Monday midnight,
 * and the next starts there. Declared again, the latest wins. An instant of
 * the last minute (the window's default, to the minute) is now, to the
 * second. A gérant only.
 */
export async function declareWeekEnd(member: Pick<ShopMember, "id" | "role" | "shopId">, asked?: Date) {
  if (!isGerant(member)) throw new UserError("Seul un gérant peut déclarer la fin de semaine.");
  if (asked && asked.getTime() > Date.now()) throw new UserError("La fin de semaine ne peut pas être dans le futur.");
  const at = asked && Date.now() - asked.getTime() >= 60_000 ? asked : undefined;
  if (!cutMonday(at ?? new Date())) {
    throw new UserError("La fin de semaine se déclare un dimanche, ou le lundi qui suit.");
  }
  await getDb()
    .insert(schema.weekEnds)
    .values({ shopId: member.shopId, memberId: member.id, ...(at && { declaredAt: at }) });
}
