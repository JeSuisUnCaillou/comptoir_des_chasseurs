import { expect, test, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import { ALERT, createProduct, loginAsGerant, newEmployeePage, parisDate, pickMember, uniqueName } from "./helpers";

async function addProduct(page: Page, name: string) {
  await page.goto("/marchandises");
  const form = page.getByRole("region", { name: "Ajouter une marchandise" });
  await form.getByLabel("Nom", { exact: true }).fill(name);
  await form.getByLabel("Catégorie").selectOption("Peaux");
  await form.getByLabel("Unité (au singulier)").fill("peau");
  await page.getByRole("button", { name: "Ajouter la marchandise" }).click();
  await expect(async () => {
    await page.goto("/inventaire");
    await page.getByLabel("Rechercher une marchandise").fill(name);
    await expect(page.getByRole("link", { name: `Modifier ${name}` })).toBeVisible({ timeout: 1000 });
  }).toPass();
}

test("entrées et sorties de stock, avec historique", async ({ page }) => {
  const name = uniqueName("Troll");
  await loginAsGerant(page);
  await addProduct(page, name);

  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Marchandises" }).click();
  await page.getByLabel("Rechercher une marchandise").fill(name);
  // The only merchandise found: its sheet opens by itself.
  const card = page.getByTestId(`stock-${name}`);
  await expect(card.getByRole("button", { name: "Sortir du stock" })).toBeDisabled();
  // No tag on an empty stock.
  await expect(card.locator(".badge")).toHaveCount(0);

  await card.getByRole("button", { name: "Déposer du stock" }).click();
  await card.getByLabel("Quantité ajoutée").fill("10");
  await card.getByLabel("Motif").fill("chasse du matin");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.getByTestId("stock-value")).toHaveText("10");

  await card.getByRole("button", { name: "Sortir du stock" }).click();
  await card.getByLabel("Quantité retirée").fill("4");
  await card.getByLabel("Motif").fill("transformation en cuir");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.getByTestId("stock-value")).toHaveText("6");

  const history = page.getByTestId("historique");
  const rows = history.getByRole("row").filter({ hasText: name });
  await expect(rows.filter({ hasText: "transformation en cuir" })).toContainText(
    /−4.*6 peaux.*Lomone/,
  );
  await expect(rows.filter({ hasText: "chasse du matin" })).toContainText("+10");
});

test("une sortie ne peut pas dépasser le stock", async ({ page }) => {
  const name = uniqueName("Mammouth");
  await loginAsGerant(page);
  await addProduct(page, name);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  const card = page.getByTestId(`stock-${name}`);

  await card.getByRole("button", { name: "Déposer du stock" }).click();
  await card.getByLabel("Quantité ajoutée").fill("2");
  await card.getByLabel("Motif").fill("arrivage");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.getByTestId("stock-value")).toHaveText("2");

  // Skip the browser's max check to hit the server-side guard.
  await card.getByRole("button", { name: "Sortir du stock" }).click();
  await card.getByLabel("Quantité retirée").evaluate((el) => el.removeAttribute("max"));
  await card.getByLabel("Quantité retirée").fill("5");
  await card.getByLabel("Motif").fill("trop");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.locator(ALERT)).toHaveText("Stock insuffisant pour cette sortie.");
  await page.reload();
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(card.getByTestId("stock-value")).toHaveText("2");
});

/** Records a stock movement by a member straight in the database, `daysAgo` days ago. */
async function oldMovement(username: string, product: string, delta: number, reason: string, daysAgo: number) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, created_at)
      select p.shop_id, p.id, ${delta}, p.stock, m.id, ${reason}, now() - make_interval(days => ${daysAgo})
      from products p, members m
      where p.name = ${product} and m.username = ${username.toLowerCase()}`;
  } finally {
    await sql.end();
  }
}

async function moveIn(page: Page, name: string, quantity: string, reason: string) {
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  const card = page.getByTestId(`stock-${name}`);
  await card.getByRole("button", { name: "Déposer du stock" }).click();
  await card.getByLabel("Quantité ajoutée").fill(quantity);
  await card.getByLabel("Motif").fill(reason);
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.getByLabel("Quantité ajoutée")).toBeHidden();
}

test("une quantité démesurée donne un message, pas une page d'erreur", async ({ page }) => {
  const name = uniqueName("Horqueur");
  await loginAsGerant(page);
  await addProduct(page, name);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  const card = page.getByTestId(`stock-${name}`);

  await card.getByRole("button", { name: "Déposer du stock" }).click();
  await card.getByLabel("Quantité ajoutée").evaluate((el) => el.removeAttribute("max"));
  await card.getByLabel("Quantité ajoutée").fill("99999999999");
  await card.getByLabel("Motif").fill("trop");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.locator(ALERT)).toHaveText("La quantité doit être un nombre entier entre 1 et 1 000 000.");
  await expect(card.getByTestId("stock-value")).toHaveText("0");
});

test("filtrer l'historique : ce qu'un membre a ajouté la semaine passée", async ({ page, browser }) => {
  const name = uniqueName("Horker");
  await createProduct(name, { stock: 0 });
  const employee = await newEmployeePage(browser, "Faendal");
  await moveIn(employee.page, name, "5", "chasse de l'employé");
  await oldMovement(employee.username, name, 7, "vieille chasse", 10);

  await loginAsGerant(page);
  await moveIn(page, name, "3", "chasse du gérant");
  const card = page.getByTestId(`stock-${name}`);
  await card.getByRole("button", { name: "Sortir du stock" }).click();
  await card.getByLabel("Quantité retirée").fill("1");
  await card.getByLabel("Motif").fill("sortie du gérant");
  await card.getByRole("button", { name: "Valider" }).click();
  await expect(card.getByTestId("stock-value")).toHaveText("7");

  // The search filters the history as you type.
  const history = page.getByRole("region", { name: "Historique des mouvements" });
  await history.getByRole("searchbox", { name: "Chercher une marchandise" }).fill(name);
  await expect(page).toHaveURL(new RegExp(`q=${name}`));
  const rows = page.getByTestId("historique").locator("tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(page.getByTestId("historique-total")).toHaveText("4 mouvement(s)");

  // Everything this member added over the past week.
  const filters = page.getByRole("form", { name: "Filtrer l'historique" });
  await pickMember(filters, employee.username);
  await filters.getByLabel("Mouvement").selectOption({ label: "Entrées" });
  await filters.getByLabel("Du").fill(parisDate(-7));
  await filters.getByLabel("Au").fill(parisDate());
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/sens=entree/);
  await expect(page).toHaveURL(/employe=\d+/);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/\+5.*chasse de l'employé/);
  // The search survived the filters.
  await expect(history.getByRole("searchbox", { name: "Chercher une marchandise" })).toHaveValue(name);

  // Without the dates, the old movement comes back.
  await filters.getByLabel("Du").fill("");
  await filters.getByLabel("Au").fill("");
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("vieille chasse");

  // Outputs only.
  await pickMember(filters, "Tous");
  await filters.getByLabel("Mouvement").selectOption({ label: "Sorties" });
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/−1.*Lomone.*sortie du gérant/);

  await page.getByRole("link", { name: "Tout afficher" }).click();
  await expect(page).toHaveURL(/\/inventaire$/);
  await expect(filters.getByLabel("Mouvement")).toHaveValue("");
  await expect(history.getByRole("searchbox", { name: "Chercher une marchandise" })).toHaveValue("");
});

test("un membre crée depuis l'inventaire une marchandise qui n'existe pas encore", async ({ page, browser }) => {
  const name = uniqueName("Chaurus géant");
  const employee = await newEmployeePage(browser, "Hadvar");
  const p = employee.page;
  await p.goto("/inventaire");

  // Searching for it finds nothing; the button creates it under that name.
  await p.getByLabel("Rechercher une marchandise").fill(name);
  await expect(p.getByText("Aucune marchandise ne correspond.")).toBeVisible();
  await p.getByRole("button", { name: "Nouvelle marchandise" }).click();
  const form = p.getByRole("form", { name: "Nouvelle marchandise" });
  await expect(form.getByLabel("Nom", { exact: true })).toHaveValue(name);
  // An employee does not set prices.
  await expect(form.getByLabel("Ajouter des prix")).toHaveCount(0);
  await form.getByLabel("Catégorie").selectOption("Peaux");
  await form.getByLabel("Unité (au singulier)").fill("peau");
  await form.getByLabel("Quantité ajoutée").fill("3");
  await form.getByLabel("Motif").fill("chasse en montagne");
  await form.getByRole("button", { name: "Créer et ajouter au stock" }).click();

  const card = p.getByTestId(`stock-${name}`);
  await expect(card.getByTestId("stock-value")).toHaveText("3");
  await expect(p.getByRole("region", { name: "Peaux", exact: true }).getByTestId(`stock-${name}`)).toBeVisible();
  await expect(form).toBeHidden();
  await expect(p.getByTestId("historique").getByRole("row").filter({ hasText: name })).toContainText(
    /\+3.*3 peaux.*chasse en montagne/,
  );

  // Created without prices: the gérant sees them empty, and sets them by its pencil.
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(page.getByTestId(`stock-${name}`).getByRole("button", { name: new RegExp(name) })).toContainText(/3 peaux\s*—\s*—/);
  await expect(page.getByRole("link", { name: `Modifier ${name}` })).toBeVisible();

  // A name already taken is refused, and nothing is recorded.
  await p.getByLabel("Rechercher une marchandise").fill("");
  await p.getByRole("button", { name: "Nouvelle marchandise" }).click();
  await form.getByLabel("Nom", { exact: true }).fill(name);
  await form.getByLabel("Quantité ajoutée").fill("1");
  await form.getByLabel("Motif").fill("doublon");
  await form.getByRole("button", { name: "Créer et ajouter au stock" }).click();
  await expect(form.locator(ALERT)).toContainText("Il y a déjà une marchandise à ce nom");
  await expect(form.getByLabel("Motif")).toHaveValue("doublon");
  await form.getByRole("button", { name: "Annuler" }).click();
  await p.getByLabel("Rechercher une marchandise").fill(name);
  await expect(card.getByTestId("stock-value")).toHaveText("3");
});

test("un gérant fixe les prix d'une nouvelle marchandise en la créant", async ({ page }) => {
  const name = uniqueName("Peau de troll");
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByRole("button", { name: "Nouvelle marchandise" }).click();
  const form = page.getByRole("form", { name: "Nouvelle marchandise" });
  await form.getByLabel("Nom", { exact: true }).fill(name);
  await form.getByLabel("Catégorie").selectOption("Peaux");
  await form.getByLabel("Quantité ajoutée").fill("2");
  await form.getByLabel("Motif").fill("chasse au troll");

  // The price fields only show once « Ajouter des prix » is ticked.
  const prices = form.getByRole("spinbutton", { name: "Prix en septims" });
  await expect(prices).toHaveCount(0);
  await form.getByLabel("Ajouter des prix").check();
  // The first price heading keeps its space below the checkbox.
  const box = (await form.locator("label.check").boundingBox())!;
  const heading = (await form.getByRole("heading", { name: "Achat (on paie)" }).boundingBox())!;
  expect(heading.y - (box.y + box.height)).toBeGreaterThanOrEqual(16);
  await prices.first().fill("12");
  await form.getByRole("spinbutton", { name: "Prix pour : Citoyens d'Estemarche" }).fill("15");
  await prices.nth(1).fill("30");

  // A hide's leather batch needs both numbers, and the form keeps what was typed.
  await form.getByLabel("Peaux par lot").fill("2");
  await form.getByRole("button", { name: "Créer et ajouter au stock" }).click();
  await expect(form.locator(ALERT)).toContainText("Remplis les peaux et les cuirs");
  await expect(prices.first()).toHaveValue("12");
  await form.getByLabel("Cuirs obtenus").fill("1");
  await form.getByRole("button", { name: "Créer et ajouter au stock" }).click();

  await expect(form).toBeHidden();
  await expect(page.getByTestId(`stock-${name}`).getByTestId("stock-value")).toHaveText("2");

  // Its line shows its prices, and its form keeps them all.
  await expect(page.getByTestId(`stock-${name}`).getByRole("button", { name: new RegExp(name) })).toContainText(/12 septims.*30 septims/);
  await page.getByRole("link", { name: `Modifier ${name}` }).click();
  await expect(page.getByRole("spinbutton", { name: "Prix en septims" }).first()).toHaveValue("12");
  await expect(page.getByRole("spinbutton", { name: "Prix pour : Citoyens d'Estemarche" })).toHaveValue("15");
  await expect(page.getByRole("spinbutton", { name: "Prix en septims" }).nth(1)).toHaveValue("30");
  await expect(page.getByLabel("Peaux par lot")).toHaveValue("2");
  await expect(page.getByLabel("Cuirs obtenus")).toHaveValue("1");
});

test("la page Marchandises compte les viandes en réserve, à droite des cuirs, sans les septims en caisse ni les autres marchandises", async ({ page }) => {
  // A stock far above what other tests write, so their meats cannot blur the delta.
  const total = page.getByTestId("total-viandes");
  const read = async () => {
    await page.goto("/inventaire");
    return Number((await total.textContent())!.replace(/\D/g, ""));
  };
  await loginAsGerant(page);
  const before = await read();
  const reserves = page.getByRole("region", { name: "Réserves" });
  await expect(reserves.getByText("Viandes en réserve")).toBeVisible();
  await expect(reserves.getByText("Septims en caisse")).toHaveCount(0);
  await expect(reserves.getByText("Autres marchandises")).toHaveCount(0);
  const leather = (await page.getByTestId("total-cuirs").boundingBox())!;
  const meat = (await total.boundingBox())!;
  expect(meat.x).toBeGreaterThan(leather.x);
  expect(Math.abs(meat.y - leather.y)).toBeLessThan(1);

  await createProduct(uniqueName("Gigot"), { category: "Viandes et venaison", unit: "pièce", stock: 3_000_000 });
  const delta = (await read()) - before;
  expect(delta).toBeGreaterThan(3_000_000 - 10_000);
  expect(delta).toBeLessThan(3_000_000 + 10_000);
});

test("un gérant va de la page Marchandises à Gérer les marchandises, pas un employé", async ({ page, browser }) => {
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await expect(page.getByRole("heading", { name: "Marchandises", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nouvelle marchandise" })).toBeVisible();
  await page.getByRole("link", { name: "Gérer les marchandises" }).click();
  await expect(page).toHaveURL(/\/marchandises$/);
  await expect(page.getByRole("heading", { name: "Gérer les marchandises", level: 1 })).toBeVisible();
  // Gérer les marchandises keeps the menu's Marchandises entry lit.
  await expect(page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Marchandises" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const { page: employee } = await newEmployeePage(browser, "Ralof");
  await employee.goto("/inventaire");
  await expect(employee.getByRole("button", { name: "Nouvelle marchandise" })).toBeVisible();
  await expect(employee.getByRole("link", { name: "Gérer les marchandises" })).toHaveCount(0);
});

/** A category's list on the Marchandises page, by its name. */
function list(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

/** A merchandise's line: the button that opens its sheet. */
function line(scope: Page | Locator, name: RegExp) {
  return scope.getByRole("button", { name });
}

test("une seule entrée Marchandises au menu, et l'ancienne adresse des Tarifs y mène", async ({ page }) => {
  await loginAsGerant(page);
  const menu = page.getByRole("navigation", { name: "Menu principal" });
  await expect(menu.getByRole("link", { name: "Marchandises" })).toHaveAttribute("href", /\/inventaire$/);
  await expect(menu.getByRole("link", { name: "Tarifs" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Inventaire" })).toHaveCount(0);
  await page.goto("/tarifs");
  await expect(page).toHaveURL(/\/inventaire$/);
  await expect(page.getByRole("heading", { name: "Marchandises", level: 1 })).toBeVisible();
});

test("chaque ligne montre stock, rachat et vente ; sa fiche, la transformation et le bénéfice", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/inventaire");
  const peaux = list(page, "Peaux");
  const biche = line(peaux, /^Biche/);
  await expect(biche).toContainText(/peaux?.*2 septims.*3 septims/);
  await expect(peaux.getByText("4 peaux → 2 cuirs")).toHaveCount(0);
  await biche.click();
  await expect(biche).toHaveAttribute("aria-expanded", "true");
  const sheet = page.getByTestId("stock-Biche");
  await expect(sheet).toContainText("4 peaux → 2 cuirs");
  await expect(sheet).toContainText("+4 septims par lot");
  await biche.click();
  await expect(sheet).not.toContainText("4 peaux → 2 cuirs");
  await line(peaux, /^Ours \d/).click();
  await expect(page.getByTestId("stock-Ours")).toContainText("+12 septims par lot");
  await expect(peaux).toContainText("rachat du cuir par le forgeron : 6 septims");

  // Other goods: their margin and their wholesale price, for one unit.
  // A price for a lot reads as the price of one unit: 1 septim for 11, 15 septims for 80.
  const arrows = line(list(page, "Autres ressources"), /^Flèches d'acier/);
  await expect(arrows).toContainText(/0,091 septim.*0,19 septim/);
  await expect(arrows).not.toContainText("unités");
  await arrows.click();
  await expect(page.getByTestId("stock-Flèches d'acier")).toContainText("+0,097 septim / unité");
  await line(list(page, "Viandes et venaison"), /^Venaison/).click();
  await expect(page.getByTestId("stock-Venaison")).toContainText(/Dès\s+200\s+:\s+2\s+septims/);
  // Its margin is the one of the prices its line shows (1 then 3), not wholesale.
  await expect(page.getByTestId("stock-Venaison")).toContainText("+2 septims / unité");
});

test("le prix de gros se lit sur la ligne, sous la vente, sans déplier", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/inventaire");
  const venaison = line(list(page, "Viandes et venaison"), /^Venaison/);
  await expect(venaison).toHaveAttribute("aria-expanded", "false");
  await expect(venaison).toContainText(/3\s+septims\s*2\s+septims\s+en\s+gros$/);
  await expect(venaison.getByText("2 septims en gros")).toBeVisible();
  await expect(line(list(page, "Peaux"), /^Biche/)).not.toContainText(/en\s+gros/);
  // The sheet tells from how many units.
  await venaison.click();
  await expect(page.getByTestId("stock-Venaison").locator(".stock-facts")).toContainText(/Gros\s*Dès\s+200\s+:\s+2\s+septims/);
  // Its own page keeps it.
  await page.getByTestId("stock-Venaison").getByRole("link", { name: "Voir l'historique" }).click();
  await expect(page.locator(".stock-facts")).toContainText(/Gros\s*Dès\s+200\s+:\s+2\s+septims/);
});

test("un prix de gros par lot tient dans sa colonne", async ({ page }) => {
  const name = uniqueName("Gigot en lot");
  await createProduct(name, { category: "Viandes et venaison", unit: "pièce", bulkMin: 400, bulkPrice: 15, bulkQty: 80 });
  await loginAsGerant(page);
  for (const width of [641, 700, 900, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/inventaire");
    await page.getByLabel("Rechercher une marchandise").fill(name);
    const sale = page.getByTestId(`stock-${name}`).locator(".stock-price.plus");
    const bulk = sale.getByText("0,19 septim en gros");
    await expect(bulk).toBeVisible();
    // Its text, wider than its column, would run out of it.
    const overflow = await bulk.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, `à ${width} px`).toBeLessThanOrEqual(0);
  }
});

test("la recherche ne montre que les catégories où elle trouve", async ({ page }) => {
  const base = uniqueName("Troll");
  await createProduct(`${base} peau`);
  await createProduct(`${base} gigot`, { category: "Viandes et venaison", unit: "pièce" });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  const search = page.getByLabel("Rechercher une marchandise");
  await search.fill(base);
  await expect(page.getByTestId("stock-count")).toHaveText("2 marchandises");
  await expect(line(list(page, "Peaux"), new RegExp(`${base} peau`))).toBeVisible();
  await expect(line(list(page, "Viandes et venaison"), new RegExp(`${base} gigot`))).toBeVisible();
  await expect(list(page, "Autres ressources")).toHaveCount(0);

  await search.fill(`${base} gigot`);
  await expect(page.getByTestId("stock-count")).toHaveText("1 marchandise");
  await expect(list(page, "Peaux")).toHaveCount(0);
  await search.fill("introuvable-xyz");
  await expect(page.getByText("Aucune marchandise ne correspond.")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Stock et prix" }).getByRole("heading", { level: 3 })).toHaveCount(0);
});

test("une marchandise sans tarif est listée avec ses prix vides", async ({ page }) => {
  const name = uniqueName("Sans tarif");
  await createProduct(name, { buyPrice: null, sellPrice: null, stock: 4 });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(line(list(page, "Peaux"), new RegExp(name))).toContainText(/4 peaux\s*—\s*—/);
});

test("un gérant modifie une marchandise depuis sa fiche, et revient à la page Marchandises", async ({ page, browser }) => {
  const name = uniqueName("Viande au crayon");
  await createProduct(name, { buyPrice: 2, sellPrice: 3, category: "Viandes et venaison", unit: "pièce" });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  const card = page.getByTestId(`stock-${name}`);
  await expect(line(card, new RegExp(name))).toContainText("3 septims");

  await card.getByRole("link", { name: `Modifier ${name}` }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "← Marchandises" })).toBeVisible();
  await page.getByRole("spinbutton", { name: "Prix en septims" }).nth(1).fill("7");
  await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page).toHaveURL(/\/inventaire$/);
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await expect(line(card, new RegExp(name))).toContainText("7 septims");

  // The pencil sits on the line itself, the sheet closed.
  await page.getByLabel("Rechercher une marchandise").fill("");
  await expect(line(card, new RegExp(name))).toHaveAttribute("aria-expanded", "false");
  await expect(card.getByRole("link", { name: `Modifier ${name}` })).toBeVisible();

  // An employee sees the prices, and no Modifier.
  const { page: employee } = await newEmployeePage(browser, "einar");
  await employee.goto("/inventaire");
  await employee.getByLabel("Rechercher une marchandise").fill(name);
  await expect(employee.getByTestId(`stock-${name}`).getByRole("button", { name: "Déposer du stock" })).toBeVisible();
  await expect(employee.getByRole("link", { name: /^Modifier / })).toHaveCount(0);
});

test("un clic sur un en-tête trie chaque catégorie, un second clic dans l'autre sens", async ({ page }) => {
  const tag = uniqueName("Tri prix");
  // 2 septims for 4 units is cheaper per unit than 1 septim for one.
  await createProduct(`${tag} Aiguille`, { category: "Autres ressources", unit: "unité", buyPrice: 2, buyQty: 4, sellPrice: 3, stock: 5 });
  await createProduct(`${tag} bois`, { category: "Autres ressources", unit: "unité", buyPrice: 1, sellPrice: 1, stock: 9 });
  await createProduct(`${tag} Cire`, { category: "Autres ressources", unit: "unité", buyPrice: null, sellPrice: 2, stock: 1 });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(tag);
  const ressources = list(page, "Autres ressources");
  const names = ressources.locator(".stock-name");
  await expect(names).toHaveText([`${tag} Aiguille`, `${tag} bois`, `${tag} Cire`]);

  const vente = ressources.getByRole("button", { name: "Vente", exact: true });
  await vente.click();
  await expect(names).toHaveText([`${tag} bois`, `${tag} Cire`, `${tag} Aiguille`]);
  await expect(vente).toHaveAttribute("aria-pressed", "true");
  await vente.click();
  await expect(names).toHaveText([`${tag} Aiguille`, `${tag} Cire`, `${tag} bois`]);

  // Per unit, and the one without a buyback price stays last both ways.
  const rachat = ressources.getByRole("button", { name: "Rachat", exact: true });
  await rachat.click();
  await expect(names).toHaveText([`${tag} Aiguille`, `${tag} bois`, `${tag} Cire`]);
  await rachat.click();
  await expect(names).toHaveText([`${tag} bois`, `${tag} Aiguille`, `${tag} Cire`]);

  await ressources.getByRole("button", { name: "Stock", exact: true }).click();
  await expect(names).toHaveText([`${tag} Cire`, `${tag} Aiguille`, `${tag} bois`]);

  // Names ignore case: "bois" between "Aiguille" and "Cire".
  const nom = ressources.getByRole("button", { name: "Marchandise", exact: true });
  await nom.click();
  await nom.click();
  await expect(names).toHaveText([`${tag} Cire`, `${tag} bois`, `${tag} Aiguille`]);
});

test("« Nouvelle marchandise » est sur la ligne du titre, et trier une liste plus bas ne fait pas bouger la page", async ({ page }) => {
  await createProduct(uniqueName("Gigot de tri"), { category: "Viandes et venaison", unit: "pièce", stock: 3 });
  await page.setViewportSize({ width: 1280, height: 600 });
  await loginAsGerant(page);
  await page.goto("/inventaire");
  const board = page.getByRole("region", { name: "Stock et prix" });
  const title = await board.getByRole("heading", { name: "Stock et prix", level: 2 }).boundingBox();
  const create = await board.getByRole("button", { name: "Nouvelle marchandise" }).boundingBox();
  expect(Math.abs(create!.y + create!.height / 2 - (title!.y + title!.height / 2))).toBeLessThan(12);
  // The count comes under the filters.
  const filter = await board.getByLabel("Catégorie").boundingBox();
  expect((await page.getByTestId("stock-count").boundingBox())!.y).toBeGreaterThan(filter!.y + filter!.height);

  const head = page.getByRole("group", { name: "Trier Viandes et venaison" });
  await head.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -200));
  const stock = head.getByRole("button", { name: "Stock", exact: true });
  const before = (await stock.boundingBox())!.y;
  await stock.click();
  await expect(stock).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => Math.round((await stock.boundingBox())!.y - before)).toBe(0);
  await stock.click();
  await expect.poll(async () => Math.round((await stock.boundingBox())!.y - before)).toBe(0);
});
