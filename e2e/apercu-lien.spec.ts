import { expect, test, type APIRequestContext } from "@playwright/test";
import { COMPTOIR, createContract, openShop, uniqueName } from "./helpers";

// Discord's robot, which reads a pasted link without being signed in.
const DISCORD_BOT = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";

/** The link preview tags Discord reads at `path`, after following its redirects. */
async function preview(request: APIRequestContext, path: string) {
  const response = await request.get(path, { headers: { "user-agent": DISCORD_BOT } });
  expect(response.ok()).toBe(true);
  const html = await response.text();
  const tag = (property: string) =>
    html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1]?.replaceAll("&#x27;", "'") ?? null;
  return { html, title: tag("og:title"), description: tag("og:description"), image: tag("og:image") };
}

test("une page d'une boutique collée dans Discord : l'aperçu nomme la page et la boutique, avec son logo", async ({
  page,
  request,
}) => {
  const name = uniqueName("Aperçu de Lomone");
  const shop = await openShop(page, name);

  const map = await preview(request, `${shop}/carte`);
  expect(map.title).toBe(`Carte · ${name}`);
  expect(map.description).toBe("Les lieux et les créatures notés par les membres de la boutique : chacun ajoute ceux qu'il connaît et corrige ceux qui sont faux.");
  expect(map.image).toBeNull(); // The app's mark is an SVG, which Discord doesn't show.

  expect((await preview(request, shop)).title).toBe(`Grand livre · ${name}`);
  expect((await preview(request, `${shop}/achat-vente/vente`)).title).toBe(`Nouvelle vente · ${name}`);

  // Once the shop has a logo, it comes with the preview.
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Réglages" }).click();
  const section = page.getByRole("region", { name: "Logo" });
  await section.getByLabel("Image du logo").setInputFiles("e2e/fixtures/logo.png");
  await section.getByRole("button", { name: "Enregistrer le logo" }).click();
  await expect(section.getByRole("status")).toHaveText("Logo enregistré.");
  const image = (await preview(request, `${shop}/inventaire`)).image;
  expect(image).toMatch(new RegExp(`^https?://[^/]+${shop}/logo\\?v=\\d+$`));
  const logo = await request.get(image!);
  expect(logo.headers()["content-type"]).toBe("image/png");
});

test("l'aperçu d'un contrat ne dit que la page, rien de ce qu'il contient", async ({ request }) => {
  const contract = uniqueName("Commande secrète");
  const id = await createContract(contract, []);
  const shown = await preview(request, `${COMPTOIR}/contrats/${id}`);
  expect(shown.title).toMatch(/^Contrats · /);
  expect(shown.html).not.toContain(contract);
});

test("hors d'une boutique, ou pour une boutique qui n'existe pas, l'aperçu est celui du Codex", async ({ request }) => {
  for (const path of ["/connexion", "/inconnue-de-tous/carte"]) {
    const shown = await preview(request, path);
    expect(shown.title).toBeNull();
    expect(shown.html).toContain('<meta name="description" content="Stock, achats et ventes des boutiques');
    expect(shown.html).toContain("<title>Codex enchanté</title>");
  }
});
