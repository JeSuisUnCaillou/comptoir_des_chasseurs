import { expect, test, type Locator } from "@playwright/test";
import { ALERT, CITIZENS, createProduct, loginAsGerant, newEmployeePage, openProductForm, openShop, pickProduct, uniqueName } from "./helpers";

// A Postgres integer holds about 2 billion: past 100 000 000 septims, each form
// answers with its message instead of an error page.
const TOO_MUCH = "100000001";

/** Types past the field's own limit, as a form sent without the browser's check would. */
async function fillPastMax(field: Locator) {
  await field.evaluate((el) => el.removeAttribute("max"));
  await field.fill(TOO_MUCH);
}

test("un montant de septims trop grand est refusé avec un message, à l'initialisation et dans un mouvement de caisse", async ({
  browser,
}) => {
  // A shop of its own: its till starts empty and nothing is written to it.
  const page = await (await browser.newContext()).newPage();
  const shop = await openShop(page, uniqueName("Coffre plein"));

  // Setting up the shop's till.
  const till = page.getByRole("listitem", { name: "Étape 1 : la caisse" });
  await expect(till.getByLabel("Septims dans la caisse")).toHaveAttribute("max", "100000000");
  await fillPastMax(till.getByLabel("Septims dans la caisse"));
  await till.getByRole("button", { name: "Mettre en caisse" }).click();
  await expect(till.locator(ALERT)).toHaveText("Le montant doit être un nombre entier entre 1 et 100 000 000 septims.");

  // A cash movement typed in.
  await page.goto(`${shop}/achat-vente/caisse`);
  const form = page.getByRole("region", { name: "Inscrire un mouvement de caisse" });
  await form.getByRole("radio", { name: "Entrée d'argent" }).check();
  await expect(form.getByLabel("Montant (septims)")).toHaveAttribute("max", "100000000");
  await fillPastMax(form.getByLabel("Montant (septims)"));
  await form.getByLabel("Motif").fill(uniqueName("Zéro de trop"));
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(form.locator(ALERT)).toHaveText("Le montant doit être un nombre entier entre 1 et 100 000 000 septims.");

  // The coffer counted, on a fresh form.
  await page.reload();
  await form.getByText("Compter le coffre", { exact: true }).click();
  const counted = form.getByLabel("Septims comptés dans le coffre");
  await expect(counted).toHaveAttribute("max", "100000000");
  await fillPastMax(counted);
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(form.locator(ALERT)).toHaveText("Le montant doit être un nombre entier entre 0 et 100 000 000 septims.");

  // Nothing was written: the till is still empty.
  await page.goto(shop);
  await expect(page.getByTestId("caisse-totale")).toContainText("0 septim");
});

test("un montant de septims trop grand est refusé avec un message, dans une vente et en modifiant ses montants", async ({
  browser,
}) => {
  const product = uniqueName("Peau de mammouth");
  await createProduct(product, { sellPrice: 3, stock: 10 });
  const { page } = await newEmployeePage(browser, "brenuin");

  // A sale's line, its amount changed with the pencil.
  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("1");
  await form.getByRole("button", { name: "Modifier le montant" }).click();
  const amount = form.getByLabel("Montant (septims)");
  await expect(amount).toHaveAttribute("max", "100000000");
  await fillPastMax(amount);
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(form.locator(ALERT)).toHaveText("Le montant doit être un nombre entier entre 0 et 100 000 000 septims.");

  // The same sale at its price, then its amount changed in the register.
  await amount.fill("3");
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: product })).toBeVisible();
  const row = page.getByTestId("registre").locator("tbody tr").filter({ hasText: product });
  await row.getByRole("link", { name: /^Modifier/ }).click();
  const edit = page.getByRole("region", { name: "Modifier l'écriture" });
  const lineAmount = edit.getByLabel(`1 × ${product} (septims)`);
  await expect(lineAmount).toHaveAttribute("max", "100000000");
  await fillPastMax(lineAmount);
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(edit.locator(ALERT)).toHaveText("Le montant doit être un nombre entier entre 0 et 100 000 000 septims.");
  await expect(row).toHaveCount(0); // Still on the edit page, the sale unchanged.
  await page.goto("/achat-vente");
  await expect(page.getByTestId("registre").locator("tbody tr").filter({ hasText: product })).toContainText("+3 septims");
});

test("un prix de marchandise trop grand est refusé avec un message, et le prix du forgeron n'est pas écrit", async ({ page }) => {
  const product = uniqueName("Peau de dragon");
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  await loginAsGerant(page);

  // Each price of the merchandise's form, past the limit, keeps the page and says why.
  for (const field of [
    page.getByRole("spinbutton", { name: "Prix en septims" }).first(),
    page.getByLabel(`Prix pour : ${CITIZENS}`),
    page.getByRole("spinbutton", { name: "Prix en septims" }).nth(1),
  ]) {
    await openProductForm(page, product);
    await expect(field).toHaveAttribute("max", "100000000");
    await fillPastMax(field);
    await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
    await expect(page.locator(ALERT)).toHaveText("Le prix doit être un nombre entier entre 0 et 100 000 000 septims.");
  }

  // A quantity of the wholesale price, past its own limit.
  await openProductForm(page, product);
  const bulkMin = page.getByLabel("À partir de (unités)");
  await expect(bulkMin).toHaveAttribute("max", "1000000");
  await bulkMin.evaluate((el) => el.removeAttribute("max"));
  await bulkMin.fill("1000001");
  await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page.locator(ALERT)).toHaveText("Les quantités doivent être un nombre entier entre 0 et 1 000 000.");

  // Nothing was written: the prices are still 2 and 3.
  await openProductForm(page, product);
  await expect(page.getByRole("spinbutton", { name: "Prix en septims" }).first()).toHaveValue("2");
  await expect(page.getByRole("spinbutton", { name: "Prix en septims" }).nth(1)).toHaveValue("3");

  // The blacksmith's price, past the limit: the page stays, the price is unchanged.
  await page.goto("/marchandises");
  const blacksmith = page.getByRole("region", { name: "Rachat du cuir par le forgeron" });
  const before = await blacksmith.getByText(/^Sert à calculer/).textContent();
  const price = blacksmith.getByLabel("Prix du cuir chez le forgeron");
  await expect(price).toHaveAttribute("max", "100000000");
  await fillPastMax(price);
  const sent = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/marchandises"));
  await blacksmith.getByRole("button", { name: "Enregistrer" }).click();
  expect((await sent).status()).toBeLessThan(500);
  await page.reload();
  await expect(blacksmith.getByText(/^Sert à calculer/)).toHaveText(before!);
});

test("un prix chez un contact trop grand est refusé avec le même message, et rien n'est enregistré", async ({ page }) => {
  const product = uniqueName("Peau de dragon");
  const contact = uniqueName("Marchand de Solitude");
  await createProduct(product);
  await loginAsGerant(page);

  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Contacts" }).click();
  await page.getByRole("link", { name: "Ajouter un contact" }).click();
  await page.getByLabel("Nom", { exact: true }).fill(contact);
  await page.getByRole("button", { name: "Ajouter le contact" }).click();
  await expect(page.getByRole("heading", { name: contact, level: 1 })).toBeVisible();

  const form = page.getByRole("form", { name: "Ajouter une marchandise" });
  await pickProduct(form, `${product} (peau)`);
  const price = form.getByLabel("Prix en septims");
  await expect(price).toHaveAttribute("max", "100000000");
  await fillPastMax(price);
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(form.locator(ALERT)).toHaveText("Le prix doit être un nombre entier entre 0 et 100 000 000 septims.");
  await page.reload();
  await expect(page.getByText("Aucune marchandise pour l'instant.")).toBeVisible();
});
