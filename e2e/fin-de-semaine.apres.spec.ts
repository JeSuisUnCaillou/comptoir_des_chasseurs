import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { COMPTOIR, GERANT, createTransactions, loginAsGerant, newEmployeePage } from "./helpers";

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
  await expect(page.getByTestId("tresorerie-semaine")).toHaveText("0 septim depuis aujourd'hui");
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
  await expect(page.getByTestId("tresorerie-semaine")).toHaveText("+7 septims depuis aujourd'hui");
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
  // Other tests' lines of the last days now count too: only the words are sure.
  await expect(employee.getByTestId("tresorerie-semaine")).toHaveText(/ septims? depuis 3 jours$/);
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
  await expect(employee.getByLabel("Du", { exact: true })).toHaveValue(day);

  // Another period stays possible, and the link comes back to the week.
  await employee.getByLabel("Du", { exact: true }).fill(parisField(-6).split("T")[0]);
  await employee.getByRole("button", { name: "Filtrer" }).click();
  await expect(bilan).toHaveText(/^\+3\s007 septims$/);
  await employee.getByRole("link", { name: "Depuis la fin de semaine" }).click();
  await expect(bilan).toHaveText("+7 septims");
});
