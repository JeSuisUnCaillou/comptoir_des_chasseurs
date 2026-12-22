import { expect, type Page } from "@playwright/test";
import { uniqueName } from "./helpers";

// Discord is played by e2e/fake-discord.mjs, started by playwright.config.ts.

export const BARDES = "/les-bardes-de-libreciel";

/** A Discord account unique to this test. */
export function discordAccount(prefix: string) {
  return { id: String(Math.floor(Math.random() * 1e15)), name: uniqueName(prefix) };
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

/** Signs in again from the bards' page, on the fake Discord, without the role: a bard who kept the right. */
export async function signInAsBard(page: Page, account: { id: string; name: string }) {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, account);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
}

/** Signs in from the bards' page with the bards' role on Discord as `account`: a bard who sends songs. */
export async function joinAsBard(page: Page, account: { id: string; name: string }) {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, account, [BARD_ROLE_ID]);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByTestId("bard-name")).toHaveText(account.name);
}
