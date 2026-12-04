import { expect, test, type Page } from "@playwright/test";
import { touchingBlocks } from "./blocs";
import { openShop, uniqueName } from "./helpers";

async function cashMovement(page: Page, shop: string, direction: string, amount: string, motif: string, pending: boolean) {
  await page.goto(`${shop}/achat-vente/caisse`);
  const form = page.getByRole("region", { name: "Inscrire un mouvement de caisse" });
  await form.getByRole("radio", { name: direction }).check();
  await form.getByLabel("Montant (septims)").fill(amount);
  await form.getByLabel("Motif").fill(motif);
  if (pending) await form.getByLabel("Pas encore mis en caisse").check();
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(page.getByRole("status")).toContainText(`Mouvement inscrit : ${motif}`);
}

test("compter le coffre est une façon à part d'inscrire le mouvement de caisse : l'écart avec la caisse le fait", async ({ browser }) => {
  // A shop of its own: no other test moves its till.
  const page = await (await browser.newContext()).newPage();
  const shop = await openShop(page, uniqueName("Coffre"));
  // 100 septims in the till, and 9 waiting for it.
  await cashMovement(page, shop, "Entrée d'argent", "100", uniqueName("Caisse de départ"), false);
  await cashMovement(page, shop, "Entrée d'argent", "9", uniqueName("Apport du gérant"), true);

  await page.goto(`${shop}/achat-vente/caisse`);
  const form = page.getByRole("region", { name: "Inscrire un mouvement de caisse" });
  const preview = form.getByTestId("apercu-caisse");
  const waiting = form.getByTestId("caisse-en-attente");
  // Typing the movement: no count, and no word about counting.
  await expect(form.getByRole("radio", { name: "Saisir un montant" })).toBeChecked();
  await expect(form.getByLabel(/comptés dans le coffre/)).toHaveCount(0);
  await expect(waiting).toHaveCount(0);

  // Counting: the count alone, without the direction, the amount or the till box.
  await form.getByText("Compter le coffre").click();
  await expect(form.getByRole("radio", { name: "Compter le coffre" })).toBeChecked();
  await expect(form.getByRole("radio", { name: "Entrée d'argent" })).toHaveCount(0);
  await expect(form.getByLabel("Montant (septims)")).toHaveCount(0);
  await expect(form.getByLabel("Pas encore mis en caisse")).toHaveCount(0);
  await expect(form.getByLabel("Motif")).toHaveValue("Correction de caisse");
  // Lines not yet in the till are pointed out before counting.
  await expect(waiting).toContainText("Des écritures ne sont pas encore en caisse");
  await expect(preview).toHaveText("Caisse actuelle : 100 septims");

  const counted = form.getByLabel("Septims comptés dans le coffre");
  const gap = form.getByTestId("ecart-coffre");
  // More in the coffer than in the till: money in, for the gap.
  await counted.fill("220");
  await expect(gap).toHaveText("Entrée d'argent : 120 septims");
  await expect(preview).toHaveText("Caisse actuelle : 100 septims → après : 220 septims");
  // Both ways, with the warning and the gap, keep their blocks apart at any width.
  for (const way of ["Compter le coffre", "Saisir un montant"]) {
    await form.getByText(way, { exact: true }).click();
    for (const width of [320, 390, 600, 1000, 1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await touchingBlocks(page), `${way} à ${width} px`).toEqual([]);
    }
  }
  await form.getByText("Compter le coffre", { exact: true }).click();
  await expect(gap).toHaveText("Entrée d'argent : 120 septims");

  // Less: money out.
  await counted.fill("93");
  await expect(gap).toHaveText("Sortie d'argent : 7 septims");

  // The same: nothing to write.
  await counted.fill("100");
  await expect(gap).toHaveText("La caisse est juste : rien à inscrire.");
  await expect(form.getByRole("button", { name: "Inscrire le mouvement" })).toBeDisabled();

  // Written, the gap is a movement like any other.
  const motif = uniqueName("Comptage du coffre");
  await counted.fill("115");
  await form.getByLabel("Motif").fill(motif);
  await form.getByRole("button", { name: "Inscrire le mouvement" }).click();
  await expect(page.getByRole("status")).toHaveText(`Mouvement inscrit : ${motif}, +15 septims.`);

  // The warning leads to the lines waiting for the till.
  await page.goto(`${shop}/achat-vente/caisse`);
  await form.getByText("Compter le coffre").click();
  await waiting.getByRole("link", { name: "Valide ou annule-les" }).click();
  await expect(page).toHaveURL(/type=attente/);
});
