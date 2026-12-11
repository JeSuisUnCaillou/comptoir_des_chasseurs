import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { GERANT, createProduct, createStockMovement, loginAsGerant, newEmployeePage, uniqueName } from "./helpers";

/**
 * A register line naming a product, with the stock movement it writes, as the
 * Achat-Vente form does; `cancelled`, cancelled with its movement put back.
 */
async function createTradeLine(
  product: string,
  kind: "vente" | "rachat",
  quantity: number,
  amount: number,
  { cancelled = false, by = GERANT.username } = {},
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const delta = kind === "vente" ? -quantity : quantity;
  try {
    await sql.begin(async (tx) => {
      const [line] = await tx`
        insert into transactions (shop_id, kind, product_id, label, quantity, amount, counterparty, member_id, cancelled_at)
        select 1, ${kind}::transaction_kind, p.id, p.name, ${quantity}, ${amount}, 'Faendal', m.id, ${cancelled ? sql`now()` : null}
        from products p, members m where p.shop_id = 1 and p.name = ${product} and m.username = ${by}
        returning id, product_id, member_id`;
      const [moved] = await tx`
        update products set stock = stock + ${cancelled ? 0 : delta} where id = ${line.product_id} returning stock`;
      await tx`
        insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, transaction_id, cancelled_at)
        values (1, ${line.product_id}, ${delta}, ${moved.stock}, ${line.member_id},
          ${kind === "vente" ? "Vente · Faendal" : "Achat · Faendal"}, ${line.id}, ${cancelled ? sql`now()` : null})`;
    });
  } finally {
    await sql.end();
  }
}

test("la page d'une marchandise montre ses caractéristiques, ses achats et ventes, et tout son historique", async ({ browser }) => {
  const name = uniqueName("Peau de sabrecat");
  await createProduct(name, { buyPrice: 2, sellPrice: 5 });
  await createTradeLine(name, "rachat", 10, 20);
  await createTradeLine(name, "vente", 4, 20);
  await createTradeLine(name, "vente", 3, 15, { cancelled: true });
  await createStockMovement(GERANT.username, [[name, -1]], "perdue en route");

  // Any member opens it from its sheet on the Marchandises page.
  const { page: employee } = await newEmployeePage(browser, "ralof");
  await employee.goto("/inventaire");
  await employee.getByLabel("Rechercher une marchandise").fill(name);
  await employee.getByTestId(`stock-${name}`).getByRole("link", { name: "Voir l'historique" }).click();
  await expect(employee.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(employee.getByText("Peaux", { exact: true })).toBeVisible();

  const facts = employee.getByRole("region", { name: /Caractéristiques/ });
  await expect(facts.getByTestId("fiche-stock")).toContainText("5 peaux");
  await expect(facts).toContainText(/Rachat\s*2 septims/);
  await expect(facts).toContainText(/Vente\s*5 septims/);
  // The cancelled sale counts nowhere.
  await expect(facts.getByTestId("fiche-achete")).toHaveText("10 peaux · 20 septims");
  await expect(facts.getByTestId("fiche-vendu")).toHaveText("4 peaux · 20 septims");
  await expect(facts.getByRole("link", { name: "Modifier" })).toHaveCount(0);

  const history = employee.getByRole("region", { name: "Historique" });
  await expect(history).toContainText("4 mouvements");
  const rows = history.getByTestId("historique").locator("tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: "perdue en route" })).toContainText(/−1.*5 peaux/);
  await expect(rows.filter({ hasText: "Achat · Faendal" })).toContainText(/\+10.*20 septims.*10 peaux/);
  await expect(rows.filter({ hasText: "Vente · Faendal", hasNotText: "Annulée" })).toContainText(/−4.*20 septims.*6 peaux/);
  await expect(rows.filter({ hasText: "Annulée" })).toContainText(/−3.*15 septims/);

  // From the shop's history, the merchandise's name leads to its page too.
  await employee.getByRole("link", { name: "← Marchandises" }).click();
  await employee.getByRole("searchbox", { name: "Chercher une marchandise", exact: true }).fill(name);
  await expect(employee.getByTestId("historique-total")).toHaveText("4 mouvement(s)");
  await employee.getByTestId("historique").getByRole("link", { name }).first().click();
  await expect(employee.getByRole("heading", { name, level: 1 })).toBeVisible();
});

test("le nom d'une marchandise dans le registre mène à sa page, un article libre reste du texte", async ({ browser }) => {
  const name = uniqueName("Peau de loup");
  await createProduct(name, { stock: 10 });
  const { page, username } = await newEmployeePage(browser, "hadvar");
  await createTradeLine(name, "vente", 2, 6, { by: username });
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const free = uniqueName("Bougie");
  const [{ id }] = await sql`
    insert into transactions (shop_id, kind, label, quantity, amount, member_id)
    select 1, 'vente', ${free}, 1, 3, id from members where username = ${username}
    returning member_id as id`;
  await sql.end();

  // Only this employee's sales: the lines stay on the first page whatever the other tests write.
  await page.goto(`/achat-vente?type=vente&employe=${id}`);
  const register = page.getByTestId("registre");
  await expect(register.getByText(free, { exact: true })).toBeVisible();
  await expect(register.getByRole("link", { name: free })).toHaveCount(0);
  await register.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const rows = page.getByRole("region", { name: "Historique" }).getByTestId("historique").locator("tbody tr");
  await expect(rows.first()).toContainText("Vente · Faendal");
  await expect(rows.first()).toContainText(/−2.*6 septims.*8 peaux/);
});

test("un gérant modifie une marchandise depuis sa page, et y revient", async ({ page }) => {
  const name = uniqueName("Viande de mammouth");
  await createProduct(name, { buyPrice: 2, sellPrice: 3, category: "Viandes et venaison", unit: "pièce", archived: true });
  await loginAsGerant(page);
  // An archived merchandise keeps its page.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const [{ id }] = await sql`select id from products where shop_id = 1 and name = ${name}`;
  await sql.end();
  await page.goto(`/inventaire/${id}`);
  const facts = page.getByRole("region", { name: /Caractéristiques/ });
  await expect(facts).toContainText("Archivée");
  await expect(facts).toContainText(/Vendu\s*—/);
  await expect(page.getByRole("region", { name: "Historique" })).toContainText("Aucun mouvement pour l'instant.");

  await facts.getByRole("link", { name: "Modifier" }).click();
  await expect(page.getByRole("link", { name: `← ${name}` })).toBeVisible();
  await page.getByRole("spinbutton", { name: "Prix en septims" }).nth(1).fill("7");
  await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page).toHaveURL(new RegExp(`/inventaire/${id}$`));
  await expect(page.getByRole("region", { name: /Caractéristiques/ })).toContainText(/Vente\s*7 septims/);
});
