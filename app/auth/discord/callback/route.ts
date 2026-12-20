import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { discordUser, finishDiscordFlow, rememberPendingDiscord } from "@/lib/auth/discord";
import { loginUrl } from "@/lib/auth/return-path";
import { startBardSession } from "@/lib/auth/bard-session";
import { currentAccount, startSession } from "@/lib/auth/session";
import { signInBard, takeBardInvitation } from "@/lib/bards";
import { attempt } from "@/lib/errors";
import { takeInvitationWithDiscord } from "@/lib/invitations";
import { accountByDiscordId, canSignIn, linkDiscord } from "@/lib/members";
import { BARDES_PATH, bardInvitationPath, invitationPath, shopPath } from "@/lib/paths";

/** Where Discord sends the visitor back, with a code that says who they are. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const flow = await finishDiscordFlow(params.get("state"));
  if (!flow) redirect("/connexion?discord=erreur");
  const code = params.get("code");
  // A bard signing in without a link may hold the bards' role instead.
  const bardRole = flow.mode === "bard" && !flow.token;
  const user = code ? await discordUser(request.nextUrl.origin, code, { bardRole }) : null;

  if (flow.mode === "bard" && flow.token) {
    const here = bardInvitationPath(flow.token);
    if (!user) redirect(`${here}?discord=erreur`);
    const taken = await attempt(() => takeBardInvitation(flow.token!, user));
    if (!taken.ok) redirect(here);
    await startBardSession(taken.value);
    redirect(BARDES_PATH);
  }

  if (flow.mode === "bard") {
    if (!user) redirect(`${BARDES_PATH}?discord=erreur`);
    // Only a bard who took an invitation, or holds the bards' role on Discord.
    const bard = await signInBard(user);
    if (!bard) redirect(`${BARDES_PATH}?discord=invitation`);
    await startBardSession(bard);
    redirect(BARDES_PATH);
  }

  if (flow.mode === "invite") {
    const here = invitationPath(flow.token);
    if (!user) redirect(`${here}?discord=erreur`);
    const taken = await attempt(() => takeInvitationWithDiscord(flow.token, user));
    if (!taken.ok) redirect(here);
    await startSession(taken.value.member);
    redirect(shopPath(taken.value.shop.slug));
  }

  if (flow.mode === "link") {
    // Back on the page the link started from (Mon compte), saying how it went.
    const back = (outcome: string) =>
      `${flow.returnPath}${flow.returnPath.includes("?") ? "&" : "?"}discord=${outcome}`;
    const account = await currentAccount();
    if (!account || account.id !== flow.memberId) redirect(loginUrl(flow.returnPath));
    if (!user) redirect(back("erreur"));
    const linked = await attempt(() => linkDiscord(account.id, user));
    if (linked.ok) await startSession(linked.value);
    redirect(back(linked.ok ? "lie" : "pris"));
  }

  const login = loginUrl(flow.returnPath);
  const back = (query: string) => `${login}${login.includes("?") ? "&" : "?"}${query}`;
  if (!user) redirect(back("discord=erreur"));
  const member = await accountByDiscordId(user.id);
  if (!member) {
    // Nobody linked it yet: signing in once with a password will.
    await rememberPendingDiscord(user);
    redirect(back("discord=inconnu"));
  }
  if (!(await canSignIn(member))) redirect(back("discord=refuse"));
  await startSession(member);
  redirect(flow.returnPath);
}
