import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import {
  ALERT,
  COMPTOIR,
  createMember,
  loginAs,
  loginAsGerant,
  makeSuperAdmin,
  newEmployeePage,
  openAccount,
  setRole,
  uniqueName,
} from "./helpers";

// Discord is played by e2e/fake-discord.mjs, started by playwright.config.ts.

/** A Discord account unique to this test. */
function discordAccount(prefix: string) {
  const name = uniqueName(prefix);
  return { id: String(Math.floor(Math.random() * 1e15)), name };
}

/** On the fake Discord page: says who the visitor is on Discord, and accepts. */
async function approveOnDiscord(page: Page, account: { id: string; name: string }) {
  await expect(page.getByRole("heading", { name: "Faux Discord" })).toBeVisible();
  await page.getByLabel("Identifiant Discord").fill(account.id);
  await page.getByLabel("Nom Discord").fill(account.name);
  await page.getByRole("button", { name: "Autoriser" }).click();
}

async function signInWithDiscord(page: Page, account: { id: string; name: string }, path = "/connexion") {
  await page.goto(path);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, account);
}

/** A Discord account whose username, its name in lower case, is a valid Discord username. */
function discordAccountWithUsername(prefix: string) {
  const name = `${prefix}_${Math.random().toString(36).slice(2, 7)}`;
  return { id: String(10 ** 17 + Math.floor(Math.random() * 1e15)), name, username: name.toLowerCase() };
}

/** Makes an account one that only Discord opens, as one opened by a Discord invitation. */
async function withoutPassword(username: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`update members set password_hash = '' where username = ${username}`;
  } finally {
    await sql.end();
  }
}

/** The super admin, signed in, types an account's Discord on its page « Modifier ». */
async function setDiscordAsSuperAdmin(page: Page, username: string, value: string) {
  await openAccount(page, username);
  const section = page.getByRole("region", { name: "Discord" });
  await section.getByLabel("Identifiant ou nom d'utilisateur Discord").fill(value);
  await section.getByRole("button", { name: "Enregistrer le Discord" }).click();
  return section;
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
}

test("un membre lie Discord depuis Mon compte, puis entre avec Discord", async ({ browser }) => {
  const { page } = await newEmployeePage(browser, "discord-lie");
  const discord = discordAccount("Hrodulf");

  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(page, discord);

  await expect(page).toHaveURL(/\/mot-de-passe\?discord=lie$/);
  await expect(page.getByRole("status")).toHaveText(
    "Ton compte Discord est lié : tu peux maintenant te connecter avec Discord.",
  );
  await expect(page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();

  await logout(page);
  await signInWithDiscord(page, discord, `${COMPTOIR}/inventaire`);
  await expect(page).toHaveURL(/\/inventaire$/);
  await expect(page.getByRole("heading", { name: "Marchandises", exact: true })).toBeVisible();
});

test("un compte Discord inconnu se lie en entrant une fois avec son mot de passe", async ({ page }) => {
  const username = uniqueName("discord-inconnu").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const discord = discordAccount("Ysolda");

  await signInWithDiscord(page, discord);
  await expect(page).toHaveURL(/\/connexion\?discord=inconnu$/);
  await expect(page.getByRole("status")).toContainText(
    `Ton compte Discord ${discord.name} n'est encore lié à aucun membre.`,
  );
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeHidden();

  await loginAs(page, username, "mot-de-passe");
  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();

  await logout(page);
  await signInWithDiscord(page, discord);
  await expect(page.getByRole("heading", { name: "Grand livre" })).toBeVisible();
});

test("« Ce n'est pas mon compte Discord » ne lie rien", async ({ page }) => {
  const username = uniqueName("discord-pas-moi").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");

  await signInWithDiscord(page, discordAccount("Inconnu"));
  await page.getByRole("button", { name: "Ce n'est pas mon compte Discord" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  await expect(page.getByRole("status")).toBeHidden();

  await loginAs(page, username, "mot-de-passe");
  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(page.getByRole("link", { name: "Lier mon compte Discord" })).toBeVisible();
});

test("un compte Discord ne se lie qu'à un seul membre", async ({ browser }) => {
  const discord = discordAccount("Partage");
  const first = await newEmployeePage(browser, "discord-premier");
  await first.page.goto(`${COMPTOIR}/mot-de-passe`);
  await first.page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(first.page, discord);
  await expect(first.page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();

  const second = await newEmployeePage(browser, "discord-second");
  await second.page.goto(`${COMPTOIR}/mot-de-passe`);
  await second.page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(second.page, discord);
  await expect(second.page.locator(ALERT)).toHaveText("Ce compte Discord est déjà lié à un autre membre.");
  await expect(second.page.getByRole("link", { name: "Lier mon compte Discord" })).toBeVisible();
});

test("délier Discord ferme les sessions ouvertes avec Discord", async ({ browser }) => {
  const { page, username } = await newEmployeePage(browser, "discord-delie");
  const discord = discordAccount("Delie");
  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(page, discord);
  await expect(page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await signInWithDiscord(other, discord);
  await expect(other.getByRole("heading", { name: "Grand livre" })).toBeVisible();

  await page.getByRole("button", { name: "Délier Discord" }).click();
  await expect(page.getByRole("status")).toHaveText("Discord n'est plus lié à ton compte.");
  await expect(page.getByRole("link", { name: "Lier mon compte Discord" })).toBeVisible();

  await other.reload();
  await expect(other).toHaveURL(/\/connexion/);
  await signInWithDiscord(other, discord);
  await expect(other.getByRole("status")).toContainText("n'est encore lié à aucun membre");
  await loginAs(other, username, "mot-de-passe");
});

test("délier Discord ne rouvre pas la session qu'avait fermée la liaison", async ({ browser }) => {
  const { page, username } = await newEmployeePage(browser, "discord-relie");
  const discord = discordAccount("Relie");

  // Another device, signed in with the password before Discord is linked.
  const shared = await (await browser.newContext()).newPage();
  await loginAs(shared, username, "mot-de-passe");
  await shared.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(shared.getByRole("link", { name: "Lier mon compte Discord" })).toBeVisible();
  const oldCookies = await shared.context().cookies();

  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(page, discord);
  await expect(page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();
  await shared.reload();
  await expect(shared).toHaveURL(/\/connexion/);

  await page.getByRole("button", { name: "Délier Discord" }).click();
  await expect(page.getByRole("status")).toHaveText("Discord n'est plus lié à ton compte.");

  // The cookie kept from before the link opens nothing after the unlink.
  const stale = await (await browser.newContext()).newPage();
  await stale.context().addCookies(oldCookies);
  await stale.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(stale).toHaveURL(/\/connexion/);

  // Linking the same Discord again does not bring it back either.
  await page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(page, discord);
  await expect(page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();
  await stale.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(stale).toHaveURL(/\/connexion/);
});

test("un membre désactivé n'entre pas avec Discord", async ({ browser }) => {
  const { page, username } = await newEmployeePage(browser, "discord-desactive");
  const discord = discordAccount("Desactive");
  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await page.getByRole("link", { name: "Lier mon compte Discord" }).click();
  await approveOnDiscord(page, discord);
  await expect(page.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();
  await logout(page);

  await setRole(username, "desactive");
  await signInWithDiscord(page, discord);
  await expect(page.locator(ALERT)).toHaveText("Ce compte n'a plus accès à aucune boutique.");
});

test("refuser sur Discord ramène à la connexion avec un message", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.locator(ALERT)).toHaveText("La connexion avec Discord n'a pas abouti. Réessaie.");
});

test("un retour de Discord sans le bon état ne connecte personne", async ({ page }) => {
  await page.goto("/auth/discord/callback?code=forge&state=forge");
  await expect(page).toHaveURL(/\/connexion\?discord=erreur$/);
  await expect(page.locator(ALERT)).toHaveText("La connexion avec Discord n'a pas abouti. Réessaie.");
});

test("le super admin lie un compte à un identifiant Discord, qui l'ouvre ensuite", async ({ browser }) => {
  const username = uniqueName("discord-par-id").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const discord = discordAccountWithUsername("Brynjolf");

  const admin = await (await browser.newContext()).newPage();
  await loginAsGerant(admin);
  const section = await setDiscordAsSuperAdmin(admin, username, discord.id);
  await expect(section.getByRole("status")).toHaveText("Discord enregistré.");
  await expect(section.getByTestId("discord-state")).toHaveText(`Lié à un compte Discord · identifiant ${discord.id}`);

  const member = await (await browser.newContext()).newPage();
  await signInWithDiscord(member, discord);
  await expect(member.getByRole("heading", { name: "Grand livre" })).toBeVisible();
  await member.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(member.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();

  // The first sign-in brought Discord's name and username.
  await admin.reload();
  await expect(section.getByTestId("discord-state")).toHaveText(
    `Lié à ${discord.name} (@${discord.username}) · identifiant ${discord.id}`,
  );

  // Emptied, the field unlinks: Discord opens the account no more.
  await section.getByLabel("Identifiant ou nom d'utilisateur Discord").fill("");
  await section.getByRole("button", { name: "Enregistrer le Discord" }).click();
  await expect(section.getByRole("status")).toHaveText("Discord délié.");
  await expect(section.getByTestId("discord-state")).toHaveText("Aucun Discord lié");
  await member.reload();
  await expect(member).toHaveURL(/\/connexion/);
  await signInWithDiscord(member, discord);
  await expect(member.getByRole("status")).toContainText("n'est encore lié à aucun membre");
});

test("le super admin donne un nom d'utilisateur Discord, lié à sa première connexion", async ({ browser }) => {
  const username = uniqueName("discord-par-nom").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const discord = discordAccountWithUsername("Vilkas");

  const admin = await (await browser.newContext()).newPage();
  await loginAsGerant(admin);
  const section = await setDiscordAsSuperAdmin(admin, username, `@${discord.name}`);
  await expect(section.getByRole("status")).toHaveText("Discord enregistré.");
  await expect(section.getByTestId("discord-state")).toHaveText(`Lié à la première connexion de @${discord.username}`);

  const member = await (await browser.newContext()).newPage();
  await signInWithDiscord(member, discord);
  await expect(member.getByRole("heading", { name: "Grand livre" })).toBeVisible();

  await admin.reload();
  await expect(section.getByTestId("discord-state")).toHaveText(
    `Lié à ${discord.name} (@${discord.username}) · identifiant ${discord.id}`,
  );

  // Another account cannot be given the same Discord.
  const other = uniqueName("discord-double").toLowerCase();
  await createMember(other, "mot-de-passe", "employe");
  const second = await setDiscordAsSuperAdmin(admin, other, discord.id);
  await expect(second.locator(ALERT)).toHaveText("Ce compte Discord est déjà lié à un autre membre.");
  await second.getByLabel("Identifiant ou nom d'utilisateur Discord").fill(discord.name);
  await second.getByRole("button", { name: "Enregistrer le Discord" }).click();
  await expect(second.locator(ALERT)).toHaveText("Ce compte Discord est déjà lié à un autre membre.");
  await second.getByLabel("Identifiant ou nom d'utilisateur Discord").fill("pas un nom !");
  await second.getByRole("button", { name: "Enregistrer le Discord" }).click();
  await expect(second.locator(ALERT)).toHaveText("Ni un identifiant ni un nom d'utilisateur Discord.");
});

test("un gérant qui n'est pas super admin ne voit pas le Discord d'un compte", async ({ browser }) => {
  const gerant = uniqueName("discord-gerant").toLowerCase();
  await createMember(gerant, "mot-de-passe", "gerant");
  const employe = uniqueName("discord-employe").toLowerCase();
  await createMember(employe, "mot-de-passe", "employe");

  const page = await (await browser.newContext()).newPage();
  await loginAs(page, gerant, "mot-de-passe");
  await openAccount(page, employe);
  await expect(page.getByRole("heading", { name: "Nom, titre et rôle" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Discord" })).toHaveCount(0);
});

test("le super admin ne délie pas un compte sans mot de passe", async ({ browser }) => {
  const username = uniqueName("discord-sans-mdp").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  await withoutPassword(username);
  const discord = discordAccountWithUsername("Aela");

  const admin = await (await browser.newContext()).newPage();
  await loginAsGerant(admin);
  await setDiscordAsSuperAdmin(admin, username, discord.name);
  const section = admin.getByRole("region", { name: "Discord" });
  await expect(section.getByRole("status")).toHaveText("Discord enregistré.");
  await section.getByLabel("Identifiant ou nom d'utilisateur Discord").fill("");
  await section.getByRole("button", { name: "Enregistrer le Discord" }).click();
  await expect(section.locator(ALERT)).toHaveText(
    "Ce compte n'a pas de mot de passe : sans Discord, plus rien ne l'ouvrirait.",
  );
  await expect(section.getByTestId("discord-state")).toHaveText(`Lié à la première connexion de @${discord.username}`);
});

test("un nom d'utilisateur Discord attendu entre aussi par un lien d'invitation", async ({ browser }) => {
  const username = uniqueName("discord-attendu").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");
  const discord = discordAccountWithUsername("Farkas");

  const admin = await (await browser.newContext()).newPage();
  await loginAsGerant(admin);
  await setDiscordAsSuperAdmin(admin, username, discord.name);
  await expect(admin.getByRole("region", { name: "Discord" }).getByRole("status")).toHaveText("Discord enregistré.");

  await admin.goto(`${COMPTOIR}/membres/inviter`);
  const invite = admin.getByRole("region", { name: "Lien d'invitation" });
  await invite.getByRole("button", { name: "Créer un lien d'invitation" }).click();
  const field = invite.getByLabel("Nouveau lien d'invitation");
  await expect(field).toHaveValue(/\/invitation\//);
  const link = await field.inputValue();

  const member = await (await browser.newContext()).newPage();
  await member.goto(link);
  await member.getByRole("link", { name: "Entrer avec Discord" }).click();
  await approveOnDiscord(member, discord);
  await expect(member.getByRole("heading", { name: "Grand livre" })).toBeVisible();
  // The awaited account took the link: no new account was opened.
  await member.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(member.getByText(`Identifiant : ${username}`)).toBeVisible();
  await expect(member.getByText(`Lié au compte Discord ${discord.name}`)).toBeVisible();
});

test("le super admin qui change son propre Discord reste connecté", async ({ page }) => {
  // A super admin of its own, not to close the sessions of the shared one.
  const boss = uniqueName("discord-boss").toLowerCase();
  await createMember(boss, "mot-de-passe", "gerant");
  await makeSuperAdmin(boss);
  const discord = discordAccountWithUsername("Kodlak");

  await loginAs(page, boss, "mot-de-passe");
  const section = await setDiscordAsSuperAdmin(page, boss, discord.id);
  await expect(section.getByRole("status")).toHaveText("Discord enregistré.");
  await page.reload();
  await expect(section.getByTestId("discord-state")).toHaveText(`Lié à un compte Discord · identifiant ${discord.id}`);
});
