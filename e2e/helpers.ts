import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { addDays } from "../lib/dates";
import { hashPassword } from "../lib/auth/password";

/** An error message on the page, without the route announcer Next adds to every page. */
export const ALERT = "[role=alert]:not(#__next-route-announcer__)";

export const GERANT = { username: "lomone", password: "lomone-secret", name: "Lomone" };

/** Address of the comptoir, the first shop, which the tests drive. */
export const COMPTOIR = "/le-comptoir-des-chasseurs";

/** A gérant opens a merchandise's form by the pencil of its line on the Marchandises page. */
export async function openProductForm(page: Page, name: string) {
  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(name);
  await page.getByTestId(`stock-${name}`).getByRole("link", { name: `Modifier ${name}` }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

/** Signs in through the real sign-in form, into the comptoir. */
export async function loginAs(page: Page, username: string, password: string) {
  await page.goto(`/connexion?suite=${encodeURIComponent(COMPTOIR)}`);
  await page.getByLabel("Identifiant").fill(username);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Grand livre" })).toBeVisible();
}

export function loginAsGerant(page: Page) {
  return loginAs(page, GERANT.username, GERANT.password);
}

/**
 * Picks a product in a product field by typing its name: "Article ou
 * marchandise" on a sale or purchase form, "Marchandise" on a stock movement.
 */
export async function pickProduct(form: Locator, name: string, label = "Marchandise") {
  const box = form.getByRole("combobox", { name: label, exact: true });
  await box.fill(name);
  await form.getByRole("option", { name, exact: true }).click();
  await expect(box).toHaveValue(name);
}

/** Narrows a filtered list (registre, historique du stock) to a member, typed in the "Employé" field; "Tous" lifts it. */
export async function pickMember(scope: Locator, name: string) {
  const box = scope.getByRole("combobox", { name: "Employé", exact: true });
  await box.fill(name);
  await scope.getByRole("listbox", { name: "Membres" }).getByRole("option", { name, exact: true }).click();
  await expect(box).toHaveValue(name);
}

/**
 * Copies a filled line of a form `copies` times right after it, as a page that
 * skipped its own limit on lines would send them: to see the server refuse.
 */
export async function copyLine(line: Locator, copies: number) {
  await line.evaluate((el, n) => {
    for (let i = 0; i < n; i++) el.after(el.cloneNode(true));
  }, copies);
}

/** The super admin opens a shop from Mes boutiques and lands on its Grand livre; its address is returned. */
export async function openShop(page: Page, name: string) {
  await loginAsGerant(page);
  await page.getByRole("link", { name: "Changer de boutique" }).click();
  const section = page.getByRole("region", { name: "Ouvrir une boutique", exact: true });
  await section.getByLabel("Nom de la boutique").fill(name);
  await section.getByRole("button", { name: "Ouvrir la boutique" }).click();
  await expect(page.getByTestId("shop-name")).toHaveText(name);
  return new URL(page.url()).pathname;
}

/** A name unique to this test run, so parallel tests don't collide. */
export function uniqueName(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Creates a member of the first shop (the one the app shows) straight in the database. */
export async function createMember(
  username: string,
  password: string,
  role: "gerant" | "employe" | "desactive" = "employe",
  name = username,
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      with member as (
        insert into members (username, name, password_hash)
        values (${username.toLowerCase()}, ${name}, ${await hashPassword(password)})
        returning id
      )
      insert into shop_members (shop_id, member_id, role)
      select (select min(id) from shops), id, ${role} from member`;
  } finally {
    await sql.end();
  }
}

/** Makes a gérant the super admin, straight in the database. */
export async function makeSuperAdmin(username: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`update members set super_admin = true where username = ${username.toLowerCase()}`;
  } finally {
    await sql.end();
  }
}

/** Opens the page « Modifier » of a member, from their row of Membres. */
export async function openAccount(page: Page, username: string) {
  const row = await memberRow(page, username);
  await row.getByRole("link", { name: "Modifier" }).click();
  await expect(page.getByText(`Identifiant : ${username.toLowerCase()}`)).toBeVisible();
}

/** A member's id, read in the database: for the pages whose address holds it. */
export async function memberId(username: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [row] = await sql<{ id: number }[]>`select id from members where username = ${username.toLowerCase()}`;
    return row.id;
  } finally {
    await sql.end();
  }
}

/** Changes a member's role in the first shop straight in the database. */
export async function setRole(username: string, role: "gerant" | "employe" | "desactive") {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      update shop_members set role = ${role}
      where shop_id = (select min(id) from shops)
        and member_id = (select id from members where username = ${username.toLowerCase()})`;
  } finally {
    await sql.end();
  }
}

/** Gives a member a title of the first shop, created there if it is not yet, straight in the database. */
export async function giveTitle(username: string, title: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into member_titles (shop_id, name) values ((select min(id) from shops), ${title})
      on conflict (shop_id, name) do nothing`;
    await sql`
      update shop_members set title_id = (
        select id from member_titles where shop_id = shop_members.shop_id and name = ${title}
      )
      where shop_id = (select min(id) from shops)
        and member_id = (select id from members where username = ${username.toLowerCase()})`;
  } finally {
    await sql.end();
  }
}

export async function newEmployeePage(browser: Browser, prefix: string) {
  const username = uniqueName(prefix).toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, username, "mot-de-passe");
  return { page, username };
}

/** Creates a product straight in the database, with its tariff and stock. */
export async function createProduct(
  name: string,
  {
    buyPrice = 2,
    sellPrice = 3,
    stock = 0,
    unit = "peau",
    category = "Peaux",
    leather = false,
    buyQty = 1,
    bulkMin = null,
    bulkPrice = null,
    bulkQty = 1,
    archived = false,
  }: {
    /** null: no price, the product is "sans tarif" on that side. */
    buyPrice?: number | null;
    sellPrice?: number | null;
    stock?: number;
    unit?: string;
    /** One of the comptoir's categories (migration 0016), by name. */
    category?: "Peaux" | "Viandes et venaison" | "Autres ressources" | "Composants alchimiques";
    /** The leather: the blacksmith buys it, the Inventaire counts it apart. */
    leather?: boolean;
    /** The buy price is for this many units. */
    buyQty?: number;
    /** Wholesale: from bulkMin units, sold at bulkPrice per bulkQty units. */
    bulkMin?: number | null;
    bulkPrice?: number | null;
    bulkQty?: number;
    /** No longer used: out of the choices, kept where it already is. */
    archived?: boolean;
  } = {},
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into products (shop_id, name, category_id, leather, unit, stock, buy_price, sell_price, buy_qty, bulk_min, bulk_price, bulk_qty, archived)
      select 1, ${name}, id, ${leather}, ${unit}, ${stock}, ${buyPrice}, ${sellPrice}, ${buyQty}, ${bulkMin}, ${bulkPrice}, ${bulkQty}, ${archived}
      from product_categories where shop_id = 1 and name = ${category}`;
  } finally {
    await sql.end();
  }
}

/** The comptoir's privileged group, made by its migration. */
export const CITIZENS = "Citoyens d'Estemarche";

/** Gives a product of the comptoir a privileged group's buyback price, straight in the database. */
export async function setPrivilegedPrice(product: string, price: number, group = CITIZENS) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into privileged_prices (product_id, group_id, buy_price)
      select p.id, g.id, ${price} from products p
      join privileged_groups g on g.shop_id = p.shop_id and g.name = ${group}
      where p.shop_id = 1 and p.name = ${product}
      on conflict (product_id, group_id) do update set buy_price = excluded.buy_price`;
  } finally {
    await sql.end();
  }
}

/**
 * Writes `n` off-stock sales (or buybacks) by a member straight in the
 * database, dated yesterday so they never push other tests' fresh lines off
 * the first page.
 */
export async function createTransactions(
  username: string,
  n: number,
  {
    at = "now() - interval '1 day'",
    amount = 1,
    label = "Article de test",
    kind = "vente" as "vente" | "rachat" | "entree" | "sortie",
  } = {},
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at)
      select 1, ${kind}::transaction_kind, ${label} || ' ' || i, 1, ${amount}, m.id, ${sql.unsafe(at)}
      from generate_series(1, ${n}::int) as i, members m
      where m.username = ${username.toLowerCase()}`;
  } finally {
    await sql.end();
  }
}

/**
 * A Mouvement de stock by a member straight in the database, as the form
 * writes it: its movements share one instant, and the stock moves with them.
 */
export async function createStockMovement(username: string, lines: [product: string, delta: number][], reason: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      for (const [product, delta] of lines) {
        await tx`
          with moved as (
            update products set stock = stock + ${delta} where shop_id = 1 and name = ${product} returning id, stock
          )
          insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, created_at)
          select 1, moved.id, ${delta}, moved.stock, m.id, ${reason}, now()
          from moved, members m where m.username = ${username.toLowerCase()}`;
      }
    });
  } finally {
    await sql.end();
  }
}

/**
 * Pins `n` parchments by a member straight in the database, dated yesterday so
 * they never push other tests' fresh ones off the first page. They go on the
 * comptoir's board, or on the board of the shop at `shopPath` (`openShop`).
 */
export async function createAnnouncements(username: string, n: number, title = "Annonce de test", body?: string, shopPath?: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const slug = shopPath?.split("/")[1] ?? null;
    await sql`
      insert into announcements (shop_id, title, body, member_id, created_at)
      select coalesce((select id from shops where slug = ${slug}), 1), ${title} || ' ' || i, coalesce(${body ?? null}, 'Texte ' || i), m.id,
        now() - interval '1 day' - i * interval '1 minute'
      from generate_series(1, ${n}::int) as i, members m
      where m.username = ${username.toLowerCase()}`;
  } finally {
    await sql.end();
  }
}

/**
 * Opens the Membres page on which a member's row is, and returns the row: the
 * accounts are paginated and sorted by name, and the other tests' members can
 * push any row past the first page. While the pages are read one by one, the
 * accounts other tests deactivate, rename or demote can move the row back onto
 * a page already read (#727): a scan that misses it starts again from page 1.
 */
export async function memberRow(page: Page, username: string) {
  for (let scan = 1; ; scan++) {
    const row = await scanMemberPages(page, username);
    if (row) return row;
    if (scan === 3) throw new Error(`Aucun compte « ${username} » dans Membres.`);
  }
}

async function scanMemberPages(page: Page, username: string) {
  const row = page.getByTestId(`member-${username.toLowerCase()}`);
  const next = page.getByRole("navigation", { name: "Pages des comptes" }).getByRole("link", { name: "Suivant" });
  for (let n = 1; ; n++) {
    await page.goto(`/membres?page=${n}`);
    await expect(page.getByRole("region", { name: "Comptes", exact: true })).toBeVisible();
    if ((await row.count()) > 0) return row;
    if ((await next.count()) > 0) continue;
    // Not among the active accounts: maybe in the folded table of the deactivated ones.
    if ((await openDeactivated(page)) && (await row.count()) > 0) return row;
    return null;
  }
}

/** Unfolds the table of the deactivated accounts on the Membres page, if it has one. */
export async function openDeactivated(page: Page) {
  // The page streams in behind its loading screen, in a hidden block that React reveals a little
  // after `load` (#646): wait for the list of the accounts, revealed with the table, before asking.
  await expect(page.getByRole("region", { name: "Comptes", exact: true })).toBeVisible();
  const toggle = page.getByRole("region", { name: "Comptes désactivés" }).getByRole("button", { name: /^\d+ désactivés?$/ });
  if ((await toggle.count()) === 0) return false;
  // React replays a press made before hydration, so pressing again could fold the table back (#641):
  // wait until React has hydrated the button (it then carries its props), and press once.
  await expect.poll(() => toggle.evaluate((el) => Object.keys(el).some((k) => k.startsWith("__reactProps")))).toBe(true);
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  return true;
}

/**
 * Drags an item by its handle onto the top of another, moving the mouse in
 * small steps as a hand would: the list only reorders while the pointer moves.
 */
export async function dragAbove(page: Page, handle: Locator, target: Locator) {
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + 2, { steps: 12 });
  await page.mouse.up();
  // dnd-kit swallows every click for 50 ms after a drop (its timer is set on
  // the mouse up): a timer queued now runs after its own, once clicks count again.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 50)));
}

/** Writes a contract and its lines straight in the database: [product name, quantity]. */
export async function createContract(
  name: string,
  lines: [string, number][],
  { dueOn = null as string | null, price = null as number | null, author = null as string | null } = {},
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id }] = await sql`
      insert into contracts (shop_id, name, due_on, price, member_id)
      values (1, ${name}, ${dueOn}, ${price},
        coalesce((select id from members where username = ${author}), (select min(id) from members)))
      returning id`;
    for (const [product, quantity] of lines) {
      await sql`
        insert into contract_lines (contract_id, product_id, quantity)
        select ${id}, id, ${quantity} from products where shop_id = 1 and name = ${product}`;
    }
    return id as number;
  } finally {
    await sql.end();
  }
}

/**
 * Adds lines to the comptoir's État des stocks straight in the database:
 * [names of the products it counts together, stock wanted].
 */
export async function createStockTargets(lines: [string[], number][]) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    for (const [products, quantity] of lines) {
      const [{ id }] = await sql`insert into stock_targets (shop_id, quantity) values (1, ${quantity}) returning id`;
      for (const [position, product] of products.entries()) {
        await sql`
          insert into stock_target_products (target_id, product_id, position)
          select ${id}, id, ${position} from products where shop_id = 1 and name = ${product}`;
      }
    }
  } finally {
    await sql.end();
  }
}

/**
 * Writes a recipe straight in the database, [product name, quantity] taken and
 * made (it goes by its first product); with `startedBy`, also a fabrication of
 * it under way by that member (without its stock movements). Returns the recipe's id.
 */
export async function createRecipe(
  inputs: [string, number][],
  outputs: [string, number][],
  { startedBy = null as string | null, times = 1 } = {},
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id }] = await sql`
      insert into recipes (shop_id, member_id) values (1, (select min(id) from members)) returning id`;
    for (const [output, lines] of [[false, inputs], [true, outputs]] as const) {
      for (const [product, quantity] of lines) {
        await sql`
          insert into recipe_lines (recipe_id, product_id, quantity, output)
          select ${id}, id, ${quantity}, ${output} from products where shop_id = 1 and name = ${product}`;
      }
    }
    if (startedBy) {
      const [fabrication] = await sql`
        insert into fabrications (shop_id, recipe_id, name, times, member_id)
        select 1, ${id}, ${outputs[0][0]}, ${times}, id from members where username = ${startedBy.toLowerCase()}
        returning id`;
      for (const [product, quantity] of outputs) {
        await sql`
          insert into fabrication_products (fabrication_id, product_id, quantity)
          select ${fabrication.id}, id, ${quantity * times} from products where shop_id = 1 and name = ${product}`;
      }
    }
    return id as number;
  } finally {
    await sql.end();
  }
}

/** The image of a map drawn for the tests (no game's map): 1600 × 1100 pixels. */
export const MAP_IMAGE = "e2e/fixtures/carte.jpg";

/** Adds a map to the comptoir straight in the database, with the test image; returns its id. */
export async function createMap(name: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [map] = await sql`
      insert into shop_maps (shop_id, name, content_type, data, width, height)
      values (1, ${name}, 'image/jpeg', ${readFileSync(MAP_IMAGE)}, 1600, 1100)
      returning id`;
    return map.id as number;
  } finally {
    await sql.end();
  }
}

/** Puts points on a map of the comptoir straight in the database: [name, the comptoir's creature named so or null, x, y]. */
export async function createMapPoints(username: string, mapId: number, points: [string, string | null, number, number, string?][]) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    for (const [name, creature, x, y, place = null] of points) {
      await sql`
        insert into map_points (shop_id, map_id, name, creature_id, place, x, y, member_id)
        select 1, ${mapId}, ${name}, (select id from map_creatures where shop_id = 1 and name = ${creature}), ${place}, ${x}, ${y}, m.id
        from members m where m.username = ${username.toLowerCase()}`;
    }
  } finally {
    await sql.end();
  }
}

/** Lists creatures in a place of the comptoir's maps, named `place`, straight in the database: [the creature named so, how many]. */
export async function createMapDwellers(place: string, dwellers: [string, number | null][]) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    for (const [creature, quantity] of dwellers) {
      await sql`
        insert into map_point_creatures (point_id, creature_id, quantity)
        select p.id, c.id, ${quantity} from map_points p, map_creatures c
        where p.shop_id = 1 and p.name = ${place} and c.shop_id = 1 and c.name = ${creature}`;
    }
  } finally {
    await sql.end();
  }
}

/**
 * Delivers a contract from its card or its page (`scope`): a contract ready to
 * deliver has its merchandises taken first (« Prendre »), the only button it
 * shows; one short of stock or already taken is delivered at once.
 */
export async function deliverContract(scope: Page | Locator, page: Page) {
  const take = scope.getByRole("button", { name: /^Prendre les marchandises/ });
  const deliver = scope.getByRole("button", { name: /^Livrer les marchandises/ });
  await expect(take.or(deliver)).toBeVisible();
  if (await take.isVisible()) {
    await take.click();
    await expect(scope.getByRole("button", { name: /^Reposer les marchandises/ })).toBeVisible();
  }
  page.once("dialog", (dialog) => dialog.accept());
  await deliver.click();
}

/** A day in Paris, `offset` days from today, as the date fields want it. */
export function parisDate(offset = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
}

export { addDays } from "../lib/dates";

/** The Monday of the Paris week holding `day` ("YYYY-MM-DD"), today's by default. */
export function mondayOf(day = parisDate()) {
  return addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
}

/** The Monday of the Paris week `weeksAgo` weeks before this one: 0 for this week's. */
export function parisMonday(weeksAgo = 0) {
  return addDays(mondayOf(), -7 * weeksAgo);
}

/** The instant of a Paris wall clock, `day` at `time` ("HH:MM"), for the database. */
export function parisInstant(day: string, time = "12:00") {
  const wall = Date.parse(`${day}T${time}:00Z`);
  // Paris is UTC+1 or UTC+2: the offset is what the wall clock shows there, minus UTC.
  const offset = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Paris",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(t))
        .map((part) => [part.type, part.value]),
    );
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - t;
  };
  return new Date(wall - offset(wall - offset(wall)));
}

/** « du 7 au 13 décembre 2026 », the days of the week starting on `monday`, as a week's title writes them. */
export function weekSpan(monday: string) {
  const sunday = addDays(monday, 6);
  const at = (day: string) => new Date(`${day}T12:00:00Z`);
  const parts =
    monday.slice(0, 4) !== sunday.slice(0, 4) ? "year" : monday.slice(0, 7) !== sunday.slice(0, 7) ? "month" : "day";
  const options: Intl.DateTimeFormatOptions = { day: "numeric", timeZone: "UTC" };
  if (parts !== "day") options.month = "long";
  if (parts === "year") options.year = "numeric";
  const full = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `du ${new Intl.DateTimeFormat("fr-FR", options).format(at(monday))} au ${full.format(at(sunday))}`;
}

/** A week's title, its number unknown: « Semaine 12 · du 7 au 13 décembre 2026 » for the week starting on `monday`. */
export function weekTitle(monday: string) {
  return new RegExp(`^Semaine \\d+ · ${weekSpan(monday)}$`);
}
