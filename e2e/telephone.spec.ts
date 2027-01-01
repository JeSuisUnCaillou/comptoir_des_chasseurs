import { expect, test, type Page } from "@playwright/test";
import {
  createStockTargets,
  ALERT,
  COMPTOIR,
  createContract,
  createAnnouncements,
  createMapDwellers,
  createMapPoints,
  createMember,
  createProduct,
  createRecipe,
  createStockMovement,
  createTransactions,
  deliverContract,
  giveTitle,
  GERANT,
  createMap,
  loginAs,
  loginAsGerant,
  memberId,
  memberRow,
  openDeactivated,
  openShop,
  pickProduct,
  uniqueName,
} from "./helpers";
import { touchingBlocks } from "./blocs";
import { LONG_TEXT } from "./textes";

// A small phone, as a member who manages the comptoir while playing.
const PHONE = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
test.use(PHONE);

/** The page does not scroll sideways: everything fits the screen's width. */
async function expectNoSideScroll(page: Page) {
  // On failure, names the first element that passes the screen's right edge while its parent does not, and where.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth <= width) return "";
        const past = [...document.querySelectorAll("body *")].filter(
          (el) =>
            el.getBoundingClientRect().right > width + 1 &&
            el.parentElement!.getBoundingClientRect().right <= width + 1 &&
            !el.closest(".nav, .table-wrap"),
        );
        const el = past[0];
        const what = el ? `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} « ${el.textContent?.trim()} »` : "?";
        // The page and the width too, for a failure only the CI sees.
        return `${what} (${location.pathname} à ${width} px)`;
      }),
    )
    .toBe("");
}

/** Past this many choices, a list is searched by typing (`Combobox`), never scrolled. */
const LONG_LIST = 10;

/**
 * The lists of the page too long to pick from by scrolling: a `<select>`, or
 * checkboxes of one list (one name, or one group), of more than `LONG_LIST` choices. The owner asked
 * five times for such a list to become a field where one types (CLAUDE.md § Langue).
 */
function longChoiceLists(page: Page) {
  return page.evaluate((max) => {
    const named = (el: Element) =>
      el.getAttribute("aria-label") ?? (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) ?? el.getAttribute("name") ?? "?";
    const selects = [...document.querySelectorAll("select")]
      .filter((select) => select.options.length > max)
      .map((select) => `<select> « ${named(select)} » : ${select.options.length} choix`);
    // Checkboxes of one list share a name, or else a group around them.
    const boxes = new Map<string | Element, number>();
    for (const box of document.querySelectorAll("input[type=checkbox]")) {
      const list = box.getAttribute("name") ?? box.closest("[role=group], fieldset, ul, ol") ?? box;
      boxes.set(list, (boxes.get(list) ?? 0) + 1);
    }
    const checks = [...boxes]
      .filter(([, n]) => n > max)
      .map(([list, n]) => `cases « ${typeof list === "string" ? list : named(list)} » : ${n}`);
    return [...selects, ...checks];
  }, LONG_LIST);
}

test("au téléphone, aucune page ne déborde sur le côté", async ({ page }) => {
  await loginAsGerant(page);
  const pages = [
    [COMPTOIR, "Grand livre"],
    ["/achat-vente", "Achat / Vente"],
    ["/achat-vente/achat", "Nouvel achat"],
    ["/achat-vente/vente", "Nouvelle vente"],
    ["/achat-vente/caisse", "Mouvement de caisse"],
    ["/inventaire", "Marchandises"],
    ["/inventaire/mouvement", "Mouvement de stock"],
    ["/inventaire/depot-captures", "Déposer par captures"],
    ["/inventaire/regularisation", "Régulariser le stock"],
    ["/marchandises", "Gérer les marchandises"],
    ["/contacts", "Contacts"],
    ["/annonces", "Annonces"],
    [`${COMPTOIR}/contrats`, "Contrats"],
    [`${COMPTOIR}/semaines`, "Semaines"],
    [`${COMPTOIR}/recettes`, "Recettes"],
    [`${COMPTOIR}/recettes/nouvelle`, "Nouvelle recette"],
    ["/membres", "Membres"],
    [`${COMPTOIR}/recherche`, "Recherche"],
    ["/membres/inviter", "Inviter un employé"],
    ["/membres/titres", "Gérer les titres"],
    ["/boutiques", "Mes boutiques"],
    // Its heading sometimes says « Bordelibre »: only its start is sure.
    ["/les-bardes-de-libreciel", "Les bardes de "],
    ["/mot-de-passe", "Mot de passe"],
    [`${COMPTOIR}/reglages`, "Réglages de la boutique"],
    [`${COMPTOIR}/carte`, "Carte"],
    [`${COMPTOIR}/a-regler`, "À régler"],
  ];
  for (const [path, title] of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await expectNoSideScroll(page);
  }
  await page.getByTestId("member-name").click();
  await expect(page.getByRole("heading", { name: "Ses totaux" })).toBeVisible();
  await expectNoSideScroll(page);
});

test("au téléphone, les actions de l'en-tête et le menu tiennent dans l'écran", async ({ page }) => {
  await loginAsGerant(page);
  await expectNoSideScroll(page);
  const actions = page.getByRole("navigation", { name: "Inscrire au registre" });
  for (const name of ["Nouvel achat", "Nouvelle vente", "Mouvement de caisse", "Mouvement de stock"]) {
    await expect(actions.getByRole("link", { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  // The menu is one line that scrolls sideways; the current page's entry is brought into view.
  await page.goto("/membres");
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await expect(menu.getByRole("link", { name: "Membres" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Membres" })).toBeInViewport({ ratio: 1 });
  await menu.getByRole("link", { name: "Grand livre" }).scrollIntoViewIfNeeded();
  await menu.getByRole("link", { name: "Grand livre" }).click();
  await expect(page.getByRole("heading", { name: "Grand livre" })).toBeVisible();
});

test("au téléphone, une ligne du registre montre son article, ses septims et ses boutons ensemble", async ({ page }) => {
  const product = uniqueName("Peau de chaurus");
  await createProduct(product, { stock: 4, sellPrice: 7 });
  await loginAsGerant(page);

  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("2");
  await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: product })).toBeVisible();

  await page.goto("/achat-vente");
  const line = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  await line.scrollIntoViewIfNeeded();
  // All of the line is on screen at once: no table to slide sideways.
  for (const part of [
    line.getByText(product, { exact: true }),
    line.getByText("+14 septims"),
    line.getByText("Pas encore en caisse"),
    line.getByRole("button", { name: /^Mettre en caisse/ }),
    line.getByRole("button", { name: /^Annuler/ }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  await expectNoSideScroll(page);
  // The register's first card does not touch the « Pas encore en caisse » tile above it.
  const tile = (await page.getByTestId("en-attente").boundingBox())!;
  const register = (await page.getByTestId("registre").boundingBox())!;
  expect(register.y - (tile.y + tile.height)).toBeGreaterThanOrEqual(12);

  page.once("dialog", (dialog) => dialog.accept());
  await line.getByRole("button", { name: /^Mettre en caisse/ }).click();
  await expect(line.getByText("Pas encore en caisse")).toHaveCount(0);
});

test("au téléphone, la ligne d'une marchandise montre son stock et ses prix sans glisser", async ({ page }) => {
  const hide = uniqueName("Peau de spriggan");
  await createProduct(hide, { buyPrice: 5, sellPrice: 9, stock: 3 });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(hide);
  const row = page.getByTestId(`stock-${hide}`);
  await expect(row).toHaveCount(1);
  await row.scrollIntoViewIfNeeded();
  await expect(row.getByTestId("stock-value")).toBeInViewport({ ratio: 1 });
  await expect(row.getByText("5 septims")).toBeInViewport({ ratio: 1 });
  await expect(row.getByText("9 septims")).toBeInViewport({ ratio: 1 });
  await expect(row.getByRole("link", { name: `Modifier ${hide}` })).toBeInViewport({ ratio: 1 });
  await expectNoSideScroll(page);
});

test("au téléphone, l'activité d'un membre et l'historique du stock se lisent en cartes", async ({ browser }) => {
  const product = uniqueName("Peau de skeever");
  const reason = uniqueName("Loyer de la cabane");
  await createProduct(product, { stock: 5, sellPrice: 3 });
  const username = uniqueName("brynjolf").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const page = await (await browser.newContext(PHONE)).newPage();
  await loginAs(page, username, "mot-de-passe");

  await page.goto("/achat-vente/vente");
  const sale = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(sale, product);
  await sale.getByLabel("Quantité").fill("2");
  await sale.getByLabel("Pas encore mis en caisse").check();
  await sale.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: product })).toBeVisible();

  // A cash movement of theirs, written before only gérants could.
  await createTransactions(username, 1, { kind: "sortie", amount: 37, label: reason, at: "now()" });

  // The member's own activity: each line whole on screen, with its button.
  await page.getByTestId("member-name").click();
  const activity = page.getByTestId("activite");
  const sold = activity.getByRole("row").filter({ hasText: product });
  await sold.scrollIntoViewIfNeeded();
  for (const part of [
    sold.getByText(product, { exact: true }),
    sold.getByText("+6 septims"),
    sold.getByRole("button", { name: /^Mettre en caisse/ }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  const paid = activity.getByRole("row").filter({ hasText: reason });
  await paid.scrollIntoViewIfNeeded();
  await expect(paid.getByText("−37 septims")).toBeInViewport({ ratio: 1 });
  await expectNoSideScroll(page);

  // The stock history: the movement, the stock after it and who wrote it.
  await page.goto("/inventaire");
  const moved = page.getByTestId("historique").getByRole("row").filter({ hasText: product });
  await moved.scrollIntoViewIfNeeded();
  for (const part of [moved.getByText("−2"), moved.getByText("3 peaux"), moved.getByText(username)]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  await expectNoSideScroll(page);
});

test("au téléphone, un gérant gère un compte et une marchandise sans faire glisser", async ({ page }) => {
  const username = uniqueName("lydia").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const product = uniqueName("Corne de mammouth");
  await createProduct(product, { category: "Autres ressources", unit: "corne" });
  await loginAsGerant(page);

  const row = await memberRow(page, username);
  await row.scrollIntoViewIfNeeded();
  for (const part of [
    row.getByRole("link", { name: "Activité" }),
    row.getByRole("link", { name: "Modifier" }),
    row.getByRole("button", { name: /^Désactiver/ }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  await expectNoSideScroll(page);

  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(product);
  const goods = page.getByTestId(`stock-${product}`);
  await expect(goods).toHaveCount(1);
  await goods.scrollIntoViewIfNeeded();
  await expect(goods.getByRole("link", { name: `Modifier ${product}` })).toBeInViewport({ ratio: 1 });
  await expectNoSideScroll(page);
});

test("au téléphone, la pagination tient dans l'écran", async ({ browser }) => {
  const username = uniqueName("erandur").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  await createTransactions(username, 60, { at: "now()" });
  // The narrowest phones still in use: « Précédent », the page and « Suivant » cannot share a line.
  const page = await (await browser.newContext({ ...PHONE, viewport: { width: 320, height: 640 } })).newPage();
  await loginAs(page, username, "mot-de-passe");

  await page.getByTestId("member-name").click();
  const pages = page.getByRole("navigation", { name: "Pages de l'activité" });
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(pages).toContainText("Page 2 sur 3");
  await pages.scrollIntoViewIfNeeded();
  for (const part of [
    pages.getByText("Page 2 sur 3"),
    pages.getByRole("link", { name: "Précédent" }),
    pages.getByRole("link", { name: "Suivant" }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  await expectNoSideScroll(page);
});

test("au téléphone, les numéros de page tiennent sur une ligne", async ({ browser }) => {
  const username = uniqueName("onmund").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  // 250 sales: 10 pages, the widest bar (an arrow, 1 … 4 5 6 … 10, an arrow).
  await createTransactions(username, 250, { at: "now()" });
  const page = await (await browser.newContext({ ...PHONE, viewport: { width: 320, height: 640 } })).newPage();
  await loginAs(page, username, "mot-de-passe");

  await page.getByTestId("member-name").click();
  const pages = page.getByRole("navigation", { name: "Pages de l'activité" });
  await expect(page).toHaveURL(/\/membres\/\d+$/);
  await page.goto(`${page.url()}?page=5`);
  await expect(pages).toContainText("Page 5 sur 10");
  await pages.scrollIntoViewIfNeeded();
  const parts = [
    pages.getByRole("link", { name: "Précédent" }),
    pages.getByRole("link", { name: "Page 1", exact: true }),
    pages.getByRole("link", { name: "Page 4", exact: true }),
    pages.getByText("5", { exact: true }),
    pages.getByRole("link", { name: "Page 6", exact: true }),
    pages.getByRole("link", { name: "Page 10", exact: true }),
    pages.getByRole("link", { name: "Suivant" }),
  ];
  const middles: number[] = [];
  for (const part of parts) {
    await expect(part).toBeInViewport({ ratio: 1 });
    const box = (await part.boundingBox())!;
    middles.push(box.y + box.height / 2);
  }
  // One line: every button centred on the same height.
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(4);
  await expectNoSideScroll(page);
});

test("au téléphone, les champs des filtres sont alignés et un bouton de page ne colle pas au cadre suivant", async ({
  page,
}) => {
  await loginAsGerant(page);

  // The date filters: « Du » and « Au » on one line, side by side, whole on screen.
  await page.getByTestId("member-name").click();
  const filters = page.getByRole("form", { name: "Choisir la période" });
  const from = await filters.getByLabel("Du", { exact: true }).boundingBox();
  const to = await filters.getByLabel("Au", { exact: true }).boundingBox();
  expect(Math.round(to!.y)).toBe(Math.round(from!.y));
  expect(to!.x).toBeGreaterThan(from!.x + from!.width);
  await expect(filters.getByLabel("Au", { exact: true })).toBeInViewport({ ratio: 1 });

  // « Gérer les marchandises » under the title, with room before the first panel.
  await page.goto("/inventaire");
  const button = await page.getByRole("link", { name: "Gérer les marchandises" }).boundingBox();
  const panel = await page.getByRole("region", { name: "Réserves" }).boundingBox();
  expect(panel!.y - (button!.y + button!.height)).toBeGreaterThanOrEqual(20);
});

test.describe("sur un écran moyen (tablette, petite fenêtre)", () => {
  test.use({ viewport: { width: 1000, height: 800 }, isMobile: false, hasTouch: false });

  test("avec une police plus large, les actions de l'en-tête et la fin de semaine tiennent à toutes les largeurs", async ({
    page,
  }) => {
    await loginAsGerant(page);
    // Another computer's fonts can be wider than this one's: the buttons must not count on a few pixels.
    await page.addStyleTag({
      content: ".topbar-action, .topbar-name, .topbar > .eyebrow, .week-end { letter-spacing: 0.08em !important; }",
    });
    const main = page.getByRole("main");
    const actions = page.getByRole("navigation", { name: "Inscrire au registre" });
    const names = ["Mouvement de caisse", "Mouvement de stock", "Nouvel achat", "Nouvelle vente"];
    const widths = [320, 360, 390, 430, 600, 800, 861, 1000];
    for (let width = 1100; width <= 1900; width += 40) widths.push(width);
    const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
      a.x + a.width + 4 <= b.x || b.x + b.width + 4 <= a.x || a.y + a.height + 4 <= b.y || b.y + b.height + 4 <= a.y;
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await expectNoSideScroll(page);
      // Every action whole on screen, its word not cut, apart from the others and from the names.
      const boxes = [];
      for (const name of names) {
        const link = actions.getByRole("link", { name, exact: true });
        await expect(link, `${name} à ${width} px`).toBeInViewport({ ratio: 1 });
        expect(await link.evaluate((el) => el.scrollWidth <= el.clientWidth), `${name} coupé à ${width} px`).toBe(true);
        boxes.push((await link.boundingBox())!);
      }
      const others = [await page.getByTestId("member-name").boundingBox(), await page.getByTestId("shop-name").boundingBox()];
      for (const [i, box] of boxes.entries()) {
        for (const other of [...boxes.slice(i + 1), ...others]) {
          if (other) expect(apart(box, other), `${names[i]} collé à ${width} px`).toBe(true);
        }
      }
      // The end of the week's button stays in the panel, apart from the tiles above it.
      const panel = (await main.locator(".panel").first().boundingBox())!;
      const weekEnd = (await main.getByRole("button", { name: "Déclarer la fin de semaine" }).boundingBox())!;
      const tiles = (await main.locator(".till-overview").boundingBox())!;
      expect(weekEnd.x + weekEnd.width, `fin de semaine à ${width} px`).toBeLessThanOrEqual(panel.x + panel.width);
      expect(weekEnd.y - (tiles.y + tiles.height), `fin de semaine à ${width} px`).toBeGreaterThanOrEqual(8);
    }
  });

  test("la fenêtre de la fin de semaine tient à toutes les largeurs, ses boutons dedans", async ({ page }) => {
    await loginAsGerant(page);
    await page.addStyleTag({ content: ".modal { letter-spacing: 0.08em !important; }" });
    await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
    const window = page.getByRole("dialog", { name: "Déclarer la fin de semaine" });
    await expect(window).toBeVisible();
    for (const width of [320, 360, 390, 600, 1000, 1280, 1600]) {
      await page.setViewportSize({ width, height: 800 });
      await expectNoSideScroll(page);
      const box = (await window.boundingBox())!;
      expect(box.x, `fenêtre à ${width} px`).toBeGreaterThanOrEqual(8);
      expect(box.x + box.width, `fenêtre à ${width} px`).toBeLessThanOrEqual(width - 8);
      for (const control of [
        window.getByLabel("Date et heure de la fin de semaine"),
        window.getByRole("button", { name: "Annuler", exact: true }),
        window.getByRole("button", { name: "Confirmer" }),
      ]) {
        const b = (await control.boundingBox())!;
        expect(b.x + b.width, `fenêtre à ${width} px`).toBeLessThanOrEqual(box.x + box.width);
      }
      expect(await touchingBlocks(page), `fenêtre à ${width} px`).toEqual([]);
    }
  });

  test("une page avec un bouton sous son titre garde le même espace avant son premier cadre", async ({ page }) => {
    await loginAsGerant(page);
    // From the bottom of the page's title block (with its button, beside the
    // title or wrapped under it) to the top of its first panel.
    const gapUnderTitle = () =>
      page.getByRole("heading", { level: 1 }).evaluate((h1) => {
        const head = (h1.closest(".content > .panel-head") ?? h1.closest(".page-head"))!.getBoundingClientRect();
        const panel = document.querySelector(".content .panel")!.getBoundingClientRect();
        return Math.round(panel.top - head.bottom);
      });
    await page.goto("/annonces");
    const usual = await gapUnderTitle();
    for (const path of ["/inventaire"]) {
      await page.goto(path);
      await expect(page.getByRole("link", { name: "Gérer les marchandises" })).toBeVisible();
      expect(await gapUnderTitle(), path).toBe(usual);
    }
  });
});

// The sweep's data is made once per worker, then each width is a test of its own, run beside the others:
// as one test, its 17 widths took 3 of the CI's 10 minutes on a single worker (2026-12-31).
const SWEEP_WIDTHS: number[] = [];
for (let width = 320; width <= 1600; width += 80) SWEEP_WIDTHS.push(width);

test.describe(
  "à toutes les largeurs, de 320 à 1600 px, aucune page ne déborde, ne coupe un tableau ni ne colle deux blocs",
  // Its own project (playwright.config.ts), spread over the CI's machines.
  { tag: "@largeurs" },
  () => {
  let product: string;
  let parchment: string;
  let contact: string;
  let contractId: Awaited<ReturnType<typeof createContract>>;
  let pages: string[];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    const page = await context.newPage();
    // A pending sale of millions: the longest amount and button a register card holds.
    product = uniqueName("Couronne de Nordique");
    await createProduct(product, { stock: 1, sellPrice: 7_000_000 });
    await loginAsGerant(page);
    await page.goto("/achat-vente/vente");
    const form = page.getByRole("region", { name: "Inscrire une vente" });
    await pickProduct(form, product);
    await form.getByLabel("Pas encore mis en caisse").check();
    await form.getByRole("button", { name: "Confirmer la vente" }).click();
    await expect(page.getByRole("status").filter({ hasText: product })).toBeVisible();
    // A purchase of two lines to put in the chest, listed on « À régler » with that sale.
    await page.goto("/achat-vente/achat");
    const purchase = page.getByRole("region", { name: "Inscrire un achat" });
    await pickProduct(purchase, product);
    await purchase.getByRole("button", { name: "Ajouter une marchandise" }).click();
    await pickProduct(purchase.getByRole("group", { name: "Marchandise 2" }), product);
    await purchase.getByLabel("Pas encore sorti de la caisse").uncheck();
    await purchase.getByLabel("Rappelle-moi de déposer ça dans le stock").check();
    await purchase.getByRole("button", { name: "Confirmer l'achat" }).click();
    await expect(page.getByRole("status").filter({ hasText: product })).toBeVisible();

    // The gérant's own activity page, where that sale is listed too.
    const activity = (await page.getByTestId("member-name").getAttribute("href"))!;
    // An employee's page « Modifier », from its row of Membres.
    const employee = uniqueName("Ingrid-Pierre-Brisée").toLowerCase();
    await createMember(employee, "mot-de-passe", "employe");
    const account = `/membres/${await memberId(employee)}/modifier`;
    // A long title of their own, on their line of Membres and on Gérer les titres.
    await giveTitle(employee, uniqueName("Flèche d'argent de Vendeaume"));
    // The page editing a parchment with a long title, and a text long enough to be rolled up on the boards.
    parchment = uniqueName("Grande battue des chasseurs de Vendeaume et de Rorikbourg");
    await createAnnouncements(GERANT.username, 1, parchment, `${LONG_TEXT}\n${LONG_TEXT}`);
    // The Grand livre shows the whole board; the Annonces page could have it past its first page.
    await page.goto(COMPTOIR);
    const edit = (await page.getByRole("link", { name: `Modifier « ${parchment} 1 »` }).getAttribute("href"))!;
    // An invitation link, listed under the button that made it.
    await page.goto("/membres/inviter");
    await page.getByRole("button", { name: "Créer un lien d'invitation" }).click();
    await expect(page.getByLabel("Nouveau lien d'invitation")).toBeVisible();
    // A contact's own page, and a merchandise's.
    contact = uniqueName("Markir");
    await page.goto("/contacts/nouveau");
    await page.getByLabel("Lieu").fill("Vendeaume, près des écuries de la porte sud");
    await page.getByLabel("Note").fill(LONG_TEXT.slice(0, 300));
    await page.getByLabel("Nom", { exact: true }).fill(contact);
    await page.getByRole("button", { name: "Ajouter le contact" }).click();
    await expect(page.getByRole("heading", { name: contact, level: 1 })).toBeVisible();
    const contactPage = new URL(page.url()).pathname;
    await page.goto("/inventaire");
    await page.getByLabel("Rechercher une marchandise").fill(product);
    const goods = (await page.getByRole("link", { name: `Modifier ${product}` }).getAttribute("href"))!;
    // With its game names, so the sweep sees them listed.
    await page.goto(goods);
    const aliases = page.getByRole("textbox", { name: "Noms alternatifs" });
    for (const name of [uniqueName("leather strips of the north"), uniqueName("wolf pelt"), uniqueName("deer")]) {
      await aliases.fill(name);
      await aliases.press("Enter");
    }
    await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
    await expect(page).toHaveURL(/\/inventaire$/);
    // The page editing the septims of that sale of millions.
    await page.goto("/achat-vente");
    const amounts = (await page
      .getByTestId("registre")
      .getByRole("row")
      .filter({ hasText: product })
      .getByRole("link", { name: /^Modifier la vente/ })
      .getAttribute("href"))!;

    // A stock movement of two merchandises: its buttons in the Inventaire's history, and the page editing its units.
    const hunt = uniqueName("Battue");
    await createStockMovement(GERANT.username, [[product, 2], [product, 3]], hunt);
    await page.goto("/inventaire");
    const units = (await page
      .getByTestId("historique")
      .getByRole("row")
      .filter({ hasText: hunt })
      .getByRole("link", { name: /^Modifier les transactions/ })
      .getAttribute("href"))!;
    // The merchandise's own page: its facts, its sale of millions and that movement in its history.
    await page.getByLabel("Rechercher une marchandise").fill(product);
    const productPage = (await page.getByTestId(`stock-${product}`).getByRole("link", { name: "Voir l'historique" }).getAttribute("href"))!;
    // A contract with a long name, a client, a day past, and lines ready or not: its card and its page.
    const contract = uniqueName("Grande commande du Jarl de Vendeaume pour la semaine des chasseurs");
    contractId = await createContract(contract, [[product, 1_000_000], ["Cuir", 12_000]], { dueOn: "2020-01-15" });
    // Another, delivered with its septims awaited: its card among « Livrés, argent attendu », and its buttons.
    const spare = uniqueName("Peau de la commande prise");
    await createProduct(spare, { stock: 5 });
    const deliveredId = await createContract(uniqueName("Commande livrée du Jarl de Vendeaume"), [[spare, 2]], { price: 1_500_000 });
    await page.goto(`${COMPTOIR}/contrats/${deliveredId}`);
    await deliverContract(page, page);
    await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
    // Another, without a price, paid as soon as delivered: « Dupliquer » on its card and its page, and its copy being written.
    const paidId = await createContract(uniqueName("Commande payée du Jarl de Vendeaume"), [[spare, 1]]);
    await page.goto(`${COMPTOIR}/contrats/${paidId}`);
    await deliverContract(page, page);
    await expect(page.getByRole("heading", { name: "Livré et payé" })).toBeVisible();
    // Another, its merchandises taken out: « Reposer » beside « Livrer », on its card and its page.
    const takenId = await createContract(uniqueName("Commande prise du Jarl de Vendeaume"), [[spare, 2]]);
    await page.goto(`${COMPTOIR}/contrats/${takenId}`);
    await page.getByRole("button", { name: /^Prendre les marchandises/ }).click();
    await expect(page.getByRole("button", { name: /^Reposer les marchandises/ })).toBeVisible();
    // A second map, its tabs above it, with points on it.
    const mapId = await createMap(uniqueName("Carte des environs de Bruma"));
    const ravenCave = uniqueName("Grotte de la Gorge du Corbeau");
    await createMapPoints(GERANT.username, mapId, [
      [uniqueName("Tanière des smilodons des neiges au-dessus du col de Vendeaume"), "Smilodon des neiges", 0.4, 0.3],
      [uniqueName("Camp"), null, 0.6, 0.6],
      [ravenCave, null, 0.5, 0.45, "grotte"],
      ["", null, 0.52, 0.5, "tertre"],
    ]);
    // The cave lists its creatures: their total on its symbol.
    await createMapDwellers(ravenCave, [
      ["Squelette", 8],
      ["Draugr", 120],
    ]);
    // A recipe with long names, and a fabrication of it under way: its card on Recettes and on À régler.
    const recipeId = await createRecipe(
      [[product, 12], ["Cuir", 1_000]],
      [[product, 999_999]],
      { startedBy: GERANT.username, times: 3 },
    );
    // A recipe whose resource has since been archived: its card, and its line waiting for another merchandise.
    const archived = uniqueName("Corne de mammouth laineux des toundras de Blancherive, archivée");
    await createProduct(archived, { unit: "corne", category: "Autres ressources", archived: true });
    const archivedRecipeId = await createRecipe([[archived, 4]], [[product, 1]]);
    // The État des stocks: a line of two merchandises to buy more of, one with enough; its card and its page.
    // The one with enough is the worker's own: a merchandise is on one line at most, and this runs once per worker.
    const enough = uniqueName("Cuir");
    await createProduct(enough, { stock: 1 });
    await createStockTargets([
      [[product, spare], 9_999_999],
      [[enough], 1],
    ]);
    // A deactivated account, unfolded under the Membres list.
    await createMember(uniqueName("nazeem").toLowerCase(), "mot-de-passe", "desactive");
    pages = [
      COMPTOIR,
      `${COMPTOIR}/carte/${mapId}`,
      "/achat-vente",
      "/achat-vente/achat",
      "/achat-vente/caisse",
      amounts,
      units,
      "/inventaire",
      "/inventaire/mouvement",
      "/inventaire/depot-captures",
      "/inventaire/regularisation",
      "/marchandises",
      goods,
      productPage,
      "/contacts",
      "/contacts/nouveau",
      contactPage,
      "/annonces",
      edit,
      `${COMPTOIR}/contrats`,
      `${COMPTOIR}/contrats/nouveau`,
      `${COMPTOIR}/contrats/${contractId}`,
      `${COMPTOIR}/contrats/${deliveredId}`,
      `${COMPTOIR}/contrats/${takenId}`,
      `${COMPTOIR}/contrats/${paidId}`,
      `${COMPTOIR}/contrats/nouveau?depuis=${paidId}`,
      `${COMPTOIR}/semaines`,
      `${COMPTOIR}/etat-des-stocks`,
      `${COMPTOIR}/recettes`,
      `${COMPTOIR}/recettes/nouvelle`,
      `${COMPTOIR}/recettes/${recipeId}`,
      `${COMPTOIR}/recettes/${archivedRecipeId}`,
      "/membres",
      `${COMPTOIR}/recherche`,
      // Merchandises and contacts found, above the movements.
      `${COMPTOIR}/recherche?q=e`,
      "/membres/inviter",
      "/membres/titres",
      account,
      "/boutiques",
      "/les-bardes-de-libreciel",
      "/mot-de-passe",
      `${COMPTOIR}/reglages`,
      `${COMPTOIR}/a-regler`,
      activity,
    ];
    await context.close();
  });

  for (const width of SWEEP_WIDTHS) {
    test(`à ${width} px`, async ({ page }) => {
      test.setTimeout(120_000);
      await loginAsGerant(page);
      await page.setViewportSize({ width, height: 900 });
      /** What is wrong with the page as it is now laid out. */
      const check = async (where: string) => {
        await expectNoSideScroll(page);
        // A table wider than its box would hide its last columns behind a sideways scroll.
        const cut = await page.evaluate(() =>
          [...document.querySelectorAll(".table-wrap")]
            .filter((wrap) => wrap.scrollWidth > wrap.clientWidth + 1)
            .map((wrap) => wrap.querySelector("th")?.textContent ?? "?"),
        );
        expect(cut, where).toEqual([]);
        // Panels, tiles, cards, buttons and fields keep a gap between them.
        expect(await touchingBlocks(page), where).toEqual([]);
        // The test base holds dozens of members, merchandises and creatures: a list drawn from a table is long here.
        expect(await longChoiceLists(page), where).toEqual([]);
      };
      /** Opens a page, its letters a little wider than this computer's. */
      const open = async (path: string) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        // Other computers' fonts can be a little wider than this one's: the layout must not count on a few pixels.
        await page.addStyleTag({ content: "body { letter-spacing: 0.04em; }" });
      };

      for (const path of pages) {
        await open(path);
        await check(`${path} à ${width} px`);
      }

      // The deactivated accounts unfolded under the Membres list.
      await open("/membres");
      await openDeactivated(page);
      await check(`désactivés dépliés à ${width} px`);

      // The long parchment unrolled, on the Grand livre's board.
      await open(COMPTOIR);
      await page.getByRole("button", { name: `Dérouler « ${parchment} 1 »` }).click();
      await expect(page.getByRole("button", { name: `Enrouler « ${parchment} 1 »` })).toBeVisible();
      await check(`parchemin déroulé à ${width} px`);

      // A contract's line being changed in place, with its long name.
      await open(`${COMPTOIR}/contrats/${contractId}`);
      await page.getByRole("button", { name: `Modifier ${product}` }).click();
      await expect(page.getByRole("form", { name: `Modifier ${product}` })).toBeVisible();
      await check(`ligne de contrat modifiée à ${width} px`);

      // On the Marchandises page, the leather's sheet open (its privileged price, its margin), then a movement being typed.
      await open("/inventaire");
      await page.getByLabel("Rechercher une marchandise").fill("Cuir");
      const leather = page.getByTestId("stock-Cuir");
      await leather.getByRole("button", { name: /^Cuir/ }).click();
      await expect(leather.getByRole("button", { name: "Déposer du stock" })).toBeVisible();
      await check(`la fiche du cuir à ${width} px`);
      await leather.getByRole("button", { name: "Déposer du stock" }).click();
      await expect(leather.getByLabel("Quantité ajoutée")).toBeVisible();
      await check(`une entrée en cours à ${width} px`);

      // A sale being written, with two lines, its stock warning and its total.
      await open("/achat-vente/vente");
      const form = page.getByRole("region", { name: "Inscrire une vente" });
      await pickProduct(form, product);
      await form.getByLabel("Quantité").fill("3");
      await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
      await pickProduct(form.getByRole("group", { name: "Marchandise 2" }), product);
      // Sold to a known contact: the name field is their card, with their long note.
      const counterparty = form.getByLabel("Nom RP du client / vendeur (facultatif)");
      await counterparty.fill(contact);
      await counterparty.press("Escape");
      await expect(form.getByRole("group", { name: `Fiche de ${contact}` })).toBeVisible();
      await check(`une vente en cours à ${width} px`);

      // A contract being written, with two merchandises, the first taking another too.
      await open(`${COMPTOIR}/contrats/nouveau`);
      const contractForm = page.getByRole("form", { name: "Le contrat" });
      await pickProduct(contractForm.getByRole("group", { name: "Marchandise 1" }), `${product} (peau)`);
      await contractForm.getByRole("group", { name: "Marchandise 1" }).getByRole("button", { name: "Accepter aussi" }).click();
      await pickProduct(contractForm.getByRole("group", { name: "Marchandise 1" }), "Loup (peau)", "Ou");
      await contractForm.getByRole("button", { name: "Ajouter une marchandise" }).click();
      await pickProduct(contractForm.getByRole("group", { name: "Marchandise 2" }), "Cuir (cuir)");
      await check(`un contrat en cours d'écriture à ${width} px`);

      // On a contract's page, a line accepting another merchandise, its field « Ou » open.
      await open(`${COMPTOIR}/contrats/${contractId}`);
      await page.getByRole("button", { name: "Accepter aussi pour Cuir" }).click();
      await pickProduct(page.getByRole("form", { name: "Accepter aussi pour Cuir" }), "Loup (peau)", "Ou");
      await check(`une ligne de contrat qui accepte aussi à ${width} px`);
    });
  }
  },
);

test("le balayage des largeurs voit une liste trop longue pour être choisie sans taper", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/membres");
  expect(await longChoiceLists(page)).toEqual([]);
  // Eleven members in a <select>, then eleven checkboxes: both lists the owner asked to search by typing.
  await page.evaluate(() => {
    const options = Array.from({ length: 11 }, (_, i) => `<option>Membre ${i}</option>`).join("");
    const boxes = Array.from({ length: 11 }, (_, i) => `<label><input type="checkbox"> ${i}</label>`).join("");
    document
      .querySelector("main")!
      .insertAdjacentHTML("beforeend", `<select aria-label="Employé">${options}</select><div role="group" aria-label="Points montrés">${boxes}</div>`);
  });
  expect(await longChoiceLists(page)).toEqual(["<select> « Employé » : 11 choix", "cases « Points montrés » : 11"]);
});

test("le balayage des largeurs voit un bouton collé à la liste sous lui", async ({ page }) => {
  // The sixth stuck block the owner saw (#167): the invitation list right under its button.
  await loginAsGerant(page);
  await page.goto("/membres/inviter");
  await page.getByRole("button", { name: "Créer un lien d'invitation" }).click();
  await expect(page.getByLabel("Nouveau lien d'invitation")).toBeVisible();
  expect(await touchingBlocks(page)).toEqual([]);
  await page.addStyleTag({ content: ".panel form + .invitation-list { margin-top: 0 !important; }" });
  expect(await touchingBlocks(page)).toContainEqual(
    expect.stringMatching(/^button\.btn « Créer un lien d'invitation » et li « .* » : 0 px$/),
  );
});

test("au téléphone, les en-têtes de la page Marchandises restent au-dessus des lignes et les trient", async ({ page }) => {
  const tag = uniqueName("Tri tel");
  await createProduct(`${tag} Aiguille`, { category: "Autres ressources", unit: "unité", sellPrice: 3 });
  await createProduct(`${tag} bois`, { category: "Autres ressources", unit: "unité", sellPrice: 1 });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(tag);
  const grid = page.getByRole("region", { name: "Autres ressources" });
  const names = grid.locator(".stock-name");
  await expect(names).toHaveText([`${tag} Aiguille`, `${tag} bois`]);

  await grid.getByRole("button", { name: "Vente", exact: true }).click();
  await expect(names).toHaveText([`${tag} bois`, `${tag} Aiguille`]);
  await grid.getByRole("button", { name: "Vente", exact: true }).click();
  await expect(names).toHaveText([`${tag} Aiguille`, `${tag} bois`]);
  await expectNoSideScroll(page);
});

test("au téléphone, inviter un employé et la page du lien ne débordent pas", async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/membres/inviter`);
  await page.addStyleTag({ content: "body { letter-spacing: 0.04em; }" });
  const section = page.getByRole("region", { name: "Lien d'invitation" });
  await section.getByLabel("Nom de l'employé (facultatif)").fill(uniqueName("Ingrid-Pierre-Brisée"));
  await section.getByRole("button", { name: "Créer un lien d'invitation" }).click();
  const link = await section.getByLabel("Nouveau lien d'invitation").inputValue();
  await expectNoSideScroll(page);

  const visitor = await (await browser.newContext({ ...PHONE, viewport: { width: 320, height: 780 } })).newPage();
  await visitor.goto(link);
  await visitor.addStyleTag({ content: "body { letter-spacing: 0.04em; }" });
  await expect(visitor.getByRole("link", { name: "Entrer avec Discord" })).toBeVisible();
  await expectNoSideScroll(visitor);
});

test("de 320 à 1600 px, la connexion et la page d'un lien d'invitation ne débordent pas et ne collent pas deux blocs", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/membres/inviter`);
  const section = page.getByRole("region", { name: "Lien d'invitation" });
  await section.getByLabel("Nom de l'employé (facultatif)").fill(uniqueName("Ingrid-Pierre-Brisée"));
  await section.getByRole("button", { name: "Créer un lien d'invitation" }).click();
  const link = await section.getByLabel("Nouveau lien d'invitation").inputValue();

  // Signed out, as whoever opens these pages.
  const visitor = await (await browser.newContext()).newPage();
  const check = async (where: string) => {
    await visitor.addStyleTag({ content: "body { letter-spacing: 0.04em; }" });
    await expectNoSideScroll(visitor);
    expect(await touchingBlocks(visitor), where).toEqual([]);
  };
  for (let width = 320; width <= 1600; width += 80) {
    await visitor.setViewportSize({ width, height: 900 });
    await visitor.goto("/connexion");
    await expect(visitor.getByRole("button", { name: "Se connecter" })).toBeVisible();
    await check(`/connexion à ${width} px`);
    // A refused sign-in adds its message under the form.
    await visitor.getByLabel("Identifiant").fill(GERANT.username);
    await visitor.getByLabel("Mot de passe").fill("pas-le-bon");
    await visitor.getByRole("button", { name: "Se connecter" }).click();
    await expect(visitor.locator(ALERT)).toHaveText("Identifiant ou mot de passe incorrect.");
    await check(`/connexion refusée à ${width} px`);
    await visitor.goto(link);
    await expect(visitor.getByRole("link", { name: "Entrer avec Discord" })).toBeVisible();
    await check(`l'invitation à ${width} px`);
  }
  await visitor.context().close();
});

test("de 320 à 1600 px, l'initialisation d'une nouvelle boutique ne déborde pas et ses étapes ne se collent pas", async ({ page }) => {
  await openShop(page, uniqueName("Étal de Vendeaume"));
  const steps = page.getByRole("region", { name: "Initialiser la boutique" }).getByRole("listitem");
  for (let width = 320; width <= 1600; width += 160) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    await expect(steps).toHaveCount(2);
    await page.addStyleTag({ content: "body { letter-spacing: 0.04em; }" });
    await expectNoSideScroll(page);
    // Side by side or one under the other, the two steps keep a gap between them.
    const [one, two] = [(await steps.nth(0).boundingBox())!, (await steps.nth(1).boundingBox())!];
    const gap = two.y >= one.y + one.height - 1 ? two.y - (one.y + one.height) : two.x - (one.x + one.width);
    expect(gap, `à ${width} px`).toBeGreaterThanOrEqual(8);
    // The amount and its button do not overlap.
    const field = (await page.getByLabel("Septims dans la caisse").boundingBox())!;
    const button = (await page.getByRole("button", { name: "Mettre en caisse" }).boundingBox())!;
    const apart = button.x >= field.x + field.width || button.y >= field.y + field.height;
    expect(apart, `à ${width} px`).toBe(true);
    // Side by side, the two steps' buttons line up at the bottom of their cards.
    if (two.y < one.y + one.height) {
      const other = (await page.getByRole("link", { name: "Importer le stock" }).boundingBox())!;
      expect(Math.abs(other.y - button.y), `à ${width} px`).toBeLessThanOrEqual(1);
    }
  }
});

test("de 320 à 1600 px, une nouvelle marchandise dans un achat ne déborde pas et ses champs ne se collent pas", async ({ page }) => {
  await loginAsGerant(page);
  for (let width = 320; width <= 1600; width += 160) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/achat-vente/achat");
    const form = page.getByRole("region", { name: "Inscrire un achat" });
    await form.getByRole("combobox", { name: "Marchandise", exact: true }).fill(uniqueName("Défense de horqueur"));
    await form.getByRole("option", { name: "Nouvelle marchandise (entre en stock)…" }).click();
    await page.addStyleTag({ content: "body { letter-spacing: 0.04em; }" });
    await expectNoSideScroll(page);
    // Name, category and unit: side by side or one under the other, never on top of each other.
    const boxes = await Promise.all(
      ["Nom de la nouvelle marchandise", "Catégorie", "Unité (au singulier)"].map(
        async (label) => (await form.getByLabel(label).boundingBox())!,
      ),
    );
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = b.x >= a.x + a.width + 8 || a.x >= b.x + b.width + 8 || b.y >= a.y + a.height || a.y >= b.y + b.height;
        expect(apart, `à ${width} px`).toBe(true);
      }
    }
  }
});
