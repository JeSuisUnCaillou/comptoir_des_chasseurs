import { expect, test } from "@playwright/test";

// Banners linked from outside the app (Discord, the game's forum): anyone can open them.
for (const path of ["/images/banniere-bienvenue-vendeaume.png", "/images/banniere-guilde-des-chasseurs.png"]) {
  test(`la bannière ${path} s'ouvre sans être connecté`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
  });
}
