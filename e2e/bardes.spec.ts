import { expect, test } from "@playwright/test";
import { loginAsGerant } from "./helpers";

test("la carte des bardes de Libre-Ciel, sur Mes boutiques, mène à leur page", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/boutiques");
  const elsewhere = page.getByRole("region", { name: "Ailleurs" });
  await expect(elsewhere.getByRole("heading", { name: "Les bardes de Libre-Ciel" })).toBeVisible();
  await elsewhere.getByRole("link", { name: "Entrer chez les bardes de Libre-Ciel" }).click();
  await expect(page).toHaveURL(/\/les-bardes-de-libre-ciel$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les bardes de Libre-Ciel");
  await expect(page).toHaveTitle("Les bardes de Libre-Ciel");
});

test("la page des bardes s'ouvre sans compte et ne mène à aucune boutique", async ({ page }) => {
  await page.goto("/les-bardes-de-libre-ciel");
  await expect(page).toHaveURL(/\/les-bardes-de-libre-ciel$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les bardes de Libre-Ciel");
  await expect(page.getByRole("link")).toHaveCount(0);
});
