import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { discordConfigured, startDiscordFlow } from "@/lib/auth/discord";
import { BARDES_PATH } from "@/lib/paths";

/**
 * Sends the visitor to Discord to sign in as a bard, back on the bards' page
 * afterwards; with `?invitation=<token>`, to take that link.
 */
export async function GET(request: NextRequest) {
  if (!discordConfigured()) redirect(BARDES_PATH);
  const token = request.nextUrl.searchParams.get("invitation")?.slice(0, 100);
  redirect(await startDiscordFlow(request.nextUrl.origin, token ? { mode: "bard", token } : { mode: "bard" }));
}
