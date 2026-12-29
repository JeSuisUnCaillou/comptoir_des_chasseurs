import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { addDays, openShop, parisInstant, parisMonday, uniqueName, weekTitle } from "./helpers";

test("une semaine s'ouvre sur ses écritures dans le registre", async ({ page }) => {
  // A shop of its own: its week 1 is last week, its week 2 this one.
  const shop = await openShop(page, uniqueName("Hutte du détail"));
  const slug = shop.split("/")[1];
  const [lastWeek, thisWeek] = [uniqueName("Peau de la semaine passée"), uniqueName("Peau de cette semaine")];
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId }] = await sql<{ id: number }[]>`select id from shops where slug = ${slug}`;
    const [{ member_id: memberId }] = await sql<{ member_id: number }[]>`
      select member_id from shop_members where shop_id = ${shopId} limit 1`;
    const sale = (label: string, at: Date) => sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at)
      values (${shopId}, 'vente', ${label}, 1, 200, ${memberId}, ${at})`;
    await sale(lastWeek, parisInstant(addDays(parisMonday(1), 2)));
    await sale(thisWeek, new Date(Date.now() - 60_000));
  } finally {
    await sql.end();
  }

  await page.goto(`/${slug}/semaines`);
  // Anywhere on the card, not only its title.
  const card = page.getByRole("article", { name: weekTitle(parisMonday(1)) });
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/achat-vente\\?semaine=1$`));
  await expect(page.getByRole("combobox", { name: "Semaine" })).toHaveValue(weekTitle(parisMonday(1)));
  await expect(page.getByText(lastWeek)).toBeVisible();
  await expect(page.getByText(thisWeek)).toHaveCount(0);

  // The week still going, by its title.
  await page.goBack();
  await page.getByRole("link", { name: weekTitle(parisMonday(0)) }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/achat-vente\\?semaine=2$`));
  await expect(page.getByText(thisWeek)).toBeVisible();
  await expect(page.getByText(lastWeek)).toHaveCount(0);
});
