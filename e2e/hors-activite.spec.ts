import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { openShop, uniqueName } from "./helpers";

test("une marchandise hors activité ne compte ni dans l'activité d'un membre ni dans ses barres", async ({ page }) => {
  // A shop of its own, so that no other test changes its totals.
  const shop = await openShop(page, uniqueName("Hutte des flèches"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("archer").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  let arrows: number;
  try {
    const [{ id: shopId }] = await sql<{ id: number }[]>`select id from shops where slug = ${slug}`;
    const [{ id: category }] = await sql<{ id: number }[]>`
      insert into product_categories (shop_id, name) values (${shopId}, 'Divers') returning id`;
    const product = async (name: string) => {
      const [{ id }] = await sql<{ id: number }[]>`
        insert into products (shop_id, name, category_id, buy_price, sell_price, stock)
        values (${shopId}, ${name}, ${category}, 1, 2, 1000) returning id`;
      return id;
    };
    const hides = await product("Peau de loup");
    arrows = await product("Flèches");
    const member = async (n: number) => {
      const [{ id }] = await sql<{ id: number }[]>`
        with member as (
          insert into members (username, name, password_hash) values (${`${tag}-${n}`}, ${`${tag} ${n}`}, 'x') returning id
        )
        insert into shop_members (shop_id, member_id, role) select ${shopId}, id, 'employe' from member returning member_id as id`;
      return id;
    };
    const first = await member(1);
    const second = await member(2);
    const line = (memberId: number, productId: number, label: string, kind: string, amount: number) => sql`
      insert into transactions (shop_id, kind, product_id, label, quantity, amount, member_id)
      values (${shopId}, ${kind}::transaction_kind, ${productId}, ${label}, 1, ${amount}, ${memberId})`;
    const move = (memberId: number, productId: number, delta: number, reason: string) => sql`
      insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason)
      values (${shopId}, ${productId}, ${delta}, 1000, ${memberId}, ${reason})`;
    await line(first, hides, "Peau de loup", "vente", 100);
    await line(second, hides, "Peau de loup", "vente", 100);
    await line(second, hides, "Peau de loup", "rachat", 40);
    await move(first, hides, 1, "Chasse");
    await move(second, hides, 1, "Chasse");
    // The arrows: bought by the first hunter, put in and taken out by hand.
    await line(first, arrows, "Flèches", "vente", 900);
    await line(first, arrows, "Flèches", "rachat", 60);
    await move(first, arrows, 500, "Flèches fabriquées");
    await move(first, arrows, -360, "Mes flèches de la semaine");
  } finally {
    await sql.end();
  }

  // Counted as any other merchandise, until a gérant sets it outside the members' activity.
  await page.goto(`/${slug}/membres`);
  const part = (n: number) => page.getByTestId(`member-${tag}-${n}`).getByRole("img");
  await expect(part(1)).toHaveAccessibleName("Sa part : 91 % des ventes, 60 % des achats, 100 % des mises en stock");

  await page.goto(`/${slug}/marchandises/${arrows}`);
  const box = page.getByRole("checkbox", { name: "Hors activité des membres" });
  await expect(box).not.toBeChecked();
  await box.check();
  await page.getByRole("button", { name: "Enregistrer la marchandise" }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/marchandises$`));
  await page.goto(`/${slug}/marchandises/${arrows}`);
  await expect(page.getByRole("checkbox", { name: "Hors activité des membres" })).toBeChecked();

  // On Membres, the arrows count for nobody.
  await page.goto(`/${slug}/membres`);
  await expect(part(1)).toHaveAccessibleName("Sa part : 50 % des ventes, 0 % des achats, 50 % des mises en stock");
  await expect(part(2)).toHaveAccessibleName("Sa part : 50 % des ventes, 100 % des achats, 50 % des mises en stock");

  // Nor in the hunter's totals, though their lines are listed, marked.
  await page.getByTestId(`member-${tag}-1`).getByRole("link", { name: "Activité" }).click();
  await expect(page.getByTestId("total-ventes").locator(".stat-value")).toHaveText("+100 septims");
  await expect(page.getByTestId("total-achats").locator(".stat-value")).toHaveText("0 septim");
  await expect(page.getByTestId("bilan-caisse").locator(".stat-value")).toHaveText("+100 septims");
  await expect(page.getByTestId("total-inventaire")).toContainText("(+1 / −0)");
  const marked = page.getByRole("row").filter({ hasText: "Hors activité" });
  await expect(marked).toHaveCount(4);
  await expect(marked.filter({ hasText: "Mes flèches de la semaine" })).toHaveCount(1);
  await expect(page.getByRole("row").filter({ hasText: "Peau de loup" }).filter({ hasText: "Hors activité" })).toHaveCount(0);
});
