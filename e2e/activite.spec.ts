import { expect, test, type Page } from "@playwright/test";
import {
  COMPTOIR,
  createContract,
  createProduct,
  createRecipe,
  createTransactions,
  loginAsGerant,
  memberRow,
  newEmployeePage,
  parisDate,
  parisMonday,
  pickProduct,
  uniqueName,
  weekTitle,
} from "./helpers";

/** Writes a sale or a purchase at the tariff through its form, and returns the test id of its register row. */
async function record(page: Page, kind: "vente" | "achat", product: string, quantity: number) {
  await page.goto(`/achat-vente/${kind}`);
  const form = page.getByRole("region", { name: kind === "vente" ? "Inscrire une vente" : "Inscrire un achat" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill(String(quantity));
  await expect(form.getByLabel("Montant (septims)")).not.toHaveValue("");
  // The box starts « pas encore en caisse »: these septims go through the till now.
  await form.getByLabel(kind === "vente" ? "Pas encore mis en caisse" : "Pas encore sorti de la caisse").uncheck();
  await form.getByRole("button", { name: kind === "vente" ? "Confirmer la vente" : "Confirmer l'achat" }).click();
  await expect(page).toHaveURL(/\/achat-vente\?inscrit=\d+$/);
  // Once cancelled, the row is no longer the fresh one: give its line's test id.
  return (await page.getByTestId("registre").locator("tr.fresh").getAttribute("data-testid"))!;
}

/** Opens a member's activity from the Membres page, as a signed-in gérant. */
async function openActivity(page: Page, username: string) {
  await (await memberRow(page, username)).getByRole("link", { name: "Activité" }).click();
  await expect(page).toHaveURL(/\/membres\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: username })).toBeVisible();
}

test("l'activité d'un membre et ses totaux sur la semaine en cours", async ({ page, browser }) => {
  // Sold 3 septims and bought 2 septims a unit.
  const product = uniqueName("Peau de loup");
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  const reason = uniqueName("Apport");
  // "Aa" sorts the account first, on the first page of Membres.
  const { page: employee, username } = await newEmployeePage(browser, "aa-aela");

  // 10 hides hunted.
  await employee.goto("/inventaire");
  await employee.getByLabel("Rechercher une marchandise").fill(product);
  const card = employee.getByTestId(`stock-${product}`);
  await card.getByRole("button", { name: "Déposer du stock" }).click();
  await card.getByLabel("Quantité ajoutée").fill("10");
  await card.getByLabel("Motif").fill("chasse");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.getByTestId("stock-value")).toHaveText("10");

  // 5 bought for 10 septims.
  await record(employee, "achat", product, 5);
  // 4 sold at the tariff, 12 septims.
  await record(employee, "vente", product, 4);
  // A sale the gérant cancels counts for nothing, nor does its stock coming
  // back, though another member put it back.
  const cancelled = await record(employee, "vente", product, 2);
  await loginAsGerant(page);
  await page.goto("/achat-vente");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByTestId(cancelled).getByRole("button", { name: /Annuler/ }).click();
  await expect(page.getByTestId(cancelled)).toContainText("Annulée par");
  // 20 septims brought to the till, by a cash movement written before only gérants could.
  await createTransactions(username, 1, { kind: "entree", amount: 20, label: reason, at: "now()" });

  await openActivity(page, username);
  // One figure for the till: 12 cashed − 10 paid + 20 brought, the stock left out.
  const balance = page.getByTestId("bilan-caisse");
  await expect(balance.locator(".stat-label")).toHaveText("Bilan en caisse");
  await expect(balance.locator(".stat-value")).toHaveText("+22 septims");
  await expect(page.getByTestId("total-inventaire").locator(".stat-label")).toHaveText("Inventaire, à part");
  // Money paid and cashed; the sale the gérant cancelled is left out.
  await expect(page.getByTestId("total-achats").locator(".stat-value")).toHaveText("−10 septims");
  await expect(page.getByTestId("total-ventes").locator(".stat-value")).toHaveText("+12 septims");
  // Only the hunt: the stock of the purchase and the sales is theirs. 10 hides
  // at the buyback price, 2 septims: what they would have been paid.
  await expect(page.getByTestId("total-inventaire").locator(".stat-value")).toHaveText("+20 septims");
  await expect(page.getByTestId("total-inventaire")).toContainText("comptées au prix de rachat");
  await expect(page.getByTestId("total-inventaire")).toContainText("(+10 / −0)");
  await expect(page.getByTestId("total-caisse").locator(".stat-value")).toHaveText("+20 septims");
  // The default period is the week going on, shown in the week field and the dates.
  await expect(page.getByRole("combobox", { name: "Semaine" })).toHaveValue(weekTitle(parisMonday()));
  // From Monday, or from the opening when the comptoir opened this week.
  const du = await page.getByLabel("Du", { exact: true }).inputValue();
  expect(du >= parisMonday() && du <= parisDate()).toBe(true);

  // Everything they did, in one list: the hunt (stock alone), the purchase,
  // both sales (the cancelled one struck out) and the cash movement. The stock
  // movements of the purchase and the sales are their lines.
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(5);
  await expect(lines.filter({ hasText: "chasse" })).toContainText(/Stock.*\+10.*—/);
  // A stock movement has no client or seller: its reason sits with the notes.
  const headers = page.getByTestId("activite").locator("thead th");
  await expect(headers.nth(5)).toHaveText("Client / vendeur");
  await expect(headers.nth(6)).toHaveText("Notes / motif");
  const hunt = lines.filter({ hasText: "chasse" }).locator("td");
  await expect(hunt.nth(5)).toHaveText("—");
  await expect(hunt.nth(6)).toHaveText("chasse");
  await expect(lines.filter({ hasText: reason })).toContainText(/Caisse.*\+20 septims/);
  await expect(lines.filter({ hasText: "Achat" })).toContainText(/5.*−10 septims/);
  await expect(lines.filter({ hasText: "Annulée par" })).toHaveCount(1);

  // Another period: nothing happened back then.
  await page.getByLabel("Du", { exact: true }).fill("2020-01-01");
  await page.getByLabel("Au", { exact: true }).fill("2020-01-31");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/du=2020-01-01&au=2020-01-31/);
  for (const tile of ["bilan-caisse", "total-achats", "total-ventes", "total-inventaire", "total-fabrication", "total-caisse"]) {
    await expect(page.getByTestId(tile).locator(".stat-value")).toHaveText("0 septim");
  }
  await expect(page.getByText("Aucune activité sur cette période.")).toBeVisible();

  // Back to the week going on.
  await page.getByRole("link", { name: "Semaine en cours" }).click();
  await expect(page.getByTestId("total-inventaire").locator(".stat-value")).toHaveText("+20 septims");
});

test("l'inventaire d'un membre compte ce qu'on lui aurait racheté, lot compris, sans les marchandises sans prix de rachat", async ({ page, browser }) => {
  // Bought back 1 septim for 4 units, sold 5 septims a unit.
  const meat = uniqueName("Viande de lot");
  await createProduct(meat, { buyPrice: 1, buyQty: 4, sellPrice: 5, category: "Viandes et venaison" });
  // Never bought back: left out.
  const horn = uniqueName("Corne sans rachat");
  await createProduct(horn, { buyPrice: null, sellPrice: 7 });
  const { page: employee, username } = await newEmployeePage(browser, "aa-faendal");
  await employee.goto("/inventaire");
  for (const [product, quantity] of [[meat, "8"], [horn, "3"]]) {
    await employee.getByLabel("Rechercher une marchandise").fill(product);
    const card = employee.getByTestId(`stock-${product}`);
    await card.getByRole("button", { name: "Déposer du stock" }).click();
    await card.getByLabel("Quantité ajoutée").fill(quantity);
    await card.getByLabel("Motif").fill("chasse");
    await card.getByRole("button", { name: "Valider" }).click();
    await expect(card.getByTestId("stock-value")).toHaveText(quantity);
  }

  await loginAsGerant(page);
  await openActivity(page, username);
  // 8 units of meat, two lots at 1 septim: not 40 septims at the sale price.
  await expect(page.getByTestId("total-inventaire").locator(".stat-value")).toHaveText("+2 septims");
  await expect(page.getByTestId("total-inventaire")).toContainText("(+11 / −0)");
  await expect(page.getByText("1 mouvement(s) de stock laissé(s) de côté : leur marchandise n'a pas de prix de rachat.")).toBeVisible();
});

test("la fabrication a son bénéfice à part, hors de l'inventaire, et ses mouvements sont listés sans boutons", async ({ page, browser }) => {
  // Resources bought 2 and 5 septims a unit, the armour sold 40.
  const leather = uniqueName("Cuir fabriqué");
  const iron = uniqueName("Lingot fabriqué");
  const armor = uniqueName("Armure fabriquée");
  await createProduct(leather, { buyPrice: 2, sellPrice: 3, stock: 12, unit: "cuir", category: "Autres ressources" });
  await createProduct(iron, { buyPrice: 5, sellPrice: 8, stock: 3, unit: "lingot", category: "Autres ressources" });
  await createProduct(armor, { buyPrice: 20, sellPrice: 40, unit: "pièce", category: "Autres ressources" });
  await createRecipe([[leather, 4], [iron, 1]], [[armor, 1]]);
  const { page: employee, username } = await newEmployeePage(browser, "aa-forgeron");

  // Made twice and laid in the stock: 8 leathers and 2 ingots for 2 armours.
  await employee.goto(`${COMPTOIR}/recettes`);
  const recipe = employee.getByRole("article", { name: armor, exact: true });
  await recipe.getByLabel("Combien de fois").fill("2");
  await recipe.getByRole("button", { name: "Prendre les ressources" }).click();
  const made = employee.getByRole("article", { name: `Fabrication ${armor} × 2`, exact: true });
  await made.getByRole("button", { name: "Poser dans l'inventaire" }).click();
  await expect(made).toHaveCount(0);
  // Another one under way: its resources are out, nothing laid yet, it does not count.
  await recipe.getByLabel("Combien de fois").fill("1");
  await recipe.getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(employee.getByRole("article", { name: `Fabrication ${armor}`, exact: true })).toBeVisible();
  await employee.context().close();

  await loginAsGerant(page);
  await openActivity(page, username);
  // 2 armours at 40 = 80, minus 8 leathers at 2 and 2 ingots at 5 = 26.
  const fabrication = page.getByTestId("total-fabrication");
  await expect(fabrication.locator(".stat-label")).toHaveText("Fabrication, à part");
  await expect(fabrication.locator(".stat-value")).toHaveText("+54 septims");
  await expect(fabrication).toContainText("1 fabrication(s) posée(s) : 80 septims de produits au prix de vente − 26 septims");
  // Not by hand: the stock total leaves them out.
  await expect(page.getByTestId("total-inventaire").locator(".stat-value")).toHaveText("0 septim");
  await expect(page.getByTestId("total-inventaire")).toContainText("(+0 / −0)");
  // The movements of both fabrications are listed, without buttons: they change with their fabrication.
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(5);
  await expect(lines.filter({ hasText: `Fabrication : ${armor} × 2` })).toHaveCount(3);
  await expect(lines.getByRole("button")).toHaveCount(0);
  await expect(lines.getByRole("link", { name: /Modifier/ })).toHaveCount(0);
});

test("les marchandises prises pour un contrat sont listées sans boutons, hors de l'inventaire", async ({ page, browser }) => {
  const hide = uniqueName("Peau du contrat");
  await createProduct(hide, { buyPrice: 2, sellPrice: 3, stock: 10 });
  const { page: employee, username } = await newEmployeePage(browser, "aa-porteur");
  const contract = uniqueName("Contrat porté");
  await createContract(contract, [[hide, 6]], { author: username });

  // Taken to carry them to the client.
  await employee.goto(`${COMPTOIR}/contrats`);
  await employee.getByRole("button", { name: `Prendre les marchandises de ${contract}` }).click();
  await expect(employee.getByRole("button", { name: `Reposer les marchandises de ${contract}` })).toBeVisible();
  await employee.context().close();

  await loginAsGerant(page);
  await openActivity(page, username);
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(hide);
  await expect(lines).toContainText("−6");
  await expect(lines.getByRole("button")).toHaveCount(0);
  await expect(lines.getByRole("link", { name: /Modifier/ })).toHaveCount(0);
  // They leave with the contract's sale, not by hand.
  await expect(page.getByTestId("total-inventaire").locator(".stat-value")).toHaveText("0 septim");
  await expect(page.getByTestId("total-inventaire")).toContainText("(+0 / −0)");
});

test("chacun ouvre son activité depuis son nom, un employé ne voit que la sienne", async ({ page, browser }) => {
  const { page: employee, username } = await newEmployeePage(browser, "aa-brand");
  const { page: other, username: otherName } = await newEmployeePage(browser, "aa-brun");

  // The employee's name, top right, opens their own page, with the way back to Membres.
  await employee.getByTestId("member-name").click();
  await expect(employee).toHaveURL(/\/membres\/\d+$/);
  await expect(employee.getByRole("heading", { level: 1, name: username })).toBeVisible();
  await expect(employee.getByText("Mon activité")).toBeVisible();
  await expect(employee.getByRole("link", { name: "Retour aux membres" })).toBeVisible();
  const own = employee.url();

  // Another employee's page sends them back to the Grand livre.
  await other.getByTestId("member-name").click();
  await expect(other.getByRole("heading", { level: 1, name: otherName })).toBeVisible();
  await employee.goto(other.url());
  await expect(employee).toHaveURL(/\/le-comptoir-des-chasseurs$/);
  // Nor can the other one open theirs.
  await other.goto(own);
  await expect(other).toHaveURL(/\/le-comptoir-des-chasseurs$/);

  // A gérant opens their own from their name, and any member's from Membres.
  await loginAsGerant(page);
  await page.getByTestId("member-name").click();
  await expect(page).toHaveURL(/\/membres\/\d+$/);
  await expect(page.getByText("Mon activité")).toBeVisible();
  await openActivity(page, username);
  expect(page.url()).toBe(own);
  await expect(page.getByText("Activité d'un membre")).toBeVisible();

  // An id no member can have is a missing page, not a server error.
  for (const id of ["0", "abc", "99999999999"]) {
    await page.goto(`/membres/${id}`);
    // The page streams behind its loading screen, so the status stays 200: read the screen.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  }
});

test("l'activité d'un membre est paginée", async ({ page, browser }) => {
  const { username } = await newEmployeePage(browser, "aa-cora");
  // 26 sales this week: one more than a page.
  await createTransactions(username, 26, { label: "Vente paginée", at: "now()" });
  await loginAsGerant(page);
  await openActivity(page, username);
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(25);
  const pages = page.getByRole("navigation", { name: "Pages de l'activité" });
  await expect(pages).toContainText("Page 1 sur 2 · 26 opérations");
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(lines).toHaveCount(1);
});

test("sur sa page d'activité, un membre modifie et annule ses écritures, et y revient", async ({ browser }) => {
  const hide = uniqueName("Peau de chèvre");
  await createProduct(hide, { sellPrice: 2, stock: 10 });
  const { page } = await newEmployeePage(browser, "ralof");
  await record(page, "vente", hide, 3);
  await page.getByTestId("member-name").click();
  await expect(page).toHaveURL(/\/membres\/\d+$/);
  // A period of its own: the page comes back to it after editing.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  await page.goto(`${new URL(page.url()).pathname}?du=2020-01-01&au=${today}`);
  const mine = page.url();
  const row = page.getByTestId("activite").getByRole("row").filter({ hasText: hide });
  await expect(page.getByTestId("total-ventes").locator(".stat-value")).toHaveText("+6 septims");

  // Its septims: the page comes back here, with the new total.
  await row.getByRole("link", { name: /^Modifier la vente/ }).click();
  const edit = page.getByRole("region", { name: "Modifier l'écriture" });
  await edit.getByLabel(`3 × ${hide} (septims)`).fill("0");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page).toHaveURL(mine);
  await expect(page.getByTestId("total-ventes").locator(".stat-value")).toHaveText("0 septim");
  await expect(row).toContainText("Modifiée par");

  // Cancelled and restored from here too.
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(row).toContainText("Annulée par");
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(row).not.toContainText("Annulée");
});

test("sur la page d'activité d'un employé, un gérant a les mêmes boutons", async ({ page, browser }) => {
  const { username } = await newEmployeePage(browser, "ulfric");
  const label = uniqueName("Vente d'Ulfric");
  await createTransactions(username, 1, { amount: 9, label, at: "now()" });
  await loginAsGerant(page);
  await openActivity(page, username);
  const row = page.getByTestId("activite").getByRole("row").filter({ hasText: label });
  await expect(row.getByRole("link", { name: /^Modifier la vente/ })).toBeVisible();
  await expect(row.getByRole("button", { name: /^Annuler la vente/ })).toBeVisible();
});
