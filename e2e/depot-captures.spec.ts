import { expect, test } from "@playwright/test";
import { touchingBlocks } from "./blocs";
import { shopWithStock, upload } from "./coffre";
import { newEmployeePage, pickProduct } from "./helpers";

// Two screenshots of a member's own inventory, taken while scrolling down: the
// same list of the game as a chest's, and lines that overlap.
const SCREENSHOTS = ["ScreenShot138.jpg", "ScreenShot139.jpg"].map((name) => `${__dirname}/fixtures/coffre/${name}`);
const FIELD = "Captures de ton inventaire";

test("un employé coche des objets de son inventaire et seuls ceux-là entrent au stock", async ({ browser }) => {
  test.setTimeout(240_000); // The screenshots are read in the browser.
  const { page, username } = await newEmployeePage(browser, "skjor");
  const shop = await shopWithStock({ Biche: 200, Loup: 188, Ours: 5 }, {}, username);
  await page.goto(`${shop}/inventaire`);
  await page.getByRole("link", { name: "Déposer par captures" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Déposer par captures" })).toBeVisible();

  await upload(page, SCREENSHOTS, undefined, FIELD);
  const form = page.getByRole("form", { name: "Choisir ce qui va au coffre" });
  await expect(form).toBeVisible({ timeout: 180_000 });

  // The shop's merchandises first, all ticked, each with what was read.
  const known = form.getByRole("region", { name: "Marchandises de la boutique" });
  const biche = known.getByRole("group", { name: "Peau de biche" });
  await expect(biche.getByLabel("Marchandise")).toHaveValue("Biche");
  await expect(biche.getByTestId("stock")).toHaveText("200");
  await expect(biche.getByLabel("Quantité")).toHaveValue("256");
  await expect(biche.getByRole("checkbox")).toBeChecked();

  // The bear pelts stay in the inventory: unticked, and remembered so.
  const ours = known.getByRole("group", { name: "Peau d'ours", exact: true });
  await expect(ours.getByRole("checkbox")).toBeChecked();
  await ours.getByRole("checkbox").uncheck();

  // Some of the wolf pelts only: a quantity typed ticks the item.
  const loup = known.getByRole("group", { name: "Peau de loup", exact: true });
  await loup.getByLabel("Quantité").fill("10");
  await expect(loup.getByRole("checkbox", { name: "Déposer Peau de loup" })).toBeChecked();

  // The other items of the inventory are apart, folded; one tied to a merchandise is ticked.
  await form.getByText(/^Autres objets/).click();
  const deer = form.getByRole("group", { name: "Deer Pelt" });
  await expect(deer.getByRole("checkbox")).toBeDisabled();
  await pickProduct(deer, "Biche");
  await expect(deer.getByRole("checkbox")).toBeChecked();
  await expect(deer.getByLabel("Quantité")).toHaveValue("14");

  // Ticked too: its pelts add up with the Deer Pelt's, in one entry for Biche.
  await biche.getByLabel("Quantité").fill("6");

  // A search narrows the list, by what was read or by the merchandise.
  await form.getByLabel("Chercher un objet").fill("loup");
  await expect(loup).toBeVisible();
  await expect(biche).toBeHidden();
  await form.getByLabel("Chercher un objet").fill("");

  await form.getByRole("button", { name: "Déposer 3 objets" }).click();
  await expect(page).toHaveURL(new RegExp(`${shop}/inventaire\\?inscrit=`));
  // Only what was ticked: the bear pelts and the wheat read on the screenshots stay out.
  await expect(page.getByText(/^Mouvement de stock inscrit/)).toHaveText("Mouvement de stock inscrit : +20 Biche, +10 Loup.");
  await expect(page.getByText("Dépôt de mon inventaire").first()).toBeVisible();

  // The game name tied by the employee is remembered for the next time.
  await page.getByRole("link", { name: "Déposer par captures" }).click();
  await upload(page, SCREENSHOTS.slice(0, 1), undefined, FIELD);
  const again = page.getByRole("form", { name: "Choisir ce qui va au coffre" });
  await expect(again).toBeVisible({ timeout: 120_000 });
  const knownAgain = again.getByRole("region", { name: "Marchandises de la boutique" });
  const remembered = knownAgain.getByRole("group", { name: "Deer Pelt" });
  await expect(remembered.getByLabel("Marchandise")).toHaveValue("Biche");
  // What the employee left unticked stays unticked, the rest is ticked.
  await expect(remembered.getByRole("checkbox")).toBeChecked();
  await expect(knownAgain.getByRole("group", { name: "Peau d'ours", exact: true }).getByRole("checkbox")).not.toBeChecked();
});

test("la liste à cocher tient de 320 à 1600 px", async ({ browser }) => {
  test.setTimeout(240_000);
  const { page, username } = await newEmployeePage(browser, "aela");
  const shop = await shopWithStock({ Biche: 3, Loup: 2 }, {}, username);
  await page.goto(`${shop}/inventaire/depot-captures`);
  await upload(page, SCREENSHOTS.slice(1, 2), undefined, FIELD);
  const form = page.getByRole("form", { name: "Choisir ce qui va au coffre" });
  await expect(form).toBeVisible({ timeout: 180_000 });
  await form.getByText(/^Autres objets/).click();
  await form.getByRole("group", { name: "Peau de biche" }).getByLabel("Quantité").fill("3");
  // A merchandise to create: its name and category under its row.
  await pickProduct(form.getByRole("group", { name: "Peau de chèvre" }), "Nouvelle marchandise");
  for (let width = 320; width <= 1600; width += 80) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), `${width} px`).toBeLessThanOrEqual(width);
    expect(await touchingBlocks(page), `${width} px`).toEqual([]);
    // The merchandise and its quantity side by side, apart.
    const item = form.getByRole("group", { name: "Peau de biche" });
    const product = (await item.getByLabel("Marchandise").boundingBox())!;
    const quantity = (await item.getByLabel("Quantité").boundingBox())!;
    expect(quantity.x - (product.x + product.width), `${width} px`).toBeGreaterThanOrEqual(8);
  }
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `test-results/depot-captures-${width}.png`, fullPage: true });
  }
});

test("on passe du Mouvement de stock au dépôt par captures, et retour", async ({ browser }) => {
  const { page } = await newEmployeePage(browser, "vilkas");
  await page.goto("/inventaire/mouvement");
  await page.getByRole("main").getByRole("link", { name: "Déposer par captures" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Déposer par captures" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Mouvement de stock" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mouvement de stock" })).toBeVisible();
  // Back on the deposit side.
  await expect(page.getByRole("radio", { name: "Déposer du stock" })).toBeChecked();
});

test("des objets que la boutique ne connaît pas deviennent de nouvelles marchandises au dépôt", async ({ browser }) => {
  test.setTimeout(240_000);
  const { page, username } = await newEmployeePage(browser, "farkas");
  const shop = await shopWithStock({ Biche: 1 }, {}, username);
  await page.goto(`${shop}/inventaire/depot-captures`);
  await upload(page, SCREENSHOTS.slice(1, 2), undefined, FIELD);
  const form = page.getByRole("form", { name: "Choisir ce qui va au coffre" });
  await expect(form).toBeVisible({ timeout: 180_000 });
  // Only the new merchandise: what the shop knows, ticked from the start, is unticked.
  for (const box of await form.getByRole("region", { name: "Marchandises de la boutique" }).getByRole("checkbox", { checked: true }).all()) {
    await box.uncheck();
  }
  await form.getByText(/^Autres objets/).click();
  const renard = form.getByRole("group", { name: "Peau de renard", exact: true });
  await pickProduct(renard, "Nouvelle marchandise");
  await expect(renard.getByRole("checkbox")).toBeChecked();
  await expect(renard.getByLabel("Catégorie")).toHaveValue(/\d+/);

  // A name already taken, even archived, is refused and nothing is written.
  await renard.getByLabel("Nom", { exact: true }).fill("Biche");
  await form.getByRole("button", { name: "Déposer 1 objet" }).click();
  await expect(form.getByRole("alert")).toContainText("peut-être archivée");

  const name = `Renard ${Date.now()}`;
  await renard.getByLabel("Nom", { exact: true }).fill(name);
  await renard.getByLabel("Quantité").fill("30");
  // A second new merchandise in the same deposit: both are created together.
  const chevre = form.getByRole("group", { name: "Peau de chèvre", exact: true });
  await pickProduct(chevre, "Nouvelle marchandise");
  const goat = `Chèvre ${Date.now()}`;
  await chevre.getByLabel("Nom", { exact: true }).fill(goat);
  await chevre.getByLabel("Quantité").fill("4");
  await form.getByRole("button", { name: "Déposer 2 objets" }).click();
  await expect(page).toHaveURL(new RegExp(`${shop}/inventaire\\?inscrit=`));
  await expect(page.getByText(/^Mouvement de stock inscrit/)).toHaveText(`Mouvement de stock inscrit : +4 ${goat}, +30 ${name}.`);
});
