import { expect, test } from "@playwright/test";
import { ALERT, createProduct, loginAsGerant, newEmployeePage, openProductForm, uniqueName } from "./helpers";

test("un gérant crée puis modifie une marchandise, visible dans la page Marchandises", async ({ page }) => {
  const name = uniqueName("Peau de chèvre des glaces");
  await loginAsGerant(page);
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Marchandises" }).click();
  await page.getByRole("link", { name: "Gérer les marchandises" }).click();
  await expect(page.getByRole("heading", { name: "Gérer les marchandises", level: 1 })).toBeVisible();
  // The page belongs to Marchandises in the menu.
  await expect(page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Marchandises" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const form = page.getByRole("region", { name: "Ajouter une marchandise" });
  await form.getByLabel("Nom", { exact: true }).fill(name);
  await form.getByLabel("Catégorie").selectOption("Peaux");
  await form.getByLabel("Unité (au singulier)").fill("peau");
  await form.getByRole("spinbutton", { name: "Prix en septims" }).first().fill("3");
  await form.getByRole("spinbutton", { name: "Prix en septims" }).nth(1).fill("5");
  await form.getByLabel("Peaux par lot").fill("2");
  await form.getByLabel("Cuirs obtenus").fill("2");
  // The page reloads itself once the merchandise is written: wait for it before leaving.
  const written = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/marchandises"));
  await form.getByRole("button", { name: "Ajouter la marchandise" }).click();
  await written;

  // Gérer les marchandises lists no merchandise: it is changed by the pencil of its line.
  await expect(page.getByRole("link", { name: `Modifier ${name}` })).toHaveCount(0);
  await expect(async () => {
    await openProductForm(page, name);
  }).toPass();
  await page.getByRole("spinbutton", { name: "Prix en septims" }).first().fill("2");
  await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page).toHaveURL(/\/inventaire$/);

  await page.getByLabel("Rechercher une marchandise").fill(name);
  const card = page.getByRole("region", { name: "Peaux", exact: true }).getByTestId(`stock-${name}`);
  // 2 cuirs × 6 (forgeron) − 2 peaux × 2 = +8
  await expect(card).toContainText("2 peaux → 2 cuirs");
  await expect(card).toContainText("+8 septims");
});

test("deux marchandises ne peuvent pas porter le même nom", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/marchandises");
  const form = page.getByRole("region", { name: "Ajouter une marchandise" });
  await form.getByLabel("Nom", { exact: true }).fill("Biche");
  await form.getByRole("button", { name: "Ajouter la marchandise" }).click();
  await expect(form.locator(ALERT)).toHaveText("Il y a déjà une marchandise à ce nom.");
});

test("une saisie refusée garde ce qui a été tapé", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/marchandises");
  const form = page.getByRole("region", { name: "Ajouter une marchandise" });
  await form.getByLabel("Nom", { exact: true }).fill("Peau à moitié remplie");
  await form.getByLabel("Catégorie").selectOption("Peaux");
  await form.getByRole("spinbutton", { name: "Prix en septims" }).first().fill("4");
  await form.getByLabel("Peaux par lot").fill("2");
  await form.getByRole("button", { name: "Ajouter la marchandise" }).click();
  await expect(form.locator(ALERT)).toContainText("Remplis les peaux et les cuirs");
  await expect(form.getByLabel("Nom", { exact: true })).toHaveValue("Peau à moitié remplie");
  await expect(form.getByRole("spinbutton", { name: "Prix en septims" }).first()).toHaveValue("4");
});

test("un employé ne voit pas la gestion des marchandises", async ({ browser }) => {
  const { page: employee } = await newEmployeePage(browser, "sariel");
  await employee.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Marchandises" }).click();
  await expect(employee.getByRole("heading", { name: "Marchandises", level: 1 })).toBeVisible();
  await expect(employee.getByRole("link", { name: "Gérer les marchandises" })).toHaveCount(0);
  await employee.goto("/marchandises");
  await expect(employee).toHaveURL(/\/le-comptoir-des-chasseurs$/);
});

test("Gérer les marchandises : l'ajout et les réglages, puis les seules marchandises archivées", async ({ page }) => {
  const name = uniqueName("Corne archivée");
  await createProduct(name, { archived: true, category: "Autres ressources", unit: "corne" });
  await loginAsGerant(page);
  await page.goto("/marchandises");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Ajouter une marchandise",
    "Clients privilégiés",
    "Rachat du cuir par le forgeron",
    "Catégories",
    "Marchandises archivées",
  ]);
  const archived = page.getByRole("region", { name: "Marchandises archivées" });
  await expect(archived.getByRole("link", { name: `Modifier ${name}` })).toBeVisible();
  await expect(archived.getByRole("link", { name: "Modifier Biche" })).toHaveCount(0);
  // The archived panel keeps the usual gap below the two panels above it.
  const panel = (title: string) => page.locator("section.panel").filter({ has: page.getByRole("heading", { name: title, level: 2 }) });
  const above = await panel("Ajouter une marchandise").boundingBox();
  const below = await panel("Marchandises archivées").boundingBox();
  expect(below!.y - (above!.y + above!.height)).toBeGreaterThanOrEqual(20);
});

test("une marchandise archivée quitte la page Marchandises et les ventes, puis y revient", async ({ page }) => {
  const name = uniqueName("Bois de cerf");
  await createProduct(name, { category: "Autres ressources", unit: "bois", buyPrice: 2, sellPrice: 4 });
  await loginAsGerant(page);
  const offeredForSale = async () => {
    await page.goto("/achat-vente/vente");
    const box = page.getByRole("combobox", { name: "Marchandise" });
    await box.fill(name);
    return page.getByRole("option", { name, exact: true });
  };
  const archived = page.getByRole("region", { name: "Marchandises archivées" });

  // Archived from its line's pencil: gone from the page, listed in Gérer les marchandises.
  await openProductForm(page, name);
  // Archiving is a button, not a box.
  await expect(page.getByRole("checkbox", { name: /archiv/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Archiver", exact: true }).click();
  await expect(page).toHaveURL(/\/inventaire$/);
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(page.getByText("Aucune marchandise ne correspond.")).toBeVisible();
  await expect(await offeredForSale()).toHaveCount(0);

  // Saving it while archived keeps it archived; its form offers Restaurer instead.
  await page.goto("/marchandises");
  await archived.getByRole("link", { name: `Modifier ${name}` }).click();
  const price = page.getByRole("spinbutton", { name: "Prix en septims" }).first();
  await expect(price).toHaveValue("2");
  await price.fill("3");
  await expect(price).toHaveValue("3");
  await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page).toHaveURL(/\/marchandises$/);
  await expect(archived.getByRole("link", { name: `Modifier ${name}` })).toBeVisible();
  await archived.getByRole("link", { name: `Modifier ${name}` }).click();
  await expect(page.getByRole("button", { name: "Archiver", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(page).toHaveURL(/\/marchandises$/);
  await expect(archived.getByRole("link", { name: `Modifier ${name}` })).toHaveCount(0);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(page.getByTestId(`stock-${name}`)).toBeVisible();
  await expect(page.getByTestId(`stock-${name}`)).toContainText("3 septims");
  await expect(await offeredForSale()).toBeVisible();
});

test("Restaurer, dans la liste des archivées, ramène une marchandise d'un clic", async ({ page }) => {
  const name = uniqueName("Corne de bouc");
  await createProduct(name, { category: "Autres ressources", unit: "corne", archived: true });
  await loginAsGerant(page);
  await page.goto("/marchandises");
  const archived = page.getByRole("region", { name: "Marchandises archivées" });
  await archived.getByRole("button", { name: `Restaurer ${name}` }).click();
  await expect(archived.getByRole("button", { name: `Restaurer ${name}` })).toHaveCount(0);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(page.getByTestId(`stock-${name}`)).toBeVisible();
});
