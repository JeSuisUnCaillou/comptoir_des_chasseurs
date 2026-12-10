"use server";

import { redirect } from "next/navigation";
import { endBardSession } from "@/lib/auth/bard-session";
import { BARDES_PATH } from "@/lib/paths";

export async function logoutBard() {
  await endBardSession();
  redirect(BARDES_PATH);
}
