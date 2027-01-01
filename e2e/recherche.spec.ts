import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import {
  createProduct,
  createStockMovement,
  createTransactions,
  loginAsGerant,
  newEmployeePage,
  parisDate,
  pickMember,
  pickProduct,
  uniqueName,
} from "./helpers";

/** Writes a buyback through its form, with its seller and notes. */
async function buyback(page: Page, product: string, seller: string, notes: string) {
  await page.goto("/achat-vente/achat");
  const form = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(form, product);
  await expect(form.getByLabel("Montant (septims)")).not.toHaveValue("");
  await form.getByLabel("Nom RP du client / vendeur (facultatif)").fill(seller);
  await form.getByLabel("Notes (facultatif)").fill(notes);
  await form.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page).toHaveURL(/\/achat-vente\?inscrit=\d+$/);
}

/** Opens Recherche from the menu, unless already on it, and types `text`. */
async function search(page: Page, text: string) {
  // Already on it, a click would load it again, maybe after the text is typed.
  if (!new URL(page.url()).pathname.endsWith("/recherche"))
    await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Recherche" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recherche", exact: true })).toBeVisible();
  await page.getByLabel("Chercher un texte").fill(text);
  await expect(page).toHaveURL(/\/recherche\?q=/);
}

test("la recherche trouve un texte écrit dans un achat, un mouvement de caisse ou de stock, de tout membre", async ({
  page,
  browser,
}) => {
  const word = uniqueName("Hrongar");
  const product = uniqueName("Peau de renard");
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  const { page: employee, username } = await newEmployeePage(browser, "employe-recherche");

  // The employee's buyback: the word in its seller's name, another in its notes.
  const note = uniqueName("Payé en lingots");
  await buyback(employee, product, `${word} le Fier`, note);
  // The gérant's cash movement and stock movement: the word in their reasons.
  await loginAsGerant(page);
  await page.goto("/achat-vente/caisse");
  const cash = page.getByRole("region", { name: "Inscrire un mouvement de caisse" });
  await cash.getByRole("radio", { name: "Sortie d'argent" }).check();
  await cash.getByLabel("Montant (septims)").fill("7");
  await cash.getByLabel("Motif").fill(`Salaire de ${word}`);
  await cash.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(page.getByRole("status")).toContainText("Mouvement inscrit");
  await createStockMovement("lomone", [[product, 4]], `Chasse avec ${word.toLowerCase()}`);
  // Nothing of the word in this one.
  await createStockMovement("lomone", [[product, 1]], uniqueName("Chasse seule"));

  await search(page, word);
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(3);
  await expect(page.getByText("3 opération(s)")).toBeVisible();
  const bought = lines.filter({ hasText: `${word} le Fier` });
  await expect(bought).toContainText(note);
  await expect(bought).toContainText(username);
  await expect(lines.filter({ hasText: `Salaire de ${word}` })).toContainText("Lomone");
  // Without minding capitals.
  await expect(lines.filter({ hasText: `Chasse avec ${word.toLowerCase()}` })).toContainText("+4");

  // A note is searched too.
  await page.getByLabel("Chercher un texte").fill(note);
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(`${word} le Fier`);

  // The employee finds the gérant's lines too, but has buttons on their own only.
  await search(employee, word);
  const theirs = employee.getByTestId("activite").locator("tbody tr");
  await expect(theirs).toHaveCount(3);
  await expect(theirs.filter({ hasText: `${word} le Fier` }).getByRole("button", { name: "Annuler" })).toBeVisible();
  await expect(theirs.filter({ hasText: `Salaire de ${word}` }).getByRole("button")).toHaveCount(0);
  await expect(theirs.filter({ hasText: "Chasse avec" }).getByRole("button")).toHaveCount(0);

  // A gérant cancels a line from the search, and stays on it.
  await page.getByLabel("Chercher un texte").fill(word);
  await expect(lines).toHaveCount(3);
  const hunt = lines.filter({ hasText: "Chasse avec" });
  page.once("dialog", (dialog) => dialog.accept());
  await hunt.getByRole("button", { name: "Annuler" }).click();
  await expect(hunt).toContainText("Annulée par Lomone");
  await expect(page).toHaveURL(/\/recherche\?q=/);

  // A merchandise's name finds its stock movements.
  await page.getByLabel("Chercher un texte").fill(product);
  await expect(lines).toHaveCount(3);
  await expect(lines.filter({ hasText: "+1" })).toHaveCount(1);

  // Modifier a movement from the search comes back to it.
  await page.getByLabel("Chercher un texte").fill(word);
  await expect(lines).toHaveCount(3);
  const searched = page.url();
  await lines.filter({ hasText: `${word} le Fier` }).getByRole("link", { name: /^Modifier/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Modifier une écriture" })).toBeVisible();
  await page.getByLabel(/septims/i).first().fill("5");
  await page.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(page).toHaveURL(searched);
  await expect(lines.filter({ hasText: `${word} le Fier` })).toContainText("Modifiée par Lomone");
});

test("la recherche se pagine par 25 en gardant son texte", async ({ page }) => {
  const word = uniqueName("Torvar");
  await createTransactions("lomone", 26, { label: `Fourrures de ${word}` });
  await loginAsGerant(page);
  await search(page, word);
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(25);
  await expect(page.getByText("26 opération(s)")).toBeVisible();
  await page.getByRole("navigation", { name: "Pages de la recherche" }).getByRole("link", { name: "Page 2" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(`Fourrures de ${word}`);
});

test("la recherche nomme les marchandises et les contacts trouvés, chacun menant à sa page", async ({ page }) => {
  const word = uniqueName("Vilkas");
  const product = `Griffe de ${word}`;
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  const contact = `${word} de Blancherive`;
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`insert into suppliers (shop_id, name, place) values (1, ${contact}, '')`;
  } finally {
    await sql.end();
  }
  await loginAsGerant(page);
  await search(page, word);
  await expect(page.getByRole("region", { name: "Marchandises" }).getByRole("link")).toHaveText([product]);
  await expect(page.getByRole("region", { name: "Contacts" }).getByRole("link")).toHaveText([contact]);

  await page.getByRole("region", { name: "Contacts" }).getByRole("link", { name: contact }).click();
  await expect(page.getByRole("article", { name: contact, exact: true })).toBeVisible();
  await page.goBack();
  await page.getByRole("region", { name: "Marchandises" }).getByRole("link", { name: product }).click();
  await expect(page.getByRole("heading", { level: 1, name: product })).toBeVisible();
});

test("la recherche se filtre par opération et par employé, en gardant son texte", async ({ page, browser }) => {
  const word = uniqueName("Farkas");
  const product = uniqueName("Peau de loup");
  await createProduct(product, { buyPrice: 2, sellPrice: 3 });
  const { page: employee, username } = await newEmployeePage(browser, "employe-filtre");
  await buyback(employee, product, `${word} le Jeune`, "");
  await createStockMovement(username, [[product, 2]], `Chasse de ${word}`);
  await createStockMovement("lomone", [[product, 3]], `Tannage pour ${word}`);

  await loginAsGerant(page);
  await search(page, word);
  const lines = page.getByTestId("activite").locator("tbody tr");
  await expect(lines).toHaveCount(3);
  const filters = page.getByRole("form", { name: "Filtrer la recherche" });
  // A choice applies at once, with no button.
  await expect(filters.getByRole("button", { name: "Filtrer" })).toHaveCount(0);
  await filters.getByLabel("Opération").selectOption("Mouvements de stock");
  await expect(page).toHaveURL(/type=stock/);
  await expect(lines).toHaveCount(2);
  await expect(lines.filter({ hasText: `${word} le Jeune` })).toHaveCount(0);

  await pickMember(filters, username);
  await expect(page).toHaveURL(/employe=\d+/);
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(`Chasse de ${word}`);
  await expect(page.getByLabel("Chercher un texte")).toHaveValue(word);

  // Typing another text keeps the filters.
  await page.getByLabel("Chercher un texte").fill(`Tannage pour ${word}`);
  await expect(page).toHaveURL(/q=Tannage/);
  await expect(page).toHaveURL(/employe=\d+/);
  // Lomone's tanning, left out by the employee filter.
  await expect(lines).toHaveCount(0);
  await expect(page.getByText("Aucun mouvement ne correspond.")).toBeVisible();
  await filters.getByRole("link", { name: "Tout afficher" }).click();
  await expect(page).toHaveURL(/\/recherche$/);
  await expect(page.getByLabel("Chercher un texte")).toHaveValue("");

  // The buyback still waits for the till: « Pas encore en caisse » keeps it alone.
  await search(page, word);
  await filters.getByLabel("Opération").selectOption("Pas encore en caisse");
  await expect(page).toHaveURL(/type=attente/);
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText(`${word} le Jeune`);
  await filters.getByLabel("Opération").selectOption("Mouvements de caisse");
  await expect(page).toHaveURL(/type=caisse/);
  await expect(lines).toHaveCount(0);

  // Dates: from tomorrow, nothing; today, the three.
  await filters.getByLabel("Opération").selectOption("Toutes");
  await expect(page).not.toHaveURL(/type=/);
  await filters.getByLabel("Du").fill(parisDate(1));
  await expect(page).toHaveURL(new RegExp(`du=${parisDate(1)}`));
  await expect(lines).toHaveCount(0);
  // Typed digit by digit, the date applies once whole, never a year on the way (0002, 0020…).
  const visited: string[] = [];
  page.on("framenavigated", (frame) => visited.push(frame.url()));
  const [year, month, day] = parisDate().split("-");
  await filters.getByLabel("Du").pressSequentially(`${month}${day}${year}`, { delay: 60 });
  await expect(page).toHaveURL(new RegExp(`du=${parisDate()}`));
  expect(visited.filter((url) => /du=0/.test(url))).toEqual([]);
  await filters.getByLabel("Au").fill(parisDate());
  await expect(page).toHaveURL(new RegExp(`au=${parisDate()}`));
  await expect(lines).toHaveCount(3);
  await expect(page.getByLabel("Chercher un texte")).toHaveValue(word);

  // The week going on keeps the text and shows the three, not a sale of two weeks ago.
  await createTransactions("lomone", 1, { label: `Vieille vente à ${word}`, at: "now() - interval '14 days'" });
  await filters.getByRole("link", { name: "Tout afficher" }).click();
  // Everything shown again before typing: a late page would wipe the text.
  await expect(page).toHaveURL(/\/recherche$/);
  await expect(page.getByLabel("Chercher un texte")).toHaveValue("");
  await search(page, word);
  // The list found: the page drawn with its text, which the week keeps.
  await expect(lines).toHaveCount(4);
  const week = filters.getByRole("combobox", { name: "Semaine" });
  await week.fill("Semaine");
  await page.getByRole("option", { name: /^Semaine \d+ · / }).first().click();
  await expect(page).toHaveURL(/semaine=\d+/);
  await expect(page).toHaveURL(/q=/);
  await expect(lines).toHaveCount(3);
  await expect(lines.filter({ hasText: "Vieille vente" })).toHaveCount(0);
});

test("rien ne contient le texte : la recherche le dit", async ({ page }) => {
  await loginAsGerant(page);
  await search(page, uniqueName("Introuvable"));
  await expect(page.getByText("Aucun mouvement ne correspond.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Marchandises" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Contacts" })).toHaveCount(0);
});
