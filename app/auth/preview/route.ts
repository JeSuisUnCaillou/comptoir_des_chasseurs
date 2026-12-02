import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { accountFromPreviewLink } from "@/lib/auth/preview-login";
import { PREVIEW_LOGIN_PARAM } from "@/lib/auth/preview-login-token";
import { RETURN_PARAM, loginUrl, safeReturnPath } from "@/lib/auth/return-path";
import { startSession } from "@/lib/auth/session";

/**
 * A sign-in link of the previews (scripts/preview/lien-connexion.mjs): opens
 * the page `?suite=` already signed in. A link that isn't valid here, and any
 * link in production, leads to the login page, which comes back to that page.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const returnPath = safeReturnPath(params.get(RETURN_PARAM));
  const account = await accountFromPreviewLink((params.get(PREVIEW_LOGIN_PARAM) ?? "").slice(0, 2000));
  if (!account) redirect(loginUrl(returnPath));
  await startSession(account);
  redirect(returnPath);
}
