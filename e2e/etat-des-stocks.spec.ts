import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { hashPassword } from "../lib/auth/password";
import { dragAbove, loginAs, openShop, pickProduct, uniqueName } from "./helpers";

function newLine(page: Page, n: number) {
  return page.getByRole("group", { name: `Marchandise ${n}`, exact: true });
}

test("les gérants choisissent ce que suit l'état des stocks du Grand livre : ce qu'il faut racheter, ou plus", async ({ page, browser }) => {
  // A shop of its own: its État des stocks is the whole shop's.
  const shop = await openShop(page, uniqueName("Comptoir des stocks"));
  const plain = uniqueName("Smilodon");
  const snow = uniqueName("Smilodon des Neiges");
  const wolf = uniqueName("Peau de loup");
  const employee = uniqueName("ysolda").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId }] = await sql`select id from shops where slug = ${shop.slice(1)}`;
    const [{ id: categoryId }] = await sql`
      insert into product_categories (shop_id, name) values (${shopId}, ${uniqueName("Peaux")}) returning id`;
    for (const [name, stock] of [[plain, 600], [snow, 400], [wolf, 80]] as const) {
      await sql`insert into products (shop_id, name, category_id, unit, stock) values (${shopId}, ${name}, ${categoryId}, 'peau', ${stock})`;
    }
    await sql`
      with member as (
        insert into members (username, name, password_hash) values (${employee}, ${employee}, ${await hashPassword("mot-de-passe")})
        returning id
      )
      insert into shop_members (shop_id, member_id, role) select ${shopId}, id, 'employe' from member`;
  } finally {
    await sql.end();
  }

  // Empty, a gérant sees it to choose what it follows.
  // First in « Stocks et contrats », even without a contract.
  const card = page.getByRole("region", { name: "Stocks et contrats" }).getByRole("article", { name: "État des stocks" });
  await expect(card).toContainText("Aucune marchandise suivie.");
  await expect(card).toContainText("Un objectif à viser à peu près, pour garder des stocks sains.");
  await card.getByRole("link", { name: "Gérer" }).click();
  await expect(page.getByRole("heading", { name: "État des stocks", level: 1 })).toBeVisible();

  // Two merchandises counted together, and one alone.
  await pickProduct(newLine(page, 1), `${plain} (peau)`);
  await newLine(page, 1).getByRole("button", { name: "Accepter aussi" }).click();
  await pickProduct(newLine(page, 1), `${snow} (peau)`, "Ou");
  await newLine(page, 1).getByLabel("Stock voulu").fill("1569");
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 2), `${wolf} (peau)`);
  await newLine(page, 2).getByLabel("Stock voulu").fill("60");
  await page.getByRole("button", { name: "Enregistrer" }).click();

  // Back on the Grand livre: what to buy, and what no more.
  await expect(page.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();
  const smilodons = card.getByRole("listitem", { name: `${plain} ou ${snow}` });
  await expect(smilodons).toContainText("1 000 / 1 569 peaux");
  // Short of it, nothing more than the figures.
  await expect(smilodons).not.toContainText("racheter");
  await expect(smilodons).toContainText(`${plain} 600 · ${snow} 400`);
  const wolves = card.getByRole("listitem", { name: wolf });
  await expect(wolves).toContainText("80 / 60 peaux");
  await expect(wolves).toContainText("Ne plus en racheter");

  // The card keeps the order they were written in.
  const order = () => card.getByRole("listitem").evaluateAll((items) => items.map((i) => i.getAttribute("aria-label")));
  expect(await order()).toEqual([`${plain} ou ${snow}`, wolf]);

  // Its page keeps the lines in that order; a handle moves one, the card follows once saved.
  await card.getByRole("link", { name: "Gérer" }).click();
  await expect(newLine(page, 1).getByLabel("Stock voulu")).toHaveValue("1569");
  await expect(newLine(page, 2).getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${wolf} (peau)`);
  await page.getByRole("button", { name: "Déplacer la marchandise 2" }).press("ArrowUp");
  await expect(newLine(page, 1).getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${wolf} (peau)`);
  await expect(page.getByRole("button", { name: "Déplacer la marchandise 1" })).toBeFocused();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();
  await expect.poll(order).toEqual([wolf, `${plain} ou ${snow}`]);

  // Dragged with the mouse too: back as it was, until saved.
  await card.getByRole("link", { name: "Gérer" }).click();
  await expect(newLine(page, 1).getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${wolf} (peau)`);
  await dragAbove(page, page.getByRole("button", { name: "Déplacer la marchandise 2" }), newLine(page, 1));
  await expect(newLine(page, 2).getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${wolf} (peau)`);
  await dragAbove(page, page.getByRole("button", { name: "Déplacer la marchandise 2" }), newLine(page, 1));

  // A line taken off is no more followed, a merchandise on two lines is refused.
  await expect(newLine(page, 1).getByRole("combobox", { name: "Marchandise", exact: true })).toHaveValue(`${wolf} (peau)`);
  await expect(newLine(page, 2).getByLabel("Stock voulu")).toHaveValue("1569");
  await page.getByRole("button", { name: "Ajouter une marchandise" }).click();
  await pickProduct(newLine(page, 3), `${wolf} (peau)`);
  await newLine(page, 3).getByLabel("Stock voulu").fill("10");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Une marchandise est sur deux lignes." })).toBeVisible();
  await page.getByRole("button", { name: "Retirer la marchandise 3" }).click();
  await page.getByRole("button", { name: "Retirer la marchandise 1" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();
  await expect(card.getByRole("listitem")).toHaveCount(1);
  await expect(card.getByRole("listitem", { name: wolf })).toHaveCount(0);

  // An employee sees it, without « Gérer », and its page sends them back.
  const other = await (await browser.newContext()).newPage();
  await loginAs(other, employee, "mot-de-passe");
  await other.goto(shop);
  const seen = other.getByRole("article", { name: "État des stocks" });
  await expect(seen.getByRole("listitem", { name: `${plain} ou ${snow}` })).toContainText("1 000 / 1 569 peaux");
  await expect(seen.getByRole("link", { name: "Gérer" })).toHaveCount(0);
  await other.goto(`${shop}/etat-des-stocks`);
  await expect(other.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();

  // A merchandise archived since stays followed, and offered on its line: saving keeps it.
  const db = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await db`update products set archived = true where name = ${snow}`;
  } finally {
    await db.end();
  }
  await card.getByRole("link", { name: "Gérer" }).click();
  await expect(newLine(page, 1).getByRole("combobox", { name: "Ou", exact: true })).toHaveValue(`${snow} (peau)`);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();
  await expect(card.getByRole("listitem", { name: `${plain} ou ${snow}` })).toContainText("1 000 / 1 569 peaux");

  // Following nothing: the gérant still sees it, empty; the employee no more.
  await card.getByRole("link", { name: "Gérer" }).click();
  await page.getByRole("button", { name: "Retirer la marchandise 1" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();
  await expect(card).toContainText("Aucune marchandise suivie.");
  await other.reload();
  await expect(other.getByRole("heading", { name: "Grand livre", level: 1 })).toBeVisible();
  await expect(other.getByRole("article", { name: "État des stocks" })).toHaveCount(0);
});
