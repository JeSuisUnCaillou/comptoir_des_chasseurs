import { expect, test, type Page } from "@playwright/test";
import {
  COMPTOIR,
  createMapPoints,
  giveComptoirMap,
  loginAsGerant,
  MAP_IMAGE,
  newEmployeePage,
  openShop,
  uniqueName,
} from "./helpers";

/** Clicks the map at a fraction of its frame's width and height. */
async function clickMap(page: Page, x: number, y: number) {
  const frame = page.getByTestId("carte");
  const box = (await frame.boundingBox())!;
  await frame.click({ position: { x: box.width * x, y: box.height * y } });
}

/** The card of a point in the list under the map. */
const pointCard = (page: Page, name: string) =>
  page.getByRole("list", { name: "Points de la carte" }).getByRole("listitem", { name, exact: true });

/** The map's image, once the browser has drawn it. */
async function expectMapDrawn(page: Page) {
  const image = page.getByTestId("carte").getByRole("img", { name: "Carte" });
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1600);
}

test("la carte est dans le menu de chaque boutique, sans nommer le jeu", async ({ page }) => {
  await loginAsGerant(page);
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Carte" }).click();
  await expect(page).toHaveURL(`${COMPTOIR}/carte`);
  await expect(page.getByRole("heading", { name: "Carte", level: 1 })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Keizaal|Skyrim|Bordeciel/i);
});

test("une nouvelle boutique choisit l'image de sa carte, que seuls ses membres voient", async ({ page }) => {
  const shop = await openShop(page, uniqueName("Carte de Lomone"));
  await page.goto(`${shop}/carte`);
  await expect(page.getByText("Pas encore de carte")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ajouter un point" })).toHaveCount(0);

  await page.getByLabel("Image de la carte").setInputFiles(MAP_IMAGE);
  await expect(page.getByText("Prête : 1600 × 1100 pixels.")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer la carte" }).click();
  await expectMapDrawn(page);
  await expect(page.getByRole("heading", { name: "Ajouter un point" })).toBeVisible();

  // The image is the shop's alone, for its members only.
  const src = (await page.getByTestId("carte").getByRole("img", { name: "Carte" }).getAttribute("src"))!;
  expect(src).toMatch(new RegExp(`^${shop}/carte/image\\?v=\\d+$`));
  const response = await page.request.get(src);
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  const stranger = await page.context().browser()!.newContext();
  const anonymous = await stranger.request.get(src, { maxRedirects: 0 });
  expect(anonymous.status()).not.toBe(200);
  await stranger.close();
  // An employé of the comptoir is no member of this shop.
  const { page: employee } = await newEmployeePage(page.context().browser()!, "hilde");
  const outsider = await employee.request.get(src, { maxRedirects: 0 });
  expect(outsider.status()).not.toBe(200);

  // Another image replaces it.
  await page.getByLabel("Nouvelle image de la carte").setInputFiles(MAP_IMAGE);
  await page.getByRole("button", { name: "Enregistrer la carte" }).click();
  await expect(page.getByRole("region", { name: "Image de la carte" }).getByRole("status")).toHaveText("Carte enregistrée.");
  await expect(page.getByTestId("carte").getByRole("img", { name: "Carte" })).not.toHaveAttribute("src", src);
  await expectMapDrawn(page);
});

test("un employé pose un point de chasse classé par créature, le modifie et le retire", async ({ browser }) => {
  await giveComptoirMap();
  const { page, username } = await newEmployeePage(browser, "faendal");
  const spot = uniqueName("Tanière du col");
  await page.goto(`${COMPTOIR}/carte`);
  await expectMapDrawn(page);

  // No place yet: the point can't be added.
  const add = page.getByRole("region", { name: "Ajouter un point" });
  await add.getByLabel("Nom du point").fill(spot);
  await expect(add.getByRole("button", { name: "Ajouter le point" })).toBeDisabled();
  await expect(add.getByText("Clique sur la carte pour placer le point.")).toBeVisible();

  await clickMap(page, 0.5, 0.5);
  await expect(add.getByText("Placé sur la carte.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Nouveau point" })).toBeVisible();
  await add.getByLabel("Créature").selectOption({ label: "🐅 Smilodon des neiges" });
  await add.getByLabel("Note (facultative)").fill("Deux bêtes, de nuit.");
  await add.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(add.getByRole("status")).toHaveText(`« ${spot} » est sur la carte.`);
  // The form is empty again, ready for the next point.
  await expect(add.getByLabel("Nom du point")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Nouveau point" })).toHaveCount(0);

  const card = pointCard(page, spot);
  await expect(card).toContainText("Smilodon des neiges");
  await expect(card).toContainText("Deux bêtes, de nuit.");
  await expect(card).toContainText(`Posé par ${username}`);
  const marker = page.getByRole("button", { name: `${spot} (Smilodon des neiges)` });
  await expect(marker).toBeVisible();

  // A click on its pin tells what it is.
  await marker.click();
  await expect(page.locator(".leaflet-popup")).toContainText(spot);
  await expect(page.locator(".leaflet-popup")).toContainText("Deux bêtes, de nuit.");

  // Edited in its card: renamed, reclassed, and moved by a click on the map.
  const renamed = uniqueName("Grotte aux ours");
  await card.getByRole("button", { name: `Modifier ${spot}` }).click();
  const editing = pointCard(page, spot);
  await editing.getByLabel("Nom du point").fill(renamed);
  await editing.getByLabel("Créature").selectOption({ label: "🐻 Ours des cavernes" });
  const before = (await page.getByRole("button", { name: `${spot} (Smilodon des neiges)` }).boundingBox())!;
  await clickMap(page, 0.3, 0.3);
  await expect
    .poll(async () => (await page.getByRole("button", { name: `${spot} (Smilodon des neiges)` }).boundingBox())!.x)
    .toBeLessThan(before.x - 20);
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pointCard(page, renamed)).toContainText("Ours des cavernes");
  await expect(pointCard(page, spot)).toHaveCount(0);
  await expect(page.getByRole("button", { name: `${renamed} (Ours des cavernes)` })).toBeVisible();

  // Removed, after saying yes.
  page.once("dialog", (dialog) => dialog.accept());
  await pointCard(page, renamed).getByRole("button", { name: `Supprimer ${renamed}` }).click();
  await expect(pointCard(page, renamed)).toHaveCount(0);
  await expect(page.getByRole("button", { name: `${renamed} (Ours des cavernes)` })).toHaveCount(0);
});

test("le filtre ne montre que les points d'une créature, sur la carte et dans la liste", async ({ page }) => {
  await giveComptoirMap();
  const horker = uniqueName("Plage aux horqueurs");
  const draugr = uniqueName("Tertre ancien");
  const place = uniqueName("Camp de chasse");
  await createMapPoints("lomone", [
    [horker, "horqueur", 0.8, 0.2],
    [draugr, "draugr", 0.4, 0.6],
    [place, null, 0.6, 0.7],
  ]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte`);
  await expectMapDrawn(page);
  for (const name of [horker, draugr, place]) await expect(pointCard(page, name)).toBeVisible();

  const filter = page.getByRole("region", { name: "La carte" }).getByRole("combobox", { name: "Créature" });
  await filter.selectOption("horqueur");
  await expect(pointCard(page, horker)).toBeVisible();
  await expect(pointCard(page, draugr)).toHaveCount(0);
  await expect(page.getByRole("button", { name: `${horker} (Horqueur)` })).toBeVisible();
  await expect(page.getByRole("button", { name: `${draugr} (Draugr)` })).toHaveCount(0);

  await filter.selectOption("aucune");
  await expect(pointCard(page, place)).toBeVisible();
  await expect(pointCard(page, horker)).toHaveCount(0);

  // Changing the filter stops an edit, whose card it could hide.
  await pointCard(page, place).getByRole("button", { name: `Modifier ${place}` }).click();
  await expect(page.getByRole("heading", { name: "Ajouter un point" })).toHaveCount(0);
  await filter.selectOption("horqueur");
  await expect(page.getByRole("heading", { name: "Ajouter un point" })).toBeVisible();
  await filter.selectOption("aucune");
  await expect(pointCard(page, place).getByRole("button", { name: `Modifier ${place}` })).toBeVisible();

  // « Voir sur la carte » brings the point up with its details.
  await pointCard(page, place).getByRole("button", { name: "Voir sur la carte" }).click();
  await expect(page.locator(".leaflet-popup")).toContainText(place);

  await filter.selectOption("");
  for (const name of [horker, draugr, place]) await expect(pointCard(page, name)).toBeVisible();

  // Its creature's last point removed, the filter is back on every point.
  await filter.selectOption("horqueur");
  page.once("dialog", (dialog) => dialog.accept());
  await pointCard(page, horker).getByRole("button", { name: `Supprimer ${horker}` }).click();
  await expect(filter).toHaveValue("");
  for (const name of [draugr, place]) await expect(pointCard(page, name)).toBeVisible();
});
