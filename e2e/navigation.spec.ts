import { expect, test, type Locator, type Page, type Request } from "@playwright/test";
import { COMPTOIR, loginAsGerant } from "./helpers";

/**
 * Holds every request for `path` made from now on until the returned function
 * is called, so the page stays slow to arrive.
 */
async function holdRequests(page: Page, path: string) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      await released;
      await route.continue();
    },
  );
  return release;
}

function menuLink(page: Page, name: string) {
  return page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name });
}

/**
 * Puts the pointer on `link`, as just before a click, until a prefetch of
 * `path` has left and every one of them has ended (arrived or cut short).
 */
async function hoverUntilPrefetched(page: Page, link: Locator, path: string) {
  const inFlight = new Set<Request>();
  let seen = 0;
  const started = (request: Request) => {
    if (new URL(request.url()).pathname !== path || !request.headers()["next-router-prefetch"]) return;
    inFlight.add(request);
    seen++;
  };
  const ended = (request: Request) => inFlight.delete(request);
  page.on("request", started);
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  await expect
    .poll(async () => {
      if (seen === 0) {
        await page.mouse.move(0, 0);
        await link.hover();
      }
      return seen > 0 && inFlight.size === 0;
    })
    .toBe(true);
  page.off("request", started);
  page.off("requestfinished", ended);
  page.off("requestfailed", ended);
}

test("un lien survolé montre tout de suite le chargement", async ({ page }) => {
  await loginAsGerant(page);
  // The pointer on a link prefetches its page, as it does just before a click.
  await hoverUntilPrefetched(page, menuLink(page, "Marchandises"), `${COMPTOIR}/inventaire`);
  const release = await holdRequests(page, `${COMPTOIR}/inventaire`);

  await menuLink(page, "Marchandises").click();
  await expect(page.getByRole("status")).toContainText("Chargement…");

  release();
  await expect(page.getByRole("heading", { name: "Marchandises", exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("un lien cliqué avant son préchargement montre qu'il travaille", async ({ page }) => {
  const release = await holdRequests(page, `${COMPTOIR}/inventaire`);
  await loginAsGerant(page);

  const link = menuLink(page, "Marchandises");
  await link.click();
  await expect(link.getByTestId("nav-pending")).toBeVisible();

  release();
  await expect(page.getByRole("heading", { name: "Marchandises", exact: true })).toBeVisible();
  await expect(link.getByTestId("nav-pending")).toHaveCount(0);
});

test("les pages n'affichent plus la mention « Registres » en tête", async ({ page }) => {
  await loginAsGerant(page);
  for (const [path, title] of [
    [COMPTOIR, "Grand livre"],
    ["/inventaire", "Marchandises"],
    ["/marchandises", "Gérer les marchandises"],
    ["/membres", "Membres"],
    ["/contacts/nouveau", "Nouveau contact"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
    await expect(page.getByText(/Registres ·/)).toHaveCount(0);
  }
});

test("l'onglet porte le nom de la boutique, ou Codex enchanté hors boutique", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page).toHaveTitle("Codex enchanté");

  await loginAsGerant(page);
  const shop = (await page.getByTestId("shop-name").textContent())!;
  await expect(page).toHaveTitle(shop);

  await menuLink(page, "Marchandises").click();
  await expect(page.getByRole("heading", { name: "Marchandises", exact: true })).toBeVisible();
  await expect(page).toHaveTitle(shop);

  await page.goto(`${COMPTOIR}/achat-vente/vente`);
  await expect(page).toHaveTitle(shop);

  await page.goto("/boutiques");
  await expect(page).toHaveTitle("Codex enchanté");
  await expect(page.getByText(/Registre des marchands/)).toHaveCount(0);
});

test("les liens à l'écran ne préchargent pas leur page", async ({ page }) => {
  const prefetches: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-router-prefetch"]) prefetches.push(new URL(request.url()).pathname);
  });
  await loginAsGerant(page);
  await page.waitForLoadState("networkidle");
  expect(prefetches).toEqual([]);

  await menuLink(page, "Membres").hover();
  await expect.poll(() => prefetches).toContain(`${COMPTOIR}/membres`);
  expect(new Set(prefetches)).toEqual(new Set([`${COMPTOIR}/membres`]));
});

test("un lien touché du doigt précharge sa page", async ({ page }) => {
  const prefetches: string[] = [];
  page.on("request", (request) => {
    if (request.headers()["next-router-prefetch"]) prefetches.push(new URL(request.url()).pathname);
  });
  await loginAsGerant(page);
  const link = menuLink(page, "Contrats");
  // Touched again until the prefetch leaves: the page may still be wiring its links.
  await expect
    .poll(async () => {
      await link.dispatchEvent("touchstart");
      return prefetches;
    })
    .toContain(`${COMPTOIR}/contrats`);
});

test("aucune page ne nomme le serveur ni le jeu", async ({ page }) => {
  const names = /Keizaal|Skyrim|Bordeciel/i;
  await page.goto("/connexion");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(names);

  await loginAsGerant(page);
  await expect(page.getByTestId("shop-name")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(names);

  await page.goto("/boutiques");
  await expect(page).toHaveTitle("Codex enchanté");
  await expect(page.locator("body")).not.toContainText(names);
  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute("content", names);
});

test("la page de chargement garde la place de la barre de défilement", async ({ playwright, baseURL }) => {
  // Headless Chromium hides scrollbars by default; show them, as on a desktop.
  const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const page = await browser.newPage({ baseURL, viewport: { width: 1280, height: 1000 } });
  await loginAsGerant(page);
  await hoverUntilPrefetched(page, menuLink(page, "Marchandises"), `${COMPTOIR}/inventaire`);
  const release = await holdRequests(page, `${COMPTOIR}/inventaire`);

  await menuLink(page, "Marchandises").click();
  await expect(page.getByRole("status")).toContainText("Chargement…");
  // The loading screen is too short to scroll, yet keeps the scrollbar's room:
  // otherwise the whole layout widens, then narrows again once the page arrives.
  const loading = await page.evaluate(() => ({
    scrolls: document.documentElement.scrollHeight > window.innerHeight,
    width: document.body.getBoundingClientRect().width,
  }));
  expect(loading.scrolls).toBe(false);
  expect(loading.width).toBeLessThan(1280);

  release();
  await expect(page.getByRole("heading", { name: "Marchandises", exact: true })).toBeVisible();
  await browser.close();
});
