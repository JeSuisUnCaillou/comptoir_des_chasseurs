import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { SignJWT, generateKeyPair, importPKCS8 } from "jose";
import { COMPTOIR, GERANT, createMember, uniqueName } from "./helpers";
import { TEST_PREVIEW_PRIVATE_KEY } from "./preview-login-key";

/** The sign-in link scripts/preview/lien-connexion.mjs prints for a page of the app under test. */
function previewLink(path: string, ...options: string[]) {
  const output = execFileSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/preview/lien-connexion.mjs", `http://localhost:3000${path}`, ...options],
    { env: { ...process.env, PREVIEW_LOGIN_PRIVATE_KEY: TEST_PREVIEW_PRIVATE_KEY }, encoding: "utf8" },
  );
  return output.trim();
}

test("un lien de connexion de preview ouvre la page déjà connecté, comme super admin", async ({ page }) => {
  await page.goto(previewLink(`${COMPTOIR}/membres?x=1`));

  await expect(page).toHaveURL(new RegExp(`${COMPTOIR}/membres\\?x=1$`));
  await expect(page.getByRole("heading", { name: "Membres" })).toBeVisible();

  // Still signed in on the next page, without the link.
  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(page.getByText(`Identifiant : ${GERANT.username}`)).toBeVisible();
});

test("un lien de connexion de preview peut ouvrir le compte d'un employé", async ({ page }) => {
  const username = uniqueName("lien").toLowerCase();
  await createMember(username, "mot-de-passe", "employe");

  // An employé who opens a gérant page lands on the Grand livre: the link signed in as them.
  await page.goto(previewLink(`${COMPTOIR}/reglages`, `--compte=${username}`));
  await expect(page.getByRole("heading", { name: "Grand livre" })).toBeVisible();
  await page.goto(`${COMPTOIR}/mot-de-passe`);
  await expect(page.getByText(`Identifiant : ${username}`)).toBeVisible();
});

test("un lien de preview d'un compte désactivé ne connecte pas", async ({ page }) => {
  const username = uniqueName("lien").toLowerCase();
  await createMember(username, "mot-de-passe", "desactive");

  await page.goto(previewLink(`${COMPTOIR}/inventaire`, `--compte=${username}`));
  await expect(page).toHaveURL(/\/connexion\?suite=%2Fle-comptoir-des-chasseurs%2Finventaire$/);
});

test("un lien signé par une autre clé mène à la page de connexion, qui garde la page à ouvrir", async ({
  page,
}) => {
  const { privateKey } = await generateKeyPair("EdDSA");
  const forged = await new SignJWT({})
    .setProtectedHeader({ alg: "EdDSA" })
    .setAudience("comptoir-preview-login")
    .setExpirationTime("1h")
    .sign(privateKey);

  await page.goto(`/auth/preview?jeton=${forged}&suite=${encodeURIComponent(`${COMPTOIR}/inventaire`)}`);
  await expect(page).toHaveURL(/\/connexion\?suite=%2Fle-comptoir-des-chasseurs%2Finventaire$/);
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
});

test("un lien de preview expiré mène à la page de connexion", async ({ page }) => {
  const link = new URL(previewLink(`${COMPTOIR}/inventaire`));
  const expired = await new SignJWT({})
    .setProtectedHeader({ alg: "EdDSA" })
    .setAudience("comptoir-preview-login")
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(await importPKCS8(TEST_PREVIEW_PRIVATE_KEY, "EdDSA"));
  link.searchParams.set("jeton", expired);

  await page.goto(link.pathname + link.search);
  await expect(page).toHaveURL(/\/connexion\?suite=/);
});
