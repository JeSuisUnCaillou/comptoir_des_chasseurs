import { expect, test, type Page } from "@playwright/test";
import {
  ALERT,
  COMPTOIR,
  copyLine,
  createProduct,
  createRecipe,
  loginAsGerant,
  newEmployeePage,
  pickProduct,
  uniqueName,
} from "./helpers";

/** The « À régler » notice at the top of the page (it is drawn twice, for wide and narrow screens). */
function notice(page: Page) {
  return page.getByTestId("a-regler").filter({ visible: true });
}

function card(page: Page, name: string) {
  return page.getByRole("article", { name, exact: true });
}

/** Opens the Inventaire on a merchandise, its history filtered on it; returns its stock. */
async function stockOf(page: Page, product: string) {
  await page.goto(`${COMPTOIR}/inventaire?q=${encodeURIComponent(product)}`);
  await page.getByLabel("Rechercher une marchandise").fill(product);
  return page.getByTestId(`stock-${product}`).getByTestId("stock-value");
}

/** Writes a recipe from the Recettes page: [product (unit), quantity] taken, then made. It goes by its first product. */
async function writeRecipe(page: Page, inputs: [string, number][], outputs: [string, number][]) {
  await page.goto(`${COMPTOIR}/recettes`);
  await page.getByRole("link", { name: "Nouvelle recette" }).click();
  await expect(page.getByRole("heading", { name: "Nouvelle recette", level: 1 })).toBeVisible();
  for (const [side, noun, lines] of [
    ["Ressources prises", "Ressource", inputs],
    ["Produits fabriqués", "Produit", outputs],
  ] as const) {
    const group = page.getByRole("group", { name: side, exact: true });
    for (const [i, [product, quantity]] of lines.entries()) {
      if (i > 0) await group.getByRole("button", { name: /^Ajouter/ }).click();
      const line = group.getByRole("group", { name: `${noun} ${i + 1}`, exact: true });
      await pickProduct(line, product);
      // A new line asks for 1 by default.
      await expect(line.getByLabel("Quantité")).toHaveValue("1");
      await line.getByLabel("Quantité").fill(String(quantity));
    }
  }
  await page.getByRole("button", { name: "Créer la recette" }).click();
  await expect(page.getByRole("status")).toContainText("Recette enregistrée.");
}

test("un employé écrit une recette, prend ses ressources puis pose ce qu'il a fabriqué", async ({ browser }) => {
  const leather = uniqueName("Cuir de recette");
  const iron = uniqueName("Lingot de recette");
  const armor = uniqueName("Armure de recette");
  const recipe = armor;
  await createProduct(leather, { unit: "cuir", stock: 10, category: "Autres ressources" });
  await createProduct(iron, { unit: "lingot", stock: 3, category: "Autres ressources" });
  await createProduct(armor, { unit: "pièce", stock: 1, category: "Autres ressources" });
  const { page } = await newEmployeePage(browser, "forgeron");

  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Recettes" }).click();
  await expect(page.getByRole("heading", { name: "Recettes", level: 1 })).toBeVisible();
  await writeRecipe(
    page,
    [
      [`${leather} (cuir)`, 4],
      [`${iron} (lingot)`, 1],
    ],
    [[`${armor} (pièce)`, 1]],
  );

  // The scarcest resource says how many times it can be made: 10 leathers / 4 = 2.
  const recipeCard = card(page, recipe);
  await expect(recipeCard).toContainText("De quoi la faire 2 fois");
  await expect(recipeCard.getByRole("list", { name: `Ressources de ${recipe}` })).toContainText(
    `${leather}4 cuirs10 en stock`,
  );
  await expect(recipeCard.getByRole("list", { name: `Produits de ${recipe}` })).toContainText(`${armor}1 pièce`);

  // Step 1: its resources leave the stock, twice over.
  await recipeCard.getByLabel("Combien de fois").fill("2");
  await recipeCard.getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(page.getByRole("status")).toContainText("Ressources prises : la fabrication est en cours.");
  const underWay = card(page, `Fabrication ${recipe} × 2`);
  await expect(underWay).toContainText(`Pris : 8 × ${leather}, 2 × ${iron}`);
  await expect(card(page, recipe)).toContainText("Ressources manquantes");
  await expect(notice(page)).toContainText("1 fabrication en cours");
  await expect(await stockOf(page, leather)).toHaveText("2");

  // The history says why, and its movements change only with their fabrication.
  const history = page.getByTestId("historique");
  const taken = history.getByRole("row").filter({ hasText: leather });
  await expect(taken).toContainText(`Fabrication : ${recipe} × 2`);
  await expect(taken).toContainText("−8");
  await expect(taken.getByRole("button", { name: /Annuler/ })).toHaveCount(0);
  await expect(taken.getByRole("link", { name: /Modifier/ })).toHaveCount(0);

  // Its author finds it on their À régler page.
  await notice(page).click();
  const mine = page.getByRole("region", { name: "Mes fabrications en cours" });
  await expect(mine).toContainText(`${recipe} × 2`);
  await expect(mine).toContainText(`à poser : 2 × ${armor}`);
  await mine.getByRole("link", { name: "Poser dans l'inventaire" }).click();

  // Step 2: what was made enters the stock; one armour came out less than planned.
  const form = page.getByRole("form", { name: `Poser ${recipe} × 2 dans l'inventaire` });
  await expect(form.getByLabel(armor)).toHaveValue("2");
  await form.getByLabel(armor).fill("1");
  await form.getByRole("button", { name: "Poser dans l'inventaire" }).click();
  await expect(card(page, `Fabrication ${recipe} × 2`)).toHaveCount(0);
  await expect(notice(page)).toHaveCount(0);
  await expect(await stockOf(page, armor)).toHaveText("2");
  await expect(page.getByTestId("historique").getByRole("row").filter({ hasText: armor })).toContainText(
    `Fabrication : ${recipe} × 2`,
  );
  await page.context().close();
});

test("sans assez de ressources rien ne sort, et annuler une fabrication les rend", async ({
  browser,
  page: gerant,
}) => {
  const herb = uniqueName("Herbe de recette");
  const potion = uniqueName("Potion de recette");
  const recipe = potion;
  await createProduct(herb, { unit: "pièce", stock: 5, category: "Composants alchimiques" });
  await createProduct(potion, { unit: "pièce", stock: 0, category: "Composants alchimiques" });
  const { page } = await newEmployeePage(browser, "alchimiste");
  await writeRecipe(page, [[`${herb} (pièce)`, 3]], [[`${potion} (pièce)`, 2]]);

  const recipeCard = card(page, recipe);
  await recipeCard.getByLabel("Combien de fois").fill("2");
  await recipeCard.getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(recipeCard.locator(ALERT)).toHaveText(`Pas assez de ${herb} : il en faut 6, il en reste 5.`);
  await expect(card(page, `Fabrication ${recipe} × 2`)).toHaveCount(0);

  await recipeCard.getByLabel("Combien de fois").fill("1");
  await recipeCard.getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(card(page, `Fabrication ${recipe}`)).toContainText(`Pris : 3 × ${herb}`);

  // Another member may lay it, but only its author or a gérant cancels it.
  await loginAsGerant(gerant);
  await gerant.goto(`${COMPTOIR}/recettes`);
  const seen = card(gerant, `Fabrication ${recipe}`);
  await expect(seen).toContainText("En cours");
  gerant.once("dialog", (dialog) => dialog.accept());
  await seen.getByRole("button", { name: "Annuler la fabrication" }).click();
  await expect(card(gerant, `Fabrication ${recipe}`)).toHaveCount(0);
  await expect(await stockOf(gerant, herb)).toHaveText("5");
  const back = gerant.getByTestId("historique").getByRole("row").filter({ hasText: herb });
  await expect(back.first()).toContainText(`Annulée par`);
  await page.context().close();
});

test("une recette de plus de 25 lignes d'un côté, ou plus de 1 000 fabrications d'un coup, est refusée", async ({ browser }) => {
  const herb = uniqueName("Herbe de recette");
  const potion = uniqueName("Potion de recette");
  await createProduct(herb, { unit: "pièce", stock: 5, category: "Composants alchimiques" });
  await createProduct(potion, { unit: "pièce", stock: 0, category: "Composants alchimiques" });
  const { page } = await newEmployeePage(browser, "herboriste");

  // 26 resources, past the 25 the button stops at.
  await page.goto(`${COMPTOIR}/recettes/nouvelle`);
  const inputs = page.getByRole("group", { name: "Ressources prises", exact: true });
  const first = inputs.getByRole("group", { name: "Ressource 1", exact: true });
  await pickProduct(first, `${herb} (pièce)`);
  await pickProduct(page.getByRole("group", { name: "Produit 1", exact: true }), `${potion} (pièce)`);
  await copyLine(first, 25);
  await page.getByRole("button", { name: "Créer la recette" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pas plus de 25 ressources." })).toBeVisible();
  await page.goto(`${COMPTOIR}/recettes`);
  await expect(card(page, potion)).toHaveCount(0);

  // 1 001 times, past the field's 1 000.
  await writeRecipe(page, [[`${herb} (pièce)`, 1]], [[`${potion} (pièce)`, 1]]);
  const times = card(page, potion).getByLabel("Combien de fois");
  await times.evaluate((el) => el.removeAttribute("max"));
  await times.fill("1001");
  await card(page, potion).getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(card(page, potion).locator(ALERT)).toHaveText("Le nombre de fois doit être un nombre entier entre 1 et 1000.");
  await expect(card(page, `Fabrication ${potion}`)).toHaveCount(0);
  await expect(await stockOf(page, herb)).toHaveText("5");
  await page.context().close();
});

test("un membre ne voit pas « Annuler » sur la fabrication d'un autre, mais peut la poser", async ({ browser }) => {
  const wood = uniqueName("Bois de recette");
  const arrow = uniqueName("Flèche de recette");
  const recipe = arrow;
  await createProduct(wood, { unit: "pièce", stock: 4, category: "Autres ressources" });
  await createProduct(arrow, { unit: "pièce", stock: 0, category: "Autres ressources" });
  const first = await newEmployeePage(browser, "archer");
  await writeRecipe(first.page, [[`${wood} (pièce)`, 1]], [[`${arrow} (pièce)`, 12]]);
  await card(first.page, recipe).getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(card(first.page, `Fabrication ${recipe}`)).toBeVisible();

  const other = await newEmployeePage(browser, "collegue");
  await other.page.goto(`${COMPTOIR}/recettes`);
  const seen = card(other.page, `Fabrication ${recipe}`);
  await expect(seen.getByRole("button", { name: "Poser dans l'inventaire" })).toBeVisible();
  await expect(seen.getByRole("button", { name: "Annuler la fabrication" })).toHaveCount(0);
  await seen.getByRole("button", { name: "Poser dans l'inventaire" }).click();
  await expect(card(other.page, `Fabrication ${recipe}`)).toHaveCount(0);
  await expect(await stockOf(other.page, arrow)).toHaveText("12");
  await first.page.context().close();
  await other.page.context().close();
});

test("une recette se modifie et se supprime", async ({ browser }) => {
  const salt = uniqueName("Sel de recette");
  const meat = uniqueName("Viande de recette");
  const jerky = uniqueName("Viande séchée");
  const salted = uniqueName("Viande salée");
  const recipe = jerky;
  await createProduct(salt, { unit: "pièce", stock: 50, category: "Autres ressources" });
  await createProduct(meat, { unit: "pièce", stock: 50, category: "Viandes et venaison" });
  await createProduct(jerky, { unit: "pièce", stock: 0, category: "Viandes et venaison" });
  await createProduct(salted, { unit: "pièce", stock: 0, category: "Viandes et venaison" });
  const { page } = await newEmployeePage(browser, "boucher");
  await writeRecipe(page, [[`${meat} (pièce)`, 2]], [[`${jerky} (pièce)`, 1]]);

  // A second resource, and a first product written before the other: the recipe takes its name.
  await card(page, recipe)
    .getByRole("link", { name: `Modifier ${recipe}` })
    .click();
  await expect(page.getByRole("heading", { name: recipe, level: 1 })).toBeVisible();
  const renamed = salted;
  const inputs = page.getByRole("group", { name: "Ressources prises", exact: true });
  await expect(inputs.getByRole("group", { name: "Ressource 1" }).getByLabel("Quantité")).toHaveValue("2");
  await inputs.getByRole("button", { name: "Ajouter une ressource" }).click();
  const second = inputs.getByRole("group", { name: "Ressource 2", exact: true });
  await pickProduct(second, `${salt} (pièce)`);
  await second.getByLabel("Quantité").fill("1");
  await pickProduct(page.getByRole("group", { name: "Produit 1", exact: true }), `${salted} (pièce)`);
  const outputs = page.getByRole("group", { name: "Produits fabriqués", exact: true });
  await outputs.getByRole("button", { name: "Ajouter un produit" }).click();
  await pickProduct(outputs.getByRole("group", { name: "Produit 2", exact: true }), `${jerky} (pièce)`);
  await page.getByRole("button", { name: "Enregistrer la recette" }).click();
  await expect(page.getByRole("status")).toContainText("Recette enregistrée.");
  await expect(card(page, renamed).getByRole("list", { name: `Ressources de ${renamed}` })).toContainText(salt);
  await expect(card(page, renamed)).toContainText("De quoi la faire 25 fois");
  await expect(card(page, renamed).getByRole("list", { name: `Produits de ${renamed}` })).toContainText(jerky);
  await expect(card(page, recipe)).toHaveCount(0);

  // The same merchandise twice in its resources is refused.
  await card(page, renamed)
    .getByRole("link", { name: `Modifier ${renamed}` })
    .click();
  await pickProduct(page.getByRole("group", { name: "Ressource 2", exact: true }), `${meat} (pièce)`);
  await page.getByRole("button", { name: "Enregistrer la recette" }).click();
  await expect(page.locator(ALERT)).toContainText("Une marchandise est deux fois dans les ressources");

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Supprimer la recette" }).click();
  await expect(page.getByRole("heading", { name: "Recettes", level: 1 })).toBeVisible();
  await expect(card(page, renamed)).toHaveCount(0);
  await page.context().close();
});

test("une marchandise archivée d'une recette se nomme et se remplace", async ({ browser }) => {
  const bone = uniqueName("Os de recette");
  const ash = uniqueName("Cendre de recette");
  const dust = uniqueName("Poudre d'os");
  const recipe = dust;
  await createProduct(bone, { unit: "pièce", stock: 6, category: "Autres ressources", archived: true });
  await createProduct(ash, { unit: "pièce", stock: 9, category: "Autres ressources" });
  await createProduct(dust, { unit: "pièce", stock: 0, category: "Autres ressources" });
  // Written before its resource was archived.
  await createRecipe([[bone, 2]], [[dust, 1]]);
  const { page } = await newEmployeePage(browser, "broyeur");
  await page.goto(`${COMPTOIR}/recettes`);

  // Its card says which merchandise keeps it from being made.
  const recipeCard = card(page, recipe);
  await expect(recipeCard).toContainText("Marchandise archivée");
  await expect(recipeCard.getByRole("list", { name: `Ressources de ${recipe}` })).toContainText(
    `${bone}2 piècesArchivée : à remplacer`,
  );
  await expect(recipeCard).toContainText(`${bone} est archivée : modifie la recette pour la remplacer.`);
  await recipeCard.getByRole("button", { name: "Prendre les ressources" }).click();
  await expect(recipeCard.locator(ALERT)).toHaveText(`${bone} est archivée : remplace-la dans la recette.`);
  await expect(card(page, `Fabrication ${recipe}`)).toHaveCount(0);

  // Its form names it in its line, which waits for another merchandise.
  await recipeCard.getByRole("link", { name: `Modifier ${recipe}` }).click();
  const line = page.getByRole("group", { name: "Ressource 1", exact: true });
  await expect(line).toContainText(`${bone} est archivée : choisis une autre marchandise, ou retire la ligne.`);
  await expect(line.getByLabel("Marchandise")).toHaveValue("");
  await expect(line.getByLabel("Quantité")).toHaveValue("2");
  await pickProduct(line, `${ash} (pièce)`);
  await expect(line).not.toContainText("est archivée");
  await page.getByRole("button", { name: "Enregistrer la recette" }).click();
  await expect(page.getByRole("status")).toContainText("Recette enregistrée.");
  await expect(card(page, recipe)).toContainText("De quoi la faire 4 fois");
  await expect(card(page, recipe).getByRole("list", { name: `Ressources de ${recipe}` })).toContainText(ash);
  await page.context().close();
});
