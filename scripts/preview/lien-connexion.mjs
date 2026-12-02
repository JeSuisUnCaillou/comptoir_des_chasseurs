// Prints a sign-in link for a page of a preview: whoever opens it lands on
// that page already signed in (app/auth/preview/route.ts), by default as the
// preview's super admin. Previews only: production ignores these links.
//
//   node scripts/preview/lien-connexion.mjs <page address> [--compte=<username>] [--jours=14]
//
// The private key comes from --cle=<PEM file> or PREVIEW_LOGIN_PRIVATE_KEY.
// Claude sessions keep it outside the repository (CLAUDE.md § Donner un lien
// pour essayer). A link opens the preview to anyone who has it until it
// expires: never put one in a pull request, an issue or a commit.
import { readFileSync } from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import { PREVIEW_LOGIN_AUDIENCE, PREVIEW_LOGIN_PARAM } from "../../lib/auth/preview-login-token.ts";
import { RETURN_PARAM } from "../../lib/auth/return-path.ts";

const MAX_DAYS = 30;

const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const page = args.find((a) => !a.startsWith("--"));
if (!page) {
  console.error("Usage : node scripts/preview/lien-connexion.mjs <adresse de la page> [--compte=<identifiant>] [--jours=14] [--cle=<fichier>]");
  process.exit(1);
}

const keyFile = option("cle");
const pem = keyFile ? readFileSync(keyFile, "utf8") : process.env.PREVIEW_LOGIN_PRIVATE_KEY;
if (!pem) {
  console.error("Clé privée absente : --cle=<fichier> ou PREVIEW_LOGIN_PRIVATE_KEY.");
  process.exit(1);
}

const days = Number(option("jours") ?? 14);
if (!(days > 0 && days <= MAX_DAYS)) {
  console.error(`--jours : entre 1 et ${MAX_DAYS}.`);
  process.exit(1);
}

const url = new URL(page);
const jwt = new SignJWT({}).setProtectedHeader({ alg: "EdDSA" }).setAudience(PREVIEW_LOGIN_AUDIENCE).setIssuedAt();
const account = option("compte");
if (account) jwt.setSubject(account.trim().toLowerCase());
const token = await jwt.setExpirationTime(`${Math.round(days * 24)}h`).sign(await importPKCS8(pem, "EdDSA"));

const link = new URL("/auth/preview", url.origin);
link.searchParams.set(PREVIEW_LOGIN_PARAM, token);
link.searchParams.set(RETURN_PARAM, url.pathname + url.search + url.hash);
console.log(link.toString());
