/** Audience of a preview sign-in link, so no other token of the app passes for one. */
export const PREVIEW_LOGIN_AUDIENCE = "comptoir-preview-login";

/** Query parameter of /auth/preview that holds the signed link. */
export const PREVIEW_LOGIN_PARAM = "jeton";

// Public half of the key that signs preview sign-in links. The private half
// never enters the repository: Claude sessions sign links with it
// (scripts/preview/lien-connexion.mjs). Changing this key voids every link.
export const PREVIEW_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAvvI8v3BTsimBbE5PoSM+49thXOntbwW9qgrT9x3TZFc=
-----END PUBLIC KEY-----`;

type Env = Record<string, string | undefined>;

/**
 * The key that checks sign-in links, or null where they must not work. Never
 * in production. On Vercel, only on a preview and only with the key above;
 * outside Vercel (the e2e tests, local development), the one
 * PREVIEW_LOGIN_PUBLIC_KEY gives.
 */
export function previewLoginKey(env: Env = process.env): string | null {
  if (env.VERCEL_ENV === "production") return null;
  if (env.VERCEL) return env.VERCEL_ENV === "preview" ? PREVIEW_PUBLIC_KEY : null;
  return env.PREVIEW_LOGIN_PUBLIC_KEY || null;
}
