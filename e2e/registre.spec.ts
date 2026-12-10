import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import {
  ALERT,
  CITIZENS,
  setPrivilegedPrice,
  createMember,
  COMPTOIR,
  copyLine,
  createProduct,
  createTransactions,
  loginAs,
  loginAsGerant,
  newEmployeePage,
  pickMember,
  pickProduct,
  setRole,
  uniqueName,
} from "./helpers";

/** Writes a line through its form; the form then brings the member back to the register. */
async function record(
  page: Page,
  kind: "vente" | "achat",
  { product, quantity, counterparty }: { product: string; quantity: number; counterparty?: string },
) {
  await page.goto(`/achat-vente/${kind}`);
  const form = page.getByRole("region", { name: kind === "vente" ? "Inscrire une vente" : "Inscrire un achat" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill(String(quantity));
  // The tariff fills the amount on its own.
  await expect(form.getByLabel("Montant (septims)")).not.toHaveValue("");
  if (counterparty) await form.getByLabel("Nom RP du client / vendeur (facultatif)").fill(counterparty);
  // The box starts « pas encore en caisse »: these septims go through the till now.
  await form.getByLabel(kind === "vente" ? "Pas encore mis en caisse" : "Pas encore sorti de la caisse").uncheck();
  await form.getByRole("button", { name: kind === "vente" ? "Confirmer la vente" : "Confirmer l'achat" }).click();
  await expect(page).toHaveURL(/\/achat-vente\?inscrit=\d+$/);
  const status = page.getByRole("status").filter({ hasText: `${quantity} × ${product}` });
  await expect(status).toBeVisible();
  return status;
}

async function stockOf(page: Page, product: string) {
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(product);
  return page.getByTestId(`stock-${product}`).getByTestId("stock-value");
}

test("un achat puis une vente mettent à jour le stock et le registre", async ({ browser }) => {
  const product = uniqueName("Peau de dragon");
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  const { page } = await newEmployeePage(browser, "brelyna");

  await expect(await record(page, "achat", { product, quantity: 10, counterparty: "Aela" })).toHaveText(
    `Achat inscrit : 10 × ${product}, 20 septims.`,
  );
  await expect(page.getByTestId("registre").locator("tr.fresh")).toContainText("Aela");
  await expect(await record(page, "vente", { product, quantity: 4, counterparty: "Belethor" })).toContainText(
    "12 septims",
  );

  await expect(await stockOf(page, product)).toHaveText("6");

  await page.getByRole("link", { name: "Achat / Vente" }).click();
  const rows = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  await expect(rows.filter({ hasText: "Belethor" })).toContainText(/Vente.*4.*\+12 septims/);
  await expect(rows.filter({ hasText: "Aela" })).toContainText(/Achat.*10.*−20 septims/);

  await page.getByLabel("Opération").selectOption("rachat");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/type=rachat/);
  await expect(rows.filter({ hasText: "Aela" })).toBeVisible();
  await expect(rows.filter({ hasText: "Belethor" })).toHaveCount(0);
});

test("une vente peut dépasser le stock : un avertissement, et le stock s'arrête à zéro", async ({ browser }) => {
  const product = uniqueName("Peau de loup-garou");
  await createProduct(product, { stock: 2 });
  const { page } = await newEmployeePage(browser, "onmund");
  await page.goto("/achat-vente");
  await page.getByRole("main").getByRole("link", { name: /Nouvelle vente/ }).click();
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, product);
  await expect(form.getByTestId("stock-dispo")).toHaveText("En stock : 2 peaux");
  const warning = form.getByTestId("stock-dispo").getByRole("img", { name: /^Stock insuffisant/ });
  await expect(warning).toHaveCount(0);
  await form.getByLabel("Quantité").fill("5");
  // The stock turns orange with a warning sign; nothing blocks the sale.
  await expect(warning).toBeVisible();
  await expect(form.getByTestId("stock-dispo").locator("strong")).toHaveCSS("color", "rgb(245, 132, 60)");
  await expect(form.locator(ALERT)).toHaveCount(0);
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: `5 × ${product}` })).toContainText("15 septims");
  await expect(await stockOf(page, product)).toHaveText("0");

  // With nothing left, a sale still goes through and the stock stays at zero.
  await record(page, "vente", { product, quantity: 1 });
  await expect(await stockOf(page, product)).toHaveText("0");

  // Cancelling puts back what really left the stock: 2 peaux, not 5, and nothing for the last sale.
  await page.goto("/achat-vente");
  const rows = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  // The confirmation says the same: what the line really took, not what it sold.
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    return dialog.accept();
  });
  for (const quantity of ["1", "5"]) {
    const row = rows.filter({ has: page.locator("td.cell-qty", { hasText: new RegExp(`^${quantity}$`) }) });
    await row.getByRole("button", { name: /Annuler/ }).click();
    await expect(row).toContainText("Annulée par");
  }
  expect(asked[0]).toContain("Le stock ne change pas.");
  expect(asked[1]).toContain(`2 ${product} reviendront en stock.`);
  await expect(await stockOf(page, product)).toHaveText("2");
});

test("une quantité au-delà d'un million est refusée avec un message", async ({ browser }) => {
  const product = uniqueName("Peau de horqueur");
  await createProduct(product, { stock: 1 });
  const { page } = await newEmployeePage(browser, "onmund");
  await page.goto("/achat-vente/achat");
  const form = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(form, product);
  const quantity = form.getByLabel("Quantité");
  await quantity.evaluate((el) => el.removeAttribute("max"));
  await quantity.fill("2000000");
  await form.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(form.locator(ALERT)).toHaveText("La quantité doit être un nombre entier entre 1 et 1 000 000.");
  await expect(await stockOf(page, product)).toHaveText("1");
});

test("un article hors stock s'inscrit avec son nom", async ({ browser }) => {
  const label = uniqueName("Trophée de dragon");
  const { page } = await newEmployeePage(browser, "j-zargo");
  await page.goto("/achat-vente");
  await page.getByRole("main").getByRole("link", { name: /Nouvelle vente/ }).click();
  // The form has a page of its own, without the register.
  await expect(page).toHaveURL(/\/achat-vente\/vente$/);
  await expect(page.getByRole("heading", { name: "Nouvelle vente", level: 1 })).toBeVisible();
  await expect(page.getByTestId("registre")).toHaveCount(0);
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  // No explanatory sentence about the amount under the lines.
  await expect(form.getByText("Le montant de chaque marchandise")).toHaveCount(0);
  await pickProduct(form, "Autre article (hors stock)…");
  await form.getByLabel("Nom de l'article").fill(label);
  await form.getByLabel("Montant (septims)").fill("500");
  await form.getByLabel("Pas encore mis en caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: label })).toHaveText(
    `Vente inscrite : 1 × ${label}, 500 septims.`,
  );
  await expect(
    page.getByTestId("registre").getByRole("row").filter({ hasText: label }),
  ).toContainText("+500 septims");
});

test("l'article hors stock reprend le nom tapé dans le champ Marchandise", async ({ browser }) => {
  const label = uniqueName("Pomme");
  const { page } = await newEmployeePage(browser, "j-ysolda");
  await page.goto("/achat-vente/achat");
  const form = page.getByRole("region", { name: "Inscrire un achat" });
  const box = form.getByRole("combobox", { name: "Marchandise", exact: true });
  await box.fill(label);
  await form.getByRole("option", { name: "Autre article (hors stock)…" }).click();
  await expect(box).toHaveValue("Autre article (hors stock)…");
  await expect(form.getByLabel("Nom de l'article")).toHaveValue(label);
  await form.getByLabel("Montant (septims)").fill("7");
  await form.getByLabel("Pas encore sorti de la caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page.getByRole("status").filter({ hasText: label })).toHaveText(
    `Achat inscrit : 1 × ${label}, 7 septims.`,
  );
});

test("un nom qui ne correspond à rien devient un article hors stock avec Entrée ou Tab", async ({ browser }) => {
  const label = uniqueName("Poire");
  const product = uniqueName("Peau de renard");
  await createProduct(product, { stock: 2, sellPrice: 3 });
  const { page } = await newEmployeePage(browser, "j-hulda");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  const first = form.getByRole("group", { name: "Marchandise 1" });
  const box = first.getByRole("combobox", { name: "Marchandise", exact: true });

  // Enter: "Autre article" is highlighted, and taken with the typed name.
  await box.fill(label);
  await expect(form.getByRole("option", { name: "Autre article (hors stock)…" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await box.press("Enter");
  await expect(box).toHaveValue("Autre article (hors stock)…");
  await expect(first.getByLabel("Nom de l'article")).toHaveValue(label);
  await first.getByLabel("Montant (septims)").fill("4");

  // Tab: same, and the cursor moves on to the quantity.
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  const second = form.getByRole("group", { name: "Marchandise 2" });
  const box2 = second.getByRole("combobox", { name: "Marchandise", exact: true });
  await box2.pressSequentially(`${label}-bis`);
  await box2.press("Tab");
  await expect(box2).toHaveValue("Autre article (hors stock)…");
  await expect(second.getByLabel("Nom de l'article")).toHaveValue(`${label}-bis`);
  await expect(second.getByLabel("Quantité")).toBeFocused();
  await second.getByLabel("Montant (septims)").fill("3");

  // A name that matches a product still picks the product.
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  const third = form.getByRole("group", { name: "Marchandise 3" });
  const box3 = third.getByRole("combobox", { name: "Marchandise", exact: true });
  await box3.pressSequentially(product.slice(-12));
  await box3.press("Tab");
  await expect(box3).toHaveValue(product);
  await expect(third.getByLabel("Nom de l'article")).toHaveCount(0);

  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: label })).toContainText(`1 × ${label}`);
});

test("la marchandise d'une vente ou d'un achat se cherche en tapant", async ({ browser }) => {
  const product = uniqueName("Peau de mammouth");
  await createProduct(product, { stock: 3 });
  const { page } = await newEmployeePage(browser, "faralda");
  for (const [kind, region, submit] of [
    ["vente", "Inscrire une vente", "Confirmer la vente"],
    ["achat", "Inscrire un achat", "Confirmer l'achat"],
  ] as const) {
    await page.goto(`/achat-vente/${kind}`);
    const form = page.getByRole("region", { name: region });
    const box = form.getByRole("combobox", { name: "Marchandise" });
    // Nothing chosen yet: the form is refused.
    await form.getByRole("button", { name: submit }).click();
    await expect(page).toHaveURL(new RegExp(`/achat-vente/${kind}$`));
    await expect(box).toHaveValue("");

    // The list keeps the categories and ends with the item outside the stock.
    await box.click();
    await expect(form.getByRole("listbox")).toContainText("Peaux");
    await expect(form.getByRole("option").last()).toHaveText("Autre article (hors stock)…");

    // Typing filters; Enter picks the product.
    await box.fill(product.slice(-12));
    // A purchase can also create a merchandise the shop does not know yet.
    await expect(form.getByRole("option")).toHaveText(
      kind === "achat"
        ? [product, "Nouvelle marchandise (entre en stock)…", "Autre article (hors stock)…"]
        : [product, "Autre article (hors stock)…"],
    );
    await box.press("Enter");
    await expect(box).toHaveValue(product);
    await expect(form.getByRole("listbox")).toHaveCount(0);
    await expect(form.getByTestId("stock-dispo")).toHaveText("En stock : 3 peaux");
    await expect(form.getByLabel("Montant (septims)")).not.toHaveValue("");

    // A name typed without picking anything keeps the product already chosen.
    await box.fill("introuvable-xyz");
    await expect(form.getByRole("listbox")).toContainText("Aucune marchandise ne correspond.");
    await box.press("Escape");
    await expect(box).toHaveValue(product);
    await expect(form.getByLabel("Nom de l'article")).toHaveCount(0);
  }
});

test("annuler une ligne rétablit le stock, et seul l'auteur ou un gérant le peut", async ({ page, browser }) => {
  const product = uniqueName("Peau de smilodon");
  await createProduct(product, { stock: 5 });
  const { page: author } = await newEmployeePage(browser, "tolfdir");
  const { page: colleague } = await newEmployeePage(browser, "urag");
  await record(author, "vente", { product, quantity: 3 });
  await expect(await stockOf(author, product)).toHaveText("2");

  // A colleague cannot cancel someone else's line; a gérant can.
  await colleague.goto("/achat-vente");
  const theirRow = colleague.getByTestId("registre").getByRole("row").filter({ hasText: product });
  await expect(theirRow).toBeVisible();
  await expect(theirRow.getByRole("button", { name: /Annuler/ })).toHaveCount(0);
  await loginAsGerant(page);
  await page.goto("/achat-vente");
  await expect(
    page.getByTestId("registre").getByRole("row").filter({ hasText: product }).getByRole("button", { name: /Annuler/ }),
  ).toBeVisible();

  await author.goto("/achat-vente");
  const row = author.getByTestId("registre").getByRole("row").filter({ hasText: product });
  author.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: /Annuler/ }).click();
  await expect(row).toContainText("Annulée par");
  await expect(row.getByRole("button", { name: /Annuler/ })).toHaveCount(0);
  await expect(await stockOf(author, product)).toHaveText("5");

  // Restoring it is theirs too: the colleague sees it cancelled, with no button.
  await colleague.reload();
  await expect(theirRow).toContainText("Annulée par");
  await expect(theirRow.getByRole("button", { name: /Rétablir/ })).toHaveCount(0);
});

// The hidden button is not the only guard: the server refuses too. A gérant
// demoted while the register is open still sees the button, and is refused.
test("le serveur refuse d'annuler la ligne d'un autre à qui n'est plus gérant", async ({ browser }) => {
  const product = uniqueName("Peau de horqueur");
  await createProduct(product, { stock: 5 });
  const { page: author } = await newEmployeePage(browser, "onmund");
  await record(author, "vente", { product, quantity: 2 });

  const username = uniqueName("faralda").toLowerCase();
  await createMember(username, "mot-de-passe", "gerant");
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, username, "mot-de-passe");
  await page.goto("/achat-vente");
  const row = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  const cancel = row.getByRole("button", { name: /Annuler/ });
  await expect(cancel).toBeVisible();

  await setRole(username, "employe");
  page.once("dialog", (dialog) => dialog.accept());
  await cancel.click();
  await expect(row.locator(ALERT)).toHaveText("Seul un gérant peut annuler la ligne d'un autre membre.");
  await page.reload();
  await expect(row).not.toContainText("Annulée par");
  await expect(await stockOf(page, product)).toHaveText("3");
});

test("le grand livre montre la caisse et les dernières écritures", async ({ browser }) => {
  const product = uniqueName("Peau de mammouth");
  await createProduct(product, { buyPrice: 5, sellPrice: 8, stock: 3 });
  const { page, username } = await newEmployeePage(browser, "faralda");
  await record(page, "vente", { product, quantity: 2 });
  // Money in the till outside sales and purchases: the Grand livre no longer details it.
  await createTransactions(username, 1, { amount: 5, kind: "entree" });

  await page.getByRole("link", { name: "Grand livre" }).click();
  await expect(page.getByTestId("caisse-totale")).toContainText("Trésorerie");
  await expect(page.getByTestId("tresorerie-actuelle")).toHaveText(/^−?\d[\d\s]* septims?$/);
  await expect(page.getByTestId("tresorerie-en-attente")).toHaveText(/^[+−]?\d[\d\s]* septims? pas encore en caisse$/);
  await expect(page.getByTestId("caisse-totale")).not.toContainText("hors achats et ventes");
  await expect(page.getByTestId("caisse-jour")).toHaveCount(0);
  await expect(page.getByTestId("caisse-semaine")).toHaveCount(0);
  // The figures count from the end of the week, which only a gérant declares.
  await expect(page.getByTestId("fin-de-semaine")).toContainText("Depuis");
  await expect(page.getByRole("button", { name: "Déclarer la fin de semaine" })).toHaveCount(0);
  // The sale itself is checked in the register filtered on its author: parallel
  // tests write enough to push it out of the 25 latest entries (#456).
  await page.getByRole("link", { name: "Achat / Vente" }).click();
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  await expect(page.getByTestId("registre").getByRole("row").filter({ hasText: product })).toContainText(
    "+16 septims",
  );
});

test("le grand livre montre les 25 dernières écritures", async ({ browser }) => {
  const { page, username } = await newEmployeePage(browser, "brelyna");
  // More than 25 entries in the shop, whatever the other tests write. Dated a day
  // back, as by default: at now() they pushed the fresh lines of the tests running
  // alongside out of the 25 latest, and out of their confirmation (#456).
  await createTransactions(username, 30);
  await page.goto(COMPTOIR);
  await expect(page.getByTestId("registre").locator('[data-testid^="ligne-"]')).toHaveCount(25);
});

test("les quatre actions sont dans l'en-tête de chaque page, pareilles, le mouvement de caisse pour les gérants", async ({
  page,
  browser,
}) => {
  // Wide enough for one row: under 1320 px the actions take a row of their own.
  await page.setViewportSize({ width: 1440, height: 800 });
  await loginAsGerant(page);
  const names = ["Mouvement de caisse", "Mouvement de stock", "Nouvel achat", "Nouvelle vente"];
  for (const path of [COMPTOIR, "/inventaire", "/contacts"]) {
    await page.goto(path);
    const actions = page.getByRole("navigation", { name: "Inscrire au registre" });
    // Between the shop's name and the member's name, all alike.
    const links = actions.getByRole("link");
    await expect(links).toHaveCount(4);
    for (const [i, name] of names.entries()) await expect(links.nth(i)).toHaveAccessibleName(name);
    for (const name of names) await expect(actions.getByRole("link", { name })).not.toHaveClass(/btn-primary/);
    const shop = (await page.getByTestId("shop-name").boundingBox())!;
    const member = (await page.getByTestId("member-name").boundingBox())!;
    const box = (await actions.boundingBox())!;
    expect(box.x).toBeGreaterThan(shop.x + shop.width);
    expect(box.x + box.width).toBeLessThan(member.x);
  }
  // The Grand livre no longer has its own row of buttons.
  await page.goto(COMPTOIR);
  await expect(page.getByTestId("tresorerie-actuelle")).toBeVisible();
  await expect(page.getByRole("link", { name: /Mouvement de stock/ })).toHaveCount(1);
  // Each opens its page.
  await page.getByRole("link", { name: "Nouvel achat" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nouvel achat" })).toBeVisible();
  await page.getByRole("link", { name: "Mouvement de caisse" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mouvement de caisse" })).toBeVisible();

  // An employee has the three others, and no cash movement anywhere.
  const { page: employee } = await newEmployeePage(browser, "brand-shei");
  const actions = employee.getByRole("navigation", { name: "Inscrire au registre" });
  await expect(actions.getByRole("link")).toHaveCount(3);
  for (const [i, name] of names.slice(1).entries()) await expect(actions.getByRole("link").nth(i)).toHaveAccessibleName(name);
  await employee.goto("/achat-vente");
  await expect(employee.getByRole("main").getByRole("link", { name: /Nouvelle vente/ })).toBeVisible();
  await expect(employee.getByRole("link", { name: /Mouvement de caisse/ })).toHaveCount(0);
  await employee.goto("/achat-vente/caisse");
  await expect(employee.getByRole("heading", { level: 1, name: "Grand livre" })).toBeVisible();
  await expect(employee.getByRole("region", { name: "Inscrire un mouvement de caisse" })).toHaveCount(0);
});

test("le registre est paginé", async ({ browser }) => {
  const { page, username } = await newEmployeePage(browser, "mjoll");
  await createTransactions(username, 30);
  await page.getByRole("link", { name: "Achat / Vente" }).click();
  const pages = page.getByRole("navigation", { name: "Pages du registre" });
  await expect(pages).toContainText(/Page 1 sur \d+/);
  await expect(page.getByTestId("registre").locator("tbody tr")).toHaveCount(25);
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pages).toContainText(/Page 2 sur \d+/);
  await pages.getByRole("link", { name: "Précédent" }).click();
  await expect(pages).toContainText(/Page 1 sur/);
});

test("le filtre par dates et la caisse de la sélection, annulation comprise", async ({ page, browser }) => {
  // A day of its own, years back, so no other test writes on it.
  const day = `2020-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`;
  const { username } = await newEmployeePage(browser, "ralof");
  await createTransactions(username, 3, { at: `'${day}T12:00:00+01:00'::timestamptz`, amount: 7, label: "Vente du passé" });

  await loginAsGerant(page);
  await page.goto("/achat-vente");
  await page.getByLabel("Du", { exact: true }).fill(day);
  await page.getByLabel("Au", { exact: true }).fill(day);
  await page.getByRole("button", { name: "Filtrer" }).click();
  const table = page.getByTestId("registre");
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(page.getByTestId("totaux-registre")).toContainText("+21 septims");

  // A wider range still finds them, written either way round.
  await page.goto(`/achat-vente?au=${day}&du=2019-01-01`);
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await page.goto(`/achat-vente?du=${day}&au=2019-01-01`);
  await expect(table.locator("tbody tr")).toHaveCount(3);

  // A cancelled line leaves the till.
  await page.goto(`/achat-vente?du=${day}&au=${day}`);
  page.once("dialog", (dialog) => dialog.accept());
  await cancelOneLine(page, "Vente du passé 1", page.url());
  await expect(table.locator("tbody tr").filter({ hasText: "Vente du passé 1" })).toContainText("Annulée par Lomone");
  await expect(page.getByTestId("totaux-registre")).toContainText("+14 septims");
});

test("le montant suit le tarif, et le crayon permet de le changer", async ({ browser }) => {
  const product = uniqueName("Peau de horqueur");
  await createProduct(product, { buyPrice: 2, sellPrice: 3, stock: 10 });
  const { page } = await newEmployeePage(browser, "lydia");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  const amount = form.getByLabel("Montant (septims)");
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("4");
  await expect(amount).toHaveValue("12");
  await expect(amount).not.toBeEditable();
  await form.getByLabel("Quantité").fill("5");
  await expect(amount).toHaveValue("15");

  await form.getByRole("button", { name: "Modifier le montant" }).click();
  await expect(amount).toBeEditable();
  await amount.fill("13");
  await form.getByLabel("Pas encore mis en caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: product })).toHaveText(
    `Vente inscrite : 5 × ${product}, 13 septims.`,
  );
});

test("sous le stock, le formulaire montre le prix utilisé par défaut", async ({ browser }) => {
  const product = uniqueName("Peau de chaurus");
  const unpriced = uniqueName("Peau de netch");
  await createProduct(product, { buyPrice: 1, buyQty: 5, sellPrice: 3, bulkMin: 10, bulkPrice: 2, stock: 20 });
  await createProduct(unpriced, { buyPrice: null, sellPrice: null });
  const { page } = await newEmployeePage(browser, "ralof");

  await page.goto("/achat-vente/achat");
  const purchase = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(purchase, product);
  await expect(purchase.getByTestId("prix-par-defaut")).toHaveText("Prix par défaut : 1 septim / 5 unités");
  // Only the figures stand out in gold, not their labels.
  const gold = "rgb(207, 174, 110)";
  const price = purchase.getByTestId("prix-par-defaut").locator("strong");
  await expect(price).toHaveText("1 septim / 5 unités");
  await expect(price).toHaveCSS("color", gold);
  await expect(purchase.getByTestId("prix-par-defaut")).not.toHaveCSS("color", gold);
  const stock = purchase.getByTestId("stock-dispo").locator("strong");
  await expect(stock).toHaveText("20 peaux");
  await expect(stock).toHaveCSS("color", gold);
  await pickProduct(purchase, unpriced);
  await expect(purchase.getByTestId("prix-par-defaut")).toHaveText("Prix par défaut : aucun tarif");

  // A sale switches to the wholesale price from its threshold.
  await page.goto("/achat-vente/vente");
  const sale = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(sale, product);
  await expect(sale.getByTestId("prix-par-defaut")).toHaveText("Prix par défaut : 3 septims / unité");
  await sale.getByLabel("Quantité").fill("10");
  await expect(sale.getByTestId("prix-par-defaut")).toHaveText(
    "Prix par défaut : 2 septims / unité (prix de gros)",
  );
  await expect(sale.getByLabel("Montant (septims)")).toHaveValue("20");
});

test("annuler un achat retire la marchandise, sauf si elle est déjà vendue", async ({ browser }) => {
  const kept = uniqueName("Peau de sabrecat");
  const sold = uniqueName("Peau de troll");
  await createProduct(kept, { buyPrice: 2, sellPrice: 3 });
  await createProduct(sold, { buyPrice: 2, sellPrice: 3 });
  const { page } = await newEmployeePage(browser, "camilla");
  await record(page, "achat", { product: kept, quantity: 4 });
  await record(page, "achat", { product: sold, quantity: 10 });
  await record(page, "vente", { product: sold, quantity: 8 });

  // Goods still in stock leave it again.
  await page.goto("/achat-vente?type=rachat");
  const keptRow = page.getByTestId("registre").getByRole("row").filter({ hasText: kept });
  page.once("dialog", (dialog) => dialog.accept());
  await keptRow.getByRole("button", { name: /Annuler/ }).click();
  await expect(keptRow).toContainText("Annulée par");
  await expect(await stockOf(page, kept)).toHaveText("0");

  // Goods already sold cannot come back out: the line stays.
  await page.goto("/achat-vente?type=rachat");
  const soldRow = page.getByTestId("registre").getByRole("row").filter({ hasText: sold });
  page.once("dialog", (dialog) => dialog.accept());
  await soldRow.getByRole("button", { name: /Annuler/ }).click();
  await expect(soldRow.locator(ALERT)).toContainText("la marchandise rachetée a déjà été vendue");
  await expect(soldRow).not.toContainText("Annulée par");
  await expect(await stockOf(page, sold)).toHaveText("2");
});

test("une ligne annulée se rétablit, et le stock suit ce qui reste", async ({ browser }) => {
  const product = uniqueName("Peau de chaurus");
  await createProduct(product, { stock: 5 });
  const { page } = await newEmployeePage(browser, "sorine");
  await record(page, "vente", { product, quantity: 3 });
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    return dialog.accept();
  });

  await page.goto("/achat-vente");
  const rows = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  const first = rows.filter({ has: page.locator("td.cell-qty", { hasText: /^3$/ }) });
  await first.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(first).toContainText("Annulée par");
  await expect(await stockOf(page, product)).toHaveText("5");

  // Meanwhile, another sale leaves only 1: restoring takes what is left, like a new sale.
  await record(page, "vente", { product, quantity: 4 });
  await page.goto("/achat-vente");
  await first.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(first).not.toContainText("Annulée");
  await expect(first.getByRole("button", { name: /^Annuler la vente/ })).toBeVisible();
  expect(asked.at(-1)).toContain(`3 ${product} sortiront à nouveau du stock, autant qu'il en reste.`);
  await expect(await stockOf(page, product)).toHaveText("0");

  // Cancelled again, it gives back only what it took the second time.
  await page.goto("/achat-vente");
  await first.getByRole("button", { name: /^Annuler la vente/ }).click();
  expect(asked.at(-1)).toContain(`1 ${product} reviendront en stock.`);
  await expect(first).toContainText("Annulée par");
  await expect(await stockOf(page, product)).toHaveText("1");
});

test("une ligne de l'ancienne app annulée puis rétablie rend le bon stock", async ({ browser }) => {
  const product = uniqueName("Peau de spriggan");
  await createProduct(product, { stock: 10 });
  const { page, username } = await newEmployeePage(browser, "brelyna");
  // Imported from the old app: a sale with no stock movement tied to it.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into transactions (shop_id, kind, product_id, label, quantity, amount, member_id)
      select 1, 'vente', p.id, p.name, 4, 12, m.id from products p, members m
      where p.name = ${product} and m.username = ${username}`;
  } finally {
    await sql.end();
  }
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/achat-vente");
  const row = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  await row.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(row).toContainText("Annulée par");
  await expect(await stockOf(page, product)).toHaveText("14");
  await page.goto("/achat-vente");
  await row.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(row).not.toContainText("Annulée");
  await expect(await stockOf(page, product)).toHaveText("10");
  await page.goto("/achat-vente");
  await row.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(row).toContainText("Annulée par");
  await expect(await stockOf(page, product)).toHaveText("14");
});

test("toute une vente de plusieurs lignes s'annule et se rétablit en un clic", async ({ browser }) => {
  const hide = uniqueName("Peau de loup");
  const meat = uniqueName("Viande de loup");
  const fang = uniqueName("Croc de loup");
  await createProduct(hide, { sellPrice: 3, stock: 10 });
  await createProduct(meat, { sellPrice: 5, stock: 10, category: "Viandes et venaison", unit: "pièce" });
  await createProduct(fang, { sellPrice: 1, stock: 10 });
  const { page, username } = await newEmployeePage(browser, "jzargo");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  for (const [n, product, quantity] of [
    [1, hide, "2"],
    [2, meat, "3"],
    [3, fang, "4"],
  ] as const) {
    if (n > 1) await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
    await pickProduct(line(form, n), product);
    await line(form, n).getByLabel("Quantité").fill(quantity);
  }
  await form.getByLabel("Pas encore mis en caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: hide })).toBeVisible();

  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const filtered = page.url();
  const table = page.getByTestId("registre");
  const lines = table.locator("tbody tr");
  await expect(lines).toHaveCount(3);
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    return dialog.accept();
  });

  // One line cancelled alone, from the entry's page; the button cancels the two others.
  await cancelOneLine(page, meat, filtered);
  await expect(lines.filter({ hasText: meat })).toContainText("Annulée par");
  await expect(table.getByRole("button", { name: /^Annuler la vente/ })).toHaveCount(0);
  await table.getByRole("button", { name: "Tout annuler : les 2 lignes de cette vente" }).click();
  expect(asked.at(-1)).toContain(`• 2 × ${hide}\n• 4 × ${fang}`);
  await expect(table.locator("[role=alert]")).toHaveCount(0);
  await expect(lines.filter({ hasText: "Annulée par" })).toHaveCount(3);
  await expect(table.getByRole("button", { name: /^Tout annuler/ })).toHaveCount(0);
  for (const product of [hide, meat, fang]) await expect(await stockOf(page, product)).toHaveText("10");

  // And back, all three at once.
  await page.goto(filtered);
  await table.getByRole("button", { name: "Tout rétablir : les 3 lignes de cette vente" }).click();
  expect(asked.at(-1)).toContain(`• 2 × ${hide}\n• 3 × ${meat}\n• 4 × ${fang}`);
  await expect(lines.filter({ hasText: "Annulée" })).toHaveCount(0);
  await expect(table.getByTestId("total-ecriture").filter({ visible: true })).toHaveText("Total : +25 septims");
  // The buttons for the whole entry sit on its first line, where a single line has its own.
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const first = lines.first().locator("td.cell-actions");
    const edit = first.getByRole("link", { name: /^Modifier les transactions/ });
    const cancel = first.getByRole("button", { name: /^Tout annuler/ });
    await expect(edit).toBeVisible();
    await expect(cancel).toBeVisible();
    // One under the other, the same width, so they don't widen the line.
    const [e, c] = [await edit.boundingBox(), await cancel.boundingBox()];
    expect(c!.y).toBeGreaterThanOrEqual(e!.y + e!.height);
    expect(Math.abs(c!.x - e!.x)).toBeLessThan(1);
    expect(Math.abs(c!.width - e!.width)).toBeLessThan(1);
    // The other lines have no buttons of their own.
    await expect(lines.locator("td.cell-actions").getByRole("button")).toHaveCount(1);
    await expect(lines.locator("td.cell-actions").getByRole("link")).toHaveCount(1);
  }
  for (const [product, left] of [
    [hide, "8"],
    [meat, "7"],
    [fang, "6"],
  ]) {
    await expect(await stockOf(page, product)).toHaveText(left);
  }
});

test("un trait discret sépare les lignes d'une même écriture, pas deux écritures", async ({ browser }) => {
  const hide = uniqueName("Peau de horqueur");
  const fang = uniqueName("Croc de horqueur");
  await createProduct(hide, { sellPrice: 4, stock: 10 });
  await createProduct(fang, { sellPrice: 2, stock: 10 });
  const { page, username } = await newEmployeePage(browser, "sorex");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(line(form, 1), hide);
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), fang);
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: hide })).toBeVisible();
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const rows = page.getByTestId("registre").locator("tbody tr");
  await expect(rows).toHaveCount(2);
  const [first, second] = [rows.first(), rows.nth(1)];
  const faint = "rgba(255, 255, 255, 0.07)";

  // As a table: over the second line's article, quantity and septims, not over what the entry shares.
  await page.setViewportSize({ width: 1920, height: 900 });
  const shadow = (row: typeof first, cell: string) =>
    row.locator(cell).evaluate((el) => getComputedStyle(el).boxShadow);
  await expect.poll(() => shadow(second, ".cell-label")).toContain(`${faint} 0px 1px 0px 0px inset`);
  expect(await shadow(second, ".cell-date")).not.toContain(faint);
  expect(await shadow(second, ".cell-party")).not.toContain(faint);
  expect(await shadow(first, ".cell-label")).not.toContain(faint);

  // As a phone card: across the card, over the second line only.
  await page.setViewportSize({ width: 390, height: 900 });
  const image = (row: typeof first) => row.evaluate((el) => getComputedStyle(el).backgroundImage);
  await expect.poll(() => image(second)).toContain(faint);
  expect(await image(first)).toBe("none");
});

test("l'auteur d'une vente en modifie les montants : la caisse suit, le stock ne bouge pas", async ({ browser }) => {
  const hide = uniqueName("Peau d'ours");
  const fang = uniqueName("Croc d'ours");
  await createProduct(hide, { sellPrice: 5, stock: 10 });
  await createProduct(fang, { sellPrice: 2, stock: 10 });
  const { page, username } = await newEmployeePage(browser, "faendal");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(line(form, 1), hide);
  await line(form, 1).getByLabel("Quantité").fill("2");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), fang);
  await line(form, 2).getByLabel("Quantité").fill("3");
  await form.getByLabel("Pas encore mis en caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: "16 septims au total" })).toBeVisible();

  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const filtered = page.url();
  const table = page.getByTestId("registre");
  const lines = table.locator("tbody tr");
  await expect(lines).toHaveCount(2);
  await expect(page.getByTestId("totaux-registre")).toContainText("+16 septims");

  // Everything to zero: the sale stays, its septims no longer count.
  await table.getByRole("link", { name: "Modifier les transactions : les 2 lignes de cette vente" }).click();
  const edit = page.getByRole("region", { name: "Modifier l'écriture" });
  await expect(edit.getByLabel(`2 × ${hide} (septims)`)).toHaveValue("10");
  await expect(edit.getByLabel(`3 × ${fang} (septims)`)).toHaveValue("6");
  await edit.getByRole("button", { name: "Tout mettre à 0" }).click();
  await expect(edit.getByTestId("nouveau-total")).toHaveText("Total : +16 septims → après : 0 septim");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page.getByRole("status")).toHaveText("Écriture modifiée : 0 septim au total.");
  await page.goto(filtered);
  await expect(page.getByTestId("totaux-registre")).toContainText("0 septim");
  await expect(lines.filter({ hasText: `Modifiée par ${username}` })).toHaveCount(2);
  for (const [product, left] of [
    [hide, "8"],
    [fang, "7"],
  ]) {
    await expect(await stockOf(page, product)).toHaveText(left);
  }

  // One line again, to another price.
  await page.goto(filtered);
  await table.getByRole("link", { name: /^Modifier les transactions/ }).click();
  await edit.getByLabel(`2 × ${hide} (septims)`).fill("7");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page.getByRole("status")).toHaveText("Écriture modifiée : +7 septims au total.");
  await page.goto(filtered);
  await expect(page.getByTestId("totaux-registre")).toContainText("+7 septims");
  await expect(lines.filter({ hasText: hide })).toContainText("+7 septims");
});

test("annuler une ligne depuis la page Modifier laisse aux autres leurs vrais montants", async ({ browser }) => {
  const [a, b, c] = ["Peau de troll", "Croc de troll", "Graisse de troll"].map((n) => uniqueName(n));
  for (const [product, price] of [[a, 1], [b, 2], [c, 3]] as const) await createProduct(product, { sellPrice: price, stock: 50 });
  const { page, username } = await newEmployeePage(browser, "brand-shei");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  for (const [i, product] of [a, b, c].entries()) {
    if (i > 0) await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
    await pickProduct(line(form, i + 1), product);
    await line(form, i + 1).getByLabel("Quantité").fill("10");
  }
  await form.getByLabel("Pas encore mis en caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: "60 septims au total" })).toBeVisible();
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);

  await page.getByTestId("registre").getByRole("link", { name: /^Modifier les transactions/ }).click();
  const edit = page.getByRole("region", { name: "Modifier l'écriture" });
  const one = page.getByRole("region", { name: "Annuler une seule ligne" });
  page.once("dialog", (dialog) => dialog.accept());
  await one.getByRole("listitem").filter({ hasText: a }).getByRole("button", { name: "Annuler" }).click();
  await expect(edit.getByLabel(`10 × ${a} (septims)`)).toHaveCount(0);
  await expect(edit.getByLabel(`10 × ${b} (septims)`)).toHaveValue("20");
  await expect(edit.getByLabel(`10 × ${c} (septims)`)).toHaveValue("30");
  await expect(edit.getByTestId("nouveau-total")).toHaveText("Total : +50 septims → après : +50 septims");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page.getByRole("status")).toHaveText("Écriture modifiée : +50 septims au total.");
});

test("seuls l'auteur et un gérant modifient les montants d'une écriture", async ({ browser }) => {
  const label = uniqueName("Vente de Hroki");
  const { page: author, username } = await newEmployeePage(browser, "hroki");
  await createTransactions(username, 1, { amount: 40, label });
  const { page: other } = await newEmployeePage(browser, "carlotta");
  await other.goto("/achat-vente");
  // Only Hroki's lines, so other tests' lines never push it to another page.
  await pickMember(other.locator("main"), username);
  await other.getByRole("button", { name: "Filtrer" }).click();
  await expect(other).toHaveURL(/employe=\d+/);
  const filtered = other.url();
  const row = other.getByTestId("registre").locator("tbody tr").filter({ hasText: label });
  await expect(row).toBeVisible();
  await expect(row.getByRole("link", { name: /^Modifier/ })).toHaveCount(0);
  const id = (await row.getAttribute("data-testid"))!.replace("ligne-", "");
  await other.goto(`/achat-vente/modifier/${id}`);
  await expect(other.getByText("404")).toBeVisible();
  await expect(other.getByRole("region", { name: "Modifier l'écriture" })).toHaveCount(0);

  // The gérant may, and the line says who changed it.
  const gerant = await (await browser.newContext()).newPage();
  await loginAsGerant(gerant);
  await gerant.goto(`/achat-vente/modifier/${id}`);
  const edit = gerant.getByRole("region", { name: "Modifier l'écriture" });
  await edit.getByLabel(`1 × ${label} 1 (septims)`).fill("25");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(gerant.getByRole("status")).toHaveText("Écriture modifiée : +25 septims.");
  await author.goto(filtered);
  const mine = author.getByTestId("registre").locator("tbody tr").filter({ hasText: label });
  await expect(mine).toContainText("+25 septims");
  await expect(mine).toContainText("Modifiée par Lomone");
});

test("modifier une écriture change aussi son libellé, ou le motif d'un mouvement de caisse", async ({ browser }) => {
  const sale = uniqueName("Hydromel de Faendal");
  const wage = uniqueName("Salaire de Faendal");
  const { page, username } = await newEmployeePage(browser, "faendal");
  await createTransactions(username, 1, { amount: 12, label: sale });
  await createTransactions(username, 1, { amount: 30, label: wage, kind: "entree" });
  await page.goto("/achat-vente");
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const filtered = page.url();
  const rows = page.getByTestId("registre").locator("tbody tr");

  // A sale: its label and its septims together.
  await rows.filter({ hasText: sale }).getByRole("link", { name: /^Modifier/ }).click();
  const edit = page.getByRole("region", { name: "Modifier l'écriture" });
  await expect(edit.getByLabel("Libellé")).toHaveValue(`${sale} 1`);
  await edit.getByLabel("Libellé").fill(`${sale} épicé`);
  await expect(edit.getByText(`Avant : ${sale} 1`)).toBeVisible();
  await edit.getByLabel(`1 × ${sale} 1 (septims)`).fill("15");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page.getByRole("status")).toHaveText("Écriture modifiée : +15 septims.");
  await page.goto(filtered);
  const renamed = rows.filter({ hasText: `${sale} épicé` });
  await expect(renamed).toContainText("+15 septims");
  await expect(renamed).toContainText(`Modifiée par ${username}`);
  await expect(rows.filter({ hasText: `${sale} 1` })).toHaveCount(0);

  // A cash movement: its reason only, the septims stay.
  await rows.filter({ hasText: wage }).getByRole("link", { name: /^Modifier/ }).click();
  await edit.getByLabel("Motif").fill(`${wage} de la semaine`);
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page.getByRole("status")).toHaveText("Écriture modifiée : +30 septims.");
  await page.goto(filtered);
  await expect(rows.filter({ hasText: `${wage} de la semaine` })).toContainText("+30 septims");
});

test("tout annuler un achat dont une marchandise est déjà vendue ne change aucune ligne", async ({ browser }) => {
  const kept = uniqueName("Peau de daim");
  const sold = uniqueName("Peau de mammouth");
  await createProduct(kept, { buyPrice: 2 });
  await createProduct(sold, { buyPrice: 2 });
  const { page, username } = await newEmployeePage(browser, "derkeethus");
  await page.goto("/achat-vente/achat");
  const form = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(line(form, 1), kept);
  await line(form, 1).getByLabel("Quantité").fill("4");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), sold);
  await line(form, 2).getByLabel("Quantité").fill("10");
  await form.getByLabel("Pas encore sorti de la caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page.getByRole("status").filter({ hasText: kept })).toBeVisible();
  await record(page, "vente", { product: sold, quantity: 8 });

  await page.goto("/achat-vente?type=rachat");
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const table = page.getByTestId("registre");
  page.once("dialog", (dialog) => dialog.accept());
  await table.getByRole("button", { name: "Tout annuler : les 2 lignes de cet achat" }).click();
  await expect(table.locator(ALERT)).toContainText(`Impossible d'annuler ${sold} : la marchandise rachetée a déjà été vendue.`);
  await page.reload();
  await expect(table.locator("tbody tr")).toHaveCount(2);
  await expect(table.locator("tbody tr").filter({ hasText: "Annulée" })).toHaveCount(0);
  await expect(await stockOf(page, kept)).toHaveText("4");
  await expect(await stockOf(page, sold)).toHaveText("2");
});

test("sur un petit téléphone, Tout annuler et Tout rétablir tiennent dans la carte", async ({ browser }) => {
  const products = ["Peau de renard des neiges", "Viande de renard", "Griffe de loup", "Corne de bouc"].map(uniqueName);
  for (const product of products) await createProduct(product, { sellPrice: 1, stock: 10 });
  const { page, username } = await newEmployeePage(browser, "brand-shei");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  for (const [i, product] of products.entries()) {
    if (i > 0) await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
    await pickProduct(line(form, i + 1), product);
    await line(form, i + 1).getByLabel("Quantité").fill("1");
  }
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: products[0] })).toBeVisible();
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const table = page.getByTestId("registre");
  const filtered = page.url();
  page.on("dialog", (dialog) => dialog.accept());
  // Two lines cancelled, two still counted: both buttons.
  for (const product of products.slice(0, 2)) {
    await cancelOneLine(page, product, filtered);
    await expect(table.locator("tbody tr").filter({ hasText: product })).toContainText("Annulée par");
  }
  await expect(table.locator("tbody tr")).toHaveCount(products.length);
  await expect(table.getByRole("button", { name: /^Tout rétablir/ })).toBeVisible();
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const card = (await table.locator("tbody tr").first().boundingBox())!;
    for (const name of [/^Tout annuler/, /^Tout rétablir/]) {
      const button = (await table.getByRole("button", { name }).boundingBox())!;
      // In the first line's card, inside it.
      expect(button.y).toBeGreaterThanOrEqual(card.y - 1);
      expect(button.y + button.height).toBeLessThanOrEqual(card.y + card.height + 1);
      expect(button.x).toBeGreaterThanOrEqual(card.x - 1);
      expect(button.x + button.width).toBeLessThanOrEqual(card.x + card.width + 1);
    }
  }
});

test("une ligne annulée tient sur une ligne, son bouton Rétablir à côté", async ({ browser }) => {
  const product = uniqueName("Peau de smilodon des neiges");
  await createProduct(product, { stock: 5 });
  const { page } = await newEmployeePage(browser, "nirya");
  await record(page, "vente", { product, quantity: 1 });
  for (const width of [1280, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/achat-vente");
    const row = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
    if (width === 1280) {
      page.once("dialog", (dialog) => dialog.accept());
      await row.getByRole("button", { name: /^Annuler la vente/ }).click();
    }
    const by = row.getByText(/^Annulée par/);
    await expect(by).toBeVisible();
    const box = (await by.boundingBox())!;
    const fontSize = parseFloat(await by.evaluate((el) => getComputedStyle(el).fontSize));
    expect(box.height).toBeLessThan(fontSize * 2);
    const restore = (await row.getByRole("button", { name: /^Rétablir/ }).boundingBox())!;
    // Beside it, not under it.
    expect(restore.y).toBeLessThan(box.y + box.height);
    expect(restore.x).toBeGreaterThan(box.x + box.width);
  }
});

/** "1 240 septims" → 1240. */
function septimsValue(text: string) {
  return Number(text.replace(/[^\d−-]/g, "").replace("−", "-"));
}

test("le serveur refuse un mouvement de caisse à qui n'est plus gérant", async ({ page, browser }) => {
  const username = uniqueName("hrongar").toLowerCase();
  const reason = uniqueName("Retrait refusé");
  await createMember(username, "mot-de-passe", "gerant");
  const member = await (await browser.newContext()).newPage();
  await loginAs(member, username, "mot-de-passe");
  await member.goto("/achat-vente/caisse");
  const form = member.getByRole("region", { name: "Inscrire un mouvement de caisse" });
  await form.getByRole("radio", { name: "Sortie d'argent" }).check();
  await form.getByLabel("Montant (septims)").fill("40");
  await form.getByLabel("Motif").fill(reason);
  // Made an employee while the form is open: the action itself refuses.
  await setRole(username, "employe");
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(member.getByRole("heading", { level: 1, name: "Grand livre" })).toBeVisible();
  await loginAsGerant(page);
  await page.goto("/achat-vente?type=caisse");
  await expect(page.getByRole("heading", { level: 1, name: "Achat / Vente" })).toBeVisible();
  await expect(page.getByText(reason)).toHaveCount(0);
});

test("un mouvement de caisse fait entrer ou sortir des septims sans marchandise", async ({ page }) => {
  const reason = uniqueName("Salaires");
  const deposit = uniqueName("Apport du gérant");
  await loginAsGerant(page);
  // Only this test writes movements: the till of the movements alone is ours to watch.
  const movementsTill = async () =>
    septimsValue((await page.getByTestId("totaux-registre").locator(".stat-value").textContent())!);
  await page.goto("/achat-vente?type=caisse");
  const tillBefore = await movementsTill();
  // The Achat / Vente page's own button.
  await page.locator(".big-action").filter({ hasText: "Mouvement de caisse" }).click();
  await expect(page).toHaveURL(/\/achat-vente\/caisse$/);
  const form = page.getByRole("region", { name: "Inscrire un mouvement de caisse" });

  // The form shows the till before and after the movement.
  const preview = form.getByTestId("apercu-caisse");
  const before = septimsValue((await preview.textContent())!.split("→")[0]);
  await form.getByRole("radio", { name: "Sortie d'argent" }).check();
  await form.getByLabel("Montant (septims)").fill("37");
  await expect(preview).toContainText(`→ après : ${before - 37 < 0 ? "−" : ""}`);
  expect(septimsValue((await preview.textContent())!.split("après :")[1])).toBe(before - 37);

  // The reason is required.
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(page).toHaveURL(/\/achat-vente\/caisse$/);
  await form.getByLabel("Motif").fill(reason);
  await form.getByLabel("Pour / de la part de (facultatif)").fill("Ralof");
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(page).toHaveURL(/\/achat-vente\?inscrit=\d+$/);
  await expect(page.getByRole("status")).toHaveText(`Mouvement inscrit : ${reason}, −37 septims.`);
  const row = page.getByTestId("registre").getByRole("row").filter({ hasText: reason });
  await expect(row).toContainText(/Caisse.*—.*−37 septims.*Ralof/);

  // Money in, too, from the header's button.
  await page.getByRole("link", { name: "Grand livre" }).click();
  await page.getByRole("navigation", { name: "Inscrire au registre" }).getByRole("link", { name: "Mouvement de caisse" }).click();
  await expect(page).toHaveURL(/\/achat-vente\/caisse$/);
  await form.getByRole("radio", { name: "Entrée d'argent" }).check();
  await form.getByLabel("Montant (septims)").fill("50");
  await form.getByLabel("Motif").fill(deposit);
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(page.getByRole("status")).toHaveText(`Mouvement inscrit : ${deposit}, +50 septims.`);

  // The filter shows the movements alone, and the till counts them.
  await page.getByLabel("Opération").selectOption("caisse");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/type=caisse/);
  const table = page.getByTestId("registre");
  await expect(table.getByRole("row").filter({ hasText: reason })).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: deposit })).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: /Vente|Achat/ })).toHaveCount(0);
  await expect(page.getByTestId("totaux-registre")).toContainText("d'entrées et sorties d'argent hors achats et ventes");
  expect(await movementsTill()).toBe(tillBefore + 50 - 37);

  // Its author cancels it: it no longer counts.
  page.once("dialog", (dialog) => dialog.accept());
  await table.getByRole("row").filter({ hasText: reason }).getByRole("button", { name: /Annuler/ }).click();
  await expect(table.getByRole("row").filter({ hasText: reason })).toContainText("Annulée");
  await expect.poll(movementsTill).toBe(tillBefore + 50);

  // Septims not yet in the coffer, or not yet taken out: shown, not counted.
  const wages = uniqueName("Salaires");
  const bonus = uniqueName("Apport du gérant");
  for (const [direction, amount, motif, box] of [
    ["Sortie d'argent", "8", wages, "Pas encore sorti de la caisse"],
    ["Entrée d'argent", "25", bonus, "Pas encore mis en caisse"],
  ] as const) {
    await page.goto("/achat-vente/caisse");
    await form.getByRole("radio", { name: direction }).check();
    await form.getByLabel("Montant (septims)").fill(amount);
    await form.getByLabel("Motif").fill(motif);
    await form.getByLabel(box).check();
    await expect(preview).toContainText("inchangée tant que l'argent n'est pas en caisse");
    await expect(preview).not.toContainText("après");
    await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
    await expect(page.getByRole("status")).toContainText(`Mouvement inscrit : ${motif}`);
    await expect(page.getByRole("status")).toContainText("pas encore en caisse.");
  }
  await page.goto("/achat-vente?type=caisse");
  const wagesRow = table.getByRole("row").filter({ hasText: wages });
  const bonusRow = table.getByRole("row").filter({ hasText: bonus });
  await expect(wagesRow).toContainText(/−8 septims\s*Pas encore en caisse/);
  await expect(bonusRow).toContainText(/\+25 septims\s*Pas encore en caisse/);
  expect(await movementsTill()).toBe(tillBefore + 50);
  await expect(page.getByTestId("en-attente")).toContainText("+17 septims");
  await expect(page.getByTestId("en-attente")).toContainText("25 septims à déposer · 8 septims à prendre");

  // Its author says the septims are in, then out: each one counts from then on.
  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.accept();
  });
  const settleBonus = bonusRow.getByRole("button", { name: /^Mettre en caisse/ });
  await expect(settleBonus).toHaveText("Mettre 25 septims en caisse");
  await expect(settleBonus).toHaveAccessibleName(/^Mettre en caisse les 25 septims du mouvement de caisse n°\d+$/);
  await settleBonus.click();
  await expect.poll(() => question).toMatch(/^Tu as bien mis les 25 septims du mouvement de caisse n°\d+ dans la caisse \?$/);
  await expect(bonusRow).not.toContainText("Pas encore en caisse");
  await expect.poll(movementsTill).toBe(tillBefore + 75);
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.accept();
  });
  const settleWages = wagesRow.getByRole("button", { name: /^Sortir de la caisse/ });
  await expect(settleWages).toHaveText("Sortir 8 septims de la caisse");
  await settleWages.click();
  await expect.poll(() => question).toMatch(/^Tu as bien pris les 8 septims du mouvement de caisse n°\d+ dans la caisse \?$/);
  await expect(wagesRow).not.toContainText("Pas encore en caisse");
  await expect.poll(movementsTill).toBe(tillBefore + 67);
  await expect(page.getByTestId("en-attente")).toHaveCount(0);
});

test("le grand livre montre la trésorerie, les ventes, les rachats et leur solde", async ({ page, browser }) => {
  // Amounts far above what other tests write, so their lines cannot blur the deltas.
  const { username } = await newEmployeePage(browser, "hadvar");
  const tiles = async () => {
    await page.goto(COMPTOIR);
    const read = async (id: string) =>
      septimsValue((await page.getByTestId(id).locator(".stat-value").textContent())!);
    return {
      treasury: await read("caisse-totale"),
      sales: await read("total-ventes"),
      buybacks: await read("total-rachats"),
      margin: await read("solde-ventes-rachats"),
    };
  };
  await loginAsGerant(page);
  await expect(page.getByTestId("caisse-totale")).toContainText("Trésorerie actuelle");
  await expect(page.getByTestId("total-ventes")).toContainText("Ventes");
  await expect(page.getByTestId("total-rachats")).toContainText("Rachats");
  await expect(page.getByTestId("solde-ventes-rachats")).toContainText("Solde ventes − rachats");
  for (const id of ["total-ventes", "total-rachats", "solde-ventes-rachats"]) {
    await expect(page.getByTestId(id).locator(".stat-total")).toHaveText(/ septims? depuis (\d+ jours?|aujourd'hui)$/);
  }

  const before = await tiles();
  await createTransactions(username, 1, { amount: 5_000_000 });
  await createTransactions(username, 1, { amount: 2_000_000, kind: "rachat" });
  const after = await tiles();

  const near = (delta: number, expected: number) => {
    expect(delta).toBeGreaterThan(expected - 10_000);
    expect(delta).toBeLessThan(expected + 10_000);
  };
  near(after.sales - before.sales, 5_000_000);
  near(after.buybacks - before.buybacks, 2_000_000);
  near(after.margin - before.margin, 3_000_000);
  near(after.treasury - before.treasury, 3_000_000);
});

test("le filtre par employé ne garde que ses lignes, page après page", async ({ page }) => {
  const thorald = uniqueName("thorald").toLowerCase();
  const vilkas = uniqueName("vilkas").toLowerCase();
  await createMember(thorald, "mot-de-passe");
  await createMember(vilkas, "mot-de-passe");
  const sales = uniqueName("Vente de Thorald");
  const buyback = uniqueName("Achat de Thorald");
  const other = uniqueName("Vente de Vilkas");
  await createTransactions(thorald, 26, { amount: 2, label: sales });
  await createTransactions(thorald, 1, { amount: 5, label: buyback, kind: "rachat" });
  await createTransactions(vilkas, 3, { amount: 9, label: other });

  await loginAsGerant(page);
  await page.goto("/achat-vente");
  await pickMember(page.locator("main"), thorald);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const table = page.getByTestId("registre");
  await expect(table.locator("tbody tr")).toHaveCount(25);
  await expect(table.locator("tbody tr").filter({ hasNotText: thorald })).toHaveCount(0);
  await expect(page.getByTestId("totaux-registre")).toContainText("+47 septims"); // 26 × 2 − 5

  // The next page keeps the filter.
  const pages = page.getByRole("navigation", { name: "Pages du registre" });
  await expect(pages).toContainText("Page 1 sur 2");
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(table.locator("tbody tr")).toHaveCount(2);
  await expect(page.getByRole("combobox", { name: "Employé" })).toHaveValue(thorald);

  // It adds up with the other filters.
  await page.getByLabel("Opération").selectOption("rachat");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table.locator("tbody tr")).toContainText(buyback);

  // Another member's filter shows only their lines.
  await page.getByLabel("Opération").selectOption("");
  await pickMember(page.locator("main"), vilkas);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(table.locator("tbody tr").filter({ hasText: other })).toHaveCount(3);

  await page.getByRole("link", { name: "Tout afficher" }).click();
  await expect(page).toHaveURL(/\/achat-vente$/);
  await expect(page.getByRole("combobox", { name: "Employé" })).toHaveValue("Tous");
});

/** One merchandise of a sale or purchase form, by its number. */
/**
 * Cancels one line of an entry of several from its « Modifier les transactions »
 * page, then comes back to `back`. The page accepts its dialogs already.
 */
async function cancelOneLine(page: Page, product: string, back: string) {
  await page.getByTestId("registre").getByRole("link", { name: /^Modifier les transactions/ }).click();
  const one = page.getByRole("region", { name: "Annuler une seule ligne" });
  await one.getByRole("listitem").filter({ hasText: product }).getByRole("button", { name: "Annuler" }).click();
  await expect(one.getByRole("listitem").filter({ hasText: product })).toHaveCount(0);
  await page.goto(back);
}

function line(form: ReturnType<Page["getByRole"]>, n: number) {
  return form.getByRole("group", { name: `Marchandise ${n}`, exact: true });
}

test("une vente de plusieurs marchandises s'inscrit d'un coup, avec son total en direct", async ({ browser }) => {
  const hide = uniqueName("Peau de chèvre");
  const meat = uniqueName("Viande de chèvre");
  await createProduct(hide, { sellPrice: 3, stock: 10 });
  await createProduct(meat, { sellPrice: 5, stock: 10, category: "Viandes et venaison", unit: "pièce" });
  const { page } = await newEmployeePage(browser, "ysolda");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  const total = form.getByTestId("total");
  await expect(total).toHaveText("Total de la vente : 0 septim");
  // The total sits beside "Ajouter une marchandise", above the client's name.
  const add = (await form.getByRole("button", { name: "Ajouter une marchandise" }).boundingBox())!;
  const sum = (await total.boundingBox())!;
  const client = (await form.getByLabel("Nom RP du client / vendeur (facultatif)").boundingBox())!;
  expect(Math.abs(sum.y + sum.height / 2 - (add.y + add.height / 2))).toBeLessThan(4);
  expect(sum.x).toBeGreaterThan(add.x + add.width);
  // Right-aligned, on the right edge of the fields.
  expect(Math.abs(sum.x + sum.width - (client.x + client.width))).toBeLessThan(2);
  expect(sum.y + sum.height).toBeLessThan(client.y);
  // In the comptoir's gold (--gold).
  await expect(total).toHaveCSS("color", "rgb(207, 174, 110)");

  await pickProduct(line(form, 1), hide);
  await line(form, 1).getByLabel("Quantité").fill("2");
  await expect(total).toHaveText("Total de la vente : 6 septims");

  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), meat);
  await line(form, 2).getByLabel("Quantité").fill("3");
  await expect(total).toHaveText("Total de la vente : 21 septims");

  // A third one, written by hand, then taken back.
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 3), "Autre article (hors stock)…");
  await line(form, 3).getByLabel("Nom de l'article").fill("Corne");
  await line(form, 3).getByLabel("Montant (septims)").fill("4");
  await expect(total).toHaveText("Total de la vente : 25 septims");
  await form.getByRole("button", { name: "Retirer la marchandise 3" }).click();
  await expect(line(form, 3)).toHaveCount(0);
  await expect(total).toHaveText("Total de la vente : 21 septims");

  await form.getByLabel("Nom RP du client / vendeur (facultatif)").fill("Ysolda");
  await form.getByLabel("Pas encore mis en caisse").uncheck();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: hide })).toHaveText(
    `Vente inscrite : 2 × ${hide}, 3 × ${meat}, 21 septims au total.`,
  );
  // One register line per merchandise, both with the client, both fresh.
  const fresh = page.getByTestId("registre").locator("tr.fresh");
  await expect(fresh).toHaveCount(2);
  await expect(fresh.filter({ hasText: hide })).toContainText(/Vente.*2.*\+6 septims.*Ysolda/);
  await expect(fresh.filter({ hasText: meat })).toContainText(/Vente.*3.*\+15 septims.*Ysolda/);

  await expect(await stockOf(page, hide)).toHaveText("8");
  await expect(await stockOf(page, meat)).toHaveText("7");
});

test("une écriture de plusieurs lignes montre son total sous le client, sans les lignes annulées", async ({ browser }) => {
  const hide = uniqueName("Peau de renard");
  const meat = uniqueName("Viande de renard");
  await createProduct(hide, { buyPrice: 2, stock: 10 });
  await createProduct(meat, { buyPrice: 5, stock: 10, category: "Viandes et venaison", unit: "pièce" });
  const claw = uniqueName("Griffe de renard");
  await createProduct(claw, { buyPrice: 1, stock: 10 });
  const { page, username } = await newEmployeePage(browser, "ixchelor");
  await page.goto("/achat-vente/achat");
  const form = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(line(form, 1), hide);
  await line(form, 1).getByLabel("Quantité").fill("3");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), meat);
  await line(form, 2).getByLabel("Quantité").fill("2");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 3), claw);
  await line(form, 3).getByLabel("Quantité").fill("1");
  await form.getByLabel("Nom RP du client / vendeur (facultatif)").fill("Ixchelor");
  await form.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page.getByRole("status").filter({ hasText: hide })).toContainText("17 septims au total");

  // Only this member's lines, as a table: one entry, one total, under the seller's name.
  await page.setViewportSize({ width: 2100, height: 900 });
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const table = page.getByTestId("registre");
  const total = table.getByTestId("total-ecriture").filter({ visible: true });
  await expect(total).toHaveCount(1);
  await expect(total).toHaveText("Total : −17 septims");
  const name = (await table.getByText("Ixchelor", { exact: true }).first().boundingBox())!;
  const sum = (await total.boundingBox())!;
  expect(sum.y).toBeGreaterThan(name.y + name.height - 1);
  // In the same column (the name's cell, padding included).
  expect(sum.x).toBeGreaterThanOrEqual(name.x);
  expect(sum.x).toBeLessThan(name.x + name.width / 2);

  // A cancelled line no longer counts.
  const meatRow = table.locator("tbody tr").filter({ hasText: meat });
  page.once("dialog", (dialog) => dialog.accept());
  await cancelOneLine(page, meat, page.url());
  await expect(meatRow).toContainText("Annulée par");
  await expect(total).toHaveText("Total : −7 septims");
  // The cancelled line carries it, and it still counts: not dimmed.
  await expect(meatRow.getByTestId("total-ecriture")).toBeVisible();
  await expect(total.locator("xpath=..")).toHaveCSS("opacity", "1");

  // The member's activity shows it too; as a card, at the bottom, under every line.
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByTestId("member-name").click();
  const cardTotal = page.getByTestId("activite").getByTestId("total-ecriture").filter({ visible: true });
  await expect(cardTotal).toHaveText("Total : −7 septims");
  const last = page.getByTestId("activite").locator("tbody tr").nth(2);
  await expect(last.getByTestId("total-ecriture").filter({ visible: true })).toHaveCount(1);
  const lastLabel = (await last.locator(".cell-label").boundingBox())!;
  expect((await cardTotal.boundingBox())!.y).toBeGreaterThan(lastLabel.y + lastLabel.height - 1);
});

test("une écriture coupée par la pagination montre son total entier sur chaque page", async ({ browser }) => {
  const { page, username } = await newEmployeePage(browser, "brelyna");
  // 27 lines written at one instant: one entry, cut after the 25th.
  await createTransactions(username, 27, { amount: 2 });
  await page.goto("/achat-vente");
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
  const total = page.getByTestId("registre").getByTestId("total-ecriture").filter({ visible: true });
  await expect(total).toHaveText("Total : +54 septims");
  await page.getByRole("navigation", { name: "Pages du registre" }).getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByTestId("registre").locator("tbody tr")).toHaveCount(2);
  await expect(total).toHaveText("Total : +54 septims");
});

test("une marchandise vendue sur deux lignes est comparée au stock pour les deux", async ({ browser }) => {
  const product = uniqueName("Peau de sabrecat");
  await createProduct(product, { stock: 3 });
  const { page } = await newEmployeePage(browser, "mjoll");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(line(form, 1), product);
  await line(form, 1).getByLabel("Quantité").fill("2");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), product);
  await line(form, 2).getByLabel("Quantité").fill("2");
  const warnings = form.getByRole("img", { name: /^Stock insuffisant/ });
  // Both lines of the merchandise show it.
  await expect(warnings).toHaveCount(2);
  await line(form, 2).getByLabel("Quantité").fill("1");
  await expect(warnings).toHaveCount(0);
});

test("une vente de plusieurs marchandises s'inscrit en entier ou pas du tout", async ({ browser }) => {
  const first = uniqueName("Peau de renard");
  const second = uniqueName("Peau de lynx");
  await createProduct(first, { stock: 5 });
  await createProduct(second, { stock: 4 });
  const { page } = await newEmployeePage(browser, "uthgerd");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(line(form, 1), first);
  await line(form, 1).getByLabel("Quantité").fill("2");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(form, 2), second);
  await line(form, 2).getByLabel("Quantité").fill("4");

  // A gérant archives the lynx hides meanwhile.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`update products set archived = true where name = ${second}`;
  } finally {
    await sql.end();
  }
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(form.locator(ALERT)).toHaveText("Marchandise 2 : Marchandise inconnue.");
  // What was typed stays, and the first line was not written either.
  await expect(line(form, 1).getByRole("combobox", { name: "Marchandise" })).toHaveValue(first);
  await expect(await stockOf(page, first)).toHaveText("5");
});

test("une écriture tient en 25 marchandises au plus", async ({ browser }) => {
  const { page } = await newEmployeePage(browser, "hroki");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  const add = form.getByRole("button", { name: "Ajouter une marchandise" });
  for (let i = 1; i < 25; i++) await add.click();
  await expect(line(form, 25)).toBeVisible();
  await expect(add).toBeDisabled();
  await form.getByRole("button", { name: "Retirer la marchandise 25" }).click();
  await expect(add).toBeEnabled();
});

test("une vente de plus de 25 marchandises envoyée quand même est refusée, et rien ne sort du stock", async ({ browser }) => {
  const product = uniqueName("Peau de chèvre");
  await createProduct(product, { stock: 100 });
  const { page } = await newEmployeePage(browser, "jorunn");
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(line(form, 1), product);
  // 26 lines, past the 25 the button stops at.
  await copyLine(line(form, 1), 25);
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(form.locator(ALERT)).toHaveText("Pas plus de 25 marchandises à la fois.");
  await expect(await stockOf(page, product)).toHaveText("100");
});

test("on passe d'un achat à une vente et retour sans rien retaper", async ({ browser }) => {
  const product = uniqueName("Peau de renard");
  await createProduct(product, { buyPrice: 2, sellPrice: 3, stock: 10 });
  await setPrivilegedPrice(product, 3);
  const { page } = await newEmployeePage(browser, "brenuin");
  await page.goto("/achat-vente/achat");
  // The button sits right of "Retour au registre".
  const back = (await page.getByRole("link", { name: "Retour au registre" }).boundingBox())!;
  const toSale = page.getByRole("button", { name: "C'est une vente" });
  const switchBox = (await toSale.boundingBox())!;
  expect(Math.abs(switchBox.y - back.y)).toBeLessThan(4);
  expect(switchBox.x).toBeGreaterThan(back.x + back.width);

  const purchase = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(line(purchase, 1), product);
  await line(purchase, 1).getByLabel("Quantité").fill("4");
  await expect(line(purchase, 1).getByLabel("Montant (septims)")).toHaveValue("8");
  await purchase.getByRole("radio", { name: CITIZENS }).check();
  await expect(line(purchase, 1).getByLabel("Montant (septims)")).toHaveValue("12");
  await purchase.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(line(purchase, 2), "Autre article (hors stock)…");
  await line(purchase, 2).getByLabel("Nom de l'article").fill("Corne");
  await line(purchase, 2).getByLabel("Montant (septims)").fill("5");
  await purchase.getByLabel("Nom RP du client / vendeur (facultatif)").fill("Brenuin");
  await purchase.getByLabel("Notes (facultatif)").fill("Il a hésité");
  // The box starts checked, and stays so on the sale.
  await expect(purchase.getByLabel("Pas encore sorti de la caisse")).toBeChecked();
  await toSale.click();

  // Same goods, client and notes; the tariff amount follows the sale price, the typed one stays.
  await expect(page.getByRole("heading", { name: "Nouvelle vente", level: 1 })).toBeVisible();
  const sale = page.getByRole("region", { name: "Inscrire une vente" });
  await expect(line(sale, 1).getByRole("combobox", { name: "Marchandise" })).toHaveValue(product);
  await expect(line(sale, 1).getByLabel("Quantité")).toHaveValue("4");
  await expect(line(sale, 1).getByLabel("Montant (septims)")).toHaveValue("12");
  await expect(line(sale, 2).getByRole("combobox", { name: "Marchandise" })).toHaveValue(
    "Autre article (hors stock)…",
  );
  await expect(line(sale, 2).getByLabel("Nom de l'article")).toHaveValue("Corne");
  await expect(line(sale, 2).getByLabel("Montant (septims)")).toHaveValue("5");
  await expect(sale.getByTestId("total")).toHaveText("Total de la vente : 17 septims");
  await expect(sale.getByLabel("Nom RP du client / vendeur (facultatif)")).toHaveValue("Brenuin");
  await expect(sale.getByLabel("Notes (facultatif)")).toHaveValue("Il a hésité");
  await expect(sale.getByLabel("Pas encore mis en caisse")).toBeChecked();

  // An amount changed with the pencil comes back as it was typed.
  await line(sale, 1).getByRole("button", { name: "Modifier le montant" }).click();
  await line(sale, 1).getByLabel("Montant (septims)").fill("10");
  await page.getByRole("button", { name: "C'est un achat" }).click();
  await expect(page.getByRole("heading", { name: "Nouvel achat", level: 1 })).toBeVisible();
  const again = page.getByRole("region", { name: "Inscrire un achat" });
  await expect(line(again, 1).getByLabel("Montant (septims)")).toHaveValue("10");
  await expect(line(again, 1).getByRole("button", { name: "Revenir au tarif" })).toBeVisible();
  // The seller's privileged group comes back as it was, though a sale has none.
  await expect(again.getByRole("radio", { name: CITIZENS })).toBeChecked();
  await again.getByLabel("Pas encore sorti de la caisse").uncheck();
  await again.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page.getByRole("status").filter({ hasText: product })).toHaveText(
    `Achat inscrit : 4 × ${product}, 1 × Corne, 15 septims au total.`,
  );
});

test("le nom du client ou du vendeur propose les contacts, et garde un nom inconnu", async ({ browser }) => {
  const product = uniqueName("Peau de chaurus");
  const customer = uniqueName("Roy");
  const supplier = uniqueName("Markir");
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    for (const [name, side] of [[customer, "buys"], [supplier, "sells"]]) {
      await sql`
        with s as (insert into suppliers (shop_id, name) values (1, ${name}) returning id)
        insert into supplier_offers (supplier_id, product_id, price, side)
        select s.id, p.id, 2, ${side} from s, products p where p.name = ${product}`;
    }
  } finally {
    await sql.end();
  }
  const { page } = await newEmployeePage(browser, "contacts-ventes");
  const name = "Nom RP du client / vendeur (facultatif)";

  // A sale: the customer is under Clients; a click puts his name in the field.
  await page.goto("/achat-vente/vente");
  let form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("1");
  await form.getByLabel(name).fill(customer.slice(0, -2));
  const contacts = form.getByRole("listbox", { name: "Contacts" });
  await expect(contacts.getByRole("option", { name: customer })).toBeVisible();
  await expect(contacts.getByText("Clients", { exact: true })).toBeVisible();
  await contacts.getByRole("option", { name: customer }).click();
  await expect(form.getByLabel(name)).toHaveValue(customer);
  await expect(contacts).toHaveCount(0);
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByTestId("registre").locator("tr.fresh")).toContainText(customer);

  // A purchase: the supplier is under Fournisseurs, picked with the arrows and Enter.
  await page.goto("/achat-vente/achat");
  form = page.getByRole("region", { name: "Inscrire un achat" });
  await form.getByLabel(name).fill(supplier);
  await expect(form.getByRole("listbox", { name: "Contacts" })).toHaveCount(0);
  await form.getByLabel(name).fill(supplier.slice(0, -1));
  await expect(form.getByRole("listbox", { name: "Contacts" }).getByText("Fournisseurs", { exact: true })).toBeVisible();
  await form.getByLabel(name).press("ArrowDown");
  await form.getByLabel(name).press("Enter");
  await expect(form.getByLabel(name)).toHaveValue(supplier);

  // A name no contact has stays as typed, and Enter sends the form.
  const stranger = uniqueName("Inconnu");
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("2");
  await expect(form.getByLabel("Montant (septims)")).not.toHaveValue("");
  await form.getByLabel(name).fill(stranger);
  await form.getByLabel(name).press("Enter");
  await expect(page).toHaveURL(/\/achat-vente\?inscrit=\d+$/);
  await expect(page.getByTestId("registre").locator("tr.fresh")).toContainText(stranger);
});
