import { expect, test } from "@playwright/test";
import { COMPTOIR, loginAsGerant } from "./helpers";

// Each page: its title, then what it holds. No line under the title, no second title saying it again.
const PAGES: { path: string; title: string; gone: string[] }[] = [
  {
    path: "",
    title: "Grand livre",
    gone: ["Les comptes et les échanges de la boutique", "La caisse de la boutique", "Commandes à honorer", "Affichage de la boutique"],
  },
  { path: "/recettes", title: "Recettes", gone: ["Ce que la boutique fabrique", "Ressources → produits", "Les recettes"] },
  { path: "/contrats", title: "Contrats", gone: ["Ce qu'on nous demande", "Commandes à honorer"] },
  { path: "/contacts", title: "Contacts", gone: ["Fournisseurs et clients", "Réseau commercial de la boutique"] },
  { path: "/annonces", title: "Annonces", gone: ["Les annonces laissées", "Annonce publique", "Votre annonce sera visible"] },
  { path: "/semaines", title: "Semaines", gone: ["Les chiffres de chaque semaine"] },
  { path: "/a-regler", title: "À régler", gone: ["Ce qu'il te reste à faire"] },
  { path: "/reglages", title: "Réglages de la boutique", gone: ["Le nom, l'adresse et le logo"] },
];

test("chaque page dit son titre une fois, sans phrase dessous", async ({ page }) => {
  await loginAsGerant(page);
  for (const { path, title, gone } of PAGES) {
    await page.goto(`${COMPTOIR}${path}`);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: title, exact: true })).toHaveCount(1);
    for (const text of gone) await expect(page.getByText(text), `${path} : « ${text} »`).toHaveCount(0);
  }
  // The Grand livre has one title per part: the till, then the contracts, the board, the register.
  await page.goto(COMPTOIR);
  await expect(page.getByRole("heading", { name: /^Bonjour/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Caisse" })).toBeVisible();
});

test("le bouton à côté du titre est aligné sur son bas", async ({ page }) => {
  await loginAsGerant(page);
  for (const [path, title, button] of [
    ["/contrats", "Contrats", "Nouveau contrat"],
    ["/recettes", "Recettes", "Nouvelle recette"],
    ["/contacts", "Contacts", "Ajouter un contact"],
  ]) {
    await page.goto(`${COMPTOIR}${path}`);
    const head = (await page.getByRole("heading", { name: title, level: 1 }).boundingBox())!;
    const link = (await page.getByRole("link", { name: button }).boundingBox())!;
    expect(Math.abs(head.y + head.height - (link.y + link.height)), path).toBeLessThanOrEqual(2);
  }
});
