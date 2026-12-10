import { expect, test, type Page } from "@playwright/test";
import { touchingBlocks } from "./blocs";
import { loginAsGerant, uniqueName } from "./helpers";

const BARDES = "/les-bardes-de-libre-ciel";

// Discord is played by e2e/fake-discord.mjs, started by playwright.config.ts.

/** A Discord account unique to this test. */
function discordAccount(prefix: string) {
  return { id: String(Math.floor(Math.random() * 1e15)), name: uniqueName(prefix) };
}

/** Signs in as a bard from the bards' page, on the fake Discord. */
async function signInAsBard(page: Page, account: { id: string; name: string }) {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await expect(page.getByRole("heading", { name: "Faux Discord" })).toBeVisible();
  await page.getByLabel("Identifiant Discord").fill(account.id);
  await page.getByLabel("Nom Discord").fill(account.name);
  await page.getByRole("button", { name: "Autoriser" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
}

test("la carte des bardes de Libre-Ciel, sur Mes boutiques, mène à leur page, où le membre n'est pas barde", async ({
  page,
}) => {
  await loginAsGerant(page);
  await page.goto("/boutiques");
  const elsewhere = page.getByRole("region", { name: "Ailleurs" });
  await expect(elsewhere.getByRole("heading", { name: "Les bardes de Libre-Ciel" })).toBeVisible();
  await elsewhere.getByRole("link", { name: "Entrer chez les bardes de Libre-Ciel" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les bardes de Libre-Ciel");
  await expect(page).toHaveTitle("Les bardes de Libre-Ciel");
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
  await expect(page.getByTestId("bard-name")).toHaveCount(0);
});

test("la page des bardes s'ouvre sans compte et ne mène à aucune boutique", async ({ page }) => {
  await page.goto(BARDES);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les bardes de Libre-Ciel");
  const links = await page.getByRole("link").evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
  expect(links).toEqual([`${BARDES}/connexion`]);
});

test("un barde se connecte avec Discord, sans entrer dans les boutiques, et se déconnecte", async ({ page }) => {
  const discord = discordAccount("Sven");
  await signInAsBard(page, discord);
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toHaveCount(0);
  for (let width = 320; width <= 1600; width += 80) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width} px`).toBe(true);
    expect(await touchingBlocks(page), `${width} px`).toEqual([]);
  }

  // A bard is no member: the shops still ask to sign in.
  await page.goto("/boutiques");
  await expect(page).toHaveURL(/\/connexion/);
  await page.goto(BARDES);
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
  await expect(page.getByTestId("bard-name")).toHaveCount(0);

  // Back with a new Discord name: the same bard, under that name.
  const renamed = { id: discord.id, name: uniqueName("Sven le Barde") };
  await signInAsBard(page, renamed);
  await expect(page.getByTestId("bard-name")).toHaveText(renamed.name);
});

test("une connexion de barde annulée sur Discord le dit sur la page des bardes", async ({ page }) => {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}\\?discord=erreur$`));
  await expect(page.getByRole("alert").filter({ hasText: "Discord" })).toHaveText(
    "La connexion avec Discord n'a pas abouti. Réessaie.",
  );
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
});
