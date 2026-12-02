import "server-only";
import { importSPKI, jwtVerify } from "jose";
import type { Member } from "@/lib/db/schema";
import { accountByUsername, canSignIn, superAdminAccount } from "@/lib/members";
import { PREVIEW_LOGIN_AUDIENCE, previewLoginKey } from "@/lib/auth/preview-login-token";

/**
 * The account a preview sign-in link opens, or null when the link is not
 * valid here: wrong signature, expired, outside a preview, or an account that
 * can't sign in. A link names its account, or else opens the super admin's.
 */
export async function accountFromPreviewLink(token: string): Promise<Member | null> {
  const pem = previewLoginKey();
  if (!pem || !token) return null;
  try {
    const key = await importSPKI(pem, "EdDSA");
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["EdDSA"],
      audience: PREVIEW_LOGIN_AUDIENCE,
      requiredClaims: ["exp"],
    });
    const account = payload.sub ? await accountByUsername(payload.sub) : await superAdminAccount();
    if (!account || !(await canSignIn(account))) return null;
    return account;
  } catch {
    return null;
  }
}
