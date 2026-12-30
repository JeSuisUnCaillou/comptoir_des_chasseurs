import { expect, test, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import {
  COMPTOIR,
  createMap,
  createMapDwellers,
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

/** The pin of a point on the map, named as its card is ("Grotte · Ours", "3 × Smilodon"). */
const pin = (page: Page, title: string) => page.getByRole("button", { name: title, exact: true });

/** Picks a creature in a point's card by typing part of its name, as with a merchandise. */
async function pickCreature(card: Locator, typed: string, option: string) {
  await card.getByLabel("Créature ou lieu", { exact: true }).fill(typed);
  await card.getByRole("option", { name: option, exact: true }).click();
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toHaveValue(option);
}

/** Where the name of an option of the list starts, after its emoji or its symbol. */
const nameStart = (option: Locator) =>
  option.evaluate((li) => {
    const range = document.createRange();
    range.selectNodeContents(li.lastChild!);
    return range.getBoundingClientRect().left;
  });

/** Unlocks the map, which opens locked, to add, move and change its points. */
async function unlock(page: Page) {
  await page.getByRole("button", { name: "Modifier la carte" }).click();
  await expect(page.getByRole("button", { name: "Verrouiller la carte" })).toBeVisible();
  await expect(page.getByText("Clique pour ajouter ou modifier un point.")).toBeVisible();
}

/** The map's image, once the browser has drawn it at its full width. */
async function expectMapDrawn(page: Page, width: number) {
  const image = page.getByTestId("carte").getByRole("img", { name: "Carte" });
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(width);
}

test("la carte est dans le menu ; chaque boutique a celles de Bordeciel et de Bruma, préchargées", async ({ page }) => {
  // A shop opened today has it, as the comptoir.
  const shop = await openShop(page, uniqueName("Carte de Lomone"));
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Carte" }).click();
  await expect(page).toHaveURL(`${shop}/carte`);
  await expect(page.getByRole("heading", { name: "Carte", level: 1 })).toBeVisible();
  await expectMapDrawn(page, 3150);
  await expect(page.getByTestId("carte").getByRole("img", { name: "Carte" })).toHaveAttribute("src", "/cartes/bordeciel.png");
  const tabs = page.getByRole("navigation", { name: "Cartes de la boutique" });
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma"]);
  await tabs.getByRole("link", { name: "Bruma" }).click();
  await expectMapDrawn(page, 1664);
  await expect(page.getByTestId("carte").getByRole("img", { name: "Carte" })).toHaveAttribute("src", "/cartes/bruma.jpg");

  await page.goto(`${COMPTOIR}/carte`);
  await expectMapDrawn(page, 3150);
  await expect(tabs.getByRole("link", { name: "Bruma", exact: true })).toBeVisible();
});

test("la carte prend toute la fenêtre, du menu aux bords de l'écran, sous le titre, ses onglets et son bouton", async ({ page }) => {
  await loginAsGerant(page);
  for (const [width, height] of [
    [1280, 800],
    [1700, 1000],
    [1024, 700],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${COMPTOIR}/carte`);
    await expect(page.getByRole("heading", { name: "Carte", level: 1 })).toBeVisible();
    // No header on this page: neither its four actions nor the member's name.
    await expect(page.getByRole("navigation", { name: "Inscrire au registre" })).toBeHidden();
    await expect(page.getByTestId("member-name")).toBeHidden();
    // The maps' tabs beside « Déposer du stock », on the title's line.
    const title = (await page.getByRole("heading", { name: "Carte", level: 1 }).boundingBox())!;
    const tab = (await page.getByRole("navigation", { name: "Cartes de la boutique" }).getByRole("link", { name: "Bruma" }).boundingBox())!;
    const stockButton = (await page.getByRole("region", { name: "La carte" }).getByRole("link", { name: "Déposer du stock" }).boundingBox())!;
    const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
    expect(Math.abs(middle(tab) - middle(stockButton))).toBeLessThan(4);
    expect(Math.abs(middle(title) - middle(stockButton))).toBeLessThan(8);
    expect(stockButton.x).toBeGreaterThan(tab.x + tab.width);
    // The map touches the menu, the right edge (its scrollbar) and the bottom of the window, right under that bar.
    const screen = await page.evaluate(() => ({ width: document.body.getBoundingClientRect().right, height: window.innerHeight }));
    const menu = (await page.locator(".sidebar").boundingBox())!;
    const map = (await page.getByTestId("carte").boundingBox())!;
    expect(Math.round(map.x)).toBe(Math.round(menu.x + menu.width));
    expect(Math.round(map.x + map.width)).toBe(screen.width);
    expect(Math.round(map.y + map.height)).toBe(screen.height);
    const filter = (await page.getByRole("combobox", { name: "Points montrés" }).boundingBox())!;
    expect(map.y).toBeLessThan(Math.max(stockButton.y + stockButton.height, filter.y + filter.height) + 20);
    // It opens filling its frame, the frame's shape being close to the image's.
    const image = (await page.getByTestId("carte").getByRole("img", { name: "Carte" }).boundingBox())!;
    expect(image.x).toBeLessThanOrEqual(map.x + 1);
    expect(image.y).toBeLessThanOrEqual(map.y + 1);
    expect(image.x + image.width).toBeGreaterThanOrEqual(map.x + map.width - 1);
    expect(image.y + image.height).toBeGreaterThanOrEqual(map.y + map.height - 1);
    // The forms follow below, a scroll away.
    await page.getByText("Nouvelle carte").scrollIntoViewIfNeeded();
    await expect(page.getByText("Nouvelle carte")).toBeInViewport();
  }
  // A window far taller than the image is wide: the whole image, inside the frame.
  await page.setViewportSize({ width: 900, height: 1100 });
  await page.goto(`${COMPTOIR}/carte`);
  await expectMapDrawn(page, 3150);
  const frame = (await page.getByTestId("carte").boundingBox())!;
  await expect
    .poll(async () => (await page.getByTestId("carte").getByRole("img", { name: "Carte" }).boundingBox())!.height)
    .toBeLessThan(frame.height - 100);
  const whole = (await page.getByTestId("carte").getByRole("img", { name: "Carte" }).boundingBox())!;
  expect(whole.x).toBeGreaterThanOrEqual(frame.x - 1);
  expect(whole.x + whole.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
});

test("en rentrant de chasse, un membre dépose sa récolte depuis la barre de la carte, en entrée de stock ; « Modifier la carte » est par-dessus la carte", async ({ browser }) => {
  const { page } = await newEmployeePage(browser, "pisteur");
  await page.goto(`${COMPTOIR}/carte`);
  await expectMapDrawn(page, 3150);
  const bar = page.getByRole("region", { name: "La carte" });
  const stock = bar.getByRole("link", { name: "Déposer du stock" });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const map = (await page.getByTestId("carte").boundingBox())!;
    const link = (await stock.boundingBox())!;
    const help = (await bar.getByText(/Un lieu manque ou te semble faux \? Corrige-le\./).boundingBox())!;
    // « Déposer du stock » in the bar, with its whole name, before the help.
    await expect(stock).toHaveText("Déposer du stock", { useInnerText: true });
    expect(link.y + link.height).toBeLessThanOrEqual(map.y);
    expect(link.x + link.width < help.x || link.y + link.height <= help.y).toBe(true);
    // « Modifier la carte » over the map, at its top right.
    for (const name of ["Modifier la carte", "Verrouiller la carte"]) {
      const button = page.getByRole("button", { name });
      if (name === "Verrouiller la carte") await page.getByRole("button", { name: "Modifier la carte" }).click();
      const box = (await button.boundingBox())!;
      // Unlocking changes the help, not the height of the bar: the map stays put.
      expect((await page.getByTestId("carte").boundingBox())!.y).toBe(map.y);
      expect(box.y).toBeGreaterThan(map.y);
      expect(box.y + box.height).toBeLessThan(map.y + 50);
      // Small, as « Déposer du stock ».
      expect(box.height).toBeLessThanOrEqual(link.height + 1);
      expect(box.x + box.width).toBeLessThan(map.x + map.width);
      expect(box.x + box.width).toBeGreaterThan(map.x + map.width - 30);
    }
    await page.getByRole("button", { name: "Verrouiller la carte" }).click();
    if (width === 1280) {
      // The bar keeps one line.
      const filter = (await bar.getByRole("combobox", { name: "Points montrés" }).boundingBox())!;
      expect(Math.abs(filter.y + filter.height / 2 - (link.y + link.height / 2))).toBeLessThan(4);
    }
  }
  await stock.click();
  await expect(page.getByRole("heading", { level: 1, name: "Mouvement de stock" })).toBeVisible();
  // The spoils come in: « Déposer du stock » is already picked.
  const form = page.getByRole("region", { name: "Inscrire un mouvement de stock" });
  await expect(form.getByRole("radio", { name: "Déposer du stock" })).toBeChecked();
  await expect(form.getByRole("radio", { name: "Sortir du stock" })).not.toBeChecked();
});

test("une boutique ajoute une carte, la renomme, change son image et la supprime", async ({ page }) => {
  const shop = await openShop(page, uniqueName("Cartes de Solitude"));
  await page.goto(`${shop}/carte`);
  const tabs = page.getByRole("navigation", { name: "Cartes de la boutique" });
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma"]);

  await page.getByText("Nouvelle carte").click();
  await page.getByLabel("Nom de la carte").last().fill("Solitude");
  await page.getByLabel("Image de la carte").setInputFiles(MAP_IMAGE);
  await expect(page.getByText("Prête : 1600 × 1100 pixels.")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter la carte" }).click();
  await expect(page).toHaveURL(new RegExp(`${shop}/carte/\\d+$`));
  await expectMapDrawn(page, 1600);
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma", "Solitude"]);
  await expect(tabs.getByRole("link", { name: "Solitude" })).toHaveAttribute("aria-current", "page");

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
  await page.getByLabel("Nom de la carte").first().fill("Solitude et ses environs");
  await page.getByLabel("Nouvelle image (facultative)").setInputFiles(MAP_IMAGE);
  await expect(page.getByText("Prête : 1600 × 1100 pixels.")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer la carte" }).click();
  await expect(page.getByText("Carte enregistrée.")).toBeVisible();
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma", "Solitude et ses environs"]);
  await expect(page.getByTestId("carte").getByRole("img", { name: "Carte" })).not.toHaveAttribute("src", src);

  // Removed, after saying yes: back to the first map.
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer la carte" }).click();
  await expect(page).toHaveURL(`${shop}/carte`);
  await expect(tabs.getByRole("link")).toHaveText(["Bordeciel", "Bruma"]);
  await expectMapDrawn(page, 3150);
});

test("un employé pose un point sur la carte, le modifie, le déplace et le retire, sans quitter la carte", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte de chasse"));
  const { page } = await newEmployeePage(browser, "faendal");
  const spot = uniqueName("Tanière du col");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);

  // A click on the map opens a card over it, at the new pin.
  await clickMap(page, 0.5, 0.5);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  await expect(page.getByRole("button", { name: "Nouveau point" })).toBeVisible();
  await card.getByLabel("Nom du point").fill(spot);
  await pickCreature(card, "smilodon des n", "Smilodon des neiges");
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${spot} · Smilodon des neiges » est sur la carte.`);
  await expect(card).toHaveCount(0);
  const marker = pin(page, `${spot} · Smilodon des neiges`);
  await expect(marker).toBeVisible();

  // The next new point takes the creature of the last one.
  await clickMap(page, 0.7, 0.7);
  await expect(page.getByRole("dialog", { name: "Nouveau point" }).getByLabel("Créature ou lieu", { exact: true })).toHaveValue("Smilodon des neiges");
  await page.getByRole("dialog", { name: "Nouveau point" }).getByRole("button", { name: "Fermer" }).click();

  // Dragged elsewhere: saved at once, without opening it.
  // The mouse reaches only what is on screen: other tests' maps can push the map down.
  await marker.scrollIntoViewIfNeeded();
  const before = (await marker.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y - 60, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toHaveText(`« ${spot} · Smilodon des neiges » est déplacé.`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expectMapDrawn(page, 1600);
  await unlock(page);
  expect((await marker.boundingBox())!.x).toBeLessThan(before.x - 40);

  // A click on its pin opens it: renamed and reclassed.
  await marker.click();
  const editing = page.getByRole("dialog", { name: `${spot} · Smilodon des neiges` });
  await expect(editing.getByLabel("Nom (facultatif)")).toHaveValue(spot);
  await expect(editing).toContainText("Posé par");
  const renamed = uniqueName("Grotte aux ours");
  await editing.getByLabel("Nom (facultatif)").fill(renamed);
  await pickCreature(editing, "cavernes", "🐻 Ours des cavernes");
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Point enregistré.");
  const moved = pin(page, `${renamed} · Ours des cavernes`);
  await expect(moved).toBeVisible();
  expect((await moved.boundingBox())!.x).toBeLessThan(before.x - 40);

  // Removed, after saying yes.
  await pin(page, `${renamed} · Ours des cavernes`).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("dialog", { name: `${renamed} · Ours des cavernes` }).getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${renamed} · Ours des cavernes » est retiré de la carte.`);
  await expect(pin(page, `${renamed} · Ours des cavernes`)).toHaveCount(0);

  // A click beside an open point closes its card without placing a new one.
  await clickMap(page, 0.3, 0.3);
  await page.getByRole("dialog", { name: "Nouveau point" }).getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("button", { name: "Nouveau point" })).toHaveCount(0);
});

test("la carte s'ouvre verrouillée : on la zoome et la fait glisser, sans rien changer par erreur", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte verrouillée"));
  const lair = uniqueName("Repaire");
  await createMapPoints(GERANT.username, mapId, [[lair, "Ours", 0.5, 0.5]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  // The bar counts the map's points before its help.
  await expect(page.getByText("1 point. Un lieu manque ou te semble faux ? Corrige-le.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Modifier la carte" })).toBeVisible();
  const marker = pin(page, `${lair} · Ours`);

  // A click places nothing, and says beside it, for a moment, that the map is locked.
  await clickMap(page, 0.3, 0.3);
  await expect(page.getByRole("status").filter({ hasText: "Déverrouiller la carte" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Déverrouiller la carte" })).toHaveCount(0);
  // A pin opens only the card saying who put it, and doesn't move when dragged.
  await marker.click();
  await expect(page.getByTestId("carte").getByText(`${lair} · Ours`, { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: `${lair} · Ours` })).toHaveText(new RegExp(`Posé par ${GERANT.name}\\. Modifier$`));
  await expect(page.getByRole("dialog").getByRole("button", { name: "Enregistrer" })).toHaveCount(0);
  // The mouse reaches only what is on screen: other tests' maps can push the map down.
  await marker.scrollIntoViewIfNeeded();
  const before = (await marker.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y - 60, { steps: 8 });
  await page.mouse.up();
  await page.reload();
  await expectMapDrawn(page, 1600);
  // Within a pixel: the map opens at a zoom that fills its frame, not a round one.
  await expect.poll(async () => Math.abs((await marker.boundingBox())!.x - before.x)).toBeLessThan(2);

  // Beside the image too; by the frame's edge, it stays inside it; unlocking takes it away at once.
  await clickMap(page, 0.01, 0.5);
  await expect(page.getByRole("status").filter({ hasText: "Déverrouiller la carte" })).toBeVisible();
  await clickMap(page, 0.98, 0.97);
  const hint = page.getByRole("status").filter({ hasText: "Déverrouiller la carte" });
  const box = (await hint.boundingBox())!;
  const frame = (await page.getByTestId("carte").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
  expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
  await unlock(page);
  await expect(hint).toHaveCount(0);
  // Unlocked, a click beside the image places nothing. The map opens filling its frame: zoomed out, the image leaves room beside it.
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await expect(async () => {
    await zoomOut.click();
    await expect(zoomOut).toHaveClass(/leaflet-disabled/, { timeout: 1000 });
  }).toPass();
  await clickMap(page, 0.01, 0.5);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Unlocked, it changes; locked again, its open card closes.
  await marker.click();
  await expect(page.getByRole("dialog", { name: `${lair} · Ours` })).toBeVisible();
  await page.getByRole("button", { name: "Verrouiller la carte" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await clickMap(page, 0.3, 0.3);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("sur la carte verrouillée, un clic sur un point dit qui l'a posé et ses deux derniers contributeurs", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des contributeurs"));
  const lair = uniqueName("Antre");
  await createMapPoints(GERANT.username, mapId, [[lair, "Ours", 0.5, 0.5]]);
  const title = `${lair} · Ours`;

  /** Opens the map as a member, locked, and the card of the point. */
  async function pointCard(page: Page) {
    await page.goto(`${COMPTOIR}/carte/${mapId}`);
    await expectMapDrawn(page, 1600);
    await pin(page, title).click();
    return page.getByRole("dialog", { name: title });
  }

  // Nobody else changed it yet: only its author.
  const first = await newEmployeePage(browser, "brenuin");
  const card = await pointCard(first.page);
  await expect(card).toHaveText(new RegExp(`Posé par ${GERANT.name}\\. Modifier$`));
  await expect(card).not.toContainText("Modifié par");

  // Three members change it, its author too, who isn't a contributor; then the first one again.
  const second = await newEmployeePage(browser, "camilla");
  const third = await newEmployeePage(browser, "ysolda");
  const author = await (await browser.newContext()).newPage();
  await loginAsGerant(author);
  for (const page of [first.page, second.page, third.page, author, first.page]) {
    await page.goto(`${COMPTOIR}/carte/${mapId}`);
    await expectMapDrawn(page, 1600);
    await unlock(page);
    await pin(page, title).click();
    await page.getByRole("dialog", { name: title }).getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status")).toHaveText("Point enregistré.");
  }

  // Its two latest contributors, latest first, on the locked map and in the card that changes it.
  await expect(await pointCard(second.page)).toHaveText(new RegExp(`Posé par ${GERANT.name}\\.Modifié par ${first.username} et ${third.username}\\. Modifier$`));
  await unlock(second.page);
  await pin(second.page, title).click();
  await expect(second.page.getByRole("dialog", { name: title })).toContainText(`Modifié par ${first.username} et ${third.username}.`);

  // A click beside it closes the card.
  const locked = await pointCard(third.page);
  await expect(locked).toBeVisible();
  await clickMap(third.page, 0.2, 0.2);
  await expect(locked).toHaveCount(0);
});

test("sur la carte verrouillée, « Modifier » dans la fiche d'un point la déverrouille et ouvre ce point à modifier", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte à corriger"));
  const lair = uniqueName("Tanière");
  await createMapPoints(GERANT.username, mapId, [[lair, "Ours", 0.5, 0.5]]);
  const title = `${lair} · Ours`;
  // Any member, not only a gérant.
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);

  await pin(page, title).click();
  const card = page.getByRole("dialog", { name: title });
  await card.getByRole("button", { name: "Modifier", exact: true }).click();

  // Unlocked, with the card that changes this point open.
  await expect(page.getByRole("button", { name: "Verrouiller la carte" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Enregistrer" })).toBeVisible();
  await card.getByLabel("Nombre").fill("4");
  await card.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Point enregistré.");
  await expect(pin(page, `${lair} · 4 × Ours`)).toBeVisible();
});

test("sur un petit téléphone, le lien « Déverrouiller la carte » reste dans le cadre où qu'on clique", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte de poche"));
  await page.setViewportSize({ width: 320, height: 700 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  // The CI's fonts are wider than a session's.
  await page.addStyleTag({ content: "body, button { letter-spacing: 0.08em; }" });
  const hint = page.getByRole("status").filter({ hasText: "Déverrouiller la carte" });
  const frame = (await page.getByTestId("carte").boundingBox())!;
  for (const x of [0.03, 0.4, 0.5, 0.6, 0.97]) {
    await clickMap(page, x, 0.5);
    await expect(hint).toBeVisible();
    const box = (await hint.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
  }
});

test("sur la carte verrouillée, le lien « Déverrouiller la carte » sous le clic la déverrouille", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte à ouvrir"));
  await page.clock.install();
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await clickMap(page, 0.3, 0.3);
  const hint = page.getByRole("button", { name: "Déverrouiller la carte" });
  await expect(hint).toBeVisible();

  // The pointer on the message keeps it there, however long it takes to click.
  await hint.hover();
  await page.clock.runFor(5000);
  await expect(hint).toBeVisible();
  await hint.click();
  await expect(page.getByRole("button", { name: "Verrouiller la carte" })).toBeVisible();
  await expect(hint).toHaveCount(0);

  // Unlocked, a click on the map places a new point.
  await clickMap(page, 0.3, 0.3);
  await expect(page.getByRole("dialog", { name: "Nouveau point" })).toBeVisible();
});

test("la carte déverrouillée se verrouille seule après cinq minutes sans activité", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte oubliée"));
  const lair = uniqueName("Repaire");
  await createMapPoints(GERANT.username, mapId, [[lair, "Ours", 0.5, 0.5]]);
  await page.clock.install();
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await pin(page, `${lair} · Ours`).click();
  await expect(page.getByRole("dialog", { name: `${lair} · Ours` })).toBeVisible();

  // Something done on the page puts the lock off again.
  await page.clock.runFor("04:00");
  await page.getByRole("dialog", { name: `${lair} · Ours` }).getByLabel("Nom (facultatif)").click();
  await page.clock.runFor("04:00");
  await expect(page.getByRole("button", { name: "Verrouiller la carte" })).toBeVisible();

  // Then nothing for five minutes: locked, its card closed.
  await page.clock.runFor("05:10");
  await expect(page.getByRole("button", { name: "Modifier la carte" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Carte verrouillée après 5 minutes sans activité.");
});

test("le spectre de glace et les atronachs sont dans la liste des créatures", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des daedra"));
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  // A click before Leaflet has drawn the map lands on an empty frame and places nothing.
  await expectMapDrawn(page, 1600);
  await unlock(page);

  await clickMap(page, 0.6, 0.3);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("atronach");
  for (const atronach of ["🔥 Atronach de flammes", "❄️ Atronach de givre", "⚡ Atronach de foudre"]) {
    await expect(card.getByRole("option", { name: atronach, exact: true })).toBeVisible();
  }
  await pickCreature(card, "spectre", "👻 Spectre de glace");
  await card.getByLabel("Nombre").fill("2");
  await card.getByLabel("Nombre").press("Enter");
  await expect(pin(page, "2 × Spectre de glace")).toBeVisible();
});

test("les trolls, le spriggan, les machines dwemer, le ragnard carbonisé et les bêtes des neiges ont leur dessin, dans la liste, le filtre et sur la carte ; un membre la donne à une créature", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des trolls"));
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);

  // In the list of the field: the drawing in place of an emoji, the names aligned with the others.
  await clickMap(page, 0.5, 0.5);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("tr");
  const troll = card.getByRole("option", { name: "Troll", exact: true });
  const frost = card.getByRole("option", { name: "Troll des glaces", exact: true });
  const wraith = card.getByRole("option", { name: "👻 Spectre de glace", exact: true });
  for (const option of [troll, frost]) {
    await expect(option.locator("svg")).toBeVisible();
    await expect(option).not.toContainText("👹");
  }
  expect(await nameStart(troll)).toBeCloseTo(await nameStart(wraith), 0);
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("spri");
  const spriggan = card.getByRole("option", { name: "Spriggan", exact: true });
  await expect(spriggan.locator("svg")).toBeVisible();
  await expect(spriggan).not.toContainText("🌿");
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("dwem");
  const dwemer = card.getByRole("option", { name: "Machines dwemer", exact: true });
  await expect(dwemer.locator("svg")).toBeVisible();
  await expect(dwemer).not.toContainText(":dwemer:");
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("carbon");
  const burnt = card.getByRole("option", { name: "Ragnard carbonisé", exact: true });
  await expect(burnt.locator("svg")).toBeVisible();
  await expect(burnt).not.toContainText(":ragnard-carbonise:");
  // The wolf in a darker grey, the snow beasts in white fur; the vale sabre cat, a leopard.
  for (const [typed, name] of [["loup", "Loup"], ["loup des", "Loup des glaces"], ["smilodon des n", "Smilodon des neiges"], ["renard des", "Renard des neiges"]]) {
    await card.getByLabel("Créature ou lieu", { exact: true }).fill(typed);
    const beast = card.getByRole("option", { name, exact: true });
    await expect(beast.locator("svg")).toBeVisible();
    await expect(beast).not.toContainText(":");
  }
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("vallées");
  await expect(card.getByRole("option", { name: "🐆 Smilodon des vallées", exact: true })).toBeVisible();
  await pickCreature(card, "glaces", "Troll des glaces");
  await card.getByLabel("Nombre").fill("2");
  await card.getByLabel("Nombre").press("Enter");

  // On the map and in the filter.
  const point = pin(page, "2 × Troll des glaces");
  await expect(point.locator("svg")).toBeVisible();
  await expect(point).toContainText("2");
  await page.getByRole("combobox", { name: "Points montrés" }).click();
  const frostOption = page.getByRole("listbox", { name: "Points montrés" }).getByRole("option", { name: "Troll des glaces (1)" });
  await expect(frostOption).toBeVisible();
  await expect(frostOption.locator("svg")).toBeVisible();
  await page.keyboard.press("Escape");

  // A member gives it to a creature by its code, as Discord writes its emojis; an unknown code is refused.
  await page.getByRole("button", { name: /^Créatures \(\d+\)$/ }).click();
  const beast = uniqueName("Troll des cavernes");
  await page.getByLabel("Emoji de la nouvelle créature").fill(":dragon:");
  await page.getByLabel("Nom de la nouvelle créature").fill(beast);
  await page.getByRole("button", { name: "Ajouter la créature" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "dessin" })).toHaveText("Aucun dessin ne s'appelle :dragon:.");
  await page.getByLabel("Emoji de la nouvelle créature").fill(":troll-des-glaces:");
  await page.getByLabel("Groupe de la nouvelle créature").selectOption("Monstres");
  await page.getByRole("button", { name: "Ajouter la créature" }).click();
  await expect(page.getByRole("status").filter({ hasText: "dans la liste" })).toHaveText(`« ${beast} » est dans la liste.`);
  const line = page.getByRole("region", { name: "Monstres" }).getByRole("listitem").filter({ hasText: beast });
  await expect(line.locator(".creature-line-name svg")).toBeVisible();
  await expect(line).not.toContainText(":troll");

  // Its drawing kept when it changes group.
  await page.getByRole("button", { name: `Modifier ${beast}` }).click();
  await expect(page.getByLabel(`Emoji de ${beast}`)).toHaveValue(":troll-des-glaces:");
  await page.getByLabel(`Groupe de ${beast}`).selectOption("Animaux");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  const moved = page.getByRole("region", { name: "Animaux" }).getByRole("listitem").filter({ hasText: beast });
  await expect(moved.locator(".creature-line-name svg")).toBeVisible();
});

test("un point est une créature avec leur nombre, sans nom, ou un nom sans créature", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des troupeaux"));
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);

  // A new point starts on its creature, the first thing picked; with none, nothing is counted.
  await clickMap(page, 0.3, 0.4);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  // Nothing picked yet: the field says what to pick, « Autre » is only in its list.
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toBeFocused();
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toHaveValue("");
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toHaveAttribute(
    "placeholder",
    "Sélectionner une créature",
  );
  await expect(card.getByRole("listbox")).toHaveCount(0);
  await expect(card.getByLabel("Nom du point")).toBeVisible();
  await expect(card.getByLabel("Nombre")).toHaveCount(0);

  // A creature picked: how many is typed straight away, Enter adds it, no name needed.
  await pickCreature(card, "mamm", "🦣 Mammouth");
  await expect(card.getByLabel("Nombre")).toBeFocused();
  await expect(card.getByLabel("Nom (facultatif)")).toHaveValue("");
  await card.getByLabel("Nombre").fill("3");
  await card.getByLabel("Nombre").press("Enter");
  await expect(page.getByRole("status")).toHaveText("« 3 × Mammouth » est sur la carte.");
  const herd = pin(page, "3 × Mammouth");
  await expect(herd).toBeVisible();
  await expect(herd).toContainText("3");

  // The next point keeps the creature, and still starts on it: Tab, the count, Enter.
  await clickMap(page, 0.6, 0.6);
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toHaveValue("🦣 Mammouth");
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toBeFocused();
  await card.getByLabel("Créature ou lieu", { exact: true }).press("Tab");
  await expect(card.getByLabel("Nombre")).toBeFocused();
  // The same creature picked again from its list: the cursor still goes to the count.
  await pickCreature(card, "mamm", "🦣 Mammouth");
  await expect(card.getByLabel("Nombre")).toBeFocused();
  // Typed again, Tab keeps it and goes to the count, not past it.
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("mamm");
  await card.getByLabel("Créature ou lieu", { exact: true }).press("Tab");
  await expect(card.getByLabel("Nombre")).toBeFocused();
  await card.getByLabel("Nombre").press("Enter");
  await expect(page.getByRole("status")).toHaveText("« Mammouth » est sur la carte.");
  await expect(pin(page, "Mammouth")).toBeVisible();

  // Counted again on its card; the count survives a reload.
  await herd.click();
  const editing = page.getByRole("dialog", { name: "3 × Mammouth" });
  await expect(editing.getByLabel("Nombre")).toHaveValue("3");
  await editing.getByLabel("Nombre").fill("5");
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Point enregistré.");
  await page.reload();
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await expect(pin(page, "5 × Mammouth")).toContainText("5");

  // Back to no creature: the count goes, and a name is needed.
  await pin(page, "5 × Mammouth").click();
  const counted = page.getByRole("dialog", { name: "5 × Mammouth" });
  await pickCreature(counted, "autre", "📍 Autre");
  await expect(counted.getByLabel("Nombre")).toHaveCount(0);
  const camp = uniqueName("Campement");
  await counted.getByLabel("Nom du point").fill(camp);
  await counted.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pin(page, camp)).toBeVisible();
  await expect(pin(page, camp)).not.toContainText("5");
});

test("les membres gèrent la liste des créatures de la boutique, et un point garde sa place sans la sienne", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte du bestiaire"));
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await page.getByRole("button", { name: /^Créatures \(\d+\)$/ }).click();

  // A name the list already has is refused.
  await page.getByLabel("Emoji de la nouvelle créature").fill("🦭");
  await page.getByLabel("Nom de la nouvelle créature").fill("horqueur");
  await page.getByRole("button", { name: "Ajouter la créature" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "La liste a déjà" })).toHaveText("La liste a déjà une créature « horqueur ».");

  // Added, with its emoji and group; the form empties.
  const beast = uniqueName("Licorne");
  await page.getByLabel("Emoji de la nouvelle créature").fill("🦄");
  await page.getByLabel("Nom de la nouvelle créature").fill(beast);
  await page.getByLabel("Groupe de la nouvelle créature").selectOption("Monstres");
  await page.getByRole("button", { name: "Ajouter la créature" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${beast} » est dans la liste.`);
  await expect(page.getByLabel("Nom de la nouvelle créature")).toHaveValue("");
  await expect(page.getByRole("region", { name: "Monstres" }).getByText(beast)).toBeVisible();

  // At once in the card of a new point.
  await clickMap(page, 0.4, 0.4);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  await pickCreature(card, beast.slice(0, 8), `🦄 ${beast}`);
  await card.getByLabel("Nombre").fill("2");
  await card.getByLabel("Nom (facultatif)").fill("Bois sacré");
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(pin(page, `Bois sacré · 2 × ${beast}`)).toContainText("🦄");
  // And one with no name: the creature names it.
  await clickMap(page, 0.7, 0.3);
  await card.getByLabel("Nombre").fill("4");
  await card.getByLabel("Nombre").press("Enter");
  await expect(pin(page, `4 × ${beast}`)).toBeVisible();

  // Renamed, with another emoji: its point follows.
  const renamed = uniqueName("Licorne noire");
  await page.getByRole("button", { name: `Modifier ${beast}` }).click();
  await page.getByLabel(`Emoji de ${beast}`).fill("🐴");
  await page.getByLabel(`Nom de ${beast}`).fill(renamed);
  await page.getByLabel(`Nom de ${beast}`).press("Enter");
  await expect(pin(page, `Bois sacré · 2 × ${renamed}`)).toContainText("🐴");

  // Removed, after saying yes: its points go to « Autre ».
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe(`Retirer « ${renamed} » de la liste ? Ses 2 points passent en « Autre ».`);
    void dialog.accept();
  });
  await page.getByRole("button", { name: `Supprimer ${renamed}` }).click();
  await expect(page.getByRole("button", { name: `Modifier ${renamed}` })).toHaveCount(0);
  await expect(pin(page, "Bois sacré")).toContainText("📍");
  await expect(pin(page, "Bois sacré")).not.toContainText("2");
  // The one it named takes its name, and is still saved as any other.
  await pin(page, renamed).click();
  await page.getByRole("dialog", { name: renamed }).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Point enregistré." })).toBeVisible();

  // The next new point no longer takes the removed creature.
  await clickMap(page, 0.6, 0.6);
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toHaveValue("");
  await expect(card.getByPlaceholder("Sélectionner une créature")).toBeFocused();
  await expect(card.getByLabel("Nom du point")).toBeVisible();
  await expect(card.getByLabel("Nombre")).toHaveCount(0);
});

test("un membre place un lieu, choisi dans la liste des créatures, avec son symbole et son nom à côté", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des lieux"));
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);

  // A named cave: its name shows beside its symbol, without hovering.
  await clickMap(page, 0.3, 0.4);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  const cave = uniqueName("Grotte des Os");
  // Each place shows its symbol in the list, its name lined up with the creatures'.
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("or");
  const fort = card.getByRole("option", { name: "Fort", exact: true });
  const horker = card.getByRole("option", { name: "🦭 Horqueur", exact: true });
  await expect(fort.locator("svg")).toBeVisible();
  expect(Math.abs((await nameStart(fort)) - (await nameStart(horker)))).toBeLessThan(1);
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("grot");
  await card.getByRole("option", { name: "Grotte", exact: true }).click();
  // A place counts no creatures.
  await expect(card.getByLabel("Nombre")).toHaveCount(0);
  await card.getByLabel("Nom (facultatif)").fill(cave);
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${cave} » est sur la carte.`);
  const marker = pin(page, cave);
  await expect(marker.locator("svg")).toBeVisible();
  await expect(page.getByTestId("carte").getByText(cave, { exact: true })).toBeVisible();

  // A barrow with no name is called after its kind.
  await clickMap(page, 0.6, 0.6);
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("tertre");
  await card.getByLabel("Créature ou lieu", { exact: true }).press("Enter");
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(pin(page, "Tertre")).toBeVisible();

  // A ship is a place too, with its own symbol.
  await clickMap(page, 0.45, 0.7);
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("bat");
  await card.getByRole("option", { name: "Bateau", exact: true }).click();
  await expect(card.getByLabel("Nombre")).toHaveCount(0);
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(pin(page, "Bateau").locator("svg")).toBeVisible();

  // Its card changes its kind; it stays after a reload.
  await marker.click();
  const editing = page.getByRole("dialog", { name: cave });
  await expect(editing.getByLabel("Créature ou lieu", { exact: true })).toHaveValue("Grotte");
  await editing.getByLabel("Créature ou lieu", { exact: true }).fill("mine");
  await editing.getByRole("option", { name: "Mine", exact: true }).click();
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  // Saved before the reload, which would otherwise cut it short.
  await expect(page.getByRole("status").filter({ hasText: "Point enregistré." })).toBeVisible();
  await page.reload();
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await pin(page, cave).click();
  await expect(page.getByRole("dialog", { name: cave }).getByLabel("Créature ou lieu", { exact: true })).toHaveValue("Mine");
  await page.getByRole("dialog", { name: cave }).getByRole("button", { name: "Fermer" }).click();

  // Dragged elsewhere, it keeps its kind.
  // The mouse reaches only what is on screen: other tests' maps can push the map down.
  await marker.scrollIntoViewIfNeeded();
  const before = (await marker.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y - 60, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toHaveText(`« ${cave} » est déplacé.`);
  await page.reload();
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await expect(marker.locator("svg")).toBeVisible();

  // « Autre » makes it a plain point again.
  await marker.click();
  const plain = page.getByRole("dialog", { name: cave });
  await expect(plain.getByLabel("Créature ou lieu", { exact: true })).toHaveValue("Mine");
  await plain.getByLabel("Créature ou lieu", { exact: true }).fill("autre");
  await plain.getByRole("option", { name: "📍 Autre", exact: true }).click();
  await plain.getByRole("button", { name: "Enregistrer" }).click();
  await expect(marker).toContainText("📍");
  await expect(marker.locator("svg")).toHaveCount(0);

  // A point with no name, creature or place is refused.
  await clickMap(page, 0.7, 0.3);
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(card.getByLabel("Nom du point")).toBeFocused();
});

test("une grotte liste ses créatures avec leur nombre ; le filtre d'une créature montre les grottes qui en ont", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des grottes"));
  const den = uniqueName("Col des smilodons");
  await createMapPoints(GERANT.username, mapId, [[den, "Smilodon", 0.75, 0.6]]);
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);

  // A cave: its creatures are added in its card, each found by typing, with its count.
  // At the middle of the frame, on the image however many maps' tabs make the bar above it taller.
  await clickMap(page, 0.5, 0.5);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  const cave = uniqueName("Grotte des Os");
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("grot");
  await card.getByRole("option", { name: "Grotte", exact: true }).click();
  await card.getByLabel("Nom (facultatif)").fill(cave);
  await card.getByLabel("Ajouter une créature").fill("smilo");
  await card.getByRole("option", { name: "🐅 Smilodon", exact: true }).click();
  await expect(card.getByRole("spinbutton", { name: "Smilodon", exact: true })).toBeFocused();
  await card.getByRole("spinbutton", { name: "Smilodon", exact: true }).fill("3");
  await card.getByLabel("Ajouter une créature").fill("squel");
  await card.getByLabel("Ajouter une créature").press("Enter");
  await card.getByRole("spinbutton", { name: "Squelette", exact: true }).fill("8");
  await card.getByLabel("Ajouter une créature").fill("loup");
  await card.getByRole("option", { name: "Loup", exact: true }).click();
  // A creature added by mistake leaves by its cross.
  await card.getByRole("button", { name: "Retirer Loup" }).click();
  await expect(card.getByRole("spinbutton", { name: "Loup", exact: true })).toHaveCount(0);
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${cave} » est sur la carte.`);

  // On the map, the cave counts them all on its symbol; its hover lists them under its name.
  const marker = pin(page, `${cave} : 3 × Smilodon, 8 × Squelette`);
  await expect(marker.locator(".map-place-count")).toHaveText("11");
  const label = page.getByTestId("carte").locator(".map-place-label").filter({ hasText: cave });
  await expect(label).toHaveText(cave);
  await marker.hover();
  await expect(label).toHaveText(`${cave}3 × Smilodon8 × Squelette`);

  // Locked, a click on it (no hover on a phone) lists them in its card.
  await page.getByRole("button", { name: "Verrouiller la carte" }).click();
  await marker.click();
  const info = page.getByRole("dialog", { name: cave });
  await expect(info.getByRole("list", { name: "Créatures du lieu" }).getByRole("listitem")).toHaveText(["🐅3Smilodon", "💀8Squelette"]);
  await info.getByRole("button", { name: "Fermer" }).click();

  // The smilodons' filter counts the cave, and shows it with its smilodons beside it, without its skeletons.
  const filter = page.getByRole("combobox", { name: "Points montrés" });
  await filter.click();
  const list = page.getByRole("listbox", { name: "Points montrés" });
  await list.getByRole("option", { name: "🐅 Smilodon (2)" }).click();
  await page.keyboard.press("Escape");
  await expect(pin(page, `${den} · Smilodon`)).toBeVisible();
  await expect(marker.locator(".map-place-dweller")).toHaveText(["🐅3"]);
  await expect(marker.locator(".map-place-count")).toHaveCount(0);
  await filter.click();
  await list.getByRole("option", { name: "🐅 Smilodon (2)" }).click();
  await list.getByRole("option", { name: "💀 Squelette (1)" }).click();
  await page.keyboard.press("Escape");
  await expect(pin(page, `${den} · Smilodon`)).toHaveCount(0);
  await expect(marker.locator(".map-place-dweller")).toHaveText(["💀8"]);
  await filter.click();
  await page.getByRole("option", { name: "Tout montrer" }).click();
  await page.keyboard.press("Escape");

  // Dragged elsewhere, it keeps its creatures; its card changes them.
  await unlock(page);
  await marker.scrollIntoViewIfNeeded();
  const before = (await marker.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + 80, before.y - 60, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toHaveText(`« ${cave} » est déplacé.`);
  await page.reload();
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await marker.click();
  const editing = page.getByRole("dialog", { name: cave });
  await expect(editing.getByRole("spinbutton", { name: "Smilodon", exact: true })).toHaveValue("3");
  await editing.getByRole("button", { name: "Retirer Smilodon" }).click();
  await editing.getByRole("spinbutton", { name: "Squelette", exact: true }).fill("5");
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pin(page, `${cave} : 5 × Squelette`).locator(".map-place-count")).toHaveText("5");

  // Made a creature, it loses them: a cave again, it lists none.
  await pin(page, `${cave} : 5 × Squelette`).click();
  await pickCreature(editing, "loup", "Loup");
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pin(page, `${cave} · Loup`)).toBeVisible();
  await pin(page, `${cave} · Loup`).click();
  await editing.getByLabel("Créature ou lieu", { exact: true }).fill("grot");
  await editing.getByRole("option", { name: "Grotte", exact: true }).click();
  await expect(editing.getByRole("button", { name: /^Retirer / })).toHaveCount(0);
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pin(page, cave)).toBeVisible();
  await expect(pin(page, cave).locator(".map-place-count")).toHaveCount(0);
});

test("une créature ajoutée à un lieu prend le curseur, sauf si le membre tape déjà ailleurs", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte des tanières"));
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);
  await clickMap(page, 0.5, 0.5);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  await card.getByLabel("Créature ou lieu", { exact: true }).fill("grot");
  await card.getByRole("option", { name: "Grotte", exact: true }).click();
  const adder = card.getByLabel("Ajouter une créature");

  // Picked by Enter, the cursor goes to its count.
  await adder.fill("squel");
  await adder.press("Enter");
  await expect(card.getByRole("spinbutton", { name: "Squelette", exact: true })).toBeFocused();
  // And by Tab.
  await adder.fill("ours");
  await adder.press("Tab");
  await expect(card.getByRole("spinbutton", { name: "Ours", exact: true })).toBeFocused();

  // Picked by Enter, then the next one typed before the next frame: the cursor stays in the field.
  await adder.fill("smilo");
  await adder.evaluate(async (input) => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    // React draws the pick in a microtask; the frame that moves the cursor comes after.
    for (let i = 0; i < 5; i++) await Promise.resolve();
    document.getElementById(input.id)?.focus();
    document.execCommand("insertText", false, "lo");
  });
  await expect(card.getByRole("spinbutton", { name: "Smilodon", exact: true })).toBeVisible();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(adder).toBeFocused();
  await expect(adder).toHaveValue("lo");
  await adder.fill("loup");
  await expect(card.getByRole("option", { name: "Loup", exact: true })).toBeVisible();
});

test("une créature retirée de la liste quitte les lieux qui la listent, après l'avoir dit", async ({ browser }) => {
  const mapId = await createMap(uniqueName("Carte du bestiaire des grottes"));
  const cave = uniqueName("Grotte du Spectre");
  await createMapPoints(GERANT.username, mapId, [[cave, null, 0.4, 0.5, "grotte"]]);
  const { page } = await newEmployeePage(browser, "faendal");
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await page.getByRole("button", { name: /^Créatures \(\d+\)$/ }).click();
  const beast = uniqueName("Feu follet");
  await page.getByLabel("Emoji de la nouvelle créature").fill("🔥");
  await page.getByLabel("Nom de la nouvelle créature").fill(beast);
  await page.getByRole("button", { name: "Ajouter la créature" }).click();
  await expect(page.getByRole("status")).toHaveText(`« ${beast} » est dans la liste.`);
  await createMapDwellers(cave, [[beast, 4]]);
  await page.reload();
  await expectMapDrawn(page, 1600);
  await expect(pin(page, `${cave} : 4 × ${beast}`).locator(".map-place-count")).toHaveText("4");

  // Removed while the cave's card is open: the card loses its line and still saves.
  await unlock(page);
  await pin(page, `${cave} : 4 × ${beast}`).click();
  const editing = page.getByRole("dialog", { name: cave });
  await expect(editing.getByRole("spinbutton", { name: beast, exact: true })).toHaveValue("4");
  // The list says which places it is in, and so does its removal.
  await page.getByRole("button", { name: /^Créatures \(\d+\)$/ }).click();
  await expect(page.getByRole("region", { name: "Animaux" }).getByText(`${beast} · 1 lieu`)).toBeVisible();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe(`Retirer « ${beast} » de la liste ? Elle quitte le lieu qui la liste.`);
    void dialog.accept();
  });
  await page.getByRole("button", { name: `Supprimer ${beast}` }).click();
  await expect(page.getByRole("button", { name: `Modifier ${beast}` })).toHaveCount(0);
  await expect(editing.getByRole("spinbutton", { name: beast, exact: true })).toHaveCount(0);
  await editing.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Point enregistré." })).toBeVisible();
  await expect(pin(page, cave)).toBeVisible();
  await expect(pin(page, cave).locator(".map-place-count")).toHaveCount(0);
});

test("le filtre montre les points des créatures et des lieux cochés, plusieurs à la fois", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte filtrée"));
  const horker = uniqueName("Plage aux horqueurs");
  const draugr = uniqueName("Tertre ancien");
  const place = uniqueName("Camp de chasse");
  const cave = uniqueName("Grotte des Os");
  await createMapPoints(GERANT.username, mapId, [
    // Low enough to stay clear of the bar over the map, which other tests' map tabs make taller.
    [horker, "Horqueur", 0.8, 0.5],
    [draugr, "Draugr", 0.4, 0.6],
    [place, null, 0.6, 0.7],
    [cave, null, 0.3, 0.3, "grotte"],
  ]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await unlock(page);
  for (const title of [`${horker} · Horqueur`, `${draugr} · Draugr`, place, cave]) await expect(pin(page, title)).toBeVisible();

  const filter = page.getByRole("combobox", { name: "Points montrés" });
  await expect(filter).toHaveValue("Tous (4)");
  await filter.click();
  const list = page.getByRole("listbox", { name: "Points montrés" });
  await expect(list.getByRole("option")).toHaveText(["🦭 Horqueur (1)", "🧟 Draugr (1)", "Grotte (1)", "📍 Autre (1)"]);
  await expect(list.getByRole("option", { name: "Grotte (1)" }).locator("svg")).toBeVisible();
  await list.getByRole("option", { name: "🦭 Horqueur (1)" }).click();
  await expect(list.getByRole("option", { name: "🦭 Horqueur (1)" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(filter).toHaveValue("🦭 Horqueur (1)");
  await filter.click();
  await expect(pin(page, `${horker} · Horqueur`)).toBeVisible();
  await expect(pin(page, `${draugr} · Draugr`)).toHaveCount(0);
  await expect(pin(page, place)).toHaveCount(0);
  await expect(pin(page, cave)).toHaveCount(0);

  // Several at once: the horkers and the caves.
  await list.getByRole("option", { name: "Grotte (1)" }).click();
  await page.keyboard.press("Escape");
  await expect(filter).toHaveValue("2 choisis (2)");
  await expect(pin(page, `${horker} · Horqueur`)).toBeVisible();
  await expect(pin(page, cave)).toBeVisible();
  await expect(pin(page, `${draugr} · Draugr`)).toHaveCount(0);
  await filter.click();
  await list.getByRole("option", { name: "Grotte (1)" }).click();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);

  // A point added under the filter shows, with all the others.
  await clickMap(page, 0.25, 0.75);
  const card = page.getByRole("dialog", { name: "Nouveau point" });
  const bear = uniqueName("Tanière");
  // Its creature is the filter's, until another is picked.
  await expect(card.getByLabel("Créature ou lieu", { exact: true })).toHaveValue("🦭 Horqueur");
  await pickCreature(card, "ours", "🐻 Ours");
  await card.getByLabel("Nom (facultatif)").fill(bear);
  await card.getByRole("button", { name: "Ajouter le point" }).click();
  await expect(filter).toHaveValue("Tous (5)");
  await expect(pin(page, `${bear} · Ours`)).toBeVisible();
  await expect(pin(page, `${draugr} · Draugr`)).toBeVisible();

  // Its creature's last point removed, it leaves the filter: back on every point.
  await filter.click();
  await list.getByRole("option", { name: "🦭 Horqueur (1)" }).click();
  await page.keyboard.press("Escape");
  await pin(page, `${horker} · Horqueur`).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("dialog", { name: `${horker} · Horqueur` }).getByRole("button", { name: "Supprimer" }).click();
  await expect(filter).toHaveValue("Tous (4)");
  await expect(pin(page, `${draugr} · Draugr`)).toBeVisible();
});

test("le filtre se cherche en tapant, Entrée coche ou décoche, « Tout montrer » remet tout", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte cherchée"));
  const wolf = uniqueName("Tanière des loups");
  const iceWolf = uniqueName("Col gelé");
  const bear = uniqueName("Grotte à ours");
  await createMapPoints(GERANT.username, mapId, [
    [wolf, "Loup", 0.3, 0.3],
    [iceWolf, "Loup des glaces", 0.5, 0.5],
    [bear, "Ours", 0.7, 0.7],
  ]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);

  const filter = page.getByRole("combobox", { name: "Points montrés" });
  const list = page.getByRole("listbox", { name: "Points montrés" });
  await filter.fill("loup");
  await expect(list.getByRole("option")).toHaveCount(2);
  await expect(list.getByRole("option", { name: "Loup (1)", exact: true })).toBeVisible();
  await expect(list.getByRole("option", { name: "Loup des glaces (1)", exact: true })).toBeVisible();
  // Both wolves ticked from the same search, the list staying open.
  await filter.press("Enter");
  await filter.press("ArrowDown");
  await filter.press("Enter");
  await expect(list.getByRole("option", { name: "Loup des glaces (1)" })).toHaveAttribute("aria-selected", "true");
  await filter.press("Escape");
  await expect(filter).toHaveValue("2 choisis (2)");
  await expect(pin(page, `${wolf} · Loup`)).toBeVisible();
  await expect(pin(page, `${iceWolf} · Loup des glaces`)).toBeVisible();
  await expect(pin(page, `${bear} · Ours`)).toHaveCount(0);

  // Enter unticks.
  await filter.fill("glaces");
  await filter.press("Enter");
  await filter.press("Escape");
  await expect(filter).toHaveValue("Loup (1)");
  await expect(pin(page, `${iceWolf} · Loup des glaces`)).toHaveCount(0);

  await filter.fill("dragon");
  await expect(list.getByText("Aucun point ne correspond.")).toBeVisible();
  await expect(list.getByRole("option", { name: /Loup|Ours/ })).toHaveCount(0);
  await list.getByRole("option", { name: "Tout montrer" }).click();
  await filter.press("Escape");
  await expect(filter).toHaveValue("Tous (3)");
  await expect(pin(page, `${bear} · Ours`)).toBeVisible();
});

for (const opened of [false, true]) {
  test(`un point glissé qui n'est plus sur la carte revient à sa place, avec un message${opened ? ", sa fiche ouverte" : ""}`, async ({ page }) => {
    const mapId = await createMap(uniqueName("Carte partagée"));
    const gone = uniqueName("Camp démonté");
    await createMapPoints(GERANT.username, mapId, [[gone, null, 0.5, 0.5]]);
    await loginAsGerant(page);
    await page.goto(`${COMPTOIR}/carte/${mapId}`);
    await expectMapDrawn(page, 1600);
    await unlock(page);
    const marker = pin(page, gone);
    if (opened) {
      await marker.click();
      await expect(page.getByRole("dialog", { name: gone })).toBeVisible();
    }
    // The mouse reaches only what is on screen: other tests' maps can push the map down.
  await marker.scrollIntoViewIfNeeded();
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
    // Within a pixel: the map opens at a zoom that fills its frame, not a round one.
    await expect.poll(async () => Math.abs((await marker.boundingBox())!.x - before.x)).toBeLessThan(2);
  });
}

test("la barre de la carte compte ses points", async ({ page }) => {
  const mapId = await createMap(uniqueName("Carte comptée"));
  await createMapPoints(GERANT.username, mapId, [
    [uniqueName("Repaire"), "Ours", 0.4, 0.4],
    [uniqueName("Tertre"), "Draugr", 0.6, 0.6],
  ]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/carte/${mapId}`);
  await expectMapDrawn(page, 1600);
  await expect(page.getByText("2 points. Un lieu manque ou te semble faux ? Corrige-le.")).toBeVisible();
});
