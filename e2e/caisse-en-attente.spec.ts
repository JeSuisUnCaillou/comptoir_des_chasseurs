import { expect, test, type Page } from "@playwright/test";
import {
  ALERT,
  createMember,
  createProduct,
  loginAs,
  loginAsGerant,
  newEmployeePage,
  pickMember,
  pickProduct,
  setRole,
  uniqueName,
} from "./helpers";

/** Shows only this member's lines in the register. */
async function onlyLinesOf(page: Page, name: string) {
  await page.goto("/achat-vente");
  await pickMember(page.locator("main"), name);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/employe=\d+/);
}

test("une vente dont les septims ne sont pas encore déposés attend la caisse, puis y compte", async ({ browser }) => {
  const hide = uniqueName("Peau de sabrecat");
  const meat = uniqueName("Viande de cheval");
  await createProduct(hide, { stock: 5, sellPrice: 3 });
  await createProduct(meat, { stock: 5, sellPrice: 5, category: "Viandes et venaison", unit: "morceau" });
  const { page, username } = await newEmployeePage(browser, "sigurd");
  const { page: colleague } = await newEmployeePage(browser, "hroki");

  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, hide);
  await form.getByLabel("Quantité").fill("2");
  await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
  const second = form.getByRole("group", { name: "Marchandise 2", exact: true });
  await pickProduct(second, meat);
  await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: hide })).toHaveText(
    `Vente inscrite : 2 × ${hide}, 1 × ${meat}, 11 septims au total, pas encore en caisse.`,
  );

  // Both lines wait for the till: their money is shown, not counted. The stock moved.
  await onlyLinesOf(page, username);
  const rows = page.getByTestId("registre").getByRole("row");
  await expect(rows.filter({ hasText: "Pas encore en caisse" })).toHaveCount(2);
  await expect(page.getByTestId("totaux-registre").locator(".stat-value")).toHaveText("0 septim");
  await expect(page.getByTestId("en-attente")).toContainText("+11 septims");
  await expect(page.getByTestId("en-attente")).toContainText("11 septims à déposer");
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(hide);
  await expect(page.getByTestId(`stock-${hide}`).getByTestId("stock-value")).toHaveText("3");

  // A colleague cannot say the septims are in; the author can, for the whole sale at once.
  await onlyLinesOf(colleague, username);
  await expect(colleague.getByTestId("registre").getByRole("row").filter({ hasText: hide })).toContainText(
    "Pas encore en caisse",
  );
  await expect(colleague.getByRole("button", { name: /^Mettre en caisse/ })).toHaveCount(0);

  // The two lines form one block, written once, with one button for the sale's total.
  await onlyLinesOf(page, username);
  const sale = page.getByTestId("registre").getByRole("row").filter({ hasText: username });
  await expect(sale).toHaveCount(2);
  await expect(sale.first()).toHaveClass(/entry-first/);
  await expect(sale.last()).toHaveClass(/entry-next/);
  // The second line keeps its date, operation and member for screen readers only.
  await expect(sale.first().locator(".sr-only")).toHaveCount(0);
  await expect(sale.last().locator(".sr-only").filter({ hasText: username })).toHaveCount(1);
  const settle = page.getByTestId("registre").getByRole("button", { name: /^Mettre en caisse/ });
  await expect(settle).toHaveCount(1);
  await expect(settle).toHaveText("Mettre 11 septims en caisse");
  await expect(settle).toHaveAccessibleName("Mettre en caisse les 11 septims de cette vente de 2 lignes");

  // The confirmation says the click settles both lines, and their total.
  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.accept();
  });
  await settle.click();
  await expect.poll(() => question).toBe(
    `Tu as bien mis les 11 septims de cette vente (2 lignes) dans la caisse ?\n\n• 2 × ${hide}\n• 1 × ${meat}`,
  );
  await expect(rows.filter({ hasText: "Pas encore en caisse" })).toHaveCount(0);
  await expect(page.getByTestId("totaux-registre").locator(".stat-value")).toHaveText("+11 septims");
  await expect(page.getByTestId("en-attente")).toHaveCount(0);
  await expect(rows.filter({ hasText: meat })).toContainText("+5 septims");
});

test("un gérant dit que les septims d'un achat d'employé sont pris dans la caisse", async ({ page, browser }) => {
  const product = uniqueName("Peau de troll");
  await createProduct(product, { buyPrice: 4 });
  const { page: employee, username } = await newEmployeePage(browser, "ulfberth");

  await employee.goto("/achat-vente/achat");
  const form = employee.getByRole("region", { name: "Inscrire un achat" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("3");
  await form.getByLabel("Pas encore sorti de la caisse").check();
  await form.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(employee.getByRole("status").filter({ hasText: product })).toHaveText(
    `Achat inscrit : 3 × ${product}, 12 septims, pas encore en caisse.`,
  );
  // The Grand livre says septims are still to take from the till, and leads to them.
  await employee.goto("/");
  await employee.getByRole("link", { name: /^\d[\d\s]* septims pas encore sortis de la caisse$/ }).click();
  await expect(employee).toHaveURL(/type=attente/);
  await expect(employee.getByTestId("registre").getByRole("row").filter({ hasText: product })).toHaveCount(1);

  // The gérant finds it with the "Pas encore en caisse" filter.
  await loginAsGerant(page);
  await page.goto("/achat-vente");
  await page.getByLabel("Opération").selectOption("Pas encore en caisse");
  await pickMember(page.locator("main"), username);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/type=attente/);
  const row = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  await expect(row).toContainText("−12 septims");
  // A purchase of one line is a block of its own, with the same bar as longer ones.
  await expect(row).toHaveClass(/\bentry-first\b.*\bentry-last\b/);
  await expect(page.getByTestId("en-attente")).toContainText("12 septims à prendre");

  let question = "";
  page.once("dialog", (dialog) => {
    question = dialog.message();
    return dialog.accept();
  });
  await row.getByRole("button", { name: /^Sortir de la caisse/ }).click();
  await expect.poll(() => question).toMatch(/^Tu as bien pris les 12 septims de l'achat n°\d+ dans la caisse \?$/);
  await expect(row).toHaveCount(0);
  await page.getByLabel("Opération").selectOption("Toutes");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(row).not.toContainText("Pas encore en caisse");
  await expect(page.getByTestId("totaux-registre").locator(".stat-value")).toHaveText("−12 septims");
});

test("l'activité d'un membre montre sa vente en attente de la caisse, hors de ses totaux", async ({ page, browser }) => {
  const product = uniqueName("Peau de chèvre");
  await createProduct(product, { stock: 4, sellPrice: 3 });
  const { page: employee, username } = await newEmployeePage(browser, "lydia");
  await employee.goto("/achat-vente/vente");
  const form = employee.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("2");
  await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(employee.getByRole("status").filter({ hasText: product })).toContainText("pas encore en caisse");

  await loginAsGerant(page);
  await onlyLinesOf(page, username);
  const memberId = new URL(page.url()).searchParams.get("employe");
  await page.goto(`/membres/${memberId}`);
  await expect(page.getByTestId("activite").getByRole("row").filter({ hasText: product })).toContainText(
    /\+6 septims\s*Pas encore en caisse/,
  );
  await expect(page.getByTestId("total-ventes").locator(".stat-value")).toHaveText("0 septim");
});

test("depuis sa page d'activité, l'auteur dit que les septims sont déposés ou pris", async ({ page, browser }) => {
  const product = uniqueName("Peau de horker");
  await createProduct(product, { stock: 4, buyPrice: 2, sellPrice: 5 });
  const { page: employee } = await newEmployeePage(browser, "jordis");
  for (const [kind, form, box] of [
    ["vente", "Inscrire une vente", "Pas encore mis en caisse"],
    ["achat", "Inscrire un achat", "Pas encore sorti de la caisse"],
  ] as const) {
    await employee.goto(`/achat-vente/${kind}`);
    const region = employee.getByRole("region", { name: form });
    await pickProduct(region, product);
    await region.getByLabel("Quantité").fill("2");
    await region.getByLabel(box).check();
    await region.getByRole("button", { name: kind === "vente" ? "Confirmer la vente" : "Confirmer l'achat" }).click();
    await expect(employee.getByRole("status").filter({ hasText: product })).toContainText("pas encore en caisse");
  }

  // Mon activité, reached by the member's name at the top right.
  await employee.getByTestId("member-name").click();
  await expect(employee).toHaveURL(/\/membres\/\d+$/);
  const memberPath = new URL(employee.url()).pathname;
  const rows = employee.getByTestId("activite").getByRole("row").filter({ hasText: product });
  await expect(rows.filter({ hasText: "Pas encore en caisse" })).toHaveCount(2);
  await expect(employee.getByTestId("total-ventes").locator(".stat-value")).toHaveText("0 septim");

  employee.once("dialog", (dialog) => dialog.accept());
  await rows.getByRole("button", { name: /^Mettre en caisse/ }).click();
  await expect(rows.filter({ hasText: "Pas encore en caisse" })).toHaveCount(1);
  await expect(employee.getByTestId("total-ventes").locator(".stat-value")).toHaveText("+10 septims");

  // A gérant settles the purchase from the same page.
  await loginAsGerant(page);
  await page.goto(memberPath);
  const gerantRows = page.getByTestId("activite").getByRole("row").filter({ hasText: product });
  page.once("dialog", (dialog) => dialog.accept());
  await gerantRows.getByRole("button", { name: /^Sortir de la caisse/ }).click();
  await expect(gerantRows.filter({ hasText: "Pas encore en caisse" })).toHaveCount(0);
  await expect(page.getByTestId("total-achats").locator(".stat-value")).toHaveText("−4 septims");
  await expect(gerantRows.getByRole("button", { name: /^(Mettre en caisse|Sortir de la caisse)/ })).toHaveCount(0);
});

test("le grand livre et la page Mouvement de caisse ne comptent une vente en attente qu'une fois les septims déposés, et le grand livre la montre en attente", async ({ browser }) => {
  // An amount far above what other tests write, so their lines cannot blur the deltas.
  const label = uniqueName("Couronne de jarl");
  const { page: employee } = await newEmployeePage(browser, "balgruuf");
  // The Mouvement de caisse page is the gérants'.
  const gerant = await (await browser.newContext()).newPage();
  await loginAsGerant(gerant);
  const read = async (page: Page, path: string, testId: string) => {
    await page.goto(path);
    // Visible first: the lines below it are read without waiting, and a role query skips what is not shown yet.
    await expect(page.getByTestId(testId)).toBeVisible();
    return Number(((await page.getByTestId(testId).textContent()) ?? "").replace(/\D/g, ""));
  };
  const till = async () => {
    const all = await read(employee, "/", "tresorerie-actuelle");
    // Below the treasury, the septims still to put in the till; no line when nothing waits.
    const line = employee.getByRole("link", { name: /pas encore mis en caisse$/ });
    const text = (await line.count()) ? ((await line.textContent()) ?? "") : "0";
    const waiting = Number(text.split(" septim")[0].replace(/\D/g, ""));
    return { all, waiting, page: await read(gerant, "/achat-vente/caisse", "apercu-caisse") };
  };
  const before = await till();

  await employee.goto("/achat-vente/vente");
  const form = employee.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, "Autre article (hors stock)…");
  await form.getByLabel("Nom de l'article").fill(label);
  await form.getByLabel("Montant (septims)").fill("1000000");
  await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(employee.getByRole("status").filter({ hasText: label })).toContainText("pas encore en caisse");
  const waiting = await till();
  expect(Math.abs(waiting.all - before.all)).toBeLessThan(500_000);
  expect(Math.abs(waiting.page - before.page)).toBeLessThan(500_000);
  // Other tests' waiting lines come and go meanwhile: only a floor is sure.
  expect(waiting.waiting).toBeGreaterThanOrEqual(1_000_000);
  // The figure opens the register of the lines waiting for the till.
  await employee.goto("/");
  await employee.getByRole("link", { name: /pas encore mis en caisse$/ }).click();
  await expect(employee).toHaveURL(/type=attente/);
  await expect(employee.getByTestId("registre").getByRole("row").filter({ hasText: label })).toHaveCount(1);

  await employee.goto("/achat-vente");
  const row = employee.getByTestId("registre").getByRole("row").filter({ hasText: label });
  employee.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: /^Mettre en caisse/ }).click();
  await expect(row).not.toContainText("Pas encore en caisse");
  const settled = await till();
  expect(settled.all - waiting.all).toBeGreaterThan(900_000);
  expect(settled.page - waiting.page).toBeGreaterThan(900_000);
});

test("sur la page d'activité, une vente de plusieurs lignes forme un bloc au bouton unique, même une ligne annulée", async ({ browser }) => {
  const fur = uniqueName("Fourrure de loup");
  const tusk = uniqueName("Défense de horqueur");
  const salt = uniqueName("Sel de cuisine");
  await createProduct(fur, { stock: 5, sellPrice: 4 });
  await createProduct(tusk, { stock: 5, sellPrice: 7 });
  await createProduct(salt, { stock: 5, sellPrice: 1 });
  const { page, username } = await newEmployeePage(browser, "brelyna");

  await page.goto("/achat-vente/vente");
  const form = page.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, fur);
  for (const [n, product] of [[2, tusk], [3, salt]] as const) {
    await form.getByRole("button", { name: "Ajouter une marchandise" }).click();
    await pickProduct(form.getByRole("group", { name: `Marchandise ${n}`, exact: true }), product);
  }
  await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(page.getByRole("status").filter({ hasText: fur })).toContainText("pas encore en caisse");

  await page.getByTestId("member-name").click();
  await expect(page).toHaveURL(/\/membres\/\d+$/);
  const memberPath = new URL(page.url()).pathname;
  const sale = page.getByTestId("activite").getByRole("row").filter({ hasText: /Fourrure de loup|Défense de horqueur|Sel de cuisine/ });
  await expect(sale).toHaveCount(3);
  await expect(sale.first()).toHaveClass(/entry-first/);
  await expect(sale.nth(1)).toHaveClass(/entry-next/);
  await expect(sale.last()).toHaveClass(/entry-last/);
  const settle = page.getByTestId("activite").getByRole("button", { name: /^Mettre en caisse/ });
  await expect(settle).toHaveCount(1);
  await expect(settle).toHaveText("Mettre 12 septims en caisse");
  await expect(sale.first().getByRole("button", { name: /^(Mettre en caisse|Sortir de la caisse)/ })).toHaveCount(1);
  // As a card, like in the register, the line's button sits right under its septims, on the right.
  await page.setViewportSize({ width: 390, height: 900 });
  const septims = (await sale.first().locator("td.cell-amount").boundingBox())!;
  const button = (await settle.boundingBox())!;
  expect(button.y).toBeGreaterThanOrEqual(septims.y + septims.height - 1);
  expect(button.y).toBeLessThan(septims.y + septims.height + 16);
  expect(Math.abs(button.x + button.width - (septims.x + septims.width))).toBeLessThan(2);

  // The line on top is cancelled alone, from the entry's page: the button
  // moves to the next line, with what is left.
  await expect(sale.first()).toContainText(salt);
  // The whole entry's buttons on its first line, none on the others.
  await expect(sale.first().getByRole("button", { name: /^Tout annuler/ })).toBeVisible();
  await expect(sale.nth(1).getByRole("button", { name: /^(Annuler|Tout annuler)/ })).toHaveCount(0);
  await page.getByTestId("activite").getByRole("link", { name: /^Modifier les transactions/ }).click();
  const one = page.getByRole("region", { name: "Annuler une seule ligne" });
  page.once("dialog", (dialog) => dialog.accept());
  await one.getByRole("listitem").filter({ hasText: salt }).getByRole("button", { name: "Annuler" }).click();
  await expect(one.getByRole("listitem").filter({ hasText: salt })).toHaveCount(0);

  await page.goto(memberPath);
  await expect(sale.first()).toContainText("Annulée");
  await expect(settle).toHaveCount(1);
  await expect(settle).toHaveText("Mettre 11 septims en caisse");
  await expect(sale.nth(1).getByRole("button", { name: /^(Mettre en caisse|Sortir de la caisse)/ })).toHaveCount(1);
});

// The hidden button is not the only guard: a gérant demoted while the
// register is open still sees the button, and the server refuses.
test("le serveur refuse de régler la caisse d'un autre à qui n'est plus gérant", async ({ browser }) => {
  const product = uniqueName("Peau de chien");
  await createProduct(product, { sellPrice: 5, stock: 2 });
  const { page: author, username: authorName } = await newEmployeePage(browser, "hroki");
  await author.goto("/achat-vente/vente");
  const form = author.getByRole("region", { name: "Inscrire une vente" });
  await pickProduct(form, product);
  await form.getByLabel("Quantité").fill("1");
  await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Confirmer la vente" }).click();
  await expect(author.getByRole("status").filter({ hasText: product })).toContainText("pas encore en caisse");

  const username = uniqueName("idgrod").toLowerCase();
  await createMember(username, "mot-de-passe", "gerant");
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, username, "mot-de-passe");
  await onlyLinesOf(page, authorName);
  const row = page.getByTestId("registre").getByRole("row").filter({ hasText: product });
  const settle = row.getByRole("button", { name: /^Mettre en caisse/ });
  await expect(settle).toBeVisible();

  await setRole(username, "employe");
  page.once("dialog", (dialog) => dialog.accept());
  await settle.click();
  await expect(row.locator(ALERT)).toHaveText("Seul un gérant peut valider la ligne de quelqu'un d'autre.");
  await page.reload();
  await expect(row).toContainText("Pas encore en caisse");
});

test("un achat et une vente partent cochés « pas encore en caisse », et la case suit d'un formulaire à l'autre", async ({ browser }) => {
  const product = uniqueName("Peau de loup");
  await createProduct(product, { stock: 5, buyPrice: 2, sellPrice: 3 });
  const { page } = await newEmployeePage(browser, "brina");

  await page.goto("/achat-vente/vente");
  const sale = page.getByRole("region", { name: "Inscrire une vente" });
  await expect(sale.getByLabel("Pas encore mis en caisse")).toBeChecked();

  await page.goto("/achat-vente/achat");
  const purchase = page.getByRole("region", { name: "Inscrire un achat" });
  await expect(purchase.getByLabel("Pas encore sorti de la caisse")).toBeChecked();
  await pickProduct(purchase, product);
  await purchase.getByLabel("Quantité").fill("2");

  // Unchecked on the purchase, it stays unchecked on the sale, and back.
  await purchase.getByLabel("Pas encore sorti de la caisse").uncheck();
  await page.getByRole("button", { name: "C'est une vente" }).click();
  const switched = page.getByRole("region", { name: "Inscrire une vente" });
  await expect(switched.getByLabel("Pas encore mis en caisse")).not.toBeChecked();
  await switched.getByLabel("Pas encore mis en caisse").check();
  await page.getByRole("button", { name: "C'est un achat" }).click();
  const again = page.getByRole("region", { name: "Inscrire un achat" });
  await expect(again.getByLabel("Pas encore sorti de la caisse")).toBeChecked();

  await again.getByRole("button", { name: "Confirmer l'achat" }).click();
  await expect(page.getByRole("status").filter({ hasText: product })).toHaveText(
    `Achat inscrit : 2 × ${product}, 4 septims, pas encore en caisse.`,
  );
});
