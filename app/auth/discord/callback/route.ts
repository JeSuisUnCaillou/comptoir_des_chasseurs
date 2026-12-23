import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { discordUser, finishDiscordFlow, readsBardRole, rememberPendingDiscord } from "@/lib/auth/discord";
import { loginUrl } from "@/lib/auth/return-path";
import { startBardSession } from "@/lib/auth/bard-session";
import { currentAccount, startSession } from "@/lib/auth/session";
import { signInBard } from "@/lib/bards";
import { attempt } from "@/lib/errors";
import { takeInvitationWithDiscord } from "@/lib/invitations";
import { accountAwaitingDiscord, accountByDiscordId, canSignIn, linkDiscord, refreshDiscordNames } from "@/lib/members";
import { BARDES_PATH, invitationPath, shopPath } from "@/lib/paths";

/** Where Discord sends the visitor back, with a code that says who they are. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const flow = await finishDiscordFlow(params.get("state"));
  if (!flow) redirect("/connexion?discord=erreur");
  const code = params.get("code");
  const user = code ? await discordUser(request.nextUrl.origin, code, { bardRole: readsBardRole(flow) }) : null;

  if (flow.mode === "bard") {
    if (!user) redirect(`${BARDES_PATH}?discord=erreur`);
    // Only a bard who holds the bards' role on Discord, or kept the right.
    const bard = await signInBard(user);
    if (!bard) redirect(`${BARDES_PATH}?discord=role`);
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
  let member = await accountByDiscordId(user.id);
  if (member) await refreshDiscordNames(member, user);
  else {
    // The super admin may have given this Discord username to an account.
    const awaiting = await accountAwaitingDiscord(user.username);
    if (awaiting) {
      const linked = await attempt(() => linkDiscord(awaiting.id, user));
      if (linked.ok) member = linked.value;
    }
  }
  if (!member) {
    // Nobody linked it yet: signing in once with a password will.
    await rememberPendingDiscord(user);
    redirect(back("discord=inconnu"));
  }
  if (!(await canSignIn(member))) redirect(back("discord=refuse"));
  await startSession(member);
  redirect(flow.returnPath);
}
