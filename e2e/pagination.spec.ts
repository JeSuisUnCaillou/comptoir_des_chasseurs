import { expect, test } from "@playwright/test";
import { createMember, createProduct, createTransactions, loginAs, loginAsGerant, uniqueName } from "./helpers";

test("les cartes du stock sont paginées, et une recherche revient à la première page", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/inventaire");
  const pages = page.getByRole("navigation", { name: "Pages du stock" });
  const cards = page.locator(".stock-card");
  await expect(cards).toHaveCount(24);
  await expect(pages).toContainText(/Page 1 sur \d+/);
  await pages.getByRole("button", { name: "Suivant" }).click();
  await expect(pages).toContainText(/Page 2 sur \d+/);
  await pages.getByRole("button", { name: "Page 1", exact: true }).click();
  await expect(pages).toContainText(/Page 1 sur \d+/);
  await expect(pages.getByText("1", { exact: true })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Rechercher une marchandise").fill("Biche");
  await expect(cards).toHaveCount(1);
  await expect(page.getByTestId("stock-Biche")).toBeVisible();
  await expect(pages).toHaveCount(0);
});

test("le catalogue des marchandises se cherche et se pagine", async ({ page }) => {
  // A word only this test uses: products other tests create can't match it.
  const word = uniqueName("Vorgal").toLowerCase();
  for (const suffix of ["", " des neiges", " troglodyte"]) await createProduct(`${word}${suffix}`);
  await loginAsGerant(page);
  await page.goto("/marchandises");
  const pages = page.getByRole("navigation", { name: "Pages des marchandises" });
  await expect(page.getByRole("link", { name: /^Modifier / })).toHaveCount(25);
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pages).toContainText(/Page 2 sur \d+/);

  const search = page.getByRole("searchbox", { name: "Chercher une marchandise" });
  // The search filters as you type, with no button, and goes back to page 1.
  await expect(page.getByRole("button", { name: "Chercher" })).toHaveCount(0);
  await search.pressSequentially(word);
  await expect(page).toHaveURL(new RegExp(`/marchandises\\?q=${word}$`));
  await expect(page.getByRole("link", { name: /^Modifier / })).toHaveCount(3);
  await search.fill("introuvable-xyz");
  await expect(page.getByText("Aucune marchandise ne correspond.")).toBeVisible();
  await search.clear();
  await expect(page).toHaveURL(/\/marchandises$/);
  await expect(page.getByRole("link", { name: /^Modifier / })).toHaveCount(25);
});

test("l'historique du stock est paginé", async ({ page }) => {
  const product = uniqueName("Peau de vasard");
  await createProduct(product);
  await loginAsGerant(page);
  // 26 movements, enough for a second page whatever the other tests do.
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(product);
  const card = page.getByTestId(`stock-${product}`);
  for (let i = 0; i < 26; i++) {
    await card.getByRole("button", { name: "Entrée" }).click();
    await card.getByLabel("Quantité ajoutée").fill("1");
    await card.getByLabel("Motif").fill(`pagination ${i}`);
    await card.getByRole("button", { name: "Valider" }).click();
    await expect(card.getByRole("button", { name: "Entrée" })).toBeVisible();
  }
  const pages = page.getByRole("navigation", { name: "Pages de l'historique" });
  await expect(page.getByTestId("historique").locator("tbody tr")).toHaveCount(25);
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pages).toContainText(/Page 2 sur \d+/);
});

test("une pagination mène droit à une page par son numéro, avec des points de suspension au-delà de 7", async ({
  page,
}) => {
  const username = uniqueName("brelyna").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  // 250 sales: 10 pages of 25.
  await createTransactions(username, 250);
  await loginAs(page, username, "mot-de-passe");
  await page.getByTestId("member-name").click();
  const pages = page.getByRole("navigation", { name: "Pages de l'activité" });
  const numbers = pages.locator(".pagination-pages");
  await expect(numbers).toHaveText(/^\s*(Précédent)?\s*1\s*2\s*3\s*4\s*5\s*…\s*10\s*Suivant\s*$/);
  await expect(pages.getByText("1", { exact: true })).toHaveAttribute("aria-current", "page");

  await pages.getByRole("link", { name: "Page 10", exact: true }).click();
  await expect(page).toHaveURL(/page=10/);
  await expect(pages).toContainText("Page 10 sur 10");
  await expect(numbers).toContainText(/1\s*…\s*6\s*7\s*8\s*9\s*10/);
  await expect(pages.getByRole("link", { name: "Suivant" })).toHaveCount(0);

  await pages.getByRole("link", { name: "Page 6", exact: true }).click();
  await pages.getByRole("link", { name: "Page 5", exact: true }).click();
  await expect(page).toHaveURL(/page=5/);
  await expect(numbers).toContainText(/1\s*…\s*4\s*5\s*6\s*…\s*10/);
  await expect(pages.getByText("5", { exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("activite").locator("tbody tr")).toHaveCount(25);

  await pages.getByRole("link", { name: "Page 1", exact: true }).click();
  await expect(page).not.toHaveURL(/page=/);
  await expect(pages).toContainText("Page 1 sur 10");
});
