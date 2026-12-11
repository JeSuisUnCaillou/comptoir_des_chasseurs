import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { touchingBlocks } from "./blocs";
import { loginAsGerant, uniqueName } from "./helpers";

const BARDES = "/les-bardes-de-libre-ciel";

// Discord is played by e2e/fake-discord.mjs, started by playwright.config.ts.

/** A Discord account unique to this test. */
function discordAccount(prefix: string) {
  return { id: String(Math.floor(Math.random() * 1e15)), name: uniqueName(prefix) };
}

/** Signs in as a bard from the bards' page, on the fake Discord. */
async function signInAsBard(page: Page, account: { id: string; name: string }) {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await expect(page.getByRole("heading", { name: "Faux Discord" })).toBeVisible();
  await page.getByLabel("Identifiant Discord").fill(account.id);
  await page.getByLabel("Nom Discord").fill(account.name);
  await page.getByRole("button", { name: "Autoriser" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
}

/** Where the player is in the song it plays, in seconds. */
function currentTime(page: Page) {
  return page.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => element.currentTime);
}

/** Moves the player to `seconds` into the song it plays, once it knows the song's length. */
async function seek(page: Page, seconds: number | "end") {
  await expect.poll(() => page.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => element.duration || 0)).toBeGreaterThan(0);
  await page.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement, at) => {
    element.currentTime = at === "end" ? element.duration - 0.3 : at;
  }, seconds);
}

/** Brings the song playing to its last moment, so it ends by itself. */
function endSong(page: Page) {
  return seek(page, "end");
}

/** From 320 to 1600 px, the page as it is now neither overflows nor sticks two blocks together. */
async function expectLayoutHolds(page: Page) {
  for (let width = 320; width <= 1600; width += 80) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width} px`).toBe(true);
    expect(await touchingBlocks(page), `${width} px`).toEqual([]);
    // Scrolled to the bottom, the end of the page shows above the player fixed there.
    const hidden = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const bar = document.querySelector(".bardes-bar")!.getBoundingClientRect();
      const blocks = [...document.querySelectorAll(".bardes-card, .bardes-songs li, .bardes-empty")];
      return blocks.filter((block) => block.getBoundingClientRect().bottom > bar.top + 1).map((block) => block.textContent);
    });
    expect(hidden, `${width} px`).toEqual([]);
  }
}

test("la carte des bardes de Libre-Ciel, sur Mes boutiques, mène à leur page, où le membre n'est pas barde", async ({
  page,
}) => {
  await loginAsGerant(page);
  await page.goto("/boutiques");
  const elsewhere = page.getByRole("region", { name: "Ailleurs" });
  await expect(elsewhere.getByRole("heading", { name: "Les bardes de Libre-Ciel" })).toBeVisible();
  await elsewhere.getByRole("link", { name: "Entrer chez les bardes de Libre-Ciel" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les bardes de Libre-Ciel");
  await expect(page).toHaveTitle("Les bardes de Libre-Ciel");
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
  await expect(page.getByTestId("bard-name")).toHaveCount(0);
});

test("la page des bardes s'ouvre sans compte et ne mène à aucune boutique", async ({ page }) => {
  await page.goto(BARDES);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les bardes de Libre-Ciel");
  const links = await page.getByRole("link").evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
  expect(links).toEqual([`${BARDES}/connexion`]);
});

test("un barde se connecte avec Discord, sans entrer dans les boutiques, et se déconnecte", async ({ page }) => {
  const discord = discordAccount("Sven");
  await signInAsBard(page, discord);
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toHaveCount(0);
  await expectLayoutHolds(page);

  // A bard is no member: the shops still ask to sign in.
  await page.goto("/boutiques");
  await expect(page).toHaveURL(/\/connexion/);
  await page.goto(BARDES);
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
  await expect(page.getByTestId("bard-name")).toHaveCount(0);

  // Back with a new Discord name: the same bard, under that name.
  const renamed = { id: discord.id, name: uniqueName("Sven le Barde") };
  await signInAsBard(page, renamed);
  await expect(page.getByTestId("bard-name")).toHaveText(renamed.name);
});

test("une connexion de barde annulée sur Discord le dit sur la page des bardes", async ({ page }) => {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}\\?discord=erreur$`));
  await expect(page.getByRole("alert").filter({ hasText: "Discord" })).toHaveText(
    "La connexion avec Discord n'a pas abouti. Réessaie.",
  );
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
});

const SONG = path.join(__dirname, "fixtures", "chanson.mp3");

/** Sends a song from the bards' page, as the signed-in bard. */
async function sendSong(page: Page, song: { title: string; artist: string }, file: string | Parameters<Page["setInputFiles"]>[1] = SONG) {
  const form = page.getByRole("form", { name: "Envoyer une musique" });
  if (!(await form.isVisible())) await page.getByText("Envoyer une musique", { exact: true }).click();
  await form.getByLabel("Fichier").setInputFiles(file);
  await form.getByLabel("Titre").fill(song.title);
  await form.getByLabel("Artiste").fill(song.artist);
  await form.getByRole("button", { name: "Envoyer la musique" }).click();
  return form;
}

test("un barde envoie une musique avec son titre et son artiste, que tout le monde écoute", async ({ page, browser }) => {
  await signInAsBard(page, discordAccount("Lucia"));
  const song = { title: uniqueName("Le Dragonborn arrive"), artist: uniqueName("Les Voix de Libre-Ciel") };
  const form = await sendSong(page, song);
  await expect(form.getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);
  const line = page.getByRole("list", { name: "Musiques" }).getByRole("listitem").filter({ hasText: song.title });
  await expect(line).toContainText(song.artist);
  await expect(form.getByLabel("Titre")).toHaveValue("");
  await expectLayoutHolds(page);

  // Anyone, signed in or not, hears it.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(BARDES);
  await expect(visitor.getByText("Envoyer une musique", { exact: true })).toHaveCount(0);
  await visitor.getByRole("button", { name: `${song.title} ${song.artist}` }).click();
  await expect(visitor.getByTestId("now-playing")).toHaveText(`${song.title} ${song.artist}`);
  await expect(visitor.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => currentTime(visitor)).toBeGreaterThan(0);
});

test("une musique trop lourde ou un fichier qui n'est pas une musique est refusé", async ({ page }) => {
  await signInAsBard(page, discordAccount("Mikael"));
  const heavy = { title: uniqueName("Trop longue"), artist: "Mikael" };
  let form = await sendSong(page, heavy, {
    name: "longue.mp3",
    mimeType: "audio/mpeg",
    buffer: Buffer.alloc(15 * 1024 * 1024 + 1, 0xff),
  });
  await expect(form.getByRole("alert")).toHaveText("Une musique fait 15 Mo au plus.");

  const fake = { title: uniqueName("Pas une chanson"), artist: "Mikael" };
  form = await sendSong(page, fake, { name: "image.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("<html>pas du son</html>") });
  await expect(form.getByRole("alert")).toHaveText("Envoie une musique en MP3, OGG, M4A, AAC, FLAC, WAV ou WebM.");

  await page.reload();
  await expect(page.getByText(heavy.title)).toHaveCount(0);
  await expect(page.getByText(fake.title)).toHaveCount(0);
});

test("un barde garde trente musiques au plus", async ({ page }) => {
  const discord = discordAccount("Talsgar");
  await signInAsBard(page, discord);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into songs (bard_id, title, artist, path, size)
      select b.id, 'Couplet ' || n, 'Talsgar', b.id || '/couplet-' || n || '.mp3', 1000
      from bards b, generate_series(1, 30) n
      where b.discord_id = ${discord.id}`;
  } finally {
    await sql.end();
  }
  const form = await sendSong(page, { title: uniqueName("La trente et unième"), artist: "Talsgar" });
  await expect(form.getByRole("alert")).toHaveText("Tu as déjà 30 musiques : c'est le plus.");
});

test("le lecteur enchaîne les musiques, saute en avant et en arrière, et répète l'album", async ({ page, browser }) => {
  await signInAsBard(page, discordAccount("Mjoll"));
  const first = { title: uniqueName("Chant du matin"), artist: "Mjoll" };
  const second = { title: uniqueName("Chant du soir"), artist: "Mjoll" };
  await sendSong(page, first);
  await expect(page.getByRole("status")).toContainText(first.title);
  await sendSong(page, second);
  await expect(page.getByRole("status")).toContainText(second.title);

  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  const nowPlaying = listener.getByTestId("now-playing");
  // The latest first: the evening song, then the morning one.
  await listener.getByRole("button", { name: `${second.title} Mjoll` }).click();
  await expect(nowPlaying).toHaveText(`${second.title} Mjoll`);
  await expect(listener.getByRole("button", { name: `${second.title} Mjoll` })).toHaveAttribute("aria-current", "true");
  // The list on this page doesn't change: the song after the evening one is the morning one, or one sent meanwhile.
  const order = await listener
    .getByRole("list", { name: "Musiques" })
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => [...button.children].map((part) => part.textContent).join(" ")));
  const after = order[order.indexOf(`${second.title} Mjoll`) + 1];

  await listener.getByRole("button", { name: "Musique suivante" }).click();
  await expect(nowPlaying).toHaveText(after);
  await listener.getByRole("button", { name: "Musique précédente" }).click();
  await expect(nowPlaying).toHaveText(`${second.title} Mjoll`);

  // « Précédente » a while into a song starts it again.
  await seek(listener, 4);
  await listener.getByRole("button", { name: "Musique précédente" }).click();
  await expect(nowPlaying).toHaveText(`${second.title} Mjoll`);
  await expect.poll(() => currentTime(listener)).toBeLessThan(3);

  // At its end, the song hands over to the next one by itself.
  await endSong(listener);
  await expect(nowPlaying).toHaveText(after);

  // After the last song, the album starts again from the top; without repeat, it stops there.
  const last = listener.getByRole("list", { name: "Musiques" }).getByRole("button").last();
  await last.click();
  await endSong(listener);
  await expect(nowPlaying).toHaveText(order[0]);
  await listener.getByRole("button", { name: "Répéter l'album" }).click();
  await last.click();
  await endSong(listener);
  await expect(listener.getByRole("button", { name: "Lecture", exact: true })).toBeVisible();
  await expect(nowPlaying).toHaveText(order[order.length - 1]);
  await listener.getByRole("button", { name: "Répéter l'album" }).click();

  // Pause, and the modes.
  await listener.getByRole("button", { name: `${second.title} Mjoll` }).click();
  await listener.getByRole("button", { name: "Pause" }).click();
  await expect(listener.getByRole("button", { name: "Lecture", exact: true })).toBeVisible();
  const repeat = listener.getByRole("button", { name: "Répéter l'album" });
  await expect(repeat).toHaveAttribute("aria-pressed", "true");
  await repeat.click();
  await expect(repeat).toHaveAttribute("aria-pressed", "false");
  const shuffle = listener.getByRole("button", { name: "Lecture aléatoire" });
  await shuffle.click();
  await expect(shuffle).toHaveAttribute("aria-pressed", "true");
});
