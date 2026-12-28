import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import {
  COMPTOIR,
  GERANT,
  addDays,
  createContract,
  createProduct,
  createTransactions,
  deliverContract,
  loginAsGerant,
  newEmployeePage,
  parisDate,
  parisInstant,
  parisMonday,
  uniqueName,
  weekSpan,
  weekTitle,
} from "./helpers";

// Declaring the end of the week changes the weeks of the whole comptoir.
test.describe.configure({ mode: "serial" });

async function withDb(run: (sql: postgres.Sql) => Promise<unknown>) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
}

/** Forgets every declared end of the week, as the tests found the comptoir. */
function noWeekEnd() {
  return withDb((sql) => sql`delete from week_ends where shop_id = 1`);
}

test.afterAll(noWeekEnd);

/** This week's Monday and last week's Sunday, Wednesday and Monday, "YYYY-MM-DD" in Paris. */
const monday = parisMonday(0);
const sunday = addDays(monday, -1);
const lastWednesday = addDays(parisMonday(1), 2);

/** A day as the dates of the Grand livre write it: « dimanche 13 décembre 2026 ». */
function fullDay(day: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

/** The large figure of a tile, in septims. */
async function amount(page: Page, id: string) {
  return Number(((await page.getByTestId(id).locator(".stat-value").textContent()) ?? "").replace(/[^\d−-]/g, "").replace("−", "-"));
}

/**
 * The comptoir's sales counted in its till between two instants: lines of
 * other tests, dated yesterday at this hour, fall between Sunday 22:00 and
 * midnight when the suite runs on a Monday evening.
 */
async function salesBetween(from: Date, to: Date) {
  let total = 0;
  await withDb(async (sql) => {
    const [row] = await sql<{ total: number }[]>`
      select coalesce(sum(amount), 0)::int as total from transactions
      where shop_id = 1 and kind = 'vente' and cancelled_at is null and not till_pending
        and created_at >= ${from} and created_at < ${to}`;
    total = row.total;
  });
  return total;
}

/** « Ventes depuis 3 jours », counting from `day` to today in Paris. */
function since(title: string, day: string) {
  const days = Math.round((Date.parse(`${parisDate()}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  return days <= 0 ? `${title} depuis aujourd'hui` : `${title} depuis ${days} jour${days >= 2 ? "s" : ""}`;
}

/** Opens the window, writes `value` in its field, and confirms. */
async function declareAt(page: Page, value: string) {
  const window = page.getByRole("dialog", { name: "Déclarer la fin de semaine" });
  await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
  // Reopened, the window no longer shows the last refusal.
  await expect(window.getByRole("alert")).toHaveCount(0);
  await window.getByLabel("Date et heure de la fin de semaine").fill(value);
  await window.getByRole("button", { name: "Confirmer" }).click();
}

test("sans déclaration, la semaine va du lundi au dimanche : ses chiffres repartent de zéro le lundi", async ({
  page,
  browser,
}) => {
  await noWeekEnd();
  const { page: employee, username } = await newEmployeePage(browser, "ysolda");
  // A sale last week: this week is not the shop's first.
  await createTransactions(username, 1, { amount: 4_000, at: `'${parisInstant(lastWednesday).toISOString()}'` });

  await loginAsGerant(page);
  const before = { week: await amount(page, "total-ventes"), treasury: await page.getByTestId("tresorerie-actuelle").textContent() };
  const total = (await page.getByTestId("total-ventes").locator(".stat-total").textContent()) ?? "";
  expect(total).toMatch(/ septims? depuis \d+ jours?$/);
  // The week going on, Monday to Sunday, counted since Monday.
  await expect(page.getByTestId("fin-de-semaine")).toHaveText(weekTitle(monday));
  for (const [id, title] of [
    ["total-ventes", "Ventes"],
    ["total-rachats", "Rachats"],
    ["solde-ventes-rachats", "Solde ventes − rachats"],
  ]) {
    await expect(page.getByTestId(id).locator(".stat-label")).toHaveText(since(title, monday));
  }

  // Another sale last week counts in the totals only; one of this week in both.
  await createTransactions(username, 1, { amount: 4_000, at: `'${parisInstant(lastWednesday).toISOString()}'` });
  await createTransactions(username, 1, { amount: 7, at: "now()" });
  await page.reload();
  await expect.poll(() => amount(page, "total-ventes")).toBe(before.week + 7);
  await expect(page.getByTestId("tresorerie-actuelle")).not.toHaveText(before.treasury!);

  // The employee sees the same figures, but cannot end the week.
  await employee.goto(COMPTOIR);
  await expect(employee.getByTestId("fin-de-semaine")).toHaveText(weekTitle(monday));
  await expect.poll(() => amount(employee, "total-ventes")).toBe(before.week + 7);
  await expect(employee.getByRole("button", { name: "Déclarer la fin de semaine" })).toHaveCount(0);

  // The totals count from the first line of the register: older than every test's.
  await createTransactions(username, 1, { amount: 1, at: "now() - interval '5000 days'" });
  await employee.reload();
  for (const id of ["total-ventes", "total-rachats", "solde-ventes-rachats"]) {
    await expect(employee.getByTestId(id).locator(".stat-total")).toHaveText(/ septims? depuis (4999|5000|5001) jours$/); // ±1 across a change of summer time
  }
});

test("un gérant déclare à quelle heure la semaine a fini le dimanche soir", async ({ page, browser }) => {
  await noWeekEnd();
  const { username } = await newEmployeePage(browser, "brelyna");
  // Sold on Sunday at 23:00, after the salaries: last week until the end is declared.
  await createTransactions(username, 1, { amount: 500, at: `'${parisInstant(sunday, "23:00").toISOString()}'` });
  await loginAsGerant(page);
  const before = await amount(page, "total-ventes");
  const window = page.getByRole("dialog", { name: "Déclarer la fin de semaine" });

  // The button opens a window asking when, now by default; cancelling declares nothing.
  await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
  await expect(window.getByLabel("Date et heure de la fin de semaine")).toHaveValue(new RegExp(`^${parisDate()}T\\d{2}:\\d{2}$`));
  await window.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(window).toBeHidden();

  // Not in the future, nor on a Wednesday.
  await declareAt(page, `${addDays(parisDate(), 1)}T22:00`);
  await expect(window.getByRole("alert")).toHaveText("La fin de semaine ne peut pas être dans le futur.");
  await window.getByRole("button", { name: "Annuler", exact: true }).click();
  await declareAt(page, `${lastWednesday}T22:00`);
  await expect(window.getByRole("alert")).toHaveText("La fin de semaine se déclare un dimanche, ou le lundi qui suit.");
  await window.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.getByTestId("fin-de-semaine")).toHaveText(weekTitle(monday));

  // Sunday at 22:00: this week starts there, and holds the sale of 23:00.
  // Its sale of 23:00, and any other between 22:00 and midnight.
  const evening = await salesBetween(parisInstant(sunday, "22:00"), parisInstant(monday, "00:00"));
  expect(evening).toBeGreaterThanOrEqual(500);
  await declareAt(page, `${sunday}T22:00`);
  await expect(page.getByRole("status").filter({ hasText: "fin de semaine est déclarée" })).toBeVisible();
  await expect(window).toBeHidden();
  await expect(page.getByTestId("fin-de-semaine")).toHaveText(
    new RegExp(`^Semaine \\d+ · ${weekSpan(monday)}Depuis la fin déclarée par ${GERANT.name} le ${fullDay(sunday)} à 22:00$`),
  );
  await expect.poll(() => amount(page, "total-ventes")).toBe(before + evening);
  await expect(page.getByTestId("total-ventes").locator(".stat-label")).toHaveText(since("Ventes", sunday));

  // Declared again, the latest wins: at midnight, the sale is last week's again.
  // Midnight on Monday is never in the future, even when the suite runs early on Monday (#663).
  await declareAt(page, `${monday}T00:00`);
  await expect(page.getByTestId("fin-de-semaine")).toContainText(`le ${fullDay(monday)} à 00:00`);
  await expect.poll(() => amount(page, "total-ventes")).toBe(before);
});

test("la page d'un membre montre la semaine en cours, coupée à la fin déclarée", async ({ page, browser }) => {
  await noWeekEnd();
  const { page: employee, username } = await newEmployeePage(browser, "faendal");
  await createTransactions(username, 1, { amount: 3_000, at: `'${parisInstant(lastWednesday).toISOString()}'` });
  await createTransactions(username, 1, { amount: 50, at: `'${parisInstant(sunday, "23:00").toISOString()}'` });
  await createTransactions(username, 1, { amount: 7, at: "now()" });

  // This week, Monday to now.
  await employee.getByTestId("member-name").click();
  await expect(employee.getByRole("heading", { level: 1, name: username })).toBeVisible();
  const memberPage = employee.url();
  const bilan = employee.getByTestId("bilan-caisse").locator(".stat-value");
  await expect(bilan).toHaveText("+7 septims");
  // The week going on, picked in the week field, as on Membres, and written in the dates.
  await expect(employee.getByRole("combobox", { name: "Semaine" })).toHaveValue(weekTitle(monday));
  await expect(employee.getByLabel("Du", { exact: true })).toHaveValue(monday);

  // The gérant declares the end at 22:00 on Sunday: the sale of 23:00 joins this week.
  await loginAsGerant(page);
  await declareAt(page, `${sunday}T22:00`);
  await expect(page.getByRole("status").filter({ hasText: "fin de semaine est déclarée" })).toBeVisible();
  await employee.goto(memberPage);
  await expect(bilan).toHaveText("+57 septims");

  // Another period stays possible, and the link comes back to the week.
  await employee.getByLabel("Du", { exact: true }).fill(parisMonday(1));
  await employee.getByRole("button", { name: "Filtrer" }).click();
  await expect(bilan).toHaveText(/^\+3\s057 septims$/);
  await employee.getByRole("link", { name: "Semaine en cours" }).click();
  await expect(bilan).toHaveText("+57 septims");
});

test("les contrats se rangent par semaine du lundi au dimanche, la plus récente en haut", async ({ page }) => {
  await noWeekEnd();
  const older = uniqueName("Commande de la semaine passée");
  const newer = uniqueName("Commande de cette semaine");
  const olderId = await createContract(older, []);
  await createContract(newer, []);
  await withDb((sql) => sql`update contracts set created_at = ${parisInstant(lastWednesday)} where id = ${olderId}`);

  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  const open = page.getByRole("region", { name: "Contrats en cours" });
  const thisWeek = open.getByRole("region", { name: weekTitle(monday) });
  const lastWeek = open.getByRole("region", { name: weekTitle(parisMonday(1)) });
  await expect(thisWeek.getByRole("heading", { name: weekTitle(monday) })).toBeVisible();
  await expect(thisWeek.getByRole("article", { name: newer, exact: true })).toBeVisible();
  await expect(lastWeek.getByRole("article", { name: older, exact: true })).toBeVisible();
  await expect(thisWeek.getByRole("article", { name: older, exact: true })).toHaveCount(0);

  // The weeks follow each other from the latest down.
  const weeks = open.getByRole("heading", { name: /^Semaine \d+ · / });
  await expect(weeks.first()).toHaveText(weekTitle(monday));
  const [top, below] = [await thisWeek.boundingBox(), await lastWeek.boundingBox()];
  expect(top!.y + top!.height).toBeLessThan(below!.y);
});

/** The page of « Contrats payés » that shows `contract`, and its card there. */
async function paidPage(page: Page, contract: string) {
  const paid = page.getByRole("region", { name: "Contrats payés" });
  for (let n = 1; n <= 50; n++) {
    await page.goto(`${COMPTOIR}/contrats?page=${n}`);
    await expect(page.getByRole("heading", { name: "Contrats", level: 1 })).toBeVisible();
    const card = paid.getByRole("article", { name: contract, exact: true });
    if ((await card.count()) > 0) return { n, card };
  }
  throw new Error(`${contract} n'est sur aucune page des contrats payés`);
}

test("les contrats payés se paginent par semaine de création, pas de livraison", async ({ page }) => {
  await noWeekEnd();
  const pelt = uniqueName("Peau payée");
  await createProduct(pelt, { stock: 13 });
  const older = uniqueName("Payé de la semaine passée");
  // A page of contracts written this week, more recent than the older one.
  const newer = Array.from({ length: 12 }, (_, i) => uniqueName(`Payé de cette semaine ${i + 1}`));
  const olderId = await createContract(older, [[pelt, 1]]);
  for (const name of newer) await createContract(name, [[pelt, 1]]);
  await withDb((sql) => sql`update contracts set created_at = ${parisInstant(lastWednesday)} where id = ${olderId}`);

  // Without a price, a delivered contract is paid; the older one is delivered last.
  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  const open = page.getByRole("region", { name: "Contrats en cours" });
  for (const name of [...newer, older]) {
    const card = open.getByRole("article", { name, exact: true });
    await deliverContract(card, page);
    await expect(card).toHaveCount(0);
  }

  // Delivered last, but written a week earlier: after this week's page, under its own week.
  const { n } = await paidPage(page, older);
  expect(n).toBeGreaterThan(1);
  const paid = page.getByRole("region", { name: "Contrats payés" });
  await expect(
    paid.getByRole("region", { name: weekTitle(parisMonday(1)) }).getByRole("article", { name: older, exact: true }),
  ).toBeVisible();
  await paidPage(page, newer[0]);
  await expect(
    paid.getByRole("region", { name: weekTitle(monday) }).getByRole("article", { name: newer[0], exact: true }),
  ).toBeVisible();
});

test("la page Semaines montre les chiffres de chaque semaine, la plus récente en haut", async ({ browser }) => {
  await noWeekEnd();
  const { page: employee, username } = await newEmployeePage(browser, "faendal");
  // Last week ended on Sunday at 22:00, declared by the test gérant; another shop's end, at 20:00, counts for it alone.
  const otherSlug = uniqueName("relais-semaines").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await withDb(async (sql) => {
    const [{ id }] = await sql`select id from members where username = ${GERANT.username.toLowerCase()}`;
    const [other] = await sql`insert into shops (name, slug) values (${otherSlug}, ${otherSlug}) returning id`;
    await sql`insert into week_ends (shop_id, member_id, declared_at) values
      (1, ${id}, ${parisInstant(sunday, "22:00")}), (${other.id}, ${id}, ${parisInstant(sunday, "20:00")})`;
  });

  // From the Grand livre, an employee too.
  await employee.goto(COMPTOIR);
  const treasury = await employee.getByTestId("tresorerie-actuelle").textContent();
  await employee.getByRole("link", { name: "Voir les semaines précédentes" }).click();
  await expect(employee.getByRole("heading", { level: 1, name: "Semaines" })).toBeVisible();

  const card = (weeksAgo: number) => employee.getByRole("article", { name: weekTitle(parisMonday(weeksAgo)) });
  const [thisWeek, lastWeek, weekBefore] = [card(0), card(1), card(2)];
  await expect(thisWeek).toContainText("En cours");
  await expect(lastWeek).toContainText(`Finie le ${fullDay(sunday)} à 22:00 par ${GERANT.name}`);
  // Undeclared, a week ends at midnight on Monday.
  await expect(weekBefore).toContainText(`Finie le ${fullDay(parisMonday(1))} à 00:00`);
  /** The figure named `name` on a week's card, in septims. */
  const fact = async (week: typeof thisWeek, name: string) => {
    const text = (await week.locator("div", { has: employee.getByText(name, { exact: true }) }).locator("dd").textContent()) ?? "";
    return Number(text.replace(/[^\d-−+]/g, "").replace("−", "-"));
  };
  // The latest first.
  const titles = employee.getByRole("heading", { level: 2, name: /^Semaine \d+ · / });
  await expect(titles.nth(0)).toHaveText(weekTitle(monday));
  await expect(titles.nth(1)).toHaveText(weekTitle(parisMonday(1)));
  // Each week under the other, not side by side.
  const [above, below] = [await thisWeek.boundingBox(), await lastWeek.boundingBox()];
  expect(below!.y).toBeGreaterThanOrEqual(above!.y + above!.height);
  expect(await fact(thisWeek, "Caisse aujourd'hui")).toBe(Number(treasury!.replace(/[^\d-−]/g, "").replace("−", "-")));

  // Lines of last week count in it; one after its end on Sunday, in this one.
  const before = {
    sales: await fact(lastWeek, "Ventes"),
    buybacks: await fact(lastWeek, "Rachats"),
    margin: await fact(lastWeek, "Solde ventes − rachats"),
    end: await fact(lastWeek, "Caisse à la fin"),
    nowSales: await fact(thisWeek, "Ventes"),
  };
  await createTransactions(username, 1, { amount: 500, at: `'${parisInstant(lastWednesday).toISOString()}'` });
  await createTransactions(username, 1, { amount: 120, kind: "rachat", at: `'${parisInstant(sunday, "21:00").toISOString()}'` });
  await createTransactions(username, 1, { amount: 40, at: `'${parisInstant(sunday, "23:00").toISOString()}'` });
  await employee.reload();
  await expect.poll(() => fact(lastWeek, "Ventes")).toBe(before.sales + 500);
  expect(await fact(lastWeek, "Rachats")).toBe(before.buybacks + 120);
  expect(await fact(lastWeek, "Solde ventes − rachats")).toBe(before.margin + 380);
  expect(await fact(lastWeek, "Caisse à la fin")).toBe(before.end + 380);
  expect(await fact(thisWeek, "Ventes")).toBe(before.nowSales + 40);
  // Each week starts with the till the previous one ended with.
  expect(await fact(thisWeek, "Caisse au début")).toBe(await fact(lastWeek, "Caisse à la fin"));
  expect(await fact(lastWeek, "Caisse au début")).toBe(await fact(weekBefore, "Caisse à la fin"));

  // The week of the first line (imported from the old app) is week 1, here as on the Contrats.
  await createTransactions(username, 1, { amount: 3, at: "now() - interval '5000 days'" });
  await withDb(async (sql) => {
    const [{ first }] = await sql`select min(created_at) as first from transactions where shop_id = 1`;
    const id = await createContract(uniqueName("Commande de la semaine une"), []);
    await sql`update contracts set created_at = ${first} where id = ${id}`;
  });
  await employee.reload();
  const firstTitle = employee.getByRole("heading", { level: 2, name: /^Semaine 1 · / });
  await expect(firstTitle).toHaveCount(1);
  const firstLabel = (await firstTitle.textContent())!;
  await employee.goto(`${COMPTOIR}/contrats`);
  await expect(employee.getByRole("heading", { name: firstLabel, exact: true }).first()).toBeVisible();
});
