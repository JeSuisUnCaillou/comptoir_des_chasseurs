import { expect, test, type Page } from "@playwright/test";
import {
  ALERT,
  createAnnouncements,
  createMember,
  GERANT,
  loginAs,
  loginAsGerant,
  newEmployeePage,
  openShop,
  setRole,
  uniqueName,
} from "./helpers";
import { LONG_TEXT } from "./textes";

function parchment(page: Page, title: string) {
  return page.getByRole("article", { name: title, exact: true });
}

async function pinParchment(page: Page, title: string, body: string, pin = "Couteau") {
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Annonces" }).click();
  await expect(page.getByRole("heading", { name: "Afficher un parchemin" })).toBeVisible();
  await page.getByLabel("Titre de l'annonce").fill(title);
  await page.getByLabel("Texte à afficher").fill(body);
  await page.getByRole("radio", { name: pin }).check();
  await page.getByRole("button", { name: "Accrocher le parchemin" }).click();
  await expect(page.getByRole("status")).toHaveText("Le parchemin est accroché au tableau.");
}

/**
 * Opens the page of Annonces that shows a parchment: twelve a page, newest
 * first, and the other tests' fresh parchments can push it past the first.
 */
async function boardPageWith(page: Page, title: string) {
  const next = page.getByRole("navigation", { name: "Pages des annonces" }).getByRole("link", { name: "Suivant" });
  for (let n = 1; ; n++) {
    await page.goto(`/annonces?page=${n}`);
    await expect(page.getByRole("heading", { name: "Afficher un parchemin" })).toBeVisible();
    if ((await parchment(page, title).count()) > 0) return;
    if ((await next.count()) === 0) throw new Error(`Aucun parchemin « ${title} » dans Annonces.`);
  }
}

/**
 * Each parchment's place in the mosaic, untilted: a tilted parchment's bounding
 * box leans by its height times the sine of its tilt (30 px for an unrolled
 * one), enough to leave its column. Its list item is never tilted.
 */
function parchmentBoxes(page: Page) {
  return page.locator("article.parchment").evaluateAll((notes) =>
    notes.map((n) => {
      const li = n.parentElement!;
      const r = li.getBoundingClientRect();
      const top = r.top + parseFloat(getComputedStyle(li).paddingTop);
      return { left: Math.round(r.left), top, bottom: top + (n as HTMLElement).offsetHeight };
    }),
  );
}

/** Opens the page editing the parchment, from the board on screen. */
async function openEdit(page: Page, title: string) {
  await page.getByRole("link", { name: `Modifier « ${title} »` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modifier un parchemin");
}

test("un employé accroche un parchemin, que tout le comptoir lit sur l'accueil", async ({ page, browser }) => {
  const { page: employee, username } = await newEmployeePage(browser, "einar");
  const title = uniqueName("Commande Fiole Blanche");
  await pinParchment(employee, title, "Pied de lutin\nOeil de smilodon", "Hache nordique");

  // The form is cleared for the next one, and the parchment is on the board.
  await expect(employee.getByLabel("Titre de l'annonce")).toHaveValue("");
  const note = parchment(employee, title);
  await expect(note).toContainText("Pied de lutin\nOeil de smilodon");
  await expect(note).toContainText(`Par ${username}`);
  await expect(note.getByTitle("Hache nordique")).toBeVisible();

  // The gérant sees it on the Grand livre.
  await loginAsGerant(page);
  await expect(parchment(page, title)).toContainText(`Par ${username}`);
});

test("seuls l'auteur et un gérant peuvent décrocher un parchemin", async ({ page, browser }) => {
  const { page: author } = await newEmployeePage(browser, "auteur");
  const { page: other } = await newEmployeePage(browser, "autre");
  const first = uniqueName("Contrat Morvunskar");
  const second = uniqueName("Infos");
  await pinParchment(author, first, "300 peaux de cervidé");
  await pinParchment(author, second, "Un Khajiit rachète nos viandes", "Morceau de viande");

  await other.goto("/annonces");
  await expect(parchment(other, first)).toBeVisible();
  await expect(other.getByRole("button", { name: `Décrocher « ${first} »` })).toHaveCount(0);

  await author.getByRole("button", { name: `Décrocher « ${first} »` }).click();
  await expect(parchment(author, first)).toHaveCount(0);

  await loginAsGerant(page);
  await page.goto("/annonces");
  await page.getByRole("button", { name: `Décrocher « ${second} »` }).click();
  await expect(parchment(page, second)).toHaveCount(0);
  await other.reload();
  await expect(parchment(other, second)).toHaveCount(0);
});

test("l'auteur modifie son parchemin, qui garde sa place et sa date", async ({ browser }) => {
  const { page: author, username } = await newEmployeePage(browser, "ingrid");
  const title = uniqueName("Cherche peaux");
  await pinParchment(author, title, "10 peaux de loup", "Couteau");
  const date = await parchment(author, title).locator("time").textContent();

  // From the Annonces page: the form holds what the parchment says.
  await openEdit(author, title);
  await expect(author.getByLabel("Titre de l'annonce")).toHaveValue(title);
  await expect(author.getByLabel("Texte à afficher")).toHaveValue("10 peaux de loup");
  await expect(author.getByRole("radio", { name: "Couteau" })).toBeChecked();

  const renamed = uniqueName("Cherche fourrures");
  await author.getByLabel("Titre de l'annonce").fill(renamed);
  await author.getByLabel("Texte à afficher").fill("20 peaux de loup\n5 peaux d'ours");
  await author.getByRole("radio", { name: "Morceau de viande" }).check();
  await author.getByRole("button", { name: "Enregistrer le parchemin" }).click();

  // Back on the Annonces page, the same parchment, rewritten.
  await expect(author).toHaveURL(/\/annonces$/);
  await expect(parchment(author, title)).toHaveCount(0);
  const note = parchment(author, renamed);
  await expect(note).toContainText("20 peaux de loup\n5 peaux d'ours");
  await expect(note).toContainText(`Par ${username}`);
  await expect(note.getByTitle("Morceau de viande")).toBeVisible();
  await expect(note.locator("time")).toHaveText(date!);

  // From the Grand livre, saving comes back to the Grand livre.
  await author.goto("/");
  await openEdit(author, renamed);
  await author.getByLabel("Texte à afficher").fill("Plus besoin d'ours");
  await author.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(author.getByRole("heading", { level: 1 })).toHaveText("Grand livre");
  await expect(parchment(author, renamed)).toContainText("Plus besoin d'ours");
});

test("seuls l'auteur et un gérant peuvent modifier un parchemin", async ({ page, browser }) => {
  const { page: author } = await newEmployeePage(browser, "sigrid");
  const { page: other } = await newEmployeePage(browser, "voisin");
  const title = uniqueName("Battue");
  await pinParchment(author, title, "Rendez-vous à l'aube");
  const edit = (await author.getByRole("link", { name: `Modifier « ${title} »` }).getAttribute("href"))!;

  await other.goto("/annonces");
  await expect(parchment(other, title)).toBeVisible();
  await expect(other.getByRole("link", { name: `Modifier « ${title} »` })).toHaveCount(0);
  await other.goto(edit);
  await expect(other.getByText("This page could not be found.")).toBeVisible();
  await expect(other.getByLabel("Titre de l'annonce")).toHaveCount(0);

  await loginAsGerant(page);
  await page.goto("/annonces");
  await openEdit(page, title);
  await page.getByLabel("Texte à afficher").fill("Rendez-vous à midi");
  await page.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(parchment(page, title)).toContainText("Rendez-vous à midi");
  await other.goto("/annonces");
  await expect(parchment(other, title)).toContainText("Rendez-vous à midi");
});

test("un parchemin modifiable par tous : chaque employé le modifie, seul l'auteur le décroche", async ({ page, browser }) => {
  const { page: author } = await newEmployeePage(browser, "astrid");
  const { page: other } = await newEmployeePage(browser, "brynja");
  const open = uniqueName("Liste des commandes");
  const closed = uniqueName("Note privée");

  // Unchecked by default.
  await author.goto("/annonces");
  await expect(author.getByLabel("Modifiable par tous les employés")).not.toBeChecked();
  await pinParchment(author, closed, "Rien que pour moi");
  await author.getByLabel("Titre de l'annonce").fill(open);
  await author.getByLabel("Texte à afficher").fill("10 peaux de loup");
  await author.getByLabel("Modifiable par tous les employés").check();
  await author.getByRole("button", { name: "Accrocher le parchemin" }).click();
  await expect(parchment(author, open)).toBeVisible();

  // Another employee has the pencil on it only, and no way to take it down.
  await other.goto("/annonces");
  await expect(other.getByRole("link", { name: `Modifier « ${closed} »` })).toHaveCount(0);
  await expect(other.getByRole("button", { name: `Décrocher « ${open} »` })).toHaveCount(0);
  await openEdit(other, open);
  // Who edits it is the author's call: the box is not offered.
  await expect(other.getByLabel("Modifiable par tous les employés")).toHaveCount(0);
  await other.getByLabel("Texte à afficher").fill("10 peaux de loup\n3 peaux d'ours");
  await other.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(other).toHaveURL(/\/annonces$/);
  await expect(parchment(other, open)).toContainText("3 peaux d'ours");

  // It stays editable by all; the author sees the box checked and unchecks it.
  await author.reload();
  await openEdit(author, open);
  await expect(author.getByLabel("Modifiable par tous les employés")).toBeChecked();
  await author.getByLabel("Modifiable par tous les employés").uncheck();
  await author.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(author).toHaveURL(/\/annonces$/);
  await other.reload();
  await expect(parchment(other, open)).toContainText("3 peaux d'ours");
  await expect(other.getByRole("link", { name: `Modifier « ${open} »` })).toHaveCount(0);

  // A gérant ticks it on someone else's parchment.
  await loginAsGerant(page);
  await page.goto("/annonces");
  await openEdit(page, closed);
  await page.getByLabel("Modifiable par tous les employés").check();
  await page.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(page).toHaveURL(/\/annonces$/);
  await other.reload();
  await expect(other.getByRole("link", { name: `Modifier « ${closed} »` })).toBeVisible();
});

test("le serveur refuse la modification à qui n'est plus gérant, et un parchemin vidé", async ({ browser }) => {
  const { page: author } = await newEmployeePage(browser, "hroki");
  const title = uniqueName("Vend miel");
  await pinParchment(author, title, "Miel de Vendeaume");

  // An empty text is refused, and what was typed stays.
  await openEdit(author, title);
  await author.getByLabel("Texte à afficher").fill("  ");
  await author.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(author.locator(ALERT)).toHaveText("L'annonce est vide.");
  await expect(author.getByLabel("Titre de l'annonce")).toHaveValue(title);

  const username = uniqueName("ulfgar").toLowerCase();
  await createMember(username, "mot-de-passe", "gerant");
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, username, "mot-de-passe");
  await page.goto("/annonces");
  await openEdit(page, title);
  await page.getByLabel("Texte à afficher").fill("Plus de miel");

  await setRole(username, "employe");
  await page.getByRole("button", { name: "Enregistrer le parchemin" }).click();
  await expect(page.locator(ALERT)).toHaveText(
    "Ce parchemin n'est plus au tableau, ou tu ne peux pas le modifier.",
  );
  await author.goto("/annonces");
  await expect(parchment(author, title)).toContainText("Miel de Vendeaume");
});

test("l'accueil montre tout le tableau, la page Annonces le pagine", async ({ page }) => {
  const title = uniqueName("Vieille annonce");
  await createAnnouncements(GERANT.username, 14, title);
  await loginAsGerant(page);
  // Every parchment of the batch is on the Grand livre, with no pages.
  for (const i of [1, 14]) await expect(parchment(page, `${title} ${i}`)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pages des annonces" })).toHaveCount(0);

  await page.goto("/annonces");
  const pages = page.getByRole("navigation", { name: "Pages des annonces" });
  await expect(page.locator(".parchment")).toHaveCount(12);
  await expect(pages).toContainText(/Page 1 sur \d+ · \d+ annonces/);
  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pages).toContainText(/Page 2 sur \d+/);
  // The oldest of the batch is past the first twelve.
  await expect(parchment(page, `${title} 14`)).toBeVisible();
});

test("un parchemin sans titre est refusé, et la saisie reste", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/annonces");
  await page.getByLabel("Titre de l'annonce").fill("   ");
  await page.getByLabel("Texte à afficher").fill("Un texte sans titre");
  await page.getByRole("button", { name: "Accrocher le parchemin" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "titre" })).toHaveText("Donne un titre à l'annonce.");
  await expect(page.getByLabel("Texte à afficher")).toHaveValue("Un texte sans titre");
});

test("le menu du gérant : la Carte en tête, Contrats, Contacts et Annonces sous Marchandises", async ({ page }) => {
  await loginAsGerant(page);
  const links = page.getByRole("navigation", { name: "Menu principal" }).getByRole("link");
  await expect(links).toHaveText(["Carte", "Grand livre", "Achat / Vente", "Marchandises", "Recettes", "Contrats", "Contacts", "Annonces", "Membres", "Recherche", "Réglages", "Changer de boutique"]);
});

test("le serveur refuse de décrocher le parchemin d'un autre à qui n'est plus gérant", async ({ browser }) => {
  const { page: author } = await newEmployeePage(browser, "brenuin");
  const title = uniqueName("Cherche fourrures");
  await pinParchment(author, title, "Pour l'hiver");

  const username = uniqueName("jorgen").toLowerCase();
  await createMember(username, "mot-de-passe", "gerant");
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, username, "mot-de-passe");
  await page.goto("/annonces");
  const takeDown = page.getByRole("button", { name: `Décrocher « ${title} »` });
  await expect(takeDown).toBeVisible();

  await setRole(username, "employe");
  // The server action answers without a message: wait for its answer before looking.
  const answered = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await takeDown.click();
  await answered;
  await author.reload();
  await expect(parchment(author, title)).toBeVisible();
  await page.reload();
  await expect(parchment(page, title)).toBeVisible();
  await expect(page.getByRole("button", { name: `Décrocher « ${title} »` })).toHaveCount(0);
});

test("un long parchemin s'enroule et se déroule, et les courts se rangent sous leurs voisins", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const long = uniqueName("La Marmite Sucrée");
  const short = uniqueName("Court");
  await createAnnouncements(GERANT.username, 1, long, `${LONG_TEXT}\n${LONG_TEXT}\n${LONG_TEXT}\nfin du parchemin`);
  await createAnnouncements(GERANT.username, 4, short, "Venaison");
  await loginAsGerant(page);

  for (const path of ["/annonces", "/"]) {
    // The Grand livre shows every parchment; Annonces, twelve a page, the other tests' fresh ones first.
    if (path === "/") await page.goto(path);
    else await boardPageWith(page, `${long} 1`);
    // Rolled up past its maximum height: the end is out of sight until unrolled.
    const note = parchment(page, `${long} 1`);
    const body = note.locator(".parchment-body");
    await expect(note.getByRole("button", { name: `Dérouler « ${long} 1 »` })).toBeVisible();
    expect(await body.evaluate((b) => b.scrollHeight - b.clientHeight), path).toBeGreaterThan(100);
    expect((await note.boundingBox())!.height, path).toBeLessThan(950);
    await expect(parchment(page, `${short} 1`).getByRole("button", { name: /Dérouler/ })).toHaveCount(0);

    await note.getByRole("button", { name: `Dérouler « ${long} 1 »` }).click();
    await expect(note.getByRole("button", { name: `Enrouler « ${long} 1 »` })).toBeVisible();
    expect(await body.evaluate((b) => b.scrollHeight - b.clientHeight), path).toBeLessThanOrEqual(1);
    expect((await note.boundingBox())!.height, path).toBeGreaterThan(1000);

    // A mosaic: in each column, a parchment hangs just under the one above it, whatever its neighbours' heights.
    await expect
      .poll(async () => {
        const boxes = await parchmentBoxes(page);
        const holes: number[] = [];
        for (const box of boxes) {
          const above = boxes
            .filter((o) => Math.abs(o.left - box.left) < 12 && o.bottom <= box.top + 1)
            .sort((a, b) => b.bottom - a.bottom)[0];
          if (above) holes.push(Math.round(box.top - above.bottom));
        }
        return Math.max(0, ...holes);
      }, { message: path })
      .toBeLessThan(70);
    // No parchment covers another.
    const boxes = await parchmentBoxes(page);
    for (const a of boxes)
      for (const b of boxes)
        if (a !== b && Math.abs(a.left - b.left) < 12) expect(a.bottom <= b.top + 1 || b.bottom <= a.top + 1, path).toBe(true);

    // Rolled up again.
    await note.getByRole("button", { name: `Enrouler « ${long} 1 »` }).click();
    await expect(note.getByRole("button", { name: `Dérouler « ${long} 1 »` })).toBeVisible();
    await expect.poll(async () => (await note.boundingBox())!.height, { message: path }).toBeLessThan(950);
  }
});

test("les parchemins sont larges : deux par ligne à 1280 px, quatre à 1920 px", async ({ page }) => {
  // A shop of its own: the comptoir's board holds the other tests' parchments too.
  const shop = await openShop(page, uniqueName("Large"));
  const title = uniqueName("Large");
  await createAnnouncements(GERANT.username, 8, title, "Venaison", shop);
  for (const [width, perRow] of [
    [1280, 2],
    [1920, 4],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${shop}/annonces`);
    await expect(parchment(page, `${title} 8`)).toBeVisible();
    await expect.poll(async () => new Set((await parchmentBoxes(page)).map((b) => b.left)).size, `${width} px`).toBe(perRow);
    for (const note of await page.locator("article.parchment").all())
      expect(await note.evaluate((n) => (n as HTMLElement).offsetWidth), `${width} px`).toBeGreaterThanOrEqual(280);
  }
});

test("deux parchemins courts s'empilent à côté d'un long, et le tableau prend moins de colonnes", async ({ page }) => {
  const shop = await openShop(page, uniqueName("Paroles"));
  // Created oldest first: the board shows them newest first, in this order.
  const notes = [
    [uniqueName("La Marmite Sucrée"), `${LONG_TEXT}\n${LONG_TEXT}`],
    [uniqueName("Besoins des alchimistes"), "Oeil de smilodon\nPeau de ragnard carbonisée\nPieds de lutin\nLys bleus\nLys jaunes"],
    [uniqueName("Vente Amanite jaune"), "Armand Valcroix cherche autant que possible."],
    [uniqueName("Flèche à disposition"), `Chasseurs, Chasseuses,\n\n${LONG_TEXT.slice(0, 300)}\n\nEinar`],
  ];
  for (const [title, body] of notes) await createAnnouncements(GERANT.username, 1, title, body, shop);
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto(`${shop}/annonces`);
  const [long, needs, sale, arrows] = notes.map(([title]) => parchment(page, `${title} 1`));
  await expect(long.getByRole("button", { name: /Dérouler/ })).toBeVisible();

  // Three columns, not four: the two short ones share the middle one, the sale above the needs.
  // In the page, not the window: unrolling scrolls it.
  const box = async (note: typeof long) =>
    note.evaluate((n) => {
      const li = n.parentElement!.getBoundingClientRect();
      return { left: Math.round(li.left), top: li.top + scrollY, bottom: n.getBoundingClientRect().bottom + scrollY };
    });
  await expect.poll(async () => new Set((await parchmentBoxes(page)).map((b) => b.left)).size).toBe(3);
  const [l, n, s, a] = [await box(long), await box(needs), await box(sale), await box(arrows)];
  expect(n.left).toBe(s.left);
  expect(s.bottom).toBeLessThan(n.top);
  expect(a.left).toBeLessThan(s.left);
  expect(s.left).toBeLessThan(l.left);
  // The pile is no taller than the long one beside it.
  expect(n.bottom).toBeLessThanOrEqual(l.bottom + 1);

  // Unrolling the long one leaves every parchment where it was.
  await long.getByRole("button", { name: /Dérouler/ }).click();
  await expect(long.getByRole("button", { name: /Enrouler/ })).toBeVisible();
  await expect.poll(async () => (await box(long)).bottom).toBeGreaterThan(l.bottom + 100);
  for (const [note, before] of [
    [long, l],
    [needs, n],
    [sale, s],
    [arrows, a],
  ] as const)
    expect((await box(note)).left).toBe(before.left);
});

test("un parchemin seul garde la largeur d'une colonne", async ({ page }) => {
  const shop = await openShop(page, uniqueName("Seul"));
  const title = uniqueName("Seul");
  await createAnnouncements(GERANT.username, 1, title, "Venaison", shop);
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto(`${shop}/annonces`);
  const note = parchment(page, `${title} 1`);
  await expect(page.locator(".board-notes[data-masonry=on]")).toBeVisible();
  expect(await note.evaluate((n) => (n as HTMLElement).offsetWidth)).toBeLessThan(500);
});
