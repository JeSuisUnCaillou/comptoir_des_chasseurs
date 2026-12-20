import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { authKey } from "@/lib/auth/key";
import { safeReturnPath } from "@/lib/auth/return-path";
import type { Member } from "@/lib/db/schema";
import { attempt } from "@/lib/errors";
import { linkDiscord } from "@/lib/members";

/**
 * Signing in with Discord (OAuth2, scope "identify", and "guilds.members.read"
 * for a bard, to read their roles on the bards' server). Discord only tells who
 * the visitor is; a shop's account still comes from the comptoir, where a
 * member links their Discord account themself. A bard's account comes from
 * Discord alone (lib/bards.ts).
 */

/**
 * `name` is the name shown on Discord, `username` the unique one;
 * `bardRole`, asked for on the bards' sign-in only, whether they hold the
 * bards' role on the bards' Discord server.
 */
export type DiscordUser = { id: string; name: string; username: string; bardRole?: boolean };

/** The Discord server of the bards of Libreciel, and its role « Barde de libreciel ». */
export const BARDS_GUILD_ID = "1570363137377435669";
export const BARD_ROLE_ID = "1570363900137046096";

/**
 * Where the flow goes back to: sign in, link Discord to the signed-in member,
 * take an invitation link with Discord (creating the account if need be), or
 * sign in as a bard of Libreciel, apart from the shops (taking their
 * invitation link, `token`, the first time).
 */
export type DiscordFlow =
  | { mode: "login"; returnPath: string }
  | { mode: "link"; memberId: number; returnPath: string }
  | { mode: "invite"; token: string }
  | { mode: "bard"; token?: string };

export const CALLBACK_PATH = "/auth/discord/callback";

const FLOW_COOKIE = "comptoir_discord";
const PENDING_COOKIE = "comptoir_discord_lien";
const COOKIE_AGE = 10 * 60;

// The e2e tests point these at a fake Discord.
const AUTHORIZE_URL = process.env.DISCORD_AUTHORIZE_URL ?? "https://discord.com/oauth2/authorize";
const API_URL = process.env.DISCORD_API_URL ?? "https://discord.com/api";

export function discordConfigured() {
  return Boolean(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET);
}

async function sign(payload: Record<string, unknown>) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${COOKIE_AGE}s`)
    .sign(authKey());
}

async function verify(token: string | undefined) {
  if (!token) return null;
  try {
    return (await jwtVerify(token, authKey(), { algorithms: ["HS256"] })).payload;
  } catch {
    return null;
  }
}

async function setCookie(name: string, value: string) {
  (await cookies()).set(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // Lax: the cookie comes back with Discord's redirect to the callback.
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_AGE,
  });
}

/** A bard signing in without an invitation link: the bards' role may let them in, so it is read. */
export function readsBardRole(flow: DiscordFlow) {
  return flow.mode === "bard" && !flow.token;
}

/**
 * Starts the flow: remembers where it goes back to, tied to a random state
 * Discord sends back, and gives the Discord page to send the visitor to.
 */
export async function startDiscordFlow(origin: string, flow: DiscordFlow) {
  const state = randomBytes(16).toString("base64url");
  await setCookie(FLOW_COOKIE, await sign({ state, ...flow }));
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: process.env.DISCORD_CLIENT_ID!,
    // A bard's sign-in also reads their roles on the bards' server: no bot needed.
    scope: readsBardRole(flow) ? "identify guilds.members.read" : "identify",
    state,
    redirect_uri: origin + CALLBACK_PATH,
  }).toString();
  return url.toString();
}

/** The flow this callback belongs to, once: null if the state doesn't match. */
export async function finishDiscordFlow(state: string | null): Promise<DiscordFlow | null> {
  const jar = await cookies();
  const payload = await verify(jar.get(FLOW_COOKIE)?.value);
  jar.delete(FLOW_COOKIE);
  if (!payload || !state || payload.state !== state) return null;
  if (payload.mode === "link" && typeof payload.memberId === "number") {
    return { mode: "link", memberId: payload.memberId, returnPath: safeReturnPath(payload.returnPath) };
  }
  if (payload.mode === "invite" && typeof payload.token === "string") return { mode: "invite", token: payload.token };
  if (payload.mode === "bard") {
    return typeof payload.token === "string" ? { mode: "bard", token: payload.token } : { mode: "bard" };
  }
  if (payload.mode === "login") return { mode: "login", returnPath: safeReturnPath(payload.returnPath) };
  return null;
}

/** Whether the Discord account of `accessToken` holds the bards' role on their server; false when not on it. */
async function holdsBardRole(accessToken: string): Promise<boolean> {
  try {
    const member = await fetch(`${API_URL}/users/@me/guilds/${BARDS_GUILD_ID}/member`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!member.ok) return false;
    const { roles } = (await member.json()) as { roles?: unknown };
    return Array.isArray(roles) && roles.includes(BARD_ROLE_ID);
  } catch {
    return false;
  }
}

/**
 * Trades the code Discord gave for who the visitor is on Discord, or null;
 * with `bardRole`, also whether they hold the bards' role.
 */
export async function discordUser(origin: string, code: string, { bardRole = false } = {}): Promise<DiscordUser | null> {
  try {
    const token = await fetch(`${API_URL}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: origin + CALLBACK_PATH,
        client_id: process.env.DISCORD_CLIENT_ID!,
        client_secret: process.env.DISCORD_CLIENT_SECRET!,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!token.ok) return null;
    const { access_token } = (await token.json()) as { access_token?: string };
    if (!access_token) return null;
    const me = await fetch(`${API_URL}/users/@me`, {
      headers: { Authorization: `Bearer ${access_token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!me.ok) return null;
    const user = (await me.json()) as { id?: string; username?: string; global_name?: string | null };
    if (!user.id || !user.username) return null;
    const found: DiscordUser = { id: user.id, name: user.global_name || user.username, username: user.username };
    if (bardRole) found.bardRole = await holdsBardRole(access_token);
    return found;
  } catch {
    return null;
  }
}

/**
 * A Discord account no member has linked yet: kept a few minutes, so the
 * visitor can sign in once with their username and password to link it.
 */
export async function rememberPendingDiscord(user: DiscordUser) {
  await setCookie(PENDING_COOKIE, await sign({ discordId: user.id, discordName: user.name, discordUsername: user.username }));
}

export async function pendingDiscord(): Promise<DiscordUser | null> {
  const payload = await verify((await cookies()).get(PENDING_COOKIE)?.value);
  const { discordId, discordName, discordUsername } = payload ?? {};
  if (typeof discordId !== "string" || typeof discordName !== "string" || typeof discordUsername !== "string") return null;
  return { id: discordId, name: discordName, username: discordUsername };
}

export async function forgetPendingDiscord() {
  (await cookies()).delete(PENDING_COOKIE);
}

/**
 * Once the member signed in with their password, links the Discord account
 * they just tried, if any: the next time, Discord is enough. Taken meanwhile
 * by another member, it is left aside and the sign-in goes on.
 */
export async function linkPendingDiscord(member: Member): Promise<Member> {
  const discord = await pendingDiscord();
  if (!discord) return member;
  await forgetPendingDiscord();
  const linked = await attempt(() => linkDiscord(member.id, discord));
  return linked.ok ? linked.value : member;
}
