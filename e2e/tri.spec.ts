import { expect, test } from "@playwright/test";
import { createMember, createProduct, loginAsGerant, uniqueName } from "./helpers";

// Case and accents must not push "Élan" after "zèbre". Each category in its
// order (hides, meats, other resources), by name, the leather first in its own.
test("la page Marchandises montre chaque catégorie dans son ordre, chacune par nom, le cuir en tête de la sienne", async ({ page }) => {
  const tag = uniqueName("Tri stock");
  await createProduct(`${tag} zèbre`);
  await createProduct(`${tag} Élan`);
  await createProduct(`${tag} loup`);
  await createProduct(`${tag} sanglier`, { category: "Viandes et venaison", unit: "morceau" });
  await createProduct(`${tag} Aurochs`, { category: "Viandes et venaison", unit: "morceau" });
  await createProduct(`${tag} Argent`, { category: "Autres ressources", unit: "lingot" });
  await createProduct(`${tag} Cuir`, { category: "Autres ressources", leather: true, unit: "pièce" });
  // A leading digit puts this resource ahead of the others by name.
  await createProduct(`0 ${tag} Ambre`, { category: "Autres ressources", unit: "pierre" });
  await loginAsGerant(page);

  await page.goto("/inventaire");
  await page.getByLabel("Rechercher une marchandise").fill(tag);
  await expect(page.locator(".stock-name")).toHaveText([
    `${tag} Élan`,
    `${tag} loup`,
    `${tag} zèbre`,
    `${tag} Aurochs`,
    `${tag} sanglier`,
    `${tag} Cuir`,
    `0 ${tag} Ambre`,
    `${tag} Argent`,
  ]);

  // The sale form keeps its category groups in order, sorted by name inside each.
  await page.goto("/achat-vente/vente");
  const box = page.getByRole("combobox", { name: "Marchandise" });
  await box.fill(tag);
  const list = page.getByRole("listbox");
  await expect(list.getByRole("option")).toHaveText([
    `${tag} Élan`,
    `${tag} loup`,
    `${tag} zèbre`,
    `${tag} Aurochs`,
    `${tag} sanglier`,
    `0 ${tag} Ambre`,
    `${tag} Argent`,
    `${tag} Cuir`,
    "Autre article (hors stock)…",
  ]);
  await expect(list.locator(".combobox-group")).toHaveText(["Peaux", "Viandes et venaison", "Autres ressources"]);
});

test("les membres sont rangés par nom, gérants et employés mêlés", async ({ page }) => {
  // A leading digit keeps them on the first page, ahead of the other tests' members.
  const tag = uniqueName("0 tri");
  const usernames = ["elan", "loup", "zebre"].map((n) => uniqueName(n).toLowerCase());
  await createMember(usernames[2], "mot-de-passe", "gerant", `${tag} zèbre`);
  await createMember(usernames[0], "mot-de-passe", "employe", `${tag} Élan`);
  await createMember(usernames[1], "mot-de-passe", "gerant", `${tag} loup`);
  await loginAsGerant(page);

  await page.goto("/membres");
  // A union locator lists the rows in page order.
  const rows = page.locator(usernames.map((u) => `[data-testid='member-${u}']`).join(", "));
  await expect(rows.locator("td:first-child")).toHaveText(usernames);
});
