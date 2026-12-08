import { expect, test, type Locator } from "@playwright/test";
import { ALERT, createProduct, newEmployeePage, openShop, pickProduct, uniqueName } from "./helpers";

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
