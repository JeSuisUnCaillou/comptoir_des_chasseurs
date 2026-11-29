import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import {
  COMPTOIR,
  createMap,
  createMapPoints,
  GERANT,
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

/** The pin of a point on the map, named after it and its creature. */
const pin = (page: Page, name: string, creature: string) => page.getByRole("button", { name: `${name} (${creature})`, exact: true });

/** The map's image, once the browser has drawn it at its full width. */
async function expectMapDrawn(page: Page, width: number) {
  const image = page.getByTestId("carte").getByRole("img", { name: "Carte" });
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(width);
}

test("la carte est dans le menu ; chaque boutique a celle de Bordeciel, préchargée", async ({ page }) => {
  // A shop opened today has it, as the comptoir.
  const shop = await openShop(page, uniqueName("Carte de Lomone"));
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Carte" }).click();
  await expect(page).toHaveURL(`${shop}/carte`);
  await expect(page.getByRole("heading", { name: "Carte", level: 1 })).toBeVisible();
  await expectMapDrawn(page, 3150);
  await expect(page.getByTestId("carte").getByRole("img", { name: "Carte" })).toHaveAttribute("src", "/cartes/bordeciel.png");

  await page.goto(`${COMPTOIR}/carte`);
  await expectMapDrawn(page, 3150);
});

test("une boutique ajoute une carte, la renomme, change son image et la supprime", async ({ page }) => {
  const shop = await openShop(page, uniqueName("Cartes de Bruma"));
  await page.goto(`${shop}/carte`);
  // One map: no tabs yet.
  await expect(page.getByRole("navigation", { name: "Cartes de la boutique" })).toHaveCount(0);

  await page.getByText("Nouvelle carte").click();
  await page.getByLabel("Nom de la carte").last().fill("Bruma");
  await page.getByLabel("Image de la carte").setInputFiles(MAP_IMAGE);
  await expect(page.getByText("Prête : 1600 × 1100 pixels.")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter la carte" }).click();
  await expect(page).toHaveURL(new RegExp(`${shop}/carte/\\d+$`));
  await expectMapDrawn(page, 1600);
  const tabs = page.getByRole("navigation", { name: "Cartes de la boutique" });
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma"]);
  await expect(tabs.getByRole("link", { name: "Bruma" })).toHaveAttribute("aria-current", "page");

  // Its image is the shop's, for its members only.
  const src = (await page.getByTestId("carte").getByRole("img", { name: "Carte" }).getAttribute("src"))!;
  expect(src).toMatch(new RegExp(`^${shop}/carte/\\d+/image\\?v=\\d+$`));
  expect((await page.request.get(src)).headers()["content-type"]).toBe("image/jpeg");
  const stranger = await page.context().browser()!.newContext();
  expect((await stranger.request.get(src, { maxRedirects: 0 })).status()).not.toBe(200);
  await stranger.close();
  const { page: employee } = await newEmployeePage(page.context().browser()!, "hilde");
  expect((await employee.request.get(src, { maxRedirects: 0 })).status()).not.toBe(200);

  // Renamed, with another image.
  await page.getByText("Réglages de la carte").click();
  await page.getByLabel("Nom de la carte").first().fill("Bruma et ses environs");
  await page.getByLabel("Nouvelle image (facultative)").setInputFiles(MAP_IMAGE);
  await expect(page.getByText("Prête : 1600 × 1100 pixels.")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer la carte" }).click();
  await expect(page.getByText("Carte enregistrée.")).toBeVisible();
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma et ses environs"]);
  await expect(page.getByTestId("carte").getByRole("img", { name: "Carte" })).not.toHaveAttribute("src", src);

  // Removed, after saying yes: back to the first map.
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer la carte" }).click();
  await expect(page).toHaveURL(`${shop}/carte`);
  await expect(page.getByRole("navigation", { name: "Cartes de la boutique" })).toHaveCount(0);
  await expectMapDrawn(page, 3150);
});

test("un employé pose un point sur la carte, le modifie, le déplace et le retire, sans quitter la carte", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte de chasse"));
  const { page } = await newEmployeePage(browser, "faendal");
  const spot = uniqueName("Tanière du col");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);

  // A click on the map opens a card over it, at the new pin.
  await clickMap(page, 0.5, 0.5);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  await expect(page.getByRole("button", { name: "Nouveau point" })).toBeVisible();
  await card.getByLabel("Nom du point").fill(spot);
  await card.getByLabel("Créature").selectOption({ label: "🐅 Smilodon des neiges" });
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${spot} » est sur la carte.`);
  await expect(card).toHaveCount(0);
  const marker = pin(page, spot, "Smilodon des neiges");
  await expect(marker).toBeVisible();

  // The next new point takes the creature of the last one.
  await clickMap(page, 0.7, 0.7);
  await expect(page.getByRole("dialog", { name: "Nouveau point" }).getByLabel("Créature")).toHaveValue("smilodon-des-neiges");
  await page.getByRole("dialog", { name: "Nouveau point" }).getByRole("button", { name: "Fermer" }).click();

  // Dragged elsewhere: saved at once, without opening it.
  const before = (await marker.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y - 60, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toHaveText(`« ${spot} » est déplacé.`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expectMapDrawn(page, 1600);
  expect((await marker.boundingBox())!.x).toBeLessThan(before.x - 40);

  // A click on its pin opens it: renamed and reclassed.
  await marker.click();
  const editing = page.getByRole("dialog", { name: spot });
  await expect(editing.getByLabel("Nom du point")).toHaveValue(spot);
  await expect(editing).toContainText("Posé par");
  const renamed = uniqueName("Grotte aux ours");
  await editing.getByLabel("Nom du point").fill(renamed);
  await editing.getByLabel("Créature").selectOption({ label: "🐻 Ours des cavernes" });
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Point enregistré.");
  const moved = pin(page, renamed, "Ours des cavernes");
  await expect(moved).toBeVisible();
  expect((await moved.boundingBox())!.x).toBeLessThan(before.x - 40);

  // Removed, after saying yes.
  await pin(page, renamed, "Ours des cavernes").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("dialog", { name: renamed }).getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${renamed} » est retiré de la carte.`);
  await expect(pin(page, renamed, "Ours des cavernes")).toHaveCount(0);

  // A click beside an open point closes its card without placing a new one.
  await clickMap(page, 0.3, 0.3);
  await page.getByRole("dialog", { name: "Nouveau point" }).getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("button", { name: "Nouveau point" })).toHaveCount(0);
});

test("le filtre ne montre que les points d'une créature", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte filtrée"));
  const horker = uniqueName("Plage aux horqueurs");
  const draugr = uniqueName("Tertre ancien");
  const place = uniqueName("Camp de chasse");
  await createMapPoints(GERANT.username, mapId, [
    [horker, "horqueur", 0.8, 0.2],
    [draugr, "draugr", 0.4, 0.6],
    [place, null, 0.6, 0.7],
  ]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await expect(pin(page, horker, "Horqueur")).toBeVisible();
  await expect(pin(page, draugr, "Draugr")).toBeVisible();
  await expect(pin(page, place, "Sans créature")).toBeVisible();

  const filter = page.getByRole("combobox", { name: "Créatures montrées" });
  await expect(filter.locator("option")).toHaveText(["Toutes (3)", "🦭 Horqueur (1)", "🧟 Draugr (1)", "📍 Sans créature (1)"]);
  await filter.selectOption("horqueur");
  await expect(pin(page, horker, "Horqueur")).toBeVisible();
  await expect(pin(page, draugr, "Draugr")).toHaveCount(0);
  await expect(pin(page, place, "Sans créature")).toHaveCount(0);

  // A point added under the filter shows, with all the others.
  await clickMap(page, 0.25, 0.75);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  const bear = uniqueName("Tanière");
  await card.getByLabel("Nom du point").fill(bear);
  await card.getByLabel("Créature").selectOption({ label: "🐻 Ours" });
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(filter).toHaveValue("");
  await expect(pin(page, bear, "Ours")).toBeVisible();
  await expect(pin(page, draugr, "Draugr")).toBeVisible();

  // Its creature's last point removed, the filter is back on every point.
  await filter.selectOption("horqueur");
  await pin(page, horker, "Horqueur").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("dialog", { name: horker }).getByRole("button", { name: "Supprimer" }).click();
  await expect(filter).toHaveValue("");
  await expect(pin(page, draugr, "Draugr")).toBeVisible();
});

for (const opened of [false, true]) {
  test(`un point glissé qui n'est plus sur la carte revient à sa place, avec un message${opened ? ", sa fiche ouverte" : ""}`, async ({ page }) => {
    const mapId = await createMap(uniqueName("Carte partagée"));
    const gone = uniqueName("Camp démonté");
    await createMapPoints(GERANT.username, mapId, [[gone, null, 0.5, 0.5]]);
    await loginAsGerant(page);
    await page.goto(`${COMPTOIR}/carte/${mapId}`);
    await expectMapDrawn(page, 1600);
    const marker = pin(page, gone, "Sans créature");
    if (opened) {
      await marker.click();
      await expect(page.getByRole("dialog", { name: gone })).toBeVisible();
    }
    const before = (await marker.boundingBox())!;

    // Someone else removes it meanwhile.
    const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
    await sql`delete from map_points where name = ${gone}`;
    await sql.end();

    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.mouse.move(before.x - 80, before.y - 60, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByRole("alert").filter({ hasText: "Ce point n'est plus sur la carte." })).toBeVisible();
    await expect.poll(async () => Math.round((await marker.boundingBox())!.x)).toBe(Math.round(before.x));
  });
}
