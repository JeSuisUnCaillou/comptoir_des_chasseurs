import postgres from "postgres";
import { hashPassword } from "../lib/auth/password";
import { GERANT } from "./helpers";

/** Resets the test database and seeds the gérant used by the tests. */
export default async function globalSetup() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL est requis pour les tests e2e.");
  // The tests wipe the database: only ever run them against a test one.
  if (!new URL(url).pathname.includes("test")) {
    throw new Error(`Les tests e2e vident la base : ${new URL(url).pathname} n'est pas une base de test.`);
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    // The bards and their songs, whose files the fake storage forgot when it stopped.
    await sql`truncate bards restart identity cascade`;
    // A later run on the same CI machine (.github/workflows/ci.yml) keeps what the first one made:
    // the width sweep needs the dozens of members, sales and parchments of the other tests.
    if (process.env.E2E_KEEP_DATA === "1") return;
    // The gérant is the super admin, as the first gérant of a real comptoir.
    // Members and everything they recorded go; the seeded price grid stays.
    await sql`truncate members restart identity cascade`;
    await sql`delete from member_titles`;
    await sql`update products set stock = 0`;
    // The État des stocks of every shop: the tests write their own lines.
    await sql`delete from stock_targets`;
    // Shops other than the first are made by the tests: they go with what they sell.
    await sql`delete from suppliers where shop_id <> 1`;
    await sql`delete from products where shop_id <> 1`;
    await sql`delete from privileged_groups where shop_id <> 1`;
    await sql`delete from product_categories where shop_id <> 1`;
    await sql`delete from settings where shop_id <> 1`;
    await sql`delete from shop_maps where shop_id <> 1 or builtin is null`;
    await sql`delete from map_creatures where shop_id <> 1`;
    await sql`delete from shop_logos where shop_id <> 1`;
    await sql`delete from shops where id <> 1`;
    await sql`
      with gerant as (
        insert into members (username, name, password_hash, super_admin)
        values (${GERANT.username}, ${GERANT.name}, ${await hashPassword(GERANT.password)}, true)
        returning id
      )
      insert into shop_members (shop_id, member_id, role) select 1, id, 'gerant' from gerant`;
  } finally {
    await sql.end();
  }
}
