import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { uniqueName } from "./helpers";

// Tests that fill or empty the whole album, which every bard would see:
// after the other tests, one at a time.
test.describe.configure({ mode: "serial" });

const BARDES = "/les-bardes-de-libreciel";

test("l'album plein refuse toute nouvelle musique, puis la reprend une fois de la place faite", async ({ page }) => {
  const discord = { id: String(Math.floor(Math.random() * 1e15)), name: uniqueName("Inge") };
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await page.getByLabel("Identifiant Discord").fill(discord.id);
  await page.getByLabel("Nom Discord").fill(discord.name);
  await page.getByRole("button", { name: "Autoriser" }).click();
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);

  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const filler = uniqueName("album-plein");
  try {
    await sql`
      insert into songs (bard_id, title, artist, path, size)
      select id, 'Le grand album', 'Inge', ${`${filler}.mp3`}, 900 * 1024 * 1024 from bards where discord_id = ${discord.id}`;
    await page.getByRole("button", { name: "Envoyer une musique" }).click();
    const form = page.getByRole("form", { name: "Envoyer une musique" });
    const send = async (title: string) => {
      await form.getByLabel("Fichier").setInputFiles(path.join(__dirname, "fixtures", "chanson.mp3"));
      await form.getByLabel("Titre").fill(title);
      await form.getByLabel("Artiste").fill("Inge");
      await form.getByRole("button", { name: "Envoyer la musique" }).click();
    };
    await send(uniqueName("Une de trop"));
    await expect(form.getByRole("alert")).toHaveText("L'album est plein.");

    await sql`delete from songs where path = ${`${filler}.mp3`}`;
    const room = uniqueName("Enfin de la place");
    await send(room);
    await expect(form.getByRole("status")).toHaveText(`« ${room} » est en ligne.`);
  } finally {
    await sql`delete from songs where path = ${`${filler}.mp3`}`;
    await sql.end();
  }
});

/** Sends these songs, one after the other, signed in as a new bard if need be. */
async function bardSends(page: Page, titles: string[]) {
  await page.goto(BARDES);
  const signIn = page.getByRole("link", { name: "Se connecter avec Discord" });
  if (await signIn.isVisible()) {
    await signIn.click();
    await page.getByLabel("Identifiant Discord").fill(String(Math.floor(Math.random() * 1e15)));
    await page.getByLabel("Nom Discord").fill(uniqueName("Mjoll"));
    await page.getByRole("button", { name: "Autoriser" }).click();
  }
  await page.getByRole("button", { name: "Envoyer une musique" }).click();
  const form = page.getByRole("form", { name: "Envoyer une musique" });
  for (const title of titles) {
    await form.getByLabel("Fichier").setInputFiles(path.join(__dirname, "fixtures", "chanson.mp3"));
    await form.getByLabel("Titre").fill(title);
    await form.getByLabel("Artiste").fill("Mjoll");
    await form.getByRole("button", { name: "Envoyer la musique" }).click();
    await expect(form.getByRole("status")).toHaveText(`« ${title} » est en ligne.`);
  }
}

/** Where the player is in the song it plays, in seconds. */
function currentTime(page: Page) {
  return page.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => element.currentTime);
}

/** Moves the player to `seconds` into the song it plays (its last moment for "end"), once it knows the song's length. */
async function seek(page: Page, seconds: number | "end") {
  const audio = page.getByTestId("bardes-audio");
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.duration || 0)).toBeGreaterThan(0);
  await audio.evaluate((element: HTMLAudioElement, at) => {
    element.currentTime = at === "end" ? element.duration - 0.3 : at;
  }, seconds);
}

test("le lecteur enchaîne l'album, saute une musique qui ne se charge pas, et le répète", async ({ page, browser }) => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const [morning, evening] = [uniqueName("Chant du matin"), uniqueName("Chant du soir")];
  const broken = uniqueName("Chant perdu");
  try {
    // An album of this test's songs only: the morning one, one whose file is gone, the evening one.
    await sql`truncate songs`;
    await bardSends(page, [morning]);
    await sql`
      insert into songs (bard_id, title, artist, path, size)
      select bard_id, ${broken}, 'Mjoll', ${`${broken}.mp3`}, 1000 from songs where title = ${morning}`;
    await bardSends(page, [evening]);
  } finally {
    await sql.end();
  }

  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  const songs = listener.getByRole("list", { name: "Musiques" }).getByRole("button");
  // The latest first.
  await expect(songs).toHaveText([`${evening}Mjoll0 écoute`, `${broken}Mjoll0 écoute`, `${morning}Mjoll0 écoute`]);
  const nowPlaying = listener.getByTestId("now-playing");
  await expect(nowPlaying).toHaveText("Choisis une musique");

  // « Lecture » starts the album from the top.
  await listener.getByRole("button", { name: "Lecture", exact: true }).click();
  await expect(nowPlaying).toHaveText(`${evening} Mjoll`);
  await expect(songs.first()).toHaveAttribute("aria-current", "true");
  await expect.poll(() => currentTime(listener)).toBeGreaterThan(0);

  // The song whose file is gone is passed over.
  await listener.getByRole("button", { name: "Musique suivante" }).click();
  await expect(nowPlaying).toHaveText(`${morning} Mjoll`);
  await listener.getByRole("button", { name: "Musique précédente" }).click();
  await expect(nowPlaying).not.toHaveText(`${morning} Mjoll`);
  await expect(nowPlaying).toHaveText(`${evening} Mjoll`);

  // « Précédente » a while into a song starts it again.
  await seek(listener, 4);
  await listener.getByRole("button", { name: "Musique précédente" }).click();
  await expect(nowPlaying).toHaveText(`${evening} Mjoll`);
  await expect.poll(() => currentTime(listener)).toBeLessThan(3);

  // At its end, a song hands over to the next one by itself; after the last, the album starts again.
  await seek(listener, "end");
  await expect(nowPlaying).toHaveText(`${morning} Mjoll`);
  await seek(listener, "end");
  await expect(nowPlaying).toHaveText(`${evening} Mjoll`);

  // Without repeat, the album stops after its last song.
  await listener.getByRole("button", { name: "Ne plus répéter" }).click();
  await songs.last().click();
  await expect(nowPlaying).toHaveText(`${morning} Mjoll`);
  await seek(listener, "end");
  await expect(listener.getByRole("button", { name: "Lecture", exact: true })).toBeVisible();
  await expect(nowPlaying).toHaveText(`${morning} Mjoll`);

  // Repeating the song: at its end, it starts again.
  await listener.getByRole("button", { name: "Répéter la musique" }).click();
  await songs.first().click();
  await expect.poll(() => currentTime(listener)).toBeGreaterThan(0);
  await seek(listener, "end");
  await expect(listener.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => currentTime(listener)).toBeLessThan(3);
  await expect(nowPlaying).toHaveText(`${evening} Mjoll`);
  // « Suivante » still moves on.
  await listener.getByRole("button", { name: "Musique suivante" }).click();
  await expect(nowPlaying).toHaveText(`${morning} Mjoll`);

  // Pause, and shuffle: the song no longer repeats, the album does.
  await listener.getByRole("button", { name: "Pause" }).click();
  await expect(listener.getByRole("button", { name: "Lecture", exact: true })).toBeVisible();
  const shuffle = listener.getByRole("button", { name: "Lecture aléatoire" });
  await shuffle.click();
  await expect(shuffle).toHaveAttribute("aria-pressed", "true");
  await expect(listener.getByRole("button", { name: "Ne plus répéter" })).toBeVisible();
  // Repeating the song again turns shuffling off.
  await listener.getByRole("button", { name: "Ne plus répéter" }).click();
  await listener.getByRole("button", { name: "Répéter la musique" }).click();
  await expect(listener.getByRole("button", { name: "Répéter l'album" })).toBeVisible();
  await expect(shuffle).toHaveAttribute("aria-pressed", "false");
  // The order shuffled is tested on its own: tests/song-queue.test.mjs.
});
