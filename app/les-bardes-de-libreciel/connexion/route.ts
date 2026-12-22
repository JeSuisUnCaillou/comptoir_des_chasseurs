import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { discordConfigured, startDiscordFlow } from "@/lib/auth/discord";
import { BARDES_PATH } from "@/lib/paths";

/**
 * Sends the visitor to Discord to sign in as a bard, back on the bards' page
 * afterwards.
 */
export async function GET(request: NextRequest) {
  if (!discordConfigured()) redirect(BARDES_PATH);
  redirect(await startDiscordFlow(request.nextUrl.origin, { mode: "bard" }));
}
