import { expect, type Page } from "@playwright/test";
import { copyFileSync, mkdtempSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import postgres from "postgres";
import { GERANT, uniqueName } from "./helpers";

// A shop of its own and screenshots of the game given as the game saves them:
// for the pages that read screenshots (Régulariser le stock, Déposer par captures).

/**
 * A shop of its own, so that its merchandises can bear the game's names
 * without other tests touching their stock; `employee` joins it as an
 * employee. Returns its address.
 */
export async function shopWithStock(stock: Record<string, number>, aliases: Record<string, string> = {}, employee?: string) {
  const name = uniqueName("Coffre");
  const slug = name.toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [shop] = await sql`insert into shops (name, slug) values (${name}, ${slug}) returning id`;
    await sql`
      insert into shop_members (shop_id, member_id, role)
      select ${shop.id}, id, 'gerant' from members where username = ${GERANT.username}`;
    if (employee) {
      await sql`
        insert into shop_members (shop_id, member_id, role)
        select ${shop.id}, id, 'employe' from members where username = ${employee}`;
    }
    const [category] = await sql`
      insert into product_categories (shop_id, name, hides) values (${shop.id}, 'Peaux', true) returning id`;
    for (const [product, units] of Object.entries(stock)) {
      await sql`
        insert into products (shop_id, name, category_id, unit, stock)
        values (${shop.id}, ${product}, ${category.id}, 'peau', ${units})`;
    }
    // Names of the game the shop retained before, as the app writes them: normalized.
    for (const [name, product] of Object.entries(aliases)) {
      await sql`
        insert into product_aliases (shop_id, name, product_id)
        select ${shop.id}, ${name}, id from products where shop_id = ${shop.id} and name = ${product}`;
    }
  } finally {
    await sql.end();
  }
  return `/${slug}`;
}

/** Gives the screenshots, saved a minute apart in the order given, as the game would; `names` renames them; `label` is the file field. */
export async function upload(page: Page, files: string[], names?: string[], label = "Captures du coffre") {
  const dir = mkdtempSync(join(tmpdir(), "coffre-"));
  const start = Date.now() / 1000 - files.length * 60;
  const copies = files.map((file, i) => {
    const copy = join(dir, names?.[i] ?? basename(file));
    copyFileSync(file, copy);
    utimesSync(copy, start + i * 60, start + i * 60);
    return copy;
  });
  const field = page.getByLabel(label);
  await expect(field).toBeEnabled();
  await field.setInputFiles(copies);
}

