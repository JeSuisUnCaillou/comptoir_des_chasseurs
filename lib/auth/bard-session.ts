import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { authKey } from "@/lib/auth/key";
import { bardById } from "@/lib/bards";
import type { Bard } from "@/lib/db/schema";

/**
 * The session of a bard on the bards' page: a cookie of its own, apart from
 * the shops' (comptoir_session), so a bard signed in there enters no shop.
 */

const COOKIE = "bardes_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

export async function startBardSession(bard: Pick<Bard, "id">) {
  const token = await new SignJWT({ kind: "bard" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(bard.id))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(authKey());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endBardSession() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in bard, or null. */
export const currentBard = cache(async function currentBard(): Promise<Bard | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authKey(), { algorithms: ["HS256"] });
    const id = Number(payload.sub);
    if (payload.kind !== "bard" || !Number.isInteger(id)) return null;
    return await bardById(id);
  } catch {
    return null;
  }
});
