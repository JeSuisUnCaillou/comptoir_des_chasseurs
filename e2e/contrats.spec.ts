import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { COMPTOIR, GERANT, copyLine, createContract, createProduct, deliverContract, loginAsGerant, newEmployeePage, pickProduct, uniqueName } from "./helpers";

/** A merchandise's line in the form of a new contract. */
function newLine(page: Page, n: number) {
  return page.getByRole("group", { name: `Marchandise ${n}`, exact: true });
}

function card(page: Page, name: string) {
  return page.getByRole("article", { name, exact: true });
}

/** A merchandise's line on a contract's card. */
function line(page: Page, contract: string, product: string) {
  return card(page, contract).getByRole("list", { name: `Marchandises de ${contract}` }).getByRole("listitem").filter({ hasText: product });
}

/** On a contract's page, asks `quantity` of a merchandise. */
async function ask(page: Page, product: string, unit: string, quantity: number) {
  const form = page.getByRole("form", { name: "Demander une marchandise" });
  await pickProduct(form, `${product} (${unit})`);
  await form.getByLabel("Quantité demandée").fill(String(quantity));
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem").filter({ hasText: product })).toBeVisible();
}

test("le gérant inscrit un contrat et suit le stock jusqu'à le livrer", async ({ page }) => {
  const contract = uniqueName("Commande du Jarl");
  const leather = uniqueName("Cuir de contrat");
  const meat = uniqueName("Viande de worker");
  const wolf = uniqueName("Peau de loup");
  await createProduct(leather, { unit: "cuir", stock: 3000, leather: true, category: "Autres ressources" });
  await createProduct(meat, { unit: "pièce", stock: 60, category: "Viandes et venaison" });
  await createProduct(wolf, { stock: 40 });
  await loginAsGerant(page);

  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Contrats" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Nouveau contrat" }).click();
  await expect(page.getByRole("heading", { name: "Nouveau contrat", level: 1 })).toBeVisible();
  await page.getByLabel("Nom du contrat").fill(contract);
  await page.getByLabel("Client").fill("Jarl de Vendeaume");
  await page.getByLabel("Échéance").fill("2099-11-30");
  await page.getByLabel("Prix (septims)").fill("900");
  // Its merchandises are written with it, one line each.
  await pickProduct(newLine(page, 1), `${leather} (cuir)`);
  await newLine(page, 1).getByLabel("Quantité demandée").fill("12000");
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 2), `${meat} (pièce)`);
  await newLine(page, 2).getByLabel("Quantité demandée").fill("60");
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 3), `${wolf} (peau)`);
  await newLine(page, 3).getByLabel("Quantité demandée").fill("50");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
  await expect(line(page, contract, wolf)).toContainText("40 / 50 peaux");

  // On its page, the same merchandise again changes its quantity.
  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(page.getByRole("heading", { name: contract, level: 1 })).toBeVisible();
  await ask(page, wolf, "peau", 60);
  const wolfRow = page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem").filter({ hasText: wolf });
  await expect(wolfRow).toContainText("40 / 60 peaux");
  await expect(page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem")).toHaveCount(3);

  // On the Contrats page: each merchandise against the stock, and the whole.
  await page.getByRole("link", { name: "← Contrats" }).click();
  const open = card(page, contract);
  await expect(open).toContainText("Jarl de Vendeaume");
  await expect(open).toContainText("Pour le 30 novembre 2099");
  await expect(open).toContainText("900 septims");
  await expect(open.getByText("En cours", { exact: true })).toBeVisible();
  await expect(line(page, contract, leather)).toContainText(/3\s000 \/ 12\s000 cuirs/);
  await expect(line(page, contract, leather)).toContainText(/Manque 9\s000 cuirs/);
  await expect(line(page, contract, meat)).toContainText("60 / 60 pièces");
  await expect(line(page, contract, meat)).toContainText("Prêt");
  await expect(line(page, contract, wolf)).toContainText("40 / 60 peaux");
  await expect(line(page, contract, wolf)).toContainText("Manque 20 peaux");
  // Each line weighs the same: (25 + 100 + 66.7) / 3 = 63 %.
  await expect(open).toContainText("63 %");
  await expect(open).toContainText("1 marchandise prête sur 3");
  await expect(open.getByRole("progressbar", { name: `Progression de ${contract}` })).toHaveAttribute("aria-valuenow", "63");

  // A purchase of 30 wolf pelts: the contract follows the stock, beyond what it asks.
  await page.goto("/achat-vente/achat");
  const purchase = page.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(purchase, wolf);
  await purchase.getByLabel("Quantité").fill("30");
  await purchase.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page.getByRole("status").filter({ hasText: wolf })).toBeVisible();
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(line(page, contract, wolf)).toContainText("60 / 60 peaux");
  await expect(line(page, contract, wolf)).toContainText("Prêt · 70 en stock");
  await expect(open).toContainText("2 marchandises prêtes sur 3");

  // Taking the leather off: everything asked is in stock.
  await open.getByRole("link", { name: `Modifier ${contract}` }).click();
  await page.getByRole("button", { name: `Retirer ${leather}` }).click();
  await expect(page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "← Contrats" }).click();
  await expect(open.getByText("Prêt à livrer", { exact: true })).toBeVisible();
  await expect(open).toContainText("100 %");

  // Delivered from its card: a sale of its merchandises at its price, whose septims are not in the till yet.
  // Ready, it is taken first: « Livrer » comes beside « Reposer ».
  await expect(open.getByRole("button", { name: /^Livrer/ })).toHaveCount(0);
  await open.getByRole("button", { name: `Prendre les marchandises de ${contract}` }).click();
  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.accept();
  });
  await open.getByRole("button", { name: `Livrer les marchandises de ${contract}` }).click();
  expect(question).toBe(`Livrer ${contract} ?`);
  const unpaid = page.getByRole("region", { name: "Livrés, argent attendu" });
  await expect(unpaid.getByRole("article", { name: contract, exact: true }).getByText("Livré, argent attendu", { exact: true })).toBeVisible();
  // Delivered, its card has no button to deliver it again.
  await expect(page.getByRole("button", { name: `Livrer les marchandises de ${contract}` })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Contrats en cours" }).getByRole("article", { name: contract })).toHaveCount(0);
  // Its merchandises left the stock: 70 - 60 wolf pelts.
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(wolf);
  await expect(page.getByTestId(`stock-${wolf}`).getByTestId("stock-value")).toHaveText("10");
  // In the register: a sale to the client, shared by quantity, its septims awaited.
  await page.goto("/achat-vente");
  const saleRow = page.getByTestId("registre").getByRole("row").filter({ hasText: wolf }).filter({ hasText: "Jarl de Vendeaume" });
  await expect(saleRow).toContainText("Pas encore en caisse");
  await expect(saleRow).toContainText("450 septims");

  // Its page says the money is awaited; its price no longer changes.
  await page.goto(`${COMPTOIR}/contrats`);
  await unpaid.getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
  await expect(page.getByLabel("Prix (septims)")).toHaveValue("900");
  await expect(page.getByRole("button", { name: "Enregistrer la marchandise" })).toHaveCount(0);
  // The money comes, put in the till from its card: the contract is paid, the sale counts in the till.
  await page.goto(`${COMPTOIR}/contrats`);
  await card(page, contract).getByRole("button", { name: `Mettre 900 septims en caisse pour ${contract}` }).click();
  const paid = page.getByRole("region", { name: "Contrats payés" });
  await expect(paid.getByRole("article", { name: contract, exact: true }).getByText("Payé", { exact: true })).toBeVisible();
  await expect(unpaid.getByRole("article", { name: contract })).toHaveCount(0);
  await page.goto("/achat-vente");
  await expect(saleRow).not.toContainText("Pas encore en caisse");
  await expect(saleRow).toContainText("+450 septims");

  // The delivery undone: its sale is cancelled, the pelts come back, the contract is open again.
  await page.goto(`${COMPTOIR}/contrats`);
  await paid.getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(page.getByRole("heading", { name: "Livré et payé" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Annuler la livraison" }).click();
  await expect(page.getByRole("button", { name: "Prendre les marchandises" })).toBeVisible();
  await expect(wolfRow).toContainText("70 / 60 peaux");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
  await expect(card(page, contract)).toHaveCount(0);
});

test("un contrat dont l'échéance est passée le dit, et un nom vide est refusé", async ({ page }) => {
  const contract = uniqueName("Battue en retard");
  const hide = uniqueName("Peau d'ours");
  await createProduct(hide, { stock: 5 });
  await createContract(contract, [[hide, 10]], { dueOn: "2020-01-15" });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(card(page, contract).getByText("Échéance passée", { exact: true })).toBeVisible();
  await expect(card(page, contract)).toContainText("Pour le 15 janvier 2020");
  // One merchandise: its own line and bar, without the whole's that would repeat them.
  await expect(line(page, contract, hide)).toContainText("5 / 10 peaux");
  await expect(line(page, contract, hide)).toContainText("50 % · Manque 5 peaux");
  await expect(card(page, contract).getByRole("progressbar", { name: hide })).toHaveAttribute("aria-valuenow", "50");
  await expect(card(page, contract).getByRole("progressbar")).toHaveCount(1);
  await expect(card(page, contract)).not.toContainText("prête sur");

  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  await page.getByLabel("Nom du contrat").fill("   ");
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Donne un nom au contrat." })).toBeVisible();
  // The day can be taken away.
  await page.getByLabel("Nom du contrat").fill(contract);
  await page.getByLabel("Échéance").fill("");
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contrat enregistré." })).toBeVisible();
  await page.getByRole("link", { name: "← Contrats" }).click();
  await expect(card(page, contract)).not.toContainText("Pour le");
  await expect(card(page, contract).getByText("Échéance passée")).toHaveCount(0);
});

test("un employé écrit un contrat et le modifie, un autre ne touche qu'aux siens", async ({ browser }) => {
  const others = uniqueName("Commande de Rorikbourg");
  const contract = uniqueName("Commande de l'employé");
  const renamed = uniqueName("Commande renommée");
  const hide = uniqueName("Peau de renard");
  const pelt = uniqueName("Peau d'ours");
  await createProduct(hide, { stock: 2 });
  await createProduct(pelt, { stock: 1 });
  await createContract(others, [[hide, 8]]);
  const { page } = await newEmployeePage(browser, "employe-contrats");

  // A contract a gérant wrote: they follow it, without changing it.
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Contrats" }).click();
  await expect(line(page, others, hide)).toContainText("2 / 8 peaux");
  await expect(page.getByRole("link", { name: `Modifier ${others}` })).toHaveCount(0);

  // Their own: written with the same form as a gérant's.
  await page.getByRole("link", { name: "Nouveau contrat" }).click();
  await page.getByLabel("Nom du contrat").fill(contract);
  await page.getByLabel("Client").fill("Hilde");
  await pickProduct(newLine(page, 1), `${hide} (peau)`);
  await newLine(page, 1).getByLabel("Quantité demandée").fill("4");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(line(page, contract, hide)).toContainText("2 / 4 peaux");

  // And changed on its page: its name, its merchandises.
  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  await page.getByLabel("Nom du contrat").fill(renamed);
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contrat enregistré." })).toBeVisible();
  await ask(page, pelt, "peau", 3);
  await page.getByRole("button", { name: `Retirer ${hide}` }).click();
  await expect(page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem")).toHaveCount(1);
  // Deleting it stays with the gérants.
  await expect(page.getByRole("button", { name: "Supprimer le contrat" })).toHaveCount(0);
  const ownUrl = page.url();
  await page.getByRole("link", { name: "← Contrats" }).click();
  await expect(line(page, renamed, pelt)).toContainText("1 / 3 peaux");

  // Another employee sees it, without its page.
  const { page: other } = await newEmployeePage(browser, "autre-employe-contrats");
  await other.goto(`${COMPTOIR}/contrats`);
  await expect(card(other, renamed)).toBeVisible();
  await expect(other.getByRole("link", { name: `Modifier ${renamed}` })).toHaveCount(0);
  await other.goto(ownUrl);
  await expect(other.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
  await expect(other.getByLabel("Nom du contrat")).toHaveCount(0);
});

test("le Grand livre montre les contrats en cours au-dessus du tableau d'annonces, un livré n'y est plus en cours", async ({ browser }) => {
  const contract = uniqueName("Commande de Blancherive");
  const delivered = uniqueName("Commande livrée");
  const hide = uniqueName("Peau de chèvre");
  await createProduct(hide, { stock: 3 });
  await createContract(contract, [[hide, 12]]);
  const deliveredId = await createContract(delivered, [[hide, 1]]);
  const { page } = await newEmployeePage(browser, "employe-grand-livre-contrats");

  await expect(page.getByRole("heading", { name: "Grand livre" })).toBeVisible();
  const open = page.getByRole("region", { name: "Stocks et contrats", exact: true });
  await expect(line(page, contract, hide)).toContainText("3 / 12 peaux");
  await expect(open.getByRole("article", { name: contract, exact: true })).toContainText("Manque 9 peaux");
  // Under the till, above the board.
  const till = await page.getByRole("region", { name: "Caisse" }).boundingBox();
  const contracts = await open.boundingBox();
  const board = await page.getByRole("heading", { name: "Annonces", level: 2 }).boundingBox();
  expect(contracts!.y).toBeGreaterThan(till!.y);
  expect(contracts!.y + contracts!.height).toBeLessThan(board!.y);
  // An employé reads them: no button to change them.
  await expect(open.getByRole("link", { name: `Modifier ${contract}` })).toHaveCount(0);

  // A delivered contract is no longer open there: gone, or among the week's last delivered when fewer than three are open.
  await expect(card(page, delivered)).toBeVisible();
  const gerant = await (await browser.newContext()).newPage();
  await loginAsGerant(gerant);
  await gerant.goto(`${COMPTOIR}/contrats/${deliveredId}`);
  await deliverContract(gerant, gerant);
  await expect(gerant.getByRole("heading", { name: "Livré et payé" })).toBeVisible();
  await page.goto(COMPTOIR);
  await expect(line(page, contract, hide)).toBeVisible();
  await expect(card(page, delivered).getByText("En cours", { exact: true })).toHaveCount(0);
  await expect(card(page, delivered).getByRole("button", { name: /^(Prendre|Livrer)/ })).toHaveCount(0);

  await open.getByRole("link", { name: "Tous les contrats →" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
});

test("en écrivant un contrat, chaque marchandise montre son stock et son prix de vente, et le prix sa valeur à la vente", async ({ page }) => {
  const contract = uniqueName("Commande estimée");
  const fox = uniqueName("Peau de renard");
  const bear = uniqueName("Peau d'ours");
  const odd = uniqueName("Bibelot");
  await createProduct(fox, { stock: 40, sellPrice: 3 });
  await createProduct(bear, { stock: 5, sellPrice: 7, bulkMin: 20, bulkPrice: 5 });
  await createProduct(odd, { stock: 2, sellPrice: null, unit: "pièce", category: "Autres ressources" });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/nouveau`);
  await page.getByLabel("Nom du contrat").fill(contract);
  const value = page.getByTestId("valeur-a-la-vente");
  await expect(value).toHaveCount(0);

  await pickProduct(newLine(page, 1), `${fox} (peau)`);
  await expect(newLine(page, 1).getByTestId("stock-dispo")).toHaveText("En stock : 40 peaux");
  await expect(newLine(page, 1).getByTestId("prix-de-vente")).toHaveText("Prix de vente : 3 septims / unité");
  await newLine(page, 1).getByLabel("Quantité demandée").fill("10");
  await expect(value).toHaveText("Valeur à la vente : 30 septims");
  // Until one is typed, the price is that value.
  const price = page.getByLabel("Prix (septims)");
  await expect(price).toHaveValue("30");

  // From its wholesale threshold, the wholesale price.
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 2), `${bear} (peau)`);
  await expect(newLine(page, 2).getByTestId("stock-dispo")).toHaveText("En stock : 5 peaux");
  await expect(newLine(page, 2).getByTestId("prix-de-vente")).toHaveText("Prix de vente : 7 septims / unité");
  await newLine(page, 2).getByLabel("Quantité demandée").fill("20");
  await expect(newLine(page, 2).getByTestId("prix-de-vente")).toHaveText(
    "Prix de vente : 5 septims / unité (prix de gros)",
  );
  await expect(value).toHaveText("Valeur à la vente : 130 septims");

  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 3), `${odd} (pièce)`);
  await expect(newLine(page, 3).getByTestId("prix-de-vente")).toHaveText("Prix de vente : aucun tarif");
  await newLine(page, 3).getByLabel("Quantité demandée").fill("4");
  await expect(value).toHaveText("Valeur à la vente : 130 septims (1 sans tarif)");

  // A line taken away leaves the value.
  await page.getByRole("button", { name: "Retirer la marchandise 1" }).click();
  await expect(value).toHaveText("Valeur à la vente : 100 septims (1 sans tarif)");
  await expect(price).toHaveValue("100");
  // A typed price stays, whatever the lines become.
  await price.fill("120");
  await newLine(page, 1).getByLabel("Quantité demandée").fill("5");
  await expect(value).toHaveText("Valeur à la vente : 35 septims (1 sans tarif)");
  await expect(price).toHaveValue("120");
  await newLine(page, 1).getByLabel("Quantité demandée").fill("20");
  await expect(value).toHaveText("Valeur à la vente : 100 septims (1 sans tarif)");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();

  // On its page, the same value under its price, and the figures under the merchandise asked.
  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(page.getByRole("heading", { name: contract, level: 1 })).toBeVisible();
  await expect(value).toHaveText("Valeur à la vente : 100 septims (1 sans tarif)");
  const form = page.getByRole("form", { name: "Demander une marchandise" });
  await pickProduct(form, `${fox} (peau)`);
  await expect(form.getByTestId("stock-dispo")).toHaveText("En stock : 40 peaux");
  await expect(form.getByTestId("prix-de-vente")).toHaveText("Prix de vente : 3 septims / unité");
  await form.getByLabel("Quantité demandée").fill("10");
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(value).toHaveText("Valeur à la vente : 130 septims (1 sans tarif)");
  // Saved, the form starts over.
  await expect(form.getByTestId("stock-dispo")).toHaveCount(0);
  await expect(form.getByLabel("Quantité demandée")).toHaveValue("");
});

test("un nouveau contrat refuse une marchandise demandée deux fois, et peut partir sans marchandise", async ({ page }) => {
  const contract = uniqueName("Commande vide");
  const hide = uniqueName("Peau de lynx");
  await createProduct(hide, { stock: 1 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/nouveau`);
  await page.getByLabel("Nom du contrat").fill(contract);
  await pickProduct(newLine(page, 1), `${hide} (peau)`);
  await newLine(page, 1).getByLabel("Quantité demandée").fill("4");
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 2), `${hide} (peau)`);
  await newLine(page, 2).getByLabel("Quantité demandée").fill("6");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Une marchandise est demandée deux fois." })).toBeVisible();
  // What was typed stays.
  await expect(newLine(page, 2).getByLabel("Quantité demandée")).toHaveValue("6");

  await page.getByRole("button", { name: "Retirer la marchandise 2" }).click();
  await page.getByRole("button", { name: "Retirer la marchandise 1" }).click();
  await expect(page.getByText("Aucune marchandise : tu pourras en ajouter depuis sa fiche.")).toBeVisible();
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
  await expect(card(page, contract)).toContainText("Aucune marchandise demandée pour l'instant.");
});

test("un contrat de plus de 25 marchandises envoyé quand même est refusé", async ({ page }) => {
  const contract = uniqueName("Commande géante");
  const hide = uniqueName("Peau de lynx");
  await createProduct(hide, { stock: 1 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/nouveau`);
  await page.getByLabel("Nom du contrat").fill(contract);
  await pickProduct(newLine(page, 1), `${hide} (peau)`);
  await newLine(page, 1).getByLabel("Quantité demandée").fill("4");
  // 26 lines, past the 25 the button stops at.
  await copyLine(newLine(page, 1), 25);
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Un contrat demande au plus 25 marchandises." })).toBeVisible();
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(card(page, contract)).toHaveCount(0);
});

test("le contrat suit sa vente au registre : une ligne annulée seule, la mise en caisse, l'annulation entière", async ({ page }) => {
  const contract = uniqueName("Commande suivie au registre");
  const leather = uniqueName("Cuir suivi");
  const pelt = uniqueName("Peau suivie");
  await createProduct(leather, { unit: "cuir", stock: 10, leather: true, category: "Autres ressources" });
  await createProduct(pelt, { stock: 10 });
  const id = await createContract(contract, [[leather, 4], [pelt, 6]], { price: 100 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  await deliverContract(card(page, contract), page);
  const unpaid = page.getByRole("region", { name: "Livrés, argent attendu" });
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toBeVisible();

  // The leather, its sale's first line, is cancelled alone: the pelts are still delivered.
  await page.goto("/achat-vente");
  const sale = page.getByTestId("registre").getByRole("row").filter({ hasText: new RegExp(`${leather}|${pelt}`) });
  await expect(sale).toHaveCount(2);
  await sale.getByRole("link", { name: /^Modifier les transactions/ }).click();
  const one = page.getByRole("region", { name: "Annuler une seule ligne" });
  page.once("dialog", (dialog) => dialog.accept());
  await one.getByRole("listitem").filter({ hasText: leather }).getByRole("button", { name: "Annuler" }).click();
  await expect(one.getByRole("listitem").filter({ hasText: leather })).toHaveCount(0);
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toBeVisible();

  // « Argent reçu » puts the rest of its sale in the till.
  await unpaid.getByRole("link", { name: `Modifier ${contract}` }).click();
  await page.getByRole("button", { name: "Argent reçu" }).click();
  const paid = page.getByRole("region", { name: "Contrats payés" });
  await expect(paid.getByRole("article", { name: contract, exact: true }).getByText("Payé", { exact: true })).toBeVisible();

  // Its whole sale cancelled in the register: the contract is open again.
  await page.goto("/achat-vente");
  page.once("dialog", (dialog) => dialog.accept());
  await sale.filter({ hasText: pelt }).getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(sale.filter({ hasText: pelt })).toContainText("Annulée");
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(page.getByRole("region", { name: "Contrats en cours" }).getByRole("article", { name: contract, exact: true })).toBeVisible();
});

test("un contrat sans prix livré est payé d'emblée, un sans marchandise ne se livre pas, un prix faux est refusé", async ({ page }) => {
  const free = uniqueName("Commande offerte");
  const empty = uniqueName("Commande vide");
  const hide = uniqueName("Peau offerte");
  await createProduct(hide, { stock: 5 });
  const freeId = await createContract(free, [[hide, 2]]);
  const emptyId = await createContract(empty, []);
  await loginAsGerant(page);

  await page.goto(`${COMPTOIR}/contrats/${freeId}`);
  await expect(page.getByText("Sans prix, la vente est à 0 septim.")).toBeVisible();
  await deliverContract(page, page);
  // The page stays on it, now delivered and paid.
  await expect(page.getByRole("heading", { name: "Livré et payé" })).toBeVisible();
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(page.getByRole("region", { name: "Contrats payés" }).getByRole("article", { name: free, exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Livrés, argent attendu" }).getByRole("article", { name: free })).toHaveCount(0);

  await page.goto(`${COMPTOIR}/contrats/${emptyId}`);
  const price = page.getByLabel("Prix (septims)");
  await expect(price).toHaveAttribute("max", "100000000");
  await price.evaluate((el) => el.removeAttribute("max"));
  await price.fill("100000001");
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Le prix doit être un nombre entier entre 0 et 100 000 000 septims." })).toBeVisible();
  // Nothing asked, nothing to take nor deliver.
  await expect(page.getByRole("button", { name: /^(Prendre|Livrer) les marchandises/ })).toHaveCount(0);
});

test("le prix d'un contrat livré se change, et sa vente au registre le suit", async ({ page }) => {
  const contract = uniqueName("Commande repricée");
  const leather = uniqueName("Cuir repricé");
  const pelt = uniqueName("Peau repricée");
  await createProduct(leather, { stock: 10, sellPrice: null });
  await createProduct(pelt, { stock: 10, sellPrice: null });
  const id = await createContract(contract, [[leather, 4], [pelt, 6]], { price: 100 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await deliverContract(page, page);
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();

  // 100 shared by quantity (40 + 60) becomes 150, shared the same way (60 + 90).
  await page.getByLabel("Prix (septims)").fill("150");
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contrat enregistré." })).toBeVisible();
  await page.goto("/achat-vente");
  const registre = page.getByTestId("registre");
  await expect(registre.getByRole("row").filter({ hasText: leather })).toContainText("60 septims");
  await expect(registre.getByRole("row").filter({ hasText: pelt })).toContainText("90 septims");
  await expect(registre.getByRole("row").filter({ hasText: pelt })).toContainText("Pas encore en caisse");

  // Down to 0: nothing is awaited any more, the contract is paid.
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await page.getByLabel("Prix (septims)").fill("0");
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Livré et payé" })).toBeVisible();

  // Back to a price: its septims are awaited again.
  await page.getByLabel("Prix (septims)").fill("80");
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
  await page.goto("/achat-vente");
  await expect(registre.getByRole("row").filter({ hasText: leather })).toContainText("32 septims");
  await expect(registre.getByRole("row").filter({ hasText: pelt })).toContainText("48 septims");

  // A line corrected in the register keeps its septims when the contract is saved at the same price.
  await registre.getByRole("row").filter({ hasText: pelt }).getByRole("link", { name: /^Modifier les transactions/ }).click();
  const edit = page.getByRole("region", { name: "Modifier l'écriture" });
  await edit.getByLabel(`6 × ${pelt} (septims)`).fill("50");
  await edit.getByRole("button", { name: "Enregistrer l'écriture" }).click();
  await expect(registre.getByRole("row").filter({ hasText: pelt })).toContainText("50 septims");
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await page.getByLabel("Nom du contrat").fill(`${contract} bis`);
  await page.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contrat enregistré." })).toBeVisible();
  await page.goto("/achat-vente");
  await expect(registre.getByRole("row").filter({ hasText: pelt })).toContainText("50 septims");
  await expect(registre.getByRole("row").filter({ hasText: leather })).toContainText("32 septims");
});

test("le créateur d'un contrat le livre depuis sa carte, un autre employé n'a pas le bouton", async ({ browser }) => {
  const hide = uniqueName("Peau de daim");
  await createProduct(hide, { stock: 5 });
  const { page: author, username } = await newEmployeePage(browser, "auteur-contrat");
  const { page: other } = await newEmployeePage(browser, "autre-employe-contrat");
  const contract = uniqueName("Commande de l'auteur");
  await createContract(contract, [[hide, 2]], { price: 30, author: username });

  // Another employee reads it on the Grand livre, without the button.
  await other.goto(COMPTOIR);
  await expect(card(other, contract)).toBeVisible();
  await expect(card(other, contract).getByRole("button", { name: /^Livrer/ })).toHaveCount(0);
  await expect(card(other, contract).getByRole("button", { name: /^Prendre/ })).toHaveCount(0);

  // Its author delivers it from the Grand livre.
  await author.goto(COMPTOIR);
  await deliverContract(card(author, contract), author);
  await expect(card(author, contract).getByRole("button", { name: /^Livrer/ })).toHaveCount(0);
  await author.goto(`${COMPTOIR}/contrats`);
  const unpaid = author.getByRole("region", { name: "Livrés, argent attendu" });
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toBeVisible();
  // Saying the money is in and undoing the delivery stay with the gérants: not on its card, not on its page.
  await expect(unpaid.getByRole("article", { name: contract, exact: true }).getByRole("button", { name: /en caisse/ })).toHaveCount(0);
  await expect(unpaid.getByRole("article", { name: contract, exact: true }).getByRole("button", { name: /^Annuler la livraison/ })).toHaveCount(0);
  await unpaid.getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(author.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
  await expect(author.getByRole("button", { name: "Argent reçu" })).toHaveCount(0);
  await expect(author.getByText("un gérant les met en caisse")).toBeVisible();
  await expect(author.getByRole("button", { name: "Annuler la livraison" })).toHaveCount(0);
  // Who delivered it changes its price, as they would its sale in the register.
  await author.getByLabel("Prix (septims)").fill("40");
  await author.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(author.getByRole("status").filter({ hasText: "Contrat enregistré." })).toBeVisible();
});

test("un employé crée un contrat livrable par tous : un autre employé le livre, sans en mettre les septims en caisse", async ({ browser }) => {
  const hide = uniqueName("Peau de renard");
  await createProduct(hide, { stock: 5 });
  const { page: author } = await newEmployeePage(browser, "auteur-livrable");
  const { page: other } = await newEmployeePage(browser, "livreur-livrable");
  const contract = uniqueName("Commande livrable par tous");
  const today = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(new Date());

  // Its author ticks the box when writing it; its card says the day it was written.
  await author.goto(`${COMPTOIR}/contrats/nouveau`);
  await author.getByLabel("Nom du contrat").fill(contract);
  await author.getByLabel("Prix (septims)").fill("70");
  await pickProduct(newLine(author, 1), `${hide} (peau)`);
  await newLine(author, 1).getByLabel("Quantité demandée").fill("2");
  await author.getByLabel("Livrable par tous les employés").check();
  await author.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(card(author, contract)).toContainText(`Créé le ${today}`);
  await card(author, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(author.getByRole("heading", { name: contract, level: 1 })).toBeVisible();
  await expect(author.getByText(`Créé le ${today}`)).toBeVisible();
  await expect(author.getByLabel("Livrable par tous les employés")).toBeChecked();

  // Another employee delivers it from the Grand livre, without its page.
  await other.goto(COMPTOIR);
  await expect(card(other, contract).getByRole("link", { name: `Modifier ${contract}` })).toHaveCount(0);
  await deliverContract(card(other, contract), other);
  await expect(card(other, contract).getByRole("button", { name: /^Livrer/ })).toHaveCount(0);
  // Its septims wait for a gérant: no employee's card puts them in the till.
  await other.goto(`${COMPTOIR}/contrats`);
  const unpaid = other.getByRole("region", { name: "Livrés, argent attendu" });
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toBeVisible();
  await expect(unpaid.getByRole("article", { name: contract, exact: true }).getByRole("button", { name: /en caisse/ })).toHaveCount(0);
  await expect(unpaid.getByRole("article", { name: contract, exact: true }).getByRole("button", { name: /^Annuler la livraison/ })).toHaveCount(0);
});

test("l'auteur d'un contrat livré par un gérant n'en change pas le prix", async ({ browser, page }) => {
  const hide = uniqueName("Peau de renard");
  await createProduct(hide, { stock: 5 });
  const { page: author, username } = await newEmployeePage(browser, "auteur-prix");
  const contract = uniqueName("Commande livrée par le gérant");
  const id = await createContract(contract, [[hide, 2]], { price: 30, author: username });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await deliverContract(page, page);
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();

  await author.goto(`${COMPTOIR}/contrats/${id}`);
  await author.getByLabel("Prix (septims)").fill("5000");
  await author.getByRole("button", { name: "Enregistrer le contrat" }).click();
  await expect(author.getByRole("alert").filter({ hasText: "Seul un gérant change le prix d'un contrat livré par un autre membre." })).toBeVisible();
  await page.goto("/achat-vente");
  await expect(page.getByTestId("registre").getByRole("row").filter({ hasText: hide })).toContainText("30 septims");
});

test("l'ancienne vente d'un contrat relivré ne se rétablit plus, sa dernière vente oui", async ({ page }) => {
  const contract = uniqueName("Commande relivrée");
  const pelt = uniqueName("Peau relivrée");
  await createProduct(pelt, { stock: 10 });
  const id = await createContract(contract, [[pelt, 6]], { price: 60 });
  await loginAsGerant(page);
  const sheet = `${COMPTOIR}/contrats/${id}`;
  const sale = page.getByTestId("registre").getByRole("row").filter({ hasText: pelt });
  const stock = async (value: string) => {
    await page.goto("/inventaire");
    await page.getByLabel("Rechercher une marchandise").fill(pelt);
    await expect(page.getByTestId(`stock-${pelt}`).getByTestId("stock-value")).toHaveText(value);
  };
  const deliver = async () => {
    await page.goto(sheet);
    await deliverContract(page, page);
    await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
  };

  // Delivered, its delivery undone from its sheet, delivered again.
  await deliver();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Annuler la livraison" }).click();
  await expect(page.getByRole("button", { name: "Prendre les marchandises" })).toBeVisible();
  await deliver();
  await stock("4");

  // The first sale is refused: the contract would count twice.
  await page.goto("/achat-vente");
  await expect(sale).toHaveCount(2);
  const first = sale.nth(1);
  await expect(first).toContainText("Annulée");
  page.once("dialog", (dialog) => dialog.accept());
  await first.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(first.getByRole("alert")).toHaveText(
    `Cette vente livrait le contrat « ${contract} », remis en cours ou livré de nouveau depuis : elle ne se rétablit plus.`,
  );
  await page.reload();
  await expect(first).toContainText("Annulée");
  await stock("4");

  // The last sale, cancelled in the register then restored, delivers it again.
  await page.goto("/achat-vente");
  const last = sale.first();
  page.once("dialog", (dialog) => dialog.accept());
  await last.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(last).toContainText("Annulée");
  page.once("dialog", (dialog) => dialog.accept());
  await last.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(last).not.toContainText("Annulée");
  await page.goto(sheet);
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();

  // Cancelled in the register and delivered anew: that sale is refused too.
  await page.goto("/achat-vente");
  page.once("dialog", (dialog) => dialog.accept());
  await last.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(last).toContainText("Annulée");
  await deliver();
  await page.goto("/achat-vente");
  await expect(sale).toHaveCount(3);
  const second = sale.nth(1);
  page.once("dialog", (dialog) => dialog.accept());
  await second.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(second.getByRole("alert")).toContainText(`le contrat « ${contract} »`);
  await stock("4");
});

test("on prend les marchandises d'un contrat prêt, les repose, les reprend, puis le livre sans les sortir deux fois", async ({ page }) => {
  const contract = uniqueName("Commande à porter");
  const other = uniqueName("Commande voisine");
  const hide = uniqueName("Peau à porter");
  await createProduct(hide, { stock: 10 });
  const id = await createContract(contract, [[hide, 6]], { price: 60 });
  // Another contract asking the same merchandise sees the stock the first one leaves.
  await createContract(other, [[hide, 8]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(card(page, contract).getByText("Prêt à livrer")).toBeVisible();
  // Ready, only « Prendre »: « Livrer » comes once the merchandises are taken.
  await expect(card(page, contract).getByRole("button", { name: /^Livrer/ })).toHaveCount(0);

  // Taken: out of the stock, in the hands of who took them.
  await card(page, contract).getByRole("button", { name: `Prendre les marchandises de ${contract}` }).click();
  await expect(card(page, contract).getByText(`Pris par ${GERANT.name}`)).toBeVisible();
  await expect(card(page, contract).getByRole("button", { name: /^Prendre/ })).toHaveCount(0);
  await expect(line(page, other, hide)).toContainText("4 / 8 peaux");
  await expect(line(page, contract, hide)).toContainText("6 peaux");

  // Put back: in the stock again, the button back to « Prendre ».
  await card(page, contract).getByRole("button", { name: `Reposer les marchandises de ${contract}` }).click();
  await expect(card(page, contract).getByText("Prêt à livrer")).toBeVisible();
  await expect(line(page, other, hide)).toContainText("8 / 8 peaux");

  // Taken again then delivered: the sale takes them over, the stock goes down once.
  await card(page, contract).getByRole("button", { name: `Prendre les marchandises de ${contract}` }).click();
  await expect(card(page, contract).getByText(`Pris par ${GERANT.name}`)).toBeVisible();
  // Its merchandises no longer change while taken.
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await expect(page.getByText(`Prises par ${GERANT.name}`)).toBeVisible();
  await expect(page.getByRole("form", { name: "Demander une marchandise" })).toHaveCount(0);
  await deliverContract(page, page);
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(line(page, other, hide)).toContainText("4 / 8 peaux");

  // Its delivery undone: the merchandises are back in the stock, the contract open and not taken.
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Annuler la livraison" }).click();
  await expect(page.getByRole("button", { name: `Prendre les marchandises de ${contract}` })).toBeVisible();
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(line(page, other, hide)).toContainText("8 / 8 peaux");
});

test("le gérant annule la livraison d'un contrat depuis sa carte, argent attendu ou payé", async ({ page }) => {
  const contract = uniqueName("Livraison défaite");
  const pelt = uniqueName("Peau rendue");
  await createProduct(pelt, { stock: 8 });
  await createContract(contract, [[pelt, 5]], { price: 200 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  const open = page.getByRole("region", { name: "Contrats en cours" });
  const unpaid = page.getByRole("region", { name: "Livrés, argent attendu" });
  const paid = page.getByRole("region", { name: "Contrats payés" });
  const undo = async (region: typeof open) => {
    let question = "";
    page.once("dialog", (dialog) => {
      question = dialog.message();
      return dialog.accept();
    });
    await region.getByRole("article", { name: contract, exact: true }).getByRole("button", { name: `Annuler la livraison de ${contract}` }).click();
    // Open again, on the same page, its merchandises back in the stock.
    await expect(open.getByRole("article", { name: contract, exact: true }).getByText("Prêt à livrer", { exact: true })).toBeVisible();
    expect(question).toBe(`Annuler la livraison de ${contract} ? Sa vente est annulée et ses marchandises reviennent dans le stock.`);
    await expect(page).toHaveURL(new RegExp(`${COMPTOIR}/contrats$`));
    await expect(region.getByRole("article", { name: contract, exact: true })).toHaveCount(0);
    await expect(line(page, contract, pelt)).toContainText("8 en stock");
  };

  // Delivered, its septims awaited: undone from its card.
  await deliverContract(card(page, contract), page);
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toBeVisible();
  await undo(unpaid);

  // Delivered and paid: undone from its card too.
  await deliverContract(card(page, contract), page);
  await unpaid.getByRole("button", { name: `Mettre 200 septims en caisse pour ${contract}` }).click();
  await expect(paid.getByRole("article", { name: contract, exact: true }).getByText("Payé", { exact: true })).toBeVisible();
  await undo(paid);

  // Both sales are cancelled in the register.
  await page.goto("/achat-vente");
  const sale = page.getByTestId("registre").getByRole("row").filter({ hasText: pelt });
  await expect(sale).toHaveCount(2);
  await expect(sale.filter({ hasText: "Annulée" })).toHaveCount(2);
});

test("un contrat qui n'est pas prêt ne se prend ni ne se livre", async ({ page }) => {
  const contract = uniqueName("Commande incomplète");
  const hide = uniqueName("Peau manquante");
  await createProduct(hide, { stock: 2 });
  await createContract(contract, [[hide, 5]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(card(page, contract).getByText("Manque 3 peaux")).toBeVisible();
  await expect(card(page, contract).getByRole("button", { name: /^(Prendre|Livrer)/ })).toHaveCount(0);
});

test("des marchandises prises : leur sortie ne se touche pas à la main, une vente annulée ne se rétablit plus, supprimer le contrat les repose", async ({ page }) => {
  const contract = uniqueName("Commande prise puis supprimée");
  const hide = uniqueName("Peau prise");
  await createProduct(hide, { stock: 10 });
  const id = await createContract(contract, [[hide, 6]], { price: 60 });
  await loginAsGerant(page);
  const sale = page.getByTestId("registre").getByRole("row").filter({ hasText: hide });
  const stock = async (value: string) => {
    await page.goto("/inventaire");
    await page.getByLabel("Rechercher une marchandise").fill(hide);
    await expect(page.getByTestId(`stock-${hide}`).getByTestId("stock-value")).toHaveText(value);
  };
  const take = async () => {
    await page.goto(`${COMPTOIR}/contrats`);
    await card(page, contract).getByRole("button", { name: `Prendre les marchandises de ${contract}` }).click();
    await expect(card(page, contract).getByText(`Pris par ${GERANT.name}`)).toBeVisible();
  };

  // Delivered, its sale cancelled in the register, then its merchandises taken again.
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await deliverContract(page, page);
  await expect(page.getByRole("heading", { name: "Livré, argent attendu" })).toBeVisible();
  await page.goto("/achat-vente");
  page.once("dialog", (dialog) => dialog.accept());
  await sale.getByRole("button", { name: /^Annuler la vente/ }).click();
  await expect(sale).toContainText("Annulée");
  await take();
  await stock("4");

  // The old sale would take them out a second time: refused.
  await page.goto("/achat-vente");
  page.once("dialog", (dialog) => dialog.accept());
  await sale.getByRole("button", { name: /^Rétablir la vente/ }).click();
  await expect(sale.getByRole("alert")).toContainText("elle ne se rétablit plus");
  await stock("4");

  // Their movement in its history has no button: it changes with the contract.
  await page.getByTestId(`stock-${hide}`).getByRole("link", { name: "Voir l'historique" }).click();
  const moved = page.getByTestId("historique").getByRole("row").filter({ hasText: `Pris pour le contrat « ${contract} »` });
  // Taken twice: before the cancelled sale, which took it over, and again.
  await expect(moved).toHaveCount(2);
  await expect(moved.getByRole("button")).toHaveCount(0);
  await expect(moved.getByRole("link", { name: /^Modifier/ })).toHaveCount(0);

  // Deleted, the contract puts them back.
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await expect(page.getByText("Ses marchandises prises reviennent dans le stock")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
  await stock("10");
});

/**
 * Opens the page of « Contrats payés » that shows `contract`: the others push it
 * to a later page as they deliver theirs. Returns its card there.
 */
async function paidCard(page: Page, contract: string) {
  const paid = page.getByRole("region", { name: "Contrats payés" });
  for (let n = 1; n <= 50; n++) {
    await page.goto(`${COMPTOIR}/contrats?page=${n}`);
    await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
    const card = paid.getByRole("article", { name: contract, exact: true });
    if ((await card.count()) > 0) return card;
  }
  throw new Error(`${contract} n'est sur aucune page des contrats payés`);
}

test("un contrat payé se duplique : un nouveau contrat pareil, en cours, sans ses marchandises archivées", async ({ browser, page }) => {
  const contract = uniqueName("Commande à refaire");
  const pelt = uniqueName("Peau redemandée");
  const meat = uniqueName("Viande redemandée");
  const gone = uniqueName("Corne archivée");
  await createProduct(pelt, { stock: 10 });
  await createProduct(meat, { stock: 10, unit: "viande", category: "Viandes et venaison" });
  await createProduct(gone, { stock: 5, unit: "corne", category: "Autres ressources" });
  await createContract(contract, [[pelt, 3], [meat, 2], [gone, 1]], { price: 150, dueOn: "2030-05-01" });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  const open = page.getByRole("region", { name: "Contrats en cours" });
  const unpaid = page.getByRole("region", { name: "Livrés, argent attendu" });

  // Not paid yet: nothing to duplicate.
  await deliverContract(open.getByRole("article", { name: contract, exact: true }), page);
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toBeVisible();
  await expect(unpaid.getByRole("link", { name: `Dupliquer ${contract}` })).toHaveCount(0);
  await unpaid.getByRole("button", { name: `Mettre 150 septims en caisse pour ${contract}` }).click();
  await expect(unpaid.getByRole("article", { name: contract, exact: true })).toHaveCount(0);

  // A gérant archives the horns since.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`update products set archived = true where name = ${gone}`;
  } finally {
    await sql.end();
  }

  // Any member sees it on the paid card, not only who wrote it.
  const { page: employee } = await newEmployeePage(browser, "employe-duplique");
  await expect((await paidCard(employee, contract)).getByRole("link", { name: `Dupliquer ${contract}` })).toBeVisible();

  // Duplicated: the new contract's form says the same, but for the archived merchandise.
  const paidOne = await paidCard(page, contract);
  await expect(paidOne.getByText("Payé", { exact: true })).toBeVisible();
  await paidOne.getByRole("link", { name: `Dupliquer ${contract}` }).click();
  await expect(page.getByRole("heading", { name: "Nouveau contrat" })).toBeVisible();
  const form = page.getByRole("form", { name: "Le contrat" });
  await expect(form.getByLabel("Nom du contrat")).toHaveValue(contract);
  await expect(form.getByLabel("Échéance")).toHaveValue("2030-05-01");
  await expect(form.getByLabel("Prix (septims)")).toHaveValue("150");
  await expect(newLine(page, 1).getByRole("combobox", { name: "Marchandise" })).toHaveValue(`${pelt} (peau)`);
  await expect(newLine(page, 1).getByLabel("Quantité demandée")).toHaveValue("3");
  await expect(newLine(page, 2).getByRole("combobox", { name: "Marchandise" })).toHaveValue(`${meat} (viande)`);
  await expect(newLine(page, 2).getByLabel("Quantité demandée")).toHaveValue("2");
  await expect(newLine(page, 3)).toHaveCount(0);
  await form.getByRole("button", { name: "Créer le contrat" }).click();

  // A new one in progress, neither taken nor delivered; the paid one stays paid.
  await expect(page).toHaveURL(new RegExp(`${COMPTOIR}/contrats$`));
  const copy = open.getByRole("article", { name: contract, exact: true });
  await expect(copy.getByText("Prêt à livrer", { exact: true })).toBeVisible();
  await expect(copy).toContainText("150 septims");
  await expect(copy.getByRole("list", { name: `Marchandises de ${contract}` }).getByRole("listitem")).toHaveCount(2);
  await expect(copy.getByRole("button", { name: `Prendre les marchandises de ${contract}` })).toBeVisible();

  // Its page duplicates it too, and it stays paid.
  await (await paidCard(page, contract)).getByRole("link", { name: `Modifier ${contract}` }).click();
  await expect(page.getByRole("heading", { name: "Livré et payé" })).toBeVisible();
  await page.getByRole("link", { name: "Dupliquer" }).click();
  await expect(page.getByRole("form", { name: "Le contrat" }).getByLabel("Nom du contrat")).toHaveValue(contract);
});

test("une ligne de contrat accepte plusieurs marchandises : leur stock s'additionne, on prend la première puis la suivante", async ({ page }) => {
  const contract = uniqueName("Commande de smilodons");
  const other = uniqueName("Commande voisine");
  const plain = uniqueName("Smilodon");
  const snow = uniqueName("Smilodon des Neiges");
  const third = uniqueName("Smilodon des vallées");
  await createProduct(plain, { stock: 6, sellPrice: 10 });
  await createProduct(snow, { stock: 10, sellPrice: 10 });
  await createProduct(third, { stock: 2, sellPrice: 10 });
  // Another contract asking the second one sees what taking leaves of it.
  await createContract(other, [[snow, 8]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/nouveau`);
  await page.getByLabel("Nom du contrat").fill(contract);
  await page.getByLabel("Client").fill("Jarl de Vendeaume");
  await page.getByLabel("Prix (septims)").fill("140");
  // « Accepter aussi » comes once a merchandise is picked, and again once the « Ou » is.
  await expect(newLine(page, 1).getByRole("button", { name: "Accepter aussi" })).toHaveCount(0);
  await pickProduct(newLine(page, 1), `${plain} (peau)`);
  await newLine(page, 1).getByRole("button", { name: "Accepter aussi" }).click();
  await expect(newLine(page, 1).getByRole("button", { name: "Accepter aussi" })).toHaveCount(0);
  await pickProduct(newLine(page, 1), `${snow} (peau)`, "Ou");
  await expect(newLine(page, 1).getByRole("button", { name: "Accepter aussi" })).toHaveCount(1);
  await newLine(page, 1).getByLabel("Quantité demandée").fill("12");
  // A merchandise appears once in the whole contract.
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 2), `${snow} (peau)`);
  await newLine(page, 2).getByLabel("Quantité demandée").fill("1");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Une marchandise est demandée deux fois." })).toBeVisible();
  await page.getByRole("button", { name: "Retirer la marchandise 2" }).click();
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();

  // Its card adds up their stock, and says each one's.
  await expect(line(page, contract, plain)).toContainText(`${plain} ou ${snow}`);
  await expect(line(page, contract, plain)).toContainText("12 / 12 peaux");
  await expect(line(page, contract, plain)).toContainText("Prêt · 16 en stock");
  await expect(line(page, contract, plain)).toContainText(`${plain} 6 · ${snow} 10`);
  await expect(card(page, contract).getByText("Prêt à livrer")).toBeVisible();

  // On its page, another line can't take a merchandise already asked.
  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  const form = page.getByRole("form", { name: "Demander une marchandise" });
  await pickProduct(form, `${third} (peau)`);
  await form.getByRole("button", { name: "Accepter aussi" }).click();
  await pickProduct(form, `${snow} (peau)`, "Ou");
  await form.getByLabel("Quantité demandée").fill("2");
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(form.getByRole("alert")).toHaveText(`« ${snow} » est déjà sur une autre ligne.`);
  await form.getByRole("button", { name: `Retirer ${snow} de la ligne` }).click();
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem")).toHaveCount(2);

  // Taken: the first as far as its stock goes, then the next for what is missing.
  await page.goto(`${COMPTOIR}/contrats`);
  await deliverContract(card(page, contract), page);
  await expect(page.getByRole("region", { name: "Livrés, argent attendu" }).getByRole("article", { name: contract })).toBeVisible();
  await expect(line(page, other, snow)).toContainText("4 / 8 peaux");
  // Its sale has one line per merchandise taken, the price shared by their value.
  await page.goto("/achat-vente");
  const rows = page.getByTestId("registre").getByRole("row").filter({ hasText: "Jarl de Vendeaume" });
  await expect(rows.filter({ hasText: plain }).filter({ hasNotText: snow })).toContainText("60 septims");
  await expect(rows.filter({ hasText: snow })).toContainText("60 septims");
  await expect(rows.filter({ hasText: third })).toContainText("20 septims");

  // Paid, then duplicated: the new contract takes the same merchandises on that line.
  await page.goto(`${COMPTOIR}/contrats`);
  await card(page, contract).getByRole("button", { name: `Mettre 140 septims en caisse pour ${contract}` }).click();
  await page.getByRole("region", { name: "Contrats payés" }).getByRole("link", { name: `Dupliquer ${contract}` }).click();
  await expect(page.getByRole("heading", { name: "Nouveau contrat", level: 1 })).toBeVisible();
  const copied = page.getByRole("group").filter({ has: page.getByRole("combobox", { name: "Ou", exact: true }) });
  await expect(copied.getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${plain} (peau)`);
  await expect(copied.getByRole("combobox", { name: "Ou", exact: true })).toHaveValue(`${snow} (peau)`);
  await expect(copied.getByLabel("Quantité demandée")).toHaveValue("12");
});

test("sur la fiche d'un contrat, redemander la première marchandise d'une ligne remplace toute la ligne", async ({ page }) => {
  const contract = uniqueName("Commande à revoir");
  const plain = uniqueName("Smilodon");
  const snow = uniqueName("Smilodon des Neiges");
  await createProduct(plain, { stock: 3 });
  await createProduct(snow, { stock: 4 });
  const id = await createContract(contract, [[plain, 5]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  const form = page.getByRole("form", { name: "Demander une marchandise" });
  const rows = page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem");
  await pickProduct(form, `${plain} (peau)`);
  await form.getByRole("button", { name: "Accepter aussi" }).click();
  await pickProduct(form, `${snow} (peau)`, "Ou");
  await form.getByLabel("Quantité demandée").fill("6");
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(`${plain} ou ${snow}`);
  await expect(rows).toContainText("7 / 6 peaux");

  // Asked alone again: the other merchandise leaves the line.
  await pickProduct(form, `${plain} (peau)`);
  await form.getByLabel("Quantité demandée").fill("2");
  await form.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("3 / 2 peaux");
  await expect(rows).not.toContainText(snow);
});

test("au téléphone, le compteur d'une ligne au nom long reste à droite du nom", async ({ page }) => {
  const contract = uniqueName("Commande aux noms longs");
  const plain = uniqueName("Peau de smilodon");
  const snow = uniqueName("Peau de smilodon des neiges");
  await createProduct(plain, { stock: 307 });
  await createProduct(snow, { stock: 385 });
  const id = await createContract(contract, [[plain, 990]]);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into contract_line_alternatives (line_id, product_id)
      select l.id, p.id from contract_lines l, products p where l.contract_id = ${id} and p.shop_id = 1 and p.name = ${snow}`;
  } finally {
    await sql.end();
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  const row = line(page, contract, plain);
  const name = row.getByText(`${plain} ou ${snow}`, { exact: true });
  const count = row.getByText(/692 \/ 990/);
  await expect(count).toBeVisible();
  const n = (await name.boundingBox())!;
  const c = (await count.boundingBox())!;
  // The name wraps on several lines, the count beside its first one.
  expect(n.height).toBeGreaterThan(30);
  expect(c.x).toBeGreaterThanOrEqual(n.x + n.width);
  expect(c.y).toBeLessThan(n.y + 20);
  // Its « ou » is muted, unlike the names around it.
  const or = name.getByText("ou", { exact: true });
  const color = (el: Element) => getComputedStyle(el).color;
  expect(await or.evaluate(color)).not.toBe(await name.evaluate(color));
});

test("sur la fiche d'un contrat, une ligne déjà demandée accepte aussi une autre marchandise, et la rend", async ({ page }) => {
  const contract = uniqueName("Commande à élargir");
  const plain = uniqueName("Smilodon");
  const snow = uniqueName("Smilodon des Neiges");
  const wolf = uniqueName("Loup");
  await createProduct(plain, { stock: 3 });
  await createProduct(snow, { stock: 4 });
  await createProduct(wolf, { stock: 1 });
  const id = await createContract(contract, [[plain, 6], [wolf, 1]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  const row = page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem").filter({ hasText: plain }).first();
  await expect(row).toContainText("3 / 6 peaux");

  // A merchandise already in the contract is refused.
  await page.getByRole("button", { name: `Accepter aussi pour ${plain}` }).click();
  const form = page.getByRole("form", { name: `Accepter aussi pour ${plain}` });
  await pickProduct(form, `${wolf} (peau)`, "Ou");
  await form.getByRole("button", { name: "Accepter", exact: true }).click();
  await expect(form.getByRole("alert")).toHaveText(`« ${wolf} » est déjà dans ce contrat.`);

  // Another one joins the line: their stock adds up.
  await pickProduct(form, `${snow} (peau)`, "Ou");
  await form.getByRole("button", { name: "Accepter", exact: true }).click();
  await expect(row).toContainText(`${plain} ou ${snow}`);
  await expect(row).toContainText("7 / 6 peaux");
  await expect(form).toHaveCount(0);
  await page.goto(`${COMPTOIR}/contrats`);
  await expect(card(page, contract).getByText("Prêt à livrer")).toBeVisible();

  // Its bin takes it off again; the line keeps its own merchandise.
  await page.goto(`${COMPTOIR}/contrats/${id}`);
  await page.getByRole("button", { name: `Retirer ${snow} de la ligne` }).click();
  await expect(row).toContainText("3 / 6 peaux");
  await expect(row).not.toContainText(snow);
});

test("une ligne d'un contrat se modifie sur place : sa quantité, sa marchandise, ses « ou » gardés", async ({ page }) => {
  const contract = uniqueName("Commande à corriger");
  const tusk = uniqueName("Défense de horqueur");
  const other = uniqueName("Défense de mammouth");
  const snow = uniqueName("Défense des neiges");
  const pelt = uniqueName("Peau de chèvre");
  await createProduct(tusk, { unit: "pièce", stock: 40 });
  await createProduct(other, { unit: "pièce", stock: 15 });
  await createProduct(snow, { unit: "pièce", stock: 5 });
  await createProduct(pelt, { stock: 2 });
  await createContract(contract, [
    [tusk, 470],
    [pelt, 4],
  ]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  const lines = page.getByRole("list", { name: "Marchandises demandées" });
  const tuskRow = lines.getByRole("listitem").filter({ hasText: tusk });
  await expect(tuskRow).toContainText("40 / 470 pièces");

  // Its quantity, changed on the line itself.
  await tuskRow.getByRole("button", { name: `Modifier ${tusk}` }).click();
  const edit = page.getByRole("form", { name: `Modifier ${tusk}` });
  await expect(edit.getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${tusk} (pièce)`);
  await expect(edit.getByLabel("Quantité demandée")).toHaveValue("470");
  await edit.getByLabel("Quantité demandée").fill("50");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(tuskRow).toContainText("40 / 50 pièces");
  await expect(edit).toHaveCount(0);
  await expect(lines.getByRole("listitem")).toHaveCount(2);

  // A merchandise taken too stays when its own one changes.
  await tuskRow.getByRole("button", { name: `Accepter aussi pour ${tusk}` }).click();
  const or = page.getByRole("form", { name: `Accepter aussi pour ${tusk}` });
  await pickProduct(or, `${snow} (pièce)`, "Ou");
  await or.getByRole("button", { name: "Accepter", exact: true }).click();
  await expect(tuskRow).toContainText(`Ou ${snow}`);
  await tuskRow.getByRole("button", { name: `Modifier ${tusk}` }).click();
  await pickProduct(edit, `${other} (pièce)`);
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  const otherRow = lines.getByRole("listitem").filter({ hasText: other });
  await expect(otherRow).toContainText(`${other} ou ${snow}`);
  await expect(otherRow).toContainText("20 / 50 pièces");
  await expect(lines.getByRole("listitem").filter({ hasText: tusk })).toHaveCount(0);

  // A merchandise already in the contract is refused; « Annuler » gives the line back unchanged.
  await otherRow.getByRole("button", { name: `Modifier ${other}` }).click();
  const editOther = page.getByRole("form", { name: `Modifier ${other}` });
  await pickProduct(editOther, `${pelt} (peau)`);
  await editOther.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editOther.getByRole("alert")).toHaveText(`« ${pelt} » est déjà dans ce contrat.`);
  await editOther.getByRole("button", { name: "Annuler" }).click();
  await expect(editOther).toHaveCount(0);
  await expect(otherRow).toContainText("20 / 50 pièces");
  await expect(lines.getByRole("listitem")).toHaveCount(2);
});

test("la ligne d'une marchandise archivée depuis se modifie sur place : seule sa quantité change", async ({ page }) => {
  const contract = uniqueName("Commande d'une archivée");
  const horn = uniqueName("Corne archivée");
  await createProduct(horn, { unit: "corne", stock: 3, archived: true });
  await createContract(contract, [[horn, 10]]);
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  await card(page, contract).getByRole("link", { name: `Modifier ${contract}` }).click();
  const row = page.getByRole("list", { name: "Marchandises demandées" }).getByRole("listitem").filter({ hasText: horn });
  await expect(row).toContainText("3 / 10 cornes");
  await row.getByRole("button", { name: `Modifier ${horn}` }).click();
  const edit = page.getByRole("form", { name: `Modifier ${horn}` });
  await expect(edit.getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${horn} (corne)`);
  await edit.getByLabel("Quantité demandée").fill("4");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(edit).toHaveCount(0);
  await expect(row).toContainText("3 / 4 cornes");
});
