import { randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import postgres from "postgres";
import { uniqueName } from "./helpers";

// Discord is played by e2e/fake-discord.mjs, started by playwright.config.ts.

export const BARDES = "/les-bardes-de-libreciel";

/** A Discord account unique to this test. */
export function discordAccount(prefix: string) {
  return { id: String(Math.floor(Math.random() * 1e15)), name: uniqueName(prefix) };
}

/** A link of the super admin's that lets someone send songs, straight in the database: its address. */
export async function bardInvitationLink(name: string | null = null) {
  const token = randomBytes(24).toString("base64url");
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into bard_invitations (token, name, created_by)
      select ${token}, ${name}, id from members where super_admin order by id limit 1`;
  } finally {
    await sql.end();
  }
  return `${BARDES}/invitation/${token}`;
}

/** The bards' role « Barde de libreciel » on their Discord server. */
export const BARD_ROLE_ID = "1570363900137046096";

/** Answers the fake Discord as `account`, holding these roles on the bards' server. */
export async function approveOnDiscord(page: Page, account: { id: string; name: string }, roles: string[] = []) {
  await expect(page.getByRole("heading", { name: "Faux Discord" })).toBeVisible();
  await page.getByLabel("Identifiant Discord").fill(account.id);
  await page.getByLabel("Nom Discord").fill(account.name);
  await page.getByLabel("Rôles sur le serveur des bardes").fill(roles.join(","));
  await page.getByRole("button", { name: "Autoriser" }).click();
}

/** Signs in again from the bards' page, on the fake Discord, as a bard already invited. */
export async function signInAsBard(page: Page, account: { id: string; name: string }) {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, account);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
}

/** Takes the invitation `link` with Discord as `account` (a new invitation if none): a bard who sends songs. */
export async function joinAsBard(page: Page, account: { id: string; name: string }, link?: string) {
  await page.goto(link ?? (await bardInvitationLink()));
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, account);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByTestId("bard-name")).toHaveText(account.name);
}
