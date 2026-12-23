import "server-only";
import { and, asc, count, eq, exists, like, ne, or, sql } from "drizzle-orm";
import { NO_PASSWORD } from "@/lib/auth/password";
import type { ShopMember } from "@/lib/auth/session";
import { byName, getDb, isUniqueViolation, schema, type Tx } from "@/lib/db";
import type { Member, MemberRole } from "@/lib/db/schema";
import { UserError, attempt } from "@/lib/errors";
import { titleOf } from "@/lib/member-titles";
import { canChangeRole, canSetDiscord, effectiveRole } from "@/lib/policies";
import { PAGE_SIZE, offsetOf } from "@/lib/pagination";
import type { DiscordInput } from "@/lib/forms";

/** Accounts and their role in each shop. Passwords arrive here already hashed. */

/** Number of accounts, all shops together: none before the first gérant is created. */
export async function accountCount() {
  const [{ total }] = await getDb().select({ total: count() }).from(schema.members);
  return total;
}

export async function accountByUsername(username: string): Promise<Member | undefined> {
  const [member] = await getDb()
    .select()
    .from(schema.members)
    .where(eq(schema.members.username, username))
    .limit(1);
  return member;
}

/** The super admin's account (the oldest, should there be several). */
export async function superAdminAccount(): Promise<Member | undefined> {
  const [member] = await getDb()
    .select()
    .from(schema.members)
    .where(eq(schema.members.superAdmin, true))
    .orderBy(asc(schema.members.id))
    .limit(1);
  return member;
}

async function accountByDiscordId(discordId: string): Promise<Member | undefined> {
  const [member] = await getDb()
    .select()
    .from(schema.members)
    .where(eq(schema.members.discordId, discordId))
    .limit(1);
  return member;
}

type DiscordAccount = { id: string; name: string; username: string };

/** The columns of an account linked to this Discord account. */
export function discordColumns(discord: DiscordAccount) {
  return { discordId: discord.id, discordName: discord.name, discordUsername: discord.username.toLowerCase() };
}

const DISCORD_TAKEN = "Ce compte Discord est déjà lié à un autre membre.";

/**
 * Links an account to a Discord account, replacing the one linked before:
 * the member themself, or the first Discord sign-in the super admin awaited.
 * Returns the account as it now is, to restart its session.
 */
export async function linkDiscord(memberId: number, discord: DiscordAccount): Promise<Member> {
  try {
    const [member] = await getDb()
      .update(schema.members)
      .set({ ...discordColumns(discord), sessionEpoch: sql`${schema.members.sessionEpoch} + 1` })
      .where(eq(schema.members.id, memberId))
      .returning();
    return member;
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(DISCORD_TAKEN);
    throw error;
  }
}

/**
 * The account a Discord sign-in opens: the one linked to it, its Discord
 * name and username kept as Discord now gives them, or else the one the
 * super admin made await its username (setAccountDiscord), linked now.
 */
export async function accountForDiscordSignIn(discord: DiscordAccount): Promise<Member | undefined> {
  const m = schema.members;
  const linked = await accountByDiscordId(discord.id);
  if (linked) {
    const { discordName, discordUsername } = discordColumns(discord);
    if (linked.discordName === discordName && linked.discordUsername === discordUsername) return linked;
    const [member] = await getDb()
      .update(m)
      .set({ discordName, discordUsername })
      .where(eq(m.id, linked.id))
      .returning();
    return member;
  }
  const [awaiting] = await getDb()
    .select({ id: m.id })
    .from(m)
    .where(and(eq(m.discordUsername, discordColumns(discord).discordUsername), sql`${m.discordId} is null`))
    .limit(1);
  if (!awaiting) return undefined;
  const result = await attempt(() => linkDiscord(awaiting.id, discord));
  return result.ok ? result.value : undefined;
}

/**
 * A member unlinks Discord from their own account. Returns the account as it
 * now is. Refused without a password: nothing would open the account any more.
 */
export async function unlinkDiscord(memberId: number): Promise<Member> {
  const [member] = await getDb()
    .update(schema.members)
    .set({ discordId: null, discordName: null, discordUsername: null, sessionEpoch: sql`${schema.members.sessionEpoch} + 1` })
    .where(and(eq(schema.members.id, memberId), ne(schema.members.passwordHash, NO_PASSWORD)))
    .returning();
  if (!member) throw new UserError("Choisis d'abord un mot de passe : sans lui, plus rien n'ouvrirait ton compte.");
  return member;
}

/**
 * The super admin sets the Discord of an account of the shop: an id links it
 * at once, a username links the first Discord sign-in with that username,
 * null unlinks it (refused for an account with no password). A change closes
 * the account's sessions, as linking from Mon compte does. Returns the
 * account as it now is, or undefined when nothing changed.
 */
export async function setAccountDiscord(
  me: Pick<ShopMember, "id" | "shopId" | "superAdmin">,
  id: number,
  discord: DiscordInput,
): Promise<Member | undefined> {
  if (!canSetDiscord(me)) throw new UserError("Seul le super admin renseigne le Discord d'un compte.");
  const m = schema.members;
  const [member] = await getDb().select().from(m).where(editableBy(me, id)).limit(1);
  if (!member) throw new UserError("Membre inconnu.");
  let next: Pick<Member, "discordId" | "discordName" | "discordUsername">;
  if (discord === null) {
    if (!member.discordId && !member.discordUsername) return undefined;
    if (member.passwordHash === NO_PASSWORD) {
      throw new UserError("Ce compte n'a pas de mot de passe : sans Discord, plus rien ne l'ouvrirait.");
    }
    next = { discordId: null, discordName: null, discordUsername: null };
  } else if ("id" in discord) {
    if (discord.id === member.discordId) return undefined;
    next = { discordId: discord.id, discordName: null, discordUsername: null };
  } else {
    if (discord.username === member.discordUsername) return undefined;
    const [taken] = await getDb()
      .select({ id: m.id })
      .from(m)
      .where(and(eq(m.discordUsername, discord.username), ne(m.id, member.id)))
      .limit(1);
    if (taken) throw new UserError(DISCORD_TAKEN);
    next = { discordId: null, discordName: null, discordUsername: discord.username };
  }
  try {
    const [updated] = await getDb()
      .update(m)
      .set({ ...next, sessionEpoch: sql`${m.sessionEpoch} + 1` })
      .where(eq(m.id, member.id))
      .returning();
    return updated;
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(DISCORD_TAKEN);
    throw error;
  }
}

/**
 * True when the account may sign in: the super admin always, anyone else
 * while they have a role other than deactivated in at least one shop.
 */
export async function canSignIn(account: Pick<Member, "id" | "superAdmin">) {
  if (account.superAdmin) return true;
  const m = schema.shopMembers;
  const [row] = await getDb()
    .select({ shopId: m.shopId })
    .from(m)
    .where(and(eq(m.memberId, account.id), ne(m.role, "desactive")))
    .limit(1);
  return row !== undefined;
}

/**
 * Creates the first gérant, super admin, in the given shop. Only works while
 * there is no account at all: returns null otherwise.
 */
export async function createFirstGerant(
  shopId: number,
  { username, name, passwordHash }: { username: string; name: string; passwordHash: string },
) {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`lock table members in share row exclusive mode`);
    const [{ total }] = await tx.select({ total: count() }).from(schema.members);
    if (total > 0) return null;
    const [member] = await tx
      .insert(schema.members)
      .values({ username, name, passwordHash, superAdmin: true })
      .returning();
    await tx.insert(schema.shopMembers).values({ shopId, memberId: member.id, role: "gerant" });
    return member;
  });
}

type NewAccount = {
  username: string;
  name: string;
  // NO_PASSWORD for an account opened with Discord alone, which has no password yet.
  passwordHash: string;
  discordId?: string;
  discordName?: string;
  discordUsername?: string;
};

/**
 * A username nobody has, made from `wanted` (a Discord username): only the
 * characters usernames allow, then -2, -3… if it is taken.
 */
export async function freeUsername(tx: Tx, wanted: string) {
  const base = wanted.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "membre";
  const taken = new Set(
    (
      await tx
        .select({ username: schema.members.username })
        .from(schema.members)
        .where(like(schema.members.username, `${base}%`))
    ).map((row) => row.username),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Creates an account, with no shop yet, inside `tx`. Refuses a username already taken. */
export async function insertAccount(tx: Tx, account: NewAccount) {
  try {
    const [member] = await tx.insert(schema.members).values(account).returning();
    return member;
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Cet identifiant est déjà pris.");
    throw error;
  }
}

/** Creates an account with its role in the gérant's shop. */
export async function createAccount(shopId: number, { role, ...account }: NewAccount & { role: MemberRole }) {
  await getDb().transaction(async (tx) => {
    const member = await insertAccount(tx, account);
    await tx.insert(schema.shopMembers).values({ shopId, memberId: member.id, role });
  });
}

/**
 * The accounts a gérant may change: those of their shop. Only the super admin
 * themself may change their account (`canEditAccount`, `lib/policies.ts`); to
 * anyone else the update matches no row.
 */
function editableBy(me: Pick<ShopMember, "id" | "shopId">, id: number) {
  return and(
    eq(schema.members.id, id),
    or(eq(schema.members.superAdmin, false), eq(schema.members.id, me.id)),
    exists(
      getDb()
        .select({ one: sql`1` })
        .from(schema.shopMembers)
        .where(and(eq(schema.shopMembers.shopId, me.shopId), eq(schema.shopMembers.memberId, schema.members.id))),
    ),
  );
}

/**
 * Renames an account of the gérant's shop, gives it the shop's title
 * `titleId` (null: none; undefined: unchanged), and sets its role there, unless it
 * is deactivated there or the role is (or null): deactivating and
 * reactivating have their own button (setAccountActive). A gérant cannot
 * demote themself, so the shop always keeps a gérant, and the super admin
 * stays a gérant.
 */
export async function updateAccount(
  me: Pick<ShopMember, "id" | "shopId">,
  id: number,
  name: string,
  role: MemberRole | null,
  titleId?: number | null,
) {
  await getDb().transaction(async (tx) => {
    const [member] = await tx
      .update(schema.members)
      .set({ name })
      .where(editableBy(me, id))
      .returning({ id: schema.members.id, superAdmin: schema.members.superAdmin });
    if (!member) throw new UserError("Tu ne peux pas modifier ce compte.");
    if (titleId !== undefined) {
      if (titleId !== null) await titleOf(tx, me.shopId, titleId);
      await tx
        .update(schema.shopMembers)
        .set({ titleId })
        .where(and(eq(schema.shopMembers.shopId, me.shopId), eq(schema.shopMembers.memberId, id)));
    }
    if (!role || role === "desactive") return;
    await tx
      .update(schema.shopMembers)
      .set({ role: canChangeRole(me, { id, superAdmin: member.superAdmin }) ? role : "gerant" })
      .where(
        and(
          eq(schema.shopMembers.shopId, me.shopId),
          eq(schema.shopMembers.memberId, id),
          ne(schema.shopMembers.role, "desactive"),
        ),
      );
  });
}

/**
 * A gérant deactivates an account of their shop, or reactivates it as an
 * employé. Neither their own account nor the super admin's
 * (`canResetOrDeactivate`, `lib/policies.ts`).
 */
export async function setAccountActive(me: Pick<ShopMember, "id" | "shopId">, id: number, active: boolean) {
  const sm = schema.shopMembers;
  if (id === me.id) throw new UserError("Tu ne peux pas désactiver ton propre compte.");
  const changed = await getDb()
    .update(sm)
    .set({ role: active ? "employe" : "desactive" })
    .where(
      and(
        eq(sm.shopId, me.shopId),
        eq(sm.memberId, id),
        active ? eq(sm.role, "desactive") : ne(sm.role, "desactive"),
        exists(
          getDb()
            .select({ one: sql`1` })
            .from(schema.members)
            .where(and(eq(schema.members.id, id), eq(schema.members.superAdmin, false))),
        ),
      ),
    )
    .returning({ id: sm.memberId });
  if (changed.length === 0) throw new UserError("Tu ne peux pas modifier ce compte.");
}

/** A gérant gives an account of their shop a new password. */
export async function resetAccountPassword(me: Pick<ShopMember, "id" | "shopId">, id: number, passwordHash: string) {
  const changed = await getDb()
    .update(schema.members)
    .set({ passwordHash })
    .where(editableBy(me, id))
    .returning({ id: schema.members.id });
  if (changed.length === 0) throw new UserError("Tu ne peux pas modifier ce compte.");
}

/** A member changes their own password. */
export async function setOwnPassword(memberId: number, passwordHash: string) {
  await getDb().update(schema.members).set({ passwordHash }).where(eq(schema.members.id, memberId));
}

/**
 * One page of the shop's active accounts, with their role and title there:
 * gérants, then employés, each by title (highest first, those without one
 * last), then by name. `deactivated` holds every deactivated account, in the
 * same order, for their own table. `counts` numbers each group, the super
 * admin among the gérants.
 */
export async function shopMemberPage(shopId: number, page: number) {
  const m = schema.members;
  const sm = schema.shopMembers;
  const t = schema.memberTitles;
  const inShop = eq(sm.shopId, shopId);
  const list = (deactivated: boolean) =>
    getDb()
      .select({ id: m.id, username: m.username, name: m.name, superAdmin: m.superAdmin, role: sm.role, title: t.name, titleColor: t.color })
      .from(m)
      .innerJoin(sm, eq(sm.memberId, m.id))
      .leftJoin(t, eq(t.id, sm.titleId))
      .where(and(inShop, deactivated ? eq(sm.role, "desactive") : ne(sm.role, "desactive")))
      .orderBy(
        sql`${sm.role} <> 'gerant'`,
        sql`${t.position} is null`,
        asc(t.position),
        asc(t.id),
        byName(m.name),
        asc(m.id),
      )
      .$dynamic();
  const [members, deactivated, groups] = await Promise.all([
    list(false).limit(PAGE_SIZE).offset(offsetOf(page)),
    list(true),
    getDb()
      .select({ role: sm.role, superAdmin: m.superAdmin, n: count() })
      .from(sm)
      .innerJoin(m, eq(sm.memberId, m.id))
      .where(inShop)
      .groupBy(sm.role, m.superAdmin),
  ]);
  const counts: Record<MemberRole, number> = { gerant: 0, employe: 0, desactive: 0 };
  for (const g of groups) counts[effectiveRole(g)] += g.n;
  // The pages hold the active accounts only.
  const total = counts.gerant + counts.employe;
  return { members, deactivated, total, counts };
}

/** A member of the shop, or undefined. */
export async function shopMemberOf(shopId: number, id: number) {
  const [member] = await getDb()
    .select({
      id: schema.members.id,
      name: schema.members.name,
      username: schema.members.username,
      superAdmin: schema.members.superAdmin,
      discordId: schema.members.discordId,
      discordName: schema.members.discordName,
      discordUsername: schema.members.discordUsername,
      role: schema.shopMembers.role,
      titleId: schema.shopMembers.titleId,
    })
    .from(schema.members)
    .innerJoin(schema.shopMembers, eq(schema.shopMembers.memberId, schema.members.id))
    .where(and(eq(schema.members.id, id), eq(schema.shopMembers.shopId, shopId)))
    .limit(1);
  return member;
}

/** Every member of the shop, deactivated ones included, for the "Employé" filters. */
export async function memberNames(shopId: number) {
  const m = schema.members;
  return getDb()
    .select({ id: m.id, name: m.name })
    .from(m)
    .innerJoin(schema.shopMembers, eq(schema.shopMembers.memberId, m.id))
    .where(eq(schema.shopMembers.shopId, shopId))
    .orderBy(byName(m.name), asc(m.id));
}
