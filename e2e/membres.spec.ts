import { type Locator, expect, test } from "@playwright/test";
import postgres from "postgres";
import {
  ALERT,
  GERANT,
  addDays,
  createMember,
  loginAs,
  loginAsGerant,
  makeSuperAdmin,
  memberId,
  memberRow,
  newEmployeePage,
  openAccount,
  openDeactivated,
  openShop,
  parisDate,
  parisInstant,
  parisMonday,
  setRole,
  uniqueName,
  weekSpan,
} from "./helpers";

test("un gérant crée un compte employé, qui peut entrer", async ({ page, browser }) => {
  const username = uniqueName("einar").toLowerCase();
  await loginAsGerant(page);
  await page.getByRole("link", { name: "Membres" }).click();
  await page.getByRole("link", { name: "Inviter un employé" }).click();
  await expect(page.getByRole("heading", { name: "Inviter un employé", level: 1 })).toBeVisible();

  const form = page.getByRole("region", { name: "Créer un compte" });
  await form.getByLabel("Identifiant").fill(username);
  await form.getByLabel("Nom affiché (RP)").fill("Einar le Chasseur");
  await form.getByLabel("Mot de passe provisoire").fill("provisoire");
  await form.getByRole("button", { name: "Créer le compte" }).click();
  await expect(form.getByRole("status")).toContainText(`Compte « ${username} » créé`);
  await expect((await memberRow(page, username)).locator(".badge")).toHaveText("Employé");

  const employee = await (await browser.newContext()).newPage();
  await loginAs(employee, username, "provisoire");
  await expect(employee.getByTestId("member-name")).toHaveText("Einar le Chasseur");
  await employee.goto("/membres/inviter");
  await expect(employee).toHaveURL(/\/le-comptoir-des-chasseurs$/);
  await employee.goto(`/membres/${await memberId(GERANT.username)}/modifier`);
  await expect(employee).toHaveURL(/\/le-comptoir-des-chasseurs$/);
});

test("un employé voit la liste des membres, sans les boutons des gérants", async ({ browser }) => {
  const { page: employee, username } = await newEmployeePage(browser, "aa-voit");
  await employee.getByRole("link", { name: "Membres" }).click();
  await expect(employee.getByRole("heading", { name: "Membres", level: 1 })).toBeVisible();
  // The title alone: no line under it, no second title over the list.
  await expect(employee.getByText("Les membres de la boutique.")).toHaveCount(0);
  await expect(employee.getByRole("heading", { name: "Comptes" })).toHaveCount(0);
  const own = await memberRow(employee, username);
  await expect(own.getByRole("img", { name: /^Sa part :/ })).toBeVisible();
  const gerant = await memberRow(employee, GERANT.username);
  await expect(gerant).toBeVisible();
  await expect(employee.getByRole("columnheader", { name: "Actions" })).toHaveCount(0);
  const main = employee.getByRole("main");
  for (const name of ["Activité", "Modifier", "Inviter un employé"]) {
    await expect(main.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  await expect(main.getByRole("button", { name: "Désactiver" })).toHaveCount(0);
  // The gérant's activity stays closed to them.
  await employee.goto(`/membres/${await memberId(GERANT.username)}`);
  await expect(employee).toHaveURL(/\/le-comptoir-des-chasseurs$/);
});

test("un identifiant déjà pris est refusé", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto("/membres/inviter");
  const form = page.getByRole("region", { name: "Créer un compte" });
  await form.getByLabel("Identifiant").fill("Lomone");
  await form.getByLabel("Nom affiché (RP)").fill("Imposteur");
  await form.getByLabel("Mot de passe provisoire").fill("provisoire");
  await form.getByRole("button", { name: "Créer le compte" }).click();
  await expect(form.locator(ALERT)).toHaveText("Cet identifiant est déjà pris.");
});

test("un compte désactivé est déconnecté et ne peut plus entrer", async ({ page, browser }) => {
  const { page: employee, username } = await newEmployeePage(browser, "intrus");

  await loginAsGerant(page);
  // The role selector doesn't deactivate: the row has its own button.
  await openAccount(page, username);
  await expect(page.getByLabel("Rôle", { exact: true }).locator("option")).toHaveText(["Gérant", "Employé"]);
  const row = await memberRow(page, username);
  await row.getByRole("button", { name: /^Désactiver/ }).click();
  // Its row moves to the end of the list, maybe to another page.
  await expect(row.getByRole("button", { name: /^Désactiver/ })).toHaveCount(0);
  const moved = await memberRow(page, username);
  await expect(moved.locator(".badge")).toHaveText("Désactivé");
  await openAccount(page, username);
  await expect(page.getByLabel("Rôle", { exact: true })).toHaveCount(0);

  await employee.goto("/");
  await expect(employee).toHaveURL(/\/connexion$/);
  await employee.getByLabel("Identifiant").fill(username);
  await employee.getByLabel("Mot de passe").fill("mot-de-passe");
  await employee.getByRole("button", { name: "Se connecter" }).click();
  await expect(employee.locator(ALERT)).toHaveText("Identifiant ou mot de passe incorrect.");
});

test("un gérant réinitialise un mot de passe oublié", async ({ page, browser }) => {
  const { page: employee, username } = await newEmployeePage(browser, "sariel");
  await loginAsGerant(page);
  await openAccount(page, username);
  await page.getByLabel("Nouveau mot de passe").fill("tout-neuf-123");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page.getByRole("status")).toHaveText("Mot de passe changé.");
  await page.getByRole("link", { name: "← Membres" }).click();
  await expect(page.getByRole("region", { name: "Comptes", exact: true })).toBeVisible();

  // Whoever was using the old password is signed out.
  await employee.goto("/");
  await expect(employee).toHaveURL(/\/connexion$/);

  const other = await (await browser.newContext()).newPage();
  await loginAs(other, username, "tout-neuf-123");
});

test("la liste des comptes est paginée", async ({ page }) => {
  // 26 accounts, enough for a second page whatever the other tests create.
  // "Zz" sorts them after everyone, so they never push another test's member
  // off the first page.
  const tag = uniqueName("zz-page");
  for (let i = 1; i <= 26; i++) {
    const n = String(i).padStart(2, "0");
    await createMember(`${tag}-${n}`, "mot-de-passe", "employe", `Zz ${tag} ${n}`);
  }
  const last = page.getByTestId(`member-${tag}-26`);
  await loginAsGerant(page);
  await page.goto("/membres");
  const pages = page.getByRole("navigation", { name: "Pages des comptes" });
  await expect(page.locator("tbody tr")).toHaveCount(25);
  await expect(pages).toContainText(/Page 1 sur \d+/);
  // The 26th of the group sorts after 25 others: it cannot be on the first page.
  await expect(last).toHaveCount(0);

  await pages.getByRole("link", { name: "Suivant" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pages).toContainText(/Page 2 sur \d+/);
  // It sorts after every active member, but before the accounts other tests
  // deactivate meanwhile, which close the list: look for it page by page.
  const next = pages.getByRole("link", { name: "Suivant" });
  for (let n = 3; (await last.count()) === 0 && (await next.count()); n++) {
    await next.click();
    await expect(pages).toContainText(`Page ${n} sur`);
  }
  await expect(last).toBeVisible();
});

test("un gérant nomme un employé gérant, qui gère alors les comptes", async ({ page, browser }) => {
  const { page: employee, username } = await newEmployeePage(browser, "brina");
  await expect(employee.getByRole("link", { name: "Réglages" })).toHaveCount(0);

  await loginAsGerant(page);
  await openAccount(page, username);
  await page.getByLabel("Nom affiché").fill(`${username} Merilis`);
  await page.getByLabel("Rôle", { exact: true }).selectOption("gerant");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Compte enregistré.");
  const row = await memberRow(page, username);
  await expect(row.locator(".badge")).toHaveText("Gérant");
  await expect(row.getByText(`${username} Merilis`, { exact: true })).toBeVisible();

  await employee.reload();
  await expect(employee.getByTestId("member-name")).toHaveText(`${username} Merilis`);
  await employee.getByRole("link", { name: "Membres" }).click();
  await expect(employee.getByRole("link", { name: "Inviter un employé" })).toBeVisible();
});

test("un gérant nomme des titres, les range et en donne un à un employé, que tous voient", async ({ page, browser }) => {
  const silver = uniqueName("Flèche d'argent");
  const bronze = uniqueName("Flèche de bronze");
  const gold = uniqueName("Flèche d'or");
  const { page: employee, username } = await newEmployeePage(browser, "titre");

  await loginAsGerant(page);
  await page.goto("/membres");
  await page.getByRole("link", { name: "Gérer les titres" }).click();
  await expect(page.getByRole("heading", { name: "Gérer les titres", level: 1 })).toBeVisible();
  for (const title of [silver, bronze]) {
    await page.getByLabel("Nouveau titre").fill(title);
    await page.getByRole("button", { name: "Ajouter" }).click();
    await expect(page.getByRole("status").filter({ hasText: `Titre « ${title} » ajouté.` })).toBeVisible();
  }
  await page.getByLabel("Nouveau titre").fill(silver);
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Il y a déjà un titre à ce nom." })).toBeVisible();

  // Ours alone, in the list's order: other tests may add theirs.
  const list = page.getByRole("list", { name: "Titres de la boutique" });
  const ours = async () =>
    (await list.getByRole("listitem").getByRole("textbox").evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value)))
      .filter((name) => [silver, bronze, gold].includes(name));
  await expect.poll(ours).toEqual([silver, bronze]);
  await list.getByRole("button", { name: `Déplacer ${bronze}` }).focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(ours).toEqual([bronze, silver]);
  await expect(async () => {
    await page.reload();
    await expect.poll(ours, { timeout: 1000 }).toEqual([bronze, silver]);
  }).toPass();

  const row = page.getByTestId(`titre-${silver}`);
  await row.getByLabel(`Nom du titre ${silver}`).fill(gold);
  await row.getByRole("button", { name: "Renommer" }).click();
  await expect(page.getByTestId(`titre-${gold}`).getByRole("status")).toHaveText("Titre renommé.");

  await openAccount(page, username);
  const form = page.getByRole("region", { name: "Nom, titre et rôle" });
  await form.getByRole("combobox", { name: "Titre" }).fill(gold);
  await form.getByRole("option", { name: gold, exact: true }).click();
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form.getByRole("status")).toHaveText("Compte enregistré.");
  await page.reload();
  await expect(form.getByRole("combobox", { name: "Titre" })).toHaveValue(gold);

  // Coloured, its badge takes the colour.
  await page.goto("/membres/titres");
  const colors = page.getByRole("form", { name: `Couleur du titre ${gold}` });
  await colors.getByRole("button", { name: "Or", exact: true }).click();
  await expect(colors.getByRole("button", { name: "Or", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(colors.getByText(gold, { exact: true })).toHaveCSS("color", "rgb(226, 194, 122)");

  // Every member sees it on the line, in its colour.
  const badge = (await memberRow(employee, username)).getByText(gold, { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveCSS("color", "rgb(226, 194, 122)");
  await page.goto("/membres/titres");
  await expect(page.getByTestId(`titre-${gold}`).getByText("1 membre", { exact: true })).toBeVisible();

  // Deleted, it leaves the member without a title.
  await page.getByRole("button", { name: `Supprimer le titre ${gold}` }).click();
  await expect(page.getByTestId(`titre-${gold}`)).toHaveCount(0);
  await expect((await memberRow(employee, username)).getByText(gold, { exact: true })).toHaveCount(0);
});

test("un employé n'ouvre pas Gérer les titres", async ({ browser }) => {
  const { page: employee } = await newEmployeePage(browser, "sans-titres");
  await employee.goto("/membres");
  await expect(employee.getByRole("link", { name: "Gérer les titres" })).toHaveCount(0);
  await employee.goto("/membres/titres");
  await expect(employee).toHaveURL(/\/le-comptoir-des-chasseurs$/);
});

test("un gérant ne peut pas se retirer son propre rôle de gérant", async ({ browser }) => {
  const username = uniqueName("vignar").toLowerCase();
  await createMember(username, "mot-de-passe", "gerant");
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, username, "mot-de-passe");
  // No role to pick for their own account, only the name, and no password here.
  await openAccount(page, username);
  await expect(page.getByLabel("Rôle", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Nouveau mot de passe")).toHaveCount(0);
  await page.getByLabel("Nom affiché").fill(`${username} Grisecrinière`);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByTestId("member-name")).toHaveText(`${username} Grisecrinière`);
  await expect((await memberRow(page, username)).locator(".badge")).toHaveText("Gérant");
});

test("personne d'autre que le super admin ne touche à son compte", async ({ page, browser }) => {
  // "Aa" sorts both accounts on the first page of Membres.
  const boss = uniqueName("aa-boss").toLowerCase();
  const other = uniqueName("aa-gerant").toLowerCase();
  await createMember(boss, "mot-de-passe", "gerant", `Aa ${boss}`);
  await createMember(other, "mot-de-passe", "gerant", `Aa ${other}`);
  await makeSuperAdmin(boss);

  await loginAs(page, other, "mot-de-passe");
  await page.goto("/membres");
  const row = page.getByTestId(`member-${boss}`);
  // Only the super admin sees that role: here a gérant like any other.
  await expect(row.locator(".badge")).toHaveText("Gérant");
  await expect(row.getByRole("link", { name: "Modifier" })).toHaveCount(0);
  await expect(row.getByRole("button", { name: /^Désactiver/ })).toHaveCount(0);
  // Nor by its address.
  await page.goto(`/membres/${await memberId(boss)}/modifier`);
  await expect(page.getByText("This page could not be found.")).toBeVisible();

  // The super admin still runs the comptoir, and edits their own name.
  const owner = await (await browser.newContext()).newPage();
  await loginAs(owner, boss, "mot-de-passe");
  await owner.goto("/membres");
  await expect(owner.getByTestId(`member-${boss}`).getByText("Super admin")).toBeVisible();
  await openAccount(owner, boss);
  await expect(owner.getByLabel("Rôle", { exact: true })).toHaveCount(0);
  await owner.getByLabel("Nom affiché").fill(`Aa ${boss} le Patron`);
  await owner.getByRole("button", { name: "Enregistrer" }).click();
  await expect(owner.getByTestId("member-name")).toHaveText(`Aa ${boss} le Patron`);
  await openAccount(owner, other);
  await owner.getByLabel("Rôle", { exact: true }).selectOption("employe");
  await owner.getByRole("button", { name: "Enregistrer" }).click();
  await expect(owner.getByRole("status")).toHaveText("Compte enregistré.");
  await expect((await memberRow(owner, other)).locator(".badge")).toHaveText("Employé");
});

test("un mot de passe trop court reçoit le même message partout", async ({ page }) => {
  const username = uniqueName("0-court").toLowerCase();
  await createMember(username, "mot-de-passe", "employe", `0 ${username}`);
  await loginAsGerant(page);
  await page.goto(`/membres/${await memberId(username)}/modifier`);
  // Skip the browser's minLength check to reach the server's rule.
  const field = page.getByLabel("Nouveau mot de passe");
  await field.evaluate((el) => el.removeAttribute("minlength"));
  await field.fill("court");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page.locator(ALERT)).toHaveText("Le mot de passe doit faire au moins 8 caractères.");
});

test("le serveur refuse de modifier le super admin, même par un formulaire ouvert avant", async ({ page, browser }) => {
  const boss = uniqueName("aa-chef").toLowerCase();
  const other = uniqueName("aa-second").toLowerCase();
  await createMember(boss, "mot-de-passe", "gerant", `Aa ${boss}`);
  await createMember(other, "mot-de-passe", "gerant", `Aa ${other}`);

  // The forms are on screen while the account is still an ordinary gérant.
  await loginAs(page, other, "mot-de-passe");
  await page.goto("/membres");
  const row = page.getByTestId(`member-${boss}`);
  await expect(row.getByRole("button", { name: /^Désactiver/ })).toBeVisible();
  const account = await page.context().newPage();
  await account.goto(`/membres/${await memberId(boss)}/modifier`);
  await expect(account.getByLabel("Nouveau mot de passe")).toBeVisible();
  await makeSuperAdmin(boss);

  const password = account.getByRole("region", { name: "Mot de passe" });
  await password.getByLabel("Nouveau mot de passe").fill("vole-le-compte");
  await password.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(password.locator(ALERT)).toHaveText("Tu ne peux pas modifier ce compte.");
  const nameAndRole = account.getByRole("region", { name: "Nom, titre et rôle" });
  await nameAndRole.getByLabel("Rôle", { exact: true }).selectOption("employe");
  await nameAndRole.getByRole("button", { name: "Enregistrer" }).click();
  await expect(nameAndRole.locator(ALERT)).toHaveText("Tu ne peux pas modifier ce compte.");

  await row.getByRole("button", { name: /^Désactiver/ }).click();
  await expect(row.locator(ALERT)).toHaveText("Tu ne peux pas modifier ce compte.");
  await page.reload();
  await expect(row.locator(".badge")).toHaveText("Gérant");

  // Still a gérant, with the old password.
  const owner = await (await browser.newContext()).newPage();
  await loginAs(owner, boss, "mot-de-passe");
  await expect(owner.getByRole("link", { name: "Membres" })).toBeVisible();
});

test("un compte désactivé passe dans la table repliée des désactivés, et « Réactiver » le rend employé", async ({
  page,
  browser,
}) => {
  // "0" sorts the account first while it is active.
  const username = uniqueName("0-ulfric").toLowerCase();
  await createMember(username, "mot-de-passe", "gerant", `0 ${username}`);
  await loginAsGerant(page);
  await page.goto("/membres");
  const row = page.getByTestId(`member-${username}`);
  await row.getByRole("button", { name: /^Désactiver/ }).click();

  // It leaves the list of the accounts for the deactivated ones', folded.
  const accounts = page.getByRole("region", { name: "Comptes", exact: true });
  const deactivated = page.getByRole("region", { name: "Comptes désactivés" });
  const toggle = deactivated.getByRole("button", { name: /^\d+ désactivés?$/ });
  await expect(accounts.getByTestId(`member-${username}`)).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(row).toHaveCount(0);
  // One click unfolds it: only deactivated accounts there.
  await openDeactivated(page);
  const moved = deactivated.getByTestId(`member-${username}`);
  await expect(moved.locator(".badge")).toHaveText("Désactivé");
  const badges = await deactivated.locator("tbody tr .badge:first-child").allTextContents();
  expect(badges.every((b) => b === "Désactivé")).toBe(true);
  // A second click folds it back.
  await toggle.click();
  await expect(moved).toHaveCount(0);

  await openDeactivated(page);
  await moved.getByRole("button", { name: /^Réactiver/ }).click();
  await expect(moved).toHaveCount(0);
  // Back among the employés, after every gérant: maybe on another page.
  await expect((await memberRow(page, username)).locator(".badge")).toHaveText("Employé");

  const back = await (await browser.newContext()).newPage();
  await loginAs(back, username, "mot-de-passe");
  await expect(back.getByTestId("member-name")).toHaveText(`0 ${username}`);
  await expect(back.getByRole("link", { name: "Réglages" })).toHaveCount(0);
});

test("un employé déroule aussi la table des désactivés, sans boutons", async ({ browser }) => {
  const gone = uniqueName("0-nazeem").toLowerCase();
  await createMember(gone, "mot-de-passe", "desactive", `0 ${gone}`);
  const { page } = await newEmployeePage(browser, "curieux");
  await page.goto("/membres");
  const deactivated = page.getByRole("region", { name: "Comptes désactivés" });
  await expect(deactivated.getByTestId(`member-${gone}`)).toHaveCount(0);
  await openDeactivated(page);
  const row = deactivated.getByTestId(`member-${gone}`);
  await expect(row.locator(".badge")).toHaveText("Désactivé");
  await expect(row.getByRole("button")).toHaveCount(0);
});

test("le serveur refuse de désactiver à qui n'est plus gérant, même par une page ouverte avant", async ({ page }) => {
  const boss = uniqueName("0-brunwulf").toLowerCase();
  const target = uniqueName("0-irileth").toLowerCase();
  await createMember(boss, "mot-de-passe", "gerant", `0 ${boss}`);
  await createMember(target, "mot-de-passe", "employe", `0 ${target}`);

  await loginAs(page, boss, "mot-de-passe");
  await page.goto("/membres");
  const row = page.getByTestId(`member-${target}`);
  await expect(row.getByRole("button", { name: /^Désactiver/ })).toBeVisible();
  await setRole(boss, "employe");
  await row.getByRole("button", { name: /^Désactiver/ }).click();
  await expect(page).not.toHaveURL(/\/membres/);

  const gerant = await (await page.context().browser()!.newContext()).newPage();
  await loginAsGerant(gerant);
  await expect((await memberRow(gerant, target)).locator(".badge")).toHaveText("Employé");
});

test("un compte tient sur une ligne fine, ses boutons à leur largeur", async ({ page }) => {
  const username = uniqueName("0-ralof").toLowerCase();
  await createMember(username, "mot-de-passe", "employe", `0 ${username}`);
  await loginAsGerant(page);
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/membres");
    const row = page.getByTestId(`member-${username}`);
    const buttons = [
      row.getByRole("link", { name: "Activité" }),
      row.getByRole("link", { name: "Modifier" }),
      row.getByRole("button", { name: /^Désactiver/ }),
    ];
    const boxes = await Promise.all(buttons.map((button) => button.boundingBox()));
    // Each button at its own width, not a full-width one above the others.
    for (const box of boxes) expect(box!.width).toBeLessThan(150);
    if (width === 1280) {
      // One line: the name and its username, the badge and the buttons side by side, in a thin row.
      const name = await row.getByText(`0 ${username}`).boundingBox();
      for (const box of boxes) expect(Math.abs(box!.y - boxes[0]!.y)).toBeLessThan(4);
      expect(name!.y).toBeLessThan(boxes[0]!.y + boxes[0]!.height);
      // The username right after the name, on its line.
      const login = await row.getByText(username, { exact: true }).boundingBox();
      expect(Math.abs(login!.y + login!.height - (name!.y + name!.height))).toBeLessThan(4);
      expect((await row.boundingBox())!.height).toBeLessThan(56);
    }
  }
});

test("la page Membres compte les gérants, les employés et les désactivés", async ({ page }) => {
  // A shop of its own, so that no other test changes its counts.
  const shop = await openShop(page, uniqueName("Hutte des comptes"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("compte").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    for (const [n, role] of [
      [1, "gerant"],
      [2, "employe"],
      [3, "employe"],
      [4, "desactive"],
    ] as const) {
      await sql`
        with member as (
          insert into members (username, name, password_hash)
          values (${`${tag}-${n}`}, ${`${tag} ${n}`}, 'x')
          returning id
        )
        insert into shop_members (shop_id, member_id, role)
        select (select id from shops where slug = ${slug}), id, ${role} from member`;
    }
  } finally {
    await sql.end();
  }
  await page.goto(`/${slug}/membres`);
  // The super admin who opened the shop is its first gérant.
  await expect(page.getByLabel("Nombre de comptes")).toHaveText("2 gérants2 employés1 désactivé");
});

test("chaque compte montre sa part des ventes, des achats et des mises en stock de la période", async ({ page }) => {
  // A shop of its own, so that no other test changes its totals.
  const shop = await openShop(page, uniqueName("Hutte des parts"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("part").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId }] = await sql<{ id: number }[]>`select id from shops where slug = ${slug}`;
    const [{ id: product }] = await sql<{ id: number }[]>`
      with category as (insert into product_categories (shop_id, name) values (${shopId}, 'Peaux') returning id)
      insert into products (shop_id, name, category_id) select ${shopId}, 'Peau de loup', id from category returning id`;
    const member = async (n: number) => {
      const [{ id }] = await sql<{ id: number }[]>`
        with member as (
          insert into members (username, name, password_hash) values (${`${tag}-${n}`}, ${`${tag} ${n}`}, 'x') returning id
        )
        insert into shop_members (shop_id, member_id, role) select ${shopId}, id, 'employe' from member returning member_id as id`;
      return id;
    };
    const first = await member(1);
    const second = await member(2);
    const line = (memberId: number, kind: string, amount: number, cancelled = false) => sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, cancelled_at)
      values (${shopId}, ${kind}::transaction_kind, 'Peau de loup', 1, ${amount}, ${memberId}, ${cancelled ? sql`now()` : null})`;
    await line(first, "vente", 300);
    await line(second, "vente", 100);
    await line(second, "rachat", 50);
    // Neither a cancelled sale nor money in or out of the till counts.
    await line(first, "vente", 1000, true);
    await line(first, "entree", 500);
    const stockIn = (memberId: number, delta: number, regularization = false) => sql`
      insert into stock_movements (shop_id, product_id, delta, stock_after, member_id, reason, regularization)
      values (${shopId}, ${product}, ${delta}, 0, ${memberId}, 'Chasse', ${regularization})`;
    await stockIn(first, 3);
    await stockIn(second, 1);
    // A stock taken out is no stock put in.
    await stockIn(second, -5);
    // A regularization counts for nobody: it has its own line.
    await stockIn(second, 6, true);
    await stockIn(second, -2, true);
  } finally {
    await sql.end();
  }

  await page.goto(`/${slug}/membres`);
  // The week going on by default, Monday to Sunday, its days written in the dates:
  // the shop's first week starts at its opening, today.
  const period = page.getByRole("form", { name: "Choisir la période" });
  await expect(page.getByRole("combobox", { name: "Semaine" })).toHaveValue(`Semaine 1 · ${weekSpan(parisMonday())}`);
  await expect(period.getByLabel("Du")).toHaveValue(parisDate());
  await expect(period.getByLabel("Au")).toHaveValue(parisDate());
  // The shop's only week can be picked too.
  await page.getByRole("combobox", { name: "Semaine" }).fill("Semaine 1");
  await page.getByRole("option", { name: /^Semaine 1 · du / }).click();
  await expect(page).toHaveURL(/\?semaine=1$/);
  await expect(page.getByRole("combobox", { name: "Semaine" })).toHaveValue(`Semaine 1 · ${weekSpan(parisMonday())}`);
  const part = (n: number) => page.getByTestId(`member-${tag}-${n}`).getByRole("img");
  await expect(part(1)).toHaveAccessibleName("Sa part : 75 % des ventes, 0 % des achats, 75 % des mises en stock");
  await expect(part(2)).toHaveAccessibleName("Sa part : 25 % des ventes, 100 % des achats, 25 % des mises en stock");
  // The regularizations, far bigger here, leave the members' parts as they were.
  // Apart from every member, their own bar: their part of all the stock-ins.
  const regularization = page.getByTestId("member-regularisation");
  await expect(regularization).toContainText("Régularisation du stock");
  await expect(regularization.getByRole("img")).toHaveAccessibleName(
    "60 % des mises en stock sont dues à la régularisation",
  );
  // In the stock-ins' place: the regularizations in dark blue on the left, the members in blue on the right.
  const regularizationBars = regularization.locator(".share-bar");
  await expect(regularizationBars).toHaveCount(3);
  const split = (await regularizationBars.nth(2).boundingBox())!;
  const dark = (await regularizationBars.nth(2).locator(".share-regularization").boundingBox())!;
  const blue = (await regularizationBars.nth(2).locator(".share-members").boundingBox())!;
  expect(dark.width / split.width).toBeCloseTo(0.6, 1);
  expect(blue.width / split.width).toBeCloseTo(0.4, 1);
  expect(blue.x).toBeGreaterThan(dark.x);
  // Its percentage beside it, and nothing beside the empty places.
  await expect(regularization.locator(".share-number")).toHaveText(["", "", "60"]);
  await expect(regularizationBars.nth(2).locator(".share-regularization")).toHaveCSS("background-color", "rgb(74, 114, 168)");
  // The legend says what the dark blue stands for.
  const key = page.locator(".share-legend").getByText("régularisation", { exact: true });
  await expect(key).toBeVisible();
  expect(await key.evaluate((el) => getComputedStyle(el, "::before").backgroundColor)).toBe("rgb(74, 114, 168)");
  // The gérant who opened the shop did nothing in it yet.
  await expect(page.getByTestId("member-lomone").getByRole("img")).toHaveAccessibleName(
    "Sa part : 0 % des ventes, 0 % des achats, 0 % des mises en stock",
  );
  // Three thin bars, one above the other, each as long as its part.
  const bars = page.getByTestId(`member-${tag}-1`).locator(".share-bar");
  await expect(bars).toHaveCount(3);
  const [sales, buybacks, stock] = await Promise.all([0, 1, 2].map((i) => bars.nth(i).boundingBox()));
  expect(sales!.height).toBeLessThanOrEqual(6);
  expect(buybacks!.y).toBeGreaterThan(sales!.y);
  expect(stock!.y).toBeGreaterThan(buybacks!.y);
  const fill = await bars.nth(0).locator(":scope > span").boundingBox();
  expect(fill!.width / sales!.width).toBeCloseTo(0.75, 1);
  // Each bar is cut into ten sections, to read the tens of a percent at a glance.
  for (const i of [0, 1, 2]) expect(await sections(bars.nth(i))).toBe(10);
  expect(await sections(regularizationBars.nth(2))).toBe(10);
  // The bars' colours sit on the right, above the list.
  const legend = await page.locator(".share-legend").boundingBox();
  const list = await page.getByRole("table").boundingBox();
  expect(Math.abs(legend!.x + legend!.width - (list!.x + list!.width))).toBeLessThan(2);

  // Nor in the member's own totals: only their hunt and what they took out.
  await page.getByTestId(`member-${tag}-2`).getByRole("link", { name: "Activité" }).click();
  await expect(page.getByTestId("total-inventaire")).toContainText("(+1 / −5)");
});

test("dans la barre des ventes, les contrats livrés sont en vert foncé, au bout à droite", async ({ page }) => {
  // A shop of its own, so that no other test changes its totals.
  const shop = await openShop(page, uniqueName("Hutte des contrats"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("contrat").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId }] = await sql<{ id: number }[]>`select id from shops where slug = ${slug}`;
    const member = async (n: number) => {
      const [{ id }] = await sql<{ id: number }[]>`
        with member as (
          insert into members (username, name, password_hash) values (${`${tag}-${n}`}, ${`${tag} ${n}`}, 'x') returning id
        )
        insert into shop_members (shop_id, member_id, role) select ${shopId}, id, 'employe' from member returning member_id as id`;
      return id;
    };
    const first = await member(1);
    const second = await member(2);
    const [{ id: contract }] = await sql<{ id: number }[]>`
      insert into contracts (shop_id, name, member_id) values (${shopId}, 'Commande du jarl', ${first}) returning id`;
    const sale = (memberId: number, amount: number, contractId: number | null, cancelled = false) => sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, contract_id, cancelled_at)
      values (${shopId}, 'vente', 'Peau de loup', 1, ${amount}, ${memberId}, ${contractId}, ${cancelled ? sql`now()` : null})`;
    // The first one sold 100 septims over the counter and delivered a contract of 100.
    await sale(first, 100, null);
    await sale(first, 100, contract);
    // A cancelled delivery counts no more.
    await sale(first, 500, contract, true);
    await sale(second, 200, null);
  } finally {
    await sql.end();
  }

  await page.goto(`/${slug}/membres`);
  const part = (n: number) => page.getByTestId(`member-${tag}-${n}`).getByRole("img");
  await expect(part(1)).toHaveAccessibleName(
    "Sa part : 50 % des ventes dont 25 % en contrats, 0 % des achats, 0 % des mises en stock",
  );
  await expect(part(2)).toHaveAccessibleName("Sa part : 50 % des ventes, 0 % des achats, 0 % des mises en stock");

  // The other sales in green, then the contracts in dark green, at the end of the part on the right.
  const bar = page.getByTestId(`member-${tag}-1`).locator(".share-bar").first();
  const whole = (await bar.boundingBox())!;
  const fill = bar.locator(":scope > span");
  const contracts = bar.locator(".share-contracts");
  const green = (await fill.boundingBox())!;
  const dark = (await contracts.boundingBox())!;
  expect(green.width / whole.width).toBeCloseTo(0.5, 1);
  expect(dark.width / whole.width).toBeCloseTo(0.25, 1);
  expect(Math.abs(dark.x + dark.width - (green.x + green.width))).toBeLessThan(1);
  await expect(fill).toHaveCSS("background-color", "rgb(143, 199, 154)");
  await expect(contracts).toHaveCSS("background-color", "rgb(79, 138, 92)");
  // No contract: no dark green.
  const other = (await page.getByTestId(`member-${tag}-2`).locator(".share-contracts").boundingBox())!;
  expect(other.width).toBe(0);
  // Beside each bar, its percentage, the number alone, small and grey.
  const numbers = page.getByTestId(`member-${tag}-1`).locator(".share-number");
  await expect(numbers).toHaveText(["50", "0", "0"]);
  await expect(numbers.first()).toHaveCSS("color", "rgb(167, 165, 148)");
  const number = (await numbers.first().boundingBox())!;
  expect(number.height).toBeLessThanOrEqual(12);
  expect(number.x).toBeGreaterThan(whole.x + whole.width);
  expect(Math.abs(number.y + number.height / 2 - (whole.y + whole.height / 2))).toBeLessThan(2);
  // The legend says what the dark green stands for, right after the sales.
  const key = page.locator(".share-legend").getByText("contrats", { exact: true });
  await expect(key).toBeVisible();
  expect(await key.evaluate((el) => getComputedStyle(el, "::before").backgroundColor)).toBe("rgb(79, 138, 92)");
  // Only its mark is dark green, not the word.
  await expect(key).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.locator(".share-legend .share-key")).toHaveText([
    "ventes",
    "contrats",
    "achats",
    "mises en stock",
    "régularisation",
  ]);
});

/**
 * How many sections a share bar shows on screen: the runs of its middle row
 * that are not the colour of the gaps between them (that of the row behind).
 */
async function sections(bar: Locator) {
  const png = (await bar.screenshot({ animations: "disabled" })).toString("base64");
  return bar.page().evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const row = context.getImageData(0, Math.floor(image.height / 2), image.width, 1).data;
    // The bar is 98 px wide, sections of 8 px and gaps of 2 px: whatever its
    // sub-pixel offset, the 10th pixel is wholly in the first gap. The row
    // behind is a gradient, so a gap is any pixel close to that one's colour.
    const at = Math.round((image.width * 9) / 98) * 4;
    const isGap = (x: number) => [0, 1, 2].reduce((sum, c) => sum + Math.abs(row[x * 4 + c] - row[at + c]), 0) < 20;
    let runs = 0;
    for (let x = 0; x < image.width; x++) if (!isGap(x) && (x === 0 || isGap(x - 1))) runs++;
    return runs;
  }, png);
}

test("les barres d'une semaine passée, ou de dates choisies", async ({ page }) => {
  // A shop of its own, with its own ends of the week.
  const shop = await openShop(page, uniqueName("Hutte des semaines"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("semaine").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId }] = await sql<{ id: number }[]>`select id from shops where slug = ${slug}`;
    const member = async (n: number) => {
      const [{ id }] = await sql<{ id: number }[]>`
        with member as (
          insert into members (username, name, password_hash) values (${`${tag}-${n}`}, ${`${tag} ${n}`}, 'x') returning id
        )
        insert into shop_members (shop_id, member_id, role) select ${shopId}, id, 'employe' from member returning member_id as id`;
      return id;
    };
    const first = await member(1);
    const second = await member(2);
    const sale = (memberId: number, amount: number, at: Date) => sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at)
      values (${shopId}, 'vente', 'Peau de loup', 1, ${amount}, ${memberId}, ${at})`;
    // Week 1, last week: the first one sells everything. Week 2, this one: the second one.
    await sale(first, 200, parisInstant(addDays(parisMonday(1), 2)));
    await sale(second, 600, new Date(Date.now() - 60_000));
  } finally {
    await sql.end();
  }

  const part = (n: number) => page.getByTestId(`member-${tag}-${n}`).getByRole("img");
  await page.goto(`/${slug}/membres`);
  // The week still going, by default.
  const week = page.getByRole("combobox", { name: "Semaine" });
  await expect(week).toHaveValue(/^Semaine 2 · du /);
  await expect(part(2)).toHaveAccessibleName("Sa part : 100 % des ventes, 0 % des achats, 0 % des mises en stock");

  // The week before, found by typing.
  await week.fill("Semaine 1");
  await page.getByRole("option", { name: /^Semaine 1 · du / }).click();
  await expect(page).toHaveURL(/\?semaine=1$/);
  await expect(week).toHaveValue(/^Semaine 1 · du /);
  await expect(part(1)).toHaveAccessibleName("Sa part : 100 % des ventes, 0 % des achats, 0 % des mises en stock");
  await expect(part(2)).toHaveAccessibleName("Sa part : 0 % des ventes, 0 % des achats, 0 % des mises en stock");

  // Chosen dates take both weeks.
  const filters = page.getByRole("form", { name: "Choisir la période" });
  await filters.getByLabel("Du").fill(parisDate(-12));
  await filters.getByLabel("Au").fill(parisDate());
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/du=.*&au=/);
  await expect(week).toHaveValue("");
  await expect(part(1)).toHaveAccessibleName("Sa part : 25 % des ventes, 0 % des achats, 0 % des mises en stock");
  await expect(part(2)).toHaveAccessibleName("Sa part : 75 % des ventes, 0 % des achats, 0 % des mises en stock");

  // Back to the week still going, picked in the list.
  await week.fill("Semaine 2");
  await page.getByRole("option", { name: /^Semaine 2 · du / }).click();
  await expect(page).toHaveURL(/\?semaine=2$/);
  // The week fills the dates beside it.
  await expect(filters.getByLabel("Du")).toHaveValue(parisMonday());
  await expect(filters.getByLabel("Au")).toHaveValue(parisDate());
  await expect(part(2)).toHaveAccessibleName("Sa part : 100 % des ventes, 0 % des achats, 0 % des mises en stock");
});

test("l'activité d'un membre s'ouvre sur la semaine ou les dates choisies, et y ramène", async ({ page }) => {
  // A shop of its own, with its own ends of the week.
  const shop = await openShop(page, uniqueName("Hutte des activités"));
  const slug = shop.split("/")[1];
  const tag = uniqueName("activite").toLowerCase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [{ id: shopId }] = await sql<{ id: number }[]>`select id from shops where slug = ${slug}`;
    const [{ id }] = await sql<{ id: number }[]>`
      with member as (
        insert into members (username, name, password_hash) values (${tag}, ${tag}, 'x') returning id
      )
      insert into shop_members (shop_id, member_id, role) select ${shopId}, id, 'employe' from member returning member_id as id`;
    const sale = (amount: number, at: Date) => sql`
      insert into transactions (shop_id, kind, label, quantity, amount, member_id, created_at)
      values (${shopId}, 'vente', 'Peau de loup', 1, ${amount}, ${id}, ${at})`;
    // 200 in week 1, last week; 600 in week 2, this one.
    await sale(200, parisInstant(addDays(parisMonday(1), 2)));
    await sale(600, new Date(Date.now() - 60_000));
  } finally {
    await sql.end();
  }

  const sales = page.getByTestId("total-ventes").locator(".stat-value");
  const week = page.getByRole("combobox", { name: "Semaine" });
  await page.goto(`/${slug}/membres`);
  await week.fill("Semaine 1");
  await page.getByRole("option", { name: /^Semaine 1 · du / }).click();
  await expect(page).toHaveURL(/\?semaine=1$/);

  // The member's activity keeps the week picked.
  await page.getByTestId(`member-${tag}`).getByRole("link", { name: "Activité" }).click();
  await expect(page).toHaveURL(/\/membres\/\d+\?semaine=1$/);
  await expect(week).toHaveValue(/^Semaine 1 · du /);
  await expect(sales).toHaveText("+200 septims");
  // Another week, picked there too.
  await week.fill("Semaine 2");
  await page.getByRole("option", { name: /^Semaine 2 · du / }).click();
  await expect(page).toHaveURL(/\/membres\/\d+\?semaine=2$/);
  await expect(sales).toHaveText("+600 septims");
  // Back to the members on that week.
  await page.getByRole("link", { name: "Retour aux membres" }).click();
  await expect(page).toHaveURL(/\/membres\?semaine=2$/);
  await expect(week).toHaveValue(/^Semaine 2 · du /);

  // Chosen dates go along too.
  const filters = page.getByRole("form", { name: "Choisir la période" });
  await filters.getByLabel("Du").fill(parisDate(-12));
  await filters.getByLabel("Au").fill(parisDate());
  await filters.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/du=.*&au=/);
  await page.getByTestId(`member-${tag}`).getByRole("link", { name: "Activité" }).click();
  await expect(page).toHaveURL(/\/membres\/\d+\?du=.*&au=/);
  await expect(filters.getByLabel("Du")).toHaveValue(parisDate(-12));
  await expect(week).toHaveValue("");
  await expect(sales).toHaveText("+800 septims");
});
