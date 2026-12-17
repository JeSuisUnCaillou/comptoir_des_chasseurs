import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { COMPTOIR, GERANT, createContract, createProduct, createTransactions, deliverContract, loginAsGerant, newEmployeePage, uniqueName } from "./helpers";

// Declaring the end of the week changes the Grand livre of the whole comptoir.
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

/** The large figure (since the end of the week) and the discreet total of a tile. */
async function tile(page: Page, id: string) {
  const value = (await page.getByTestId(id).locator(".stat-value").textContent()) ?? "";
  const total = (await page.getByTestId(id).locator(".stat-total").textContent()) ?? "";
  return { value, total };
}

test("un gérant déclare la fin de semaine : les chiffres repartent de zéro, les totaux restent", async ({
  page,
  browser,
}) => {
  await noWeekEnd();
  const { page: employee, username } = await newEmployeePage(browser, "ysolda");
  await createTransactions(username, 1, { amount: 4_000 });
  await createTransactions(username, 1, { amount: 1_000, kind: "rachat" });

  // An employee sees the figures but cannot end the week.
  await employee.goto(COMPTOIR);
  await expect(employee.getByTestId("fin-de-semaine")).toContainText("aucune fin de semaine");
  await expect(employee.getByRole("button", { name: "Déclarer la fin de semaine" })).toHaveCount(0);
  await expect(employee.getByTestId("total-ventes").locator(".stat-label")).toHaveText("Ventes depuis l'ouverture");

  await loginAsGerant(page);
  const before = await tile(page, "total-ventes");
  expect(before.total).toMatch(new RegExp(`^${before.value} depuis \\d+ jours?$`));
  const treasuryBefore = await page.getByTestId("tresorerie-actuelle").textContent();

  // The button opens a window asking when, now by default; cancelling declares nothing.
  const window = page.getByRole("dialog", { name: "Déclarer la fin de semaine" });
  await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
  await expect(window).toBeVisible();
  await expect(window.getByLabel("Date et heure de la fin de semaine")).toHaveValue(
    new RegExp(`^${parisField(0).split("T")[0]}T\\d{2}:\\d{2}$`),
  );
  await window.getByRole("button", { name: "Annuler" }).click();
  await expect(window).toBeHidden();
  await expect(page.getByTestId("fin-de-semaine")).toContainText("aucune fin de semaine");

  await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
  await window.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "fin de semaine est déclarée" })).toBeVisible();
  await expect(window).toBeHidden();

  await expect(page.getByTestId("fin-de-semaine")).toContainText(
    `Depuis la fin de semaine déclarée par ${GERANT.name} le`,
  );
  for (const id of ["total-ventes", "total-rachats", "solde-ventes-rachats"]) {
    await expect(page.getByTestId(id).locator(".stat-value")).toHaveText("0 septim");
  }
  await expect(page.getByTestId("total-ventes").locator(".stat-total")).toHaveText(before.total);
  await expect(page.getByTestId("tresorerie-actuelle")).toHaveText(treasuryBefore!);
  for (const [id, title] of [
    ["total-ventes", "Ventes"],
    ["total-rachats", "Rachats"],
    ["solde-ventes-rachats", "Solde ventes − rachats"],
  ]) {
    await expect(page.getByTestId(id).locator(".stat-label")).toHaveText(`${title} depuis aujourd'hui`);
  }

  // A line written after the end of the week counts again; those before stay in the totals only.
  await createTransactions(username, 1, { amount: 7, at: "now()" });
  await page.reload();
  await expect(page.getByTestId("total-ventes").locator(".stat-value")).toHaveText("7 septims");
  const after = await tile(page, "total-ventes");
  const amount = (text: string) => Number(text.split(" septim")[0].replace(/\D/g, ""));
  expect(amount(after.total) - amount(before.total)).toBe(7);

  // The employee sees the same figures and who ended the week.
  await employee.reload();
  await expect(employee.getByTestId("fin-de-semaine")).toContainText(`déclarée par ${GERANT.name}`);
  await expect(employee.getByTestId("total-ventes").locator(".stat-value")).toHaveText("7 septims");

  // The totals count from the first line of the register: older than every test's.
  await createTransactions(username, 1, { amount: 1, at: "now() - interval '5000 days'" });
  await employee.reload();
  for (const id of ["total-ventes", "total-rachats", "solde-ventes-rachats"]) {
    await expect(employee.getByTestId(id).locator(".stat-total")).toHaveText(/ septims? depuis (4999|5000|5001) jours$/); // ±1 across a change of summer time
  }

  // Three days later, each figure says how long it has been counting.
  await withDb((sql) => sql`update week_ends set declared_at = declared_at - interval '3 days' where shop_id = 1`);
  await employee.reload();
  for (const [id, title] of [
    ["total-ventes", "Ventes"],
    ["total-rachats", "Rachats"],
    ["solde-ventes-rachats", "Solde ventes − rachats"],
  ]) {
    await expect(employee.getByTestId(id).locator(".stat-label")).toHaveText(`${title} depuis 3 jours`);
  }
});

/** The Paris wall clock `days` days from now, as the date and hour field takes it. */
function parisField(days: number) {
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
      .formatToParts(new Date(Date.now() + days * 86_400_000))
      .map((part) => [part.type, part.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

test("un gérant déclare la fin de semaine à une date et une heure passées", async ({ page, browser }) => {
  await noWeekEnd();
  const { username } = await newEmployeePage(browser, "brelyna");
  await loginAsGerant(page);
  const window = page.getByRole("dialog", { name: "Déclarer la fin de semaine" });
  const field = window.getByLabel("Date et heure de la fin de semaine");
  /** Opens the window, writes `value` in its field (leaves now when none), and confirms. */
  async function declareAt(value?: string) {
    await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
    // Reopened, the window no longer shows the last refusal.
    await expect(window.getByRole("alert")).toHaveCount(0);
    if (value) await field.fill(value);
    await window.getByRole("button", { name: "Confirmer" }).click();
  }

  // Not in the future.
  await declareAt(parisField(1));
  await expect(page.getByRole("alert").filter({ hasText: "dans le futur" })).toHaveText(
    "La fin de semaine ne peut pas être dans le futur.",
  );
  await expect(page.getByTestId("fin-de-semaine")).toContainText("aucune fin de semaine");

  // Ten days ago: the tiles count from then, and say so.
  const tenDaysAgo = parisField(-10);
  await window.getByRole("button", { name: "Annuler", exact: true }).click();
  await declareAt(tenDaysAgo);
  await expect(page.getByRole("status").filter({ hasText: "fin de semaine est déclarée" })).toBeVisible();
  const [day, hour] = tenDaysAgo.split("T");
  const written = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
  await expect(page.getByTestId("fin-de-semaine")).toHaveText(
    `Depuis la fin de semaine déclarée par ${GERANT.name} le ${written} à ${hour}.`,
  );
  // ±1 across a change of summer time.
  await expect(page.getByTestId("total-ventes").locator(".stat-label")).toHaveText(/^Ventes depuis (9|10|11) jours$/);

  // A line written after that date counts in the week; one written before, in the totals only.
  const amount = async () =>
    Number(((await page.getByTestId("total-ventes").locator(".stat-value").textContent()) ?? "").replace(/\D/g, ""));
  const before = await amount();
  await createTransactions(username, 1, { amount: 7, at: "now() - interval '9 days'" });
  await createTransactions(username, 1, { amount: 1_000, at: "now() - interval '11 days'" });
  await page.reload();
  await expect.poll(amount).toBe(before + 7);

  // Not before the previous end of the week.
  await declareAt(parisField(-11));
  await expect(page.getByRole("alert").filter({ hasText: "doit suivre" })).toContainText(
    "La fin de semaine doit suivre la précédente, du ",
  );
  await expect(page.getByTestId("fin-de-semaine")).toContainText(`le ${written} à ${hour}.`);

  // Left as the window offers it, the end of the week is now.
  await window.getByRole("button", { name: "Annuler", exact: true }).click();
  await declareAt();
  await expect(page.getByTestId("total-ventes").locator(".stat-label")).toHaveText("Ventes depuis aujourd'hui");
});

test("la page d'un membre montre ses chiffres depuis la dernière fin de semaine", async ({ page, browser }) => {
  await noWeekEnd();
  const { page: employee, username } = await newEmployeePage(browser, "faendal");
  await createTransactions(username, 1, { amount: 3_000, at: "now() - interval '2 days'" });

  // Before the first end of the week, the last 7 days.
  await employee.getByTestId("member-name").click();
  await expect(employee.getByRole("heading", { level: 1, name: username })).toBeVisible();
  const memberPage = employee.url();
  const bilan = employee.getByTestId("bilan-caisse").locator(".stat-value");
  await expect(bilan).toHaveText(/^\+3\s000 septims$/);
  await expect(employee.getByText(/^Du .+ au .+$/)).toBeVisible();

  // A day ago, the gérant ends the week: only what came after counts.
  await loginAsGerant(page);
  const yesterday = parisField(-1);
  await page.getByRole("button", { name: "Déclarer la fin de semaine" }).click();
  const window = page.getByRole("dialog", { name: "Déclarer la fin de semaine" });
  await window.getByLabel("Date et heure de la fin de semaine").fill(yesterday);
  await window.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "fin de semaine est déclarée" })).toBeVisible();
  await createTransactions(username, 1, { amount: 7, at: "now() - interval '12 hours'" });

  await employee.goto(memberPage);
  await expect(bilan).toHaveText("+7 septims");
  const [day, hour] = yesterday.split("T");
  const written = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
  await expect(employee.getByText(`Depuis la fin de semaine du ${written} à ${hour}`)).toBeVisible();
  // The week still going, picked in the week field, as on Membres, and written in the dates.
  await expect(employee.getByRole("combobox", { name: "Semaine" })).toHaveValue(/^Semaine \d+ · depuis le /);
  await expect(employee.getByLabel("Du", { exact: true })).toHaveValue(day);

  // Another period stays possible, and the link comes back to the week.
  await employee.getByLabel("Du", { exact: true }).fill(parisField(-6).split("T")[0]);
  await employee.getByRole("button", { name: "Filtrer" }).click();
  await expect(bilan).toHaveText(/^\+3\s007 septims$/);
  await employee.getByRole("link", { name: "Depuis la fin de semaine" }).click();
  await expect(bilan).toHaveText("+7 septims");
});

/** The Paris day `days` days from now, as the weeks of the Contrats name it: « 3 décembre 2026 », or « 3 décembre », « 3 ». */
function weekDay(days: number, parts: "day" | "month" | "year") {
  const day = parisField(days).split("T")[0];
  const options: Intl.DateTimeFormatOptions = { day: "numeric", timeZone: "UTC" };
  if (parts !== "day") options.month = "long";
  if (parts === "year") options.year = "numeric";
  return new Intl.DateTimeFormat("fr-FR", options).format(new Date(`${day}T12:00:00Z`));
}

/** « du 27 novembre au 3 décembre 2026 » from `from` to `to` days from now. */
function weekSpan(from: number, to: number) {
  const [a, b] = [parisField(from), parisField(to)];
  const parts = a.slice(0, 4) !== b.slice(0, 4) ? "year" : a.slice(0, 7) !== b.slice(0, 7) ? "month" : "day";
  return `du ${weekDay(from, parts)} au ${weekDay(to, "year")}`;
}

test("les contrats se rangent par semaine, la plus récente en haut", async ({ page }) => {
  await noWeekEnd();
  const older = uniqueName("Commande de la semaine passée");
  const newer = uniqueName("Commande de cette semaine");
  const olderId = await createContract(older, []);
  await createContract(newer, []);
  // Two ends of the week, ten and three days ago; the older contract was written in between.
  await withDb(async (sql) => {
    const [{ id }] = await sql`select min(id) as id from members`;
    await sql`insert into week_ends (shop_id, member_id, declared_at) values
      (1, ${id}, now() - interval '10 days'), (1, ${id}, now() - interval '3 days')`;
    await sql`update contracts set created_at = now() - interval '5 days' where id = ${olderId}`;
  });

  await loginAsGerant(page);
  await page.goto(`${COMPTOIR}/contrats`);
  const open = page.getByRole("region", { name: "Contrats en cours" });
  const thisWeek = open.getByRole("region", { name: `Semaine 3 · depuis le ${weekDay(-3, "year")}`, exact: true });
  const lastWeek = open.getByRole("region", { name: `Semaine 2 · ${weekSpan(-10, -3)}`, exact: true });
  await expect(thisWeek.getByRole("heading", { name: `Semaine 3 · depuis le ${weekDay(-3, "year")}`, exact: true })).toBeVisible();
  await expect(thisWeek.getByRole("article", { name: newer, exact: true })).toBeVisible();
  await expect(lastWeek.getByRole("article", { name: older, exact: true })).toBeVisible();
  await expect(thisWeek.getByRole("article", { name: older, exact: true })).toHaveCount(0);

  // The weeks follow each other from the latest down.
  const weeks = open.getByRole("heading", { name: /^Semaine \d+ · / });
  await expect(weeks.first()).toHaveText(/^Semaine 3 /);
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
  await withDb(async (sql) => {
    const [{ id }] = await sql`select min(id) as id from members`;
    await sql`insert into week_ends (shop_id, member_id, declared_at) values (1, ${id}, now() - interval '3 days')`;
    await sql`update contracts set created_at = now() - interval '5 days' where id = ${olderId}`;
  });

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
  const lastWeek = paid.getByRole("region", { name: new RegExp(`^Semaine 1 · du .+ au ${weekDay(-3, "year")}$`) });
  await expect(lastWeek.getByRole("article", { name: older, exact: true })).toBeVisible();
  await paidPage(page, newer[0]);
  await expect(
    paid.getByRole("region", { name: `Semaine 2 · depuis le ${weekDay(-3, "year")}`, exact: true }).getByRole("article", { name: newer[0], exact: true }),
  ).toBeVisible();
});

test("la page Semaines montre les chiffres de chaque semaine déclarée, la plus récente en haut", async ({ browser }) => {
  await noWeekEnd();
  const { page: employee, username } = await newEmployeePage(browser, "faendal");
  // Two ends of the week, ten and three days ago, declared by the test gérant; another shop's end, seven days ago, counts for it alone.
  const otherSlug = uniqueName("relais-semaines").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await withDb(async (sql) => {
    const [{ id }] = await sql`select id from members where username = ${GERANT.username.toLowerCase()}`;
    const [other] = await sql`insert into shops (name, slug) values (${otherSlug}, ${otherSlug}) returning id`;
    await sql`insert into week_ends (shop_id, member_id, declared_at) values
      (1, ${id}, now() - interval '10 days'), (1, ${id}, now() - interval '3 days'),
      (${other.id}, ${id}, now() - interval '7 days')`;
  });

  // From the Grand livre, an employee too.
  await employee.goto(COMPTOIR);
  const treasury = await employee.getByTestId("tresorerie-actuelle").textContent();
  await employee.getByRole("link", { name: "Voir les semaines précédentes" }).click();
  await expect(employee.getByRole("heading", { level: 1, name: "Semaines" })).toBeVisible();

  const thisWeek = employee.getByRole("article", { name: `Semaine 3 · depuis le ${weekDay(-3, "year")}`, exact: true });
  const lastWeek = employee.getByRole("article", { name: `Semaine 2 · ${weekSpan(-10, -3)}`, exact: true });
  await expect(thisWeek).toContainText("En cours");
  await expect(lastWeek).toContainText(`par ${GERANT.name}`);
  /** The figure named `name` on a week's card, in septims. */
  const fact = async (week: typeof thisWeek, name: string) => {
    const text = (await week.locator("div", { has: employee.getByText(name, { exact: true }) }).locator("dd").textContent()) ?? "";
    return Number(text.replace(/[^\d-−+]/g, "").replace("−", "-"));
  };
  // The latest first.
  const titles = employee.getByRole("heading", { level: 2, name: /^Semaine \d+ · / });
  await expect(titles).toHaveText([/^Semaine 3 /, /^Semaine 2 /, /^Semaine 1 /]);
  expect(await fact(thisWeek, "Caisse aujourd'hui")).toBe(Number(treasury!.replace(/[^\d-−]/g, "").replace("−", "-")));

  // Lines of last week count in it, not in this one.
  const before = {
    sales: await fact(lastWeek, "Ventes"),
    buybacks: await fact(lastWeek, "Rachats"),
    margin: await fact(lastWeek, "Solde ventes − rachats"),
    end: await fact(lastWeek, "Caisse à la fin"),
    nowSales: await fact(thisWeek, "Ventes"),
  };
  await createTransactions(username, 1, { amount: 500, at: "now() - interval '5 days'" });
  await createTransactions(username, 1, { amount: 120, kind: "rachat", at: "now() - interval '4 days'" });
  await employee.reload();
  await expect.poll(() => fact(lastWeek, "Ventes")).toBe(before.sales + 500);
  expect(await fact(lastWeek, "Rachats")).toBe(before.buybacks + 120);
  expect(await fact(lastWeek, "Solde ventes − rachats")).toBe(before.margin + 380);
  expect(await fact(lastWeek, "Caisse à la fin")).toBe(before.end + 380);
  expect(await fact(thisWeek, "Ventes")).toBe(before.nowSales);
  // Each week starts with the till the previous one ended with.
  expect(await fact(thisWeek, "Caisse au début")).toBe(await fact(lastWeek, "Caisse à la fin"));
  const firstWeek = employee.getByRole("article", { name: new RegExp(`^Semaine 1 · du .+ au ${weekDay(-10, "year")}$`) });
  expect(await fact(lastWeek, "Caisse au début")).toBe(await fact(firstWeek, "Caisse à la fin"));

  // A line older than the opening (imported from the old app) starts week 1, here as on the Contrats.
  await createTransactions(username, 1, { amount: 3, at: "now() - interval '9000 days'" });
  const firstLabel = `Semaine 1 · du ${weekDay(-9000, "year")} au ${weekDay(-10, "year")}`;
  await employee.reload();
  await expect(employee.getByRole("article", { name: firstLabel, exact: true })).toBeVisible();
  await createContract(uniqueName("Commande de la semaine une"), []).then((id) =>
    withDb((sql) => sql`update contracts set created_at = now() - interval '8000 days' where id = ${id}`),
  );
  await employee.goto(`${COMPTOIR}/contrats`);
  await expect(employee.getByRole("heading", { name: firstLabel, exact: true }).first()).toBeVisible();
});
