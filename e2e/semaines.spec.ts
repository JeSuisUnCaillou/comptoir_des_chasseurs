import { expect, test } from "@playwright/test";
import postgres from "postgres";
import {
  COMPTOIR,
  createMember,
  createProduct,
  createTransactions,
  loginAsGerant,
  newEmployeePage,
  uniqueName,
} from "./helpers";

async function withDb(run: (sql: postgres.Sql) => Promise<unknown>) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
}

/**
 * Lines and stock movements of the comptoir in June 2019, a time no other
 * test writes in: the week of Monday 3 June (Paris, summer time) and its edges.
 */
async function seedJune2019(seller: string, buyer: string, product: string) {
  const sales = uniqueName("Vente de juin");
  await withDb(async (sql) => {
    const line = (username: string, kind: string, amount: number, at: string, pending = false) => sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at, till_pending)
      select 1, ${kind}::transaction_kind, ${sales}, 1, ${amount}, id, ${at}::timestamptz, ${pending}
      from members where username = ${username}`;
    // The Sunday before, last minutes: the week before.
    await line(seller, "vente", 1_000, "2019-06-02 23:50:00+02");
    // The week: Monday just after midnight to Sunday just before midnight.
    await line(seller, "vente", 300, "2019-06-03 00:10:00+02");
    await line(seller, "vente", 100, "2019-06-09 23:30:00+02");
    await line(seller, "vente", 60, "2019-06-05 12:00:00+02", true);
    await line(buyer, "vente", 200, "2019-06-06 18:00:00+02");
    await line(buyer, "rachat", 150, "2019-06-04 10:00:00+02");
    await line(buyer, "entree", 50, "2019-06-04 11:00:00+02");
    // A cancelled sale counts nowhere.
    await sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at, cancelled_at)
      select 1, 'vente', ${sales}, 1, 9999, id, '2019-06-05 09:00:00+02', '2019-06-05 09:01:00+02'
      from members where username = ${seller}`;
    // The Monday after: the next week.
    await line(seller, "vente", 7, "2019-06-10 00:30:00+02");
    // Stock moved by hand by the buyer during the week.
    for (const delta of [30, -5]) {
      await sql`
        insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, created_at)
        select 1, p.id, ${delta}, 0, m.id, 'Chasse', '2019-06-07 15:00:00+02'
        from products p, members m where p.shop_id = 1 and p.name = ${product} and m.username = ${buyer}`;
    }
  });
}

test("seul un gérant voit les semaines ; les tuiles du Grand livre comptent la semaine en cours", async ({
  page,
  browser,
}) => {
  const { page: employee, username } = await newEmployeePage(browser, "ysolda");
  // A sale now counts in this week's large figures.
  await createTransactions(username, 1, { amount: 4, at: "now()" });

  await employee.goto(COMPTOIR);
  await expect(employee.getByTestId("semaine")).toContainText("Cette semaine : du ");
  await expect(employee.getByTestId("total-ventes").locator(".stat-label")).toHaveText("Ventes cette semaine");
  await expect(employee.getByTestId("tresorerie-semaine")).toHaveText(/ septims? cette semaine$/);
  await expect(employee.getByRole("link", { name: "Bilan de la semaine" })).toHaveCount(0);
  await expect(employee.getByRole("navigation").getByRole("link", { name: "Semaines" })).toHaveCount(0);
  await employee.goto(`${COMPTOIR}/semaines`);
  await expect(employee).toHaveURL(new RegExp(`${COMPTOIR}$`));

  await loginAsGerant(page);
  await expect(page.getByRole("button", { name: "Déclarer la fin de semaine" })).toHaveCount(0);
  for (const [id, title] of [
    ["total-ventes", "Ventes"],
    ["total-rachats", "Rachats"],
    ["solde-ventes-rachats", "Solde ventes − rachats"],
  ]) {
    await expect(page.getByTestId(id).locator(".stat-label")).toHaveText(`${title} cette semaine`);
  }
  await page.getByRole("link", { name: "Bilan de la semaine" }).click();
  await expect(page).toHaveURL(new RegExp(`${COMPTOIR}/semaines$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Semaines");
  await expect(page.getByText("Semaine en cours")).toBeVisible();
  // No week after the current one.
  await expect(page.getByRole("link", { name: "Semaine suivante" })).toHaveCount(0);
  await expect(page.getByRole("navigation").getByRole("link", { name: "Semaines" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // The employee's sale of today is among this week's sellers.
  await expect(page.getByRole("list", { name: "Ventes par personne" })).toContainText(username);
});

test("un gérant revient sur une semaine passée : ses chiffres, ses graphes par personne, son évolution", async ({
  page,
}) => {
  const seller = uniqueName("faendal").toLowerCase();
  const buyer = uniqueName("hilde").toLowerCase();
  await createMember(seller, "mot-de-passe");
  await createMember(buyer, "mot-de-passe");
  const product = uniqueName("Peau de loup de juin");
  await createProduct(product);
  await seedJune2019(seller, buyer, product);

  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/semaines`);
  // A date in the week opens it, whatever its day.
  await page.getByLabel("Aller à la semaine du").fill("2019-06-05");
  await page.getByRole("button", { name: "Voir" }).click();
  await expect(page).toHaveURL(/semaine=2019-06-05/);
  await expect(page.getByRole("heading", { name: "Semaine du 3 juin au 9 juin 2019" })).toBeVisible();
  await expect(page.getByText("Semaine passée")).toBeVisible();

  // Monday 00:10 and Sunday 23:30 count; the Sunday before and the Monday after do not;
  // the cancelled sale nowhere, the one not yet in the till apart.
  await expect(page.getByTestId("semaine-ventes").locator(".stat-value")).toHaveText("600 septims");
  await expect(page.getByTestId("semaine-ventes")).toContainText("3 ventes");
  await expect(page.getByTestId("semaine-rachats").locator(".stat-value")).toHaveText("150 septims");
  await expect(page.getByTestId("semaine-solde").locator(".stat-value")).toHaveText("450 septims");
  await expect(page.getByTestId("semaine-solde")).toContainText("−550 septims par rapport à la semaine d'avant");
  // The till on Sunday evening: the week before's 1 000, then +600 −150 +50.
  await expect(page.getByTestId("semaine-tresorerie")).toContainText("Trésorerie au dimanche soir");
  await expect(page.getByTestId("semaine-tresorerie").locator(".stat-value")).toHaveText("1 500 septims");
  await expect(page.getByTestId("semaine-tresorerie")).toContainText("+500 septims sur la semaine");
  await expect(page.getByTestId("semaine-caisse").locator(".stat-value")).toHaveText("+50 septims");
  await expect(page.getByTestId("semaine-attente")).toContainText("60 septims à mettre, 0 septim à sortir");
  await page.getByTestId("semaine-attente").getByRole("link", { name: "les voir" }).click();
  await expect(page).toHaveURL(/achat-vente\?type=attente&du=2019-06-03&au=2019-06-09/);
  await page.goBack();

  // Sales per person, the biggest seller first, with what is not yet in the till.
  const sales = page.getByRole("list", { name: "Ventes par personne" }).getByRole("listitem");
  await expect(sales).toHaveCount(2);
  await expect(sales.nth(0)).toContainText(seller);
  await expect(sales.nth(0)).toContainText("400 septims + 60 septims pas encore en caisse");
  await expect(sales.nth(1)).toContainText(buyer);
  await expect(sales.nth(1)).toContainText("200 septims");
  // Stock moved by hand per person, in and out.
  const stock = page.getByRole("list", { name: "Mouvements de stock par personne" }).getByRole("listitem");
  await expect(stock).toHaveCount(1);
  await expect(stock.nth(0)).toContainText(`${buyer}entrées +30 · sorties −5`);
  // A name leads to that member's activity over the week.
  await sales.nth(1).getByRole("link", { name: buyer }).click();
  await expect(page).toHaveURL(/membres\/\d+\?du=2019-06-03&au=2019-06-09$/);
  await page.goBack();

  await expect(page.getByRole("region", { name: "Les plus vendues" })).toContainText("Vente de juin");

  // Twelve weeks up to the one looked at, each bar leading to its week.
  const trends = page.getByRole("region", { name: "Évolution sur 12 semaines" });
  const salesBars = trends.getByRole("list", { name: "Ventes", exact: true }).getByRole("listitem");
  await expect(salesBars).toHaveCount(12);
  await expect(salesBars.nth(11)).toHaveAttribute("aria-current", "true");
  await expect(salesBars.nth(11)).toHaveAccessibleName("Semaine du 03/06 : 600 septims");
  await expect(salesBars.nth(10)).toHaveAccessibleName("Semaine du 27/05 : 1 000 septims");
  await expect(trends.getByRole("list", { name: "Membres actifs" }).getByRole("listitem").nth(11)).toHaveAccessibleName(
    "Semaine du 03/06 : 2 membres",
  );
  await trends.getByText("Voir le tableau").click();
  await expect(trends.getByRole("row").filter({ hasText: "03/06" })).toContainText("600");

  // The week after: its Monday's sale, and the previous week's arrows.
  await page.getByRole("link", { name: "Semaine suivante" }).click();
  await expect(page.getByRole("heading", { name: "Semaine du 10 juin au 16 juin 2019" })).toBeVisible();
  await expect(page.getByTestId("semaine-ventes").locator(".stat-value")).toHaveText("7 septims");
  await expect(page.getByTestId("semaine-tresorerie").locator(".stat-value")).toHaveText("1 507 septims");
  await page.getByRole("link", { name: "Semaine précédente" }).click();
  await expect(page.getByRole("heading", { name: "Semaine du 3 juin au 9 juin 2019" })).toBeVisible();
  await trends.getByRole("list", { name: "Ventes", exact: true }).getByRole("listitem").nth(10).click();
  await expect(page.getByRole("heading", { name: "Semaine du 27 mai au 2 juin 2019" })).toBeVisible();
});
