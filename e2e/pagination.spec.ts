import { expect, test } from "@playwright/test";
import { createProduct, loginAsGerant, uniqueName } from "./helpers";

test("l'historique du stock est paginé", async ({ page }) => {
  const product = uniqueName("Peau de vasard");
  await createProduct(product);
  await loginAsGerant(page);
  // 26 movements, enough for a second page whatever the other tests do.
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(product);
  const card = page.getByTestId(`stock-${product}`);
  for (let i = 0; i < 26; i++) {
    await card.getByRole("button", { name: "Déposer du stock" }).click();
    await card.getByLabel("Quantité ajoutée").fill("1");
    await card.getByLabel("Motif").fill(`pagination ${i}`);
    await card.getByRole("button", { name: "Valider" }).click();
    await expect(card.getByRole("button", { name: "Déposer du stock" })).toBeVisible();
  }
  const pages = page.getByRole("navigation", { name: "Pages de l'historique" });
  await expect(page.getByTestId("historique").locator("tbody tr")).toHaveCount(25);
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pages).toContainText(/Page 2 sur \d+/);
});
