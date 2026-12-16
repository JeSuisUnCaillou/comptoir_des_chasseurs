import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { openShop, parisDate, uniqueName } from "./helpers";

/**
 * A shop of its own with two weeks: week 1 ended five days ago, week 2 is
 * still going. Each week has a sale and a stock movement by hand, named after it.
 */
async function shopWithTwoWeeks(page: Page) {
  const shop = await openShop(page, uniqueName("Hutte des filtres"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("filtre");
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId, memberId }] = await sql<{ id: number; memberId: number }[]>`
      select s.id, sm.member_id as "memberId" from shops s join shop_members sm on sm.shop_id = s.id
      where s.slug = ${slug} limit 1`;
    const [{ id: categoryId }] = await sql<{ id: number }[]>`
      insert into product_categories (shop_id, name) values (${shopId}, 'Peaux') returning id`;
    for (const [n, daysAgo] of [
      [1, 10],
      [2, 1],
    ]) {
      const [{ id: productId }] = await sql<{ id: number }[]>`
        insert into products (shop_id, name, category_id, unit, stock)
        values (${shopId}, ${`${tag} stock ${n}`}, ${categoryId}, 'peau', 3) returning id`;
      await sql`
        insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at)
        values (${shopId}, 'vente', ${`${tag} vente ${n}`}, 1, 100, ${memberId}, now() - make_interval(days => ${daysAgo}))`;
      await sql`
        insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, created_at)
        values (${shopId}, ${productId}, 3, 3, ${memberId}, 'chasse', now() - make_interval(days => ${daysAgo}))`;
    }
    await sql`insert into week_ends (shop_id, member_id, declared_at) values (${shopId}, ${memberId}, now() - interval '5 days')`;
  } finally {
    await sql.end();
  }
  return { slug, tag };
}

test("le registre se filtre par semaine, en gardant les autres filtres", async ({ page }) => {
  const { slug, tag } = await shopWithTwoWeeks(page);
  await page.goto(`/${slug}/achat-vente`);
  const filters = page.getByRole("form", { name: "Filtrer le registre" });
  const week = filters.getByRole("combobox", { name: "Semaine" });
  const sale = (n: number) => page.getByRole("cell", { name: `${tag} vente ${n}` });
  // Without a week, everything.
  await expect(week).toHaveValue("");
  await expect(sale(1)).toBeVisible();
  await expect(sale(2)).toBeVisible();

  // Another filter first: it stays when the week is picked.
  await filters.getByLabel("Opération").selectOption("vente");
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/type=vente/);

  await week.fill("Semaine 1");
  await page.getByRole("option", { name: /^Semaine 1 · du / }).click();
  await expect(page).toHaveURL(/type=vente.*semaine=1/);
  await expect(week).toHaveValue(/^Semaine 1 · du /);
  await expect(filters.getByLabel("Opération")).toHaveValue("vente");
  await expect(sale(1)).toBeVisible();
  await expect(sale(2)).toHaveCount(0);

  // « Filtrer » keeps the week.
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/semaine=1/);
  await expect(sale(2)).toHaveCount(0);

  await week.fill("Semaine 2");
  await page.getByRole("option", { name: /^Semaine 2 · depuis le / }).click();
  await expect(page).toHaveURL(/semaine=2/);
  await expect(sale(2)).toBeVisible();
  await expect(sale(1)).toHaveCount(0);

  await filters.getByRole("link", { name: "Tout afficher" }).click();
  await expect(week).toHaveValue("");
  await expect(sale(1)).toBeVisible();
});

test("l'historique du stock se filtre par semaine ; des dates l'emportent", async ({ page }) => {
  const { slug, tag } = await shopWithTwoWeeks(page);
  await page.goto(`/${slug}/inventaire`);
  const history = page.getByRole("region", { name: "Historique des mouvements" });
  const filters = history.getByRole("form", { name: "Filtrer l'historique" });
  const week = filters.getByRole("combobox", { name: "Semaine" });
  const moved = (n: number) => history.getByRole("link", { name: `${tag} stock ${n}` });
  await expect(moved(1)).toBeVisible();
  await expect(moved(2)).toBeVisible();

  await week.fill("Semaine 1");
  await page.getByRole("option", { name: /^Semaine 1 · du / }).click();
  await expect(page).toHaveURL(/semaine=1/);
  await expect(moved(1)).toBeVisible();
  await expect(moved(2)).toHaveCount(0);
  await expect(history.getByTestId("historique-total")).toHaveText("1 mouvement(s)");

  // Dates chosen after the week take over: the last three days.
  await filters.getByLabel("Du").fill(parisDate(-2));
  await filters.getByLabel("Au").fill(parisDate());
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/du=.*&au=/);
  await expect(week).toHaveValue("");
  await expect(moved(2)).toBeVisible();
  await expect(moved(1)).toHaveCount(0);
});
