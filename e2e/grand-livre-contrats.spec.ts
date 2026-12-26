import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { openShop, parisInstant, parisMonday, uniqueName } from "./helpers";

test("sur ordinateur, le Grand livre complète ses contrats en cours par les derniers livrés de la semaine, jusqu'à trois", async ({ page }) => {
  // A shop of its own: no other test writes contracts to it.
  const shop = await openShop(page, uniqueName("Comptoir des contrats"));
  const open = uniqueName("Commande en cours");
  const first = uniqueName("Livrée lundi tôt");
  const second = uniqueName("Livrée lundi");
  const last = uniqueName("Livrée en dernier");
  const lastWeek = uniqueName("Livrée la semaine passée");
  const monday = parisMonday();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  let shopId = 0;
  try {
    [{ id: shopId }] = await sql`select id from shops where slug = ${shop.slice(1)}`;
    // Opened weeks ago, so this week starts on Monday.
    await sql`update shops set created_at = ${parisInstant(parisMonday(3))} where id = ${shopId}`;
    const write = (name: string, createdAt: Date, deliveredAt: Date | null) => sql`
      insert into contracts (shop_id, name, member_id, created_at, delivered_at)
      values (${shopId}, ${name}, (select min(id) from members), ${createdAt}, ${deliveredAt})`;
    // Delivered without a sale: paid.
    await write(open, new Date(), null);
    await write(lastWeek, parisInstant(parisMonday(1), "10:00"), parisInstant(parisMonday(1), "11:00"));
    await write(first, parisInstant(parisMonday(1), "10:00"), parisInstant(monday, "00:10"));
    await write(second, parisInstant(monday, "00:05"), parisInstant(monday, "00:20"));
    await write(last, parisInstant(monday, "00:05"), parisInstant(monday, "00:30"));
  } finally {
    await sql.end();
  }

  await page.goto(shop);
  const contracts = page.getByRole("region", { name: "Contrats" });
  await expect(contracts.getByRole("heading", { name: "Contrats", level: 2 })).toBeVisible();
  // The open one first, then the last two delivered this week.
  await expect(contracts.getByRole("article")).toHaveCount(3);
  const names = await contracts.getByRole("article").evaluateAll((cards) => cards.map((c) => c.getAttribute("aria-label")));
  expect(names).toEqual([open, last, second]);
  await expect(contracts.getByRole("article", { name: open, exact: true })).toContainText("En cours");
  const paid = contracts.getByRole("article", { name: last, exact: true });
  await expect(paid).toContainText("Payé");
  await expect(paid.getByRole("link", { name: /Dupliquer/ })).toBeVisible();
  // Over, a paid one is greyed out; back in colour when one of its buttons has the focus.
  await expect(paid).toHaveCSS("opacity", "0.55");
  await expect(paid).toHaveCSS("filter", "grayscale(1)");
  await expect(contracts.getByRole("article", { name: open, exact: true })).toHaveCSS("opacity", "1");
  await paid.getByRole("link", { name: /Dupliquer/ }).focus();
  await expect(paid).toHaveCSS("opacity", "1");
  await paid.getByRole("link", { name: /Dupliquer/ }).blur();
  await expect(paid).toHaveCSS("opacity", "0.55");
  await paid.hover();
  await expect(paid).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(contracts.getByRole("article", { name: first, exact: true })).toHaveCount(0);
  await expect(contracts.getByRole("article", { name: lastWeek, exact: true })).toHaveCount(0);

  // On a phone, the open ones only.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(contracts.getByRole("article", { name: open, exact: true })).toBeVisible();
  await expect(contracts.getByRole("article")).toHaveCount(1);
  await page.setViewportSize(size);
  await expect(contracts.getByRole("article")).toHaveCount(3);

  // Four open: only them.
  const more = [uniqueName("Deuxième en cours"), uniqueName("Troisième en cours"), uniqueName("Quatrième en cours")];
  const db = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    for (const name of more) {
      await db`insert into contracts (shop_id, name, member_id) values (${shopId}, ${name}, (select min(id) from members))`;
    }
  } finally {
    await db.end();
  }
  await page.reload();
  await expect(contracts.getByRole("article")).toHaveCount(4);
  await expect(contracts.getByText("Payé", { exact: true })).toHaveCount(0);

  // None open: the section on a computer only.
  const db2 = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await db2`update contracts set delivered_at = now() where shop_id = ${shopId} and delivered_at is null`;
  } finally {
    await db2.end();
  }
  await page.reload();
  await expect(contracts.getByRole("article")).toHaveCount(3);
  await expect(contracts.getByText("En cours", { exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(contracts).toBeHidden();
  await expect(page.getByRole("heading", { name: "Contrats", level: 2 })).toBeHidden();
});
