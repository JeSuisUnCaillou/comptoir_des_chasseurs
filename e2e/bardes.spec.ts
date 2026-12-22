import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { BARDES_PREVIEW } from "../lib/page-previews";
import { touchingBlocks } from "./blocs";
import { BARDES, BARD_ROLE_ID, approveOnDiscord, discordAccount, joinAsBard, signInAsBard } from "./bardes";
import { ALERT, loginAsGerant, uniqueName } from "./helpers";

/** Said to someone who signed in with Discord without the bards' role. */
const BARD_ROLE_ONLY = "Il faut le rôle « Barde de libreciel » sur Discord pour envoyer des musiques.";

/** Its heading, which sometimes says « Bordelibre » for a joke. */
const BARDES_HEADING = /^Les bardes de (Libreciel|Bordelibre)$/;

/** Where the player is in the song it plays, in seconds. */
function currentTime(page: Page) {
  return page.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => element.currentTime);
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
      const blocks = [...document.querySelectorAll(".bardes-header, .bardes-songs li, .bardes-empty")];
      return blocks.filter((block) => block.getBoundingClientRect().bottom > bar.top + 1).map((block) => block.textContent);
    });
    expect(hidden, `${width} px`).toEqual([]);
  }
}

test("la carte des bardes de Libreciel, sur Mes boutiques, mène à leur page, où le membre n'est pas barde", async ({
  page,
}) => {
  await loginAsGerant(page);
  await page.goto("/boutiques");
  const elsewhere = page.getByRole("region", { name: "Ailleurs" });
  await expect(elsewhere.getByRole("heading", { name: "Les bardes de Libreciel" })).toBeVisible();
  await elsewhere.getByRole("link", { name: "Entrer chez les bardes de Libreciel" }).click();
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(BARDES_HEADING);
  await expect(page).toHaveTitle("Les bardes de Libreciel");
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
  await expect(page.getByTestId("bard-name")).toHaveCount(0);
});

test("la première adresse des bardes, « Libre-Ciel », mène à leur page", async ({ page }) => {
  await page.goto("/les-bardes-de-libre-ciel");
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(BARDES_HEADING);
});

test("le titre des bardes dit parfois « Bordelibre », sans toucher à l'onglet", async ({ page }) => {
  // About one load in four: forty loads all saying Libreciel happen once in 100,000 runs.
  const seen = new Set<string>();
  for (let load = 0; load < 40 && seen.size < 2; load++) {
    await page.goto(BARDES);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(BARDES_HEADING);
    seen.add((await heading.textContent()) ?? "");
    await expect(page).toHaveTitle("Les bardes de Libreciel");
  }
  expect([...seen].sort()).toEqual(["Les bardes de Bordelibre", "Les bardes de Libreciel"]);
});

test("la page des bardes s'ouvre sans compte et ne mène à aucune boutique", async ({ page }) => {
  await page.goto(BARDES);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(BARDES_HEADING);
  // Signing in is said to be for sending songs, right before its button.
  await expect(page.locator(".bardes-account")).toContainText(/Pour ajouter une musique\s*Se connecter avec Discord/);
  const links = await page.getByRole("link").evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
  expect(links).toEqual([`${BARDES}/connexion`]);
});

test("un barde se connecte avec Discord, sans entrer dans les boutiques, et se déconnecte", async ({ page }) => {
  const discord = discordAccount("Sven");
  await joinAsBard(page, discord);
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

test("sans le rôle, Discord ne fait pas d'un visiteur un barde", async ({ page }) => {
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, discordAccount("Nazeem"));
  await expect(page).toHaveURL(new RegExp(`${BARDES}\\?discord=role$`));
  await expect(page.locator(ALERT)).toHaveText(BARD_ROLE_ONLY);
  await expect(page.getByTestId("bard-name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Envoyer une musique" })).toHaveCount(0);
});

test("plus d'invitation de barde : ni bouton pour le super admin, et un ancien lien mène aux bardes", async ({ page }) => {
  await loginAsGerant(page);
  await page.goto(BARDES);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(BARDES_HEADING);
  await expect(page.getByRole("button", { name: "Inviter un barde" })).toHaveCount(0);

  await page.goto(`${BARDES}/invitation/${uniqueName("ancien-lien")}`);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByRole("link", { name: "Se connecter avec Discord" })).toBeVisible();
});

test("le rôle « Barde de libreciel » sur Discord fait un barde qui envoie", async ({ page }) => {
  const discord = discordAccount("Viarmo");
  await page.goto(BARDES);
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await expect(page.getByText("Demande : identify guilds.members.read", { exact: true })).toBeVisible();
  await approveOnDiscord(page, discord, ["111", BARD_ROLE_ID]);
  await expect(page).toHaveURL(new RegExp(`${BARDES}$`));
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);
  await expect(page.getByRole("button", { name: "Envoyer une musique" })).toBeVisible();

  // Another role on the server is not enough.
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, discordAccount("Pantea"), ["111"]);
  await expect(page.locator(ALERT)).toHaveText(BARD_ROLE_ONLY);
  await expect(page.getByTestId("bard-name")).toHaveCount(0);
});

test("un barde connecté qui n'a plus le droit d'envoyer ne voit plus l'envoi", async ({ page }) => {
  const discord = discordAccount("Hrongar");
  await joinAsBard(page, discord);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`update bards set can_send = false where discord_id = ${discord.id}`;
  } finally {
    await sql.end();
  }
  await page.reload();
  await expect(page.getByTestId("bard-name")).toHaveText(discord.name);
  await expect(page.getByRole("button", { name: "Envoyer une musique" })).toHaveCount(0);
  // Nor does Discord sign them in again.
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.getByRole("link", { name: "Se connecter avec Discord" }).click();
  await approveOnDiscord(page, discord);
  await expect(page.locator(ALERT)).toHaveText(BARD_ROLE_ONLY);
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
  if (!(await form.isVisible())) await page.getByRole("button", { name: "Envoyer une musique" }).click();
  await form.getByLabel("Fichier").setInputFiles(file);
  await form.getByLabel("Titre").fill(song.title);
  await form.getByLabel("Artiste").fill(song.artist);
  await form.getByRole("button", { name: "Envoyer la musique" }).click();
  return form;
}

/** Closes the window open over the page. */
async function closeWindow(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("un barde envoie une musique avec son titre et son artiste, que tout le monde écoute", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Lucia"));
  const song = { title: uniqueName("Le Dragonborn arrive"), artist: uniqueName("Les Voix de Libreciel") };
  const form = await sendSong(page, song);
  await expect(form.getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);
  await expect(form.getByLabel("Titre")).toHaveValue("");
  await expectLayoutHolds(page);
  // The window over the album: closed, the song is there.
  await closeWindow(page);
  const line = page.getByRole("list", { name: "Musiques" }).getByRole("listitem").filter({ hasText: song.title });
  await expect(line).toContainText(song.artist);

  // Anyone, signed in or not, hears it.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(BARDES);
  await expect(visitor.getByRole("button", { name: "Envoyer une musique" })).toHaveCount(0);
  await visitor.getByRole("button", { name: `${song.title} ${song.artist}` }).click();
  await expect(visitor.getByTestId("now-playing")).toHaveText(`${song.title} ${song.artist}`);
  await expect(visitor.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => currentTime(visitor)).toBeGreaterThan(0);

  // The bar runs from edge to edge: its gold part follows the song, all of it at the end.
  const progress = visitor.getByRole("slider", { name: "Avancer dans la musique" });
  await visitor.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => {
    element.pause();
    element.currentTime = element.duration;
  });
  await expect(progress).toHaveAttribute("style", /--done: ?100%/);
  // Its dot, whole at the end, stands out half its width past the line, under the duration.
  const bar = await progress.boundingBox();
  const end = await visitor.getByLabel("Durée").boundingBox();
  expect(bar!.x + bar!.width).toBeGreaterThan(end!.x + end!.width + 4);
  // The volume too: all gold at full volume, none once muted.
  const volume = visitor.getByRole("slider", { name: "Volume" });
  await expect(volume).toHaveAttribute("style", /--done: ?100%/);
  await visitor.getByRole("button", { name: "Couper le son" }).click();
  await expect(volume).toHaveAttribute("style", /--done: ?0%/);
});

test("une musique jouée met son artiste et son titre dans l'adresse, et ce lien la joue chez qui le reçoit", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Lydia"));
  const tag = uniqueName("x").slice(2);
  const songs = [
    { title: `Le Serment de l'Été ${tag}`, artist: `Lydia ${tag}` },
    { title: uniqueName("Le Retour"), artist: uniqueName("Lydia") },
  ];
  for (const song of songs) await expect((await sendSong(page, song)).getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);

  // Played, the song names itself in the address.
  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  await listener.getByRole("listitem").filter({ hasText: songs[0].title }).getByRole("button").click();
  await expect(listener.getByTestId("now-playing")).toHaveText(`${songs[0].title} ${songs[0].artist}`);
  await expect(listener).toHaveURL(new RegExp(`${BARDES}\\?musique=lydia-${tag}-le-serment-de-l-ete-${tag}$`));
  const link = listener.url();

  // That link, given to someone else, opens on that song, and the next one changes the address.
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  // Pasted on Discord, the link shows the song's title and artist, read without any session.
  await expect(friend.locator('meta[property="og:title"]')).toHaveAttribute("content", `${songs[0].title} · ${songs[0].artist}`);
  await expect(friend.locator('meta[property="og:url"]')).toHaveAttribute("content", link);
  await expect(friend.getByTestId("now-playing")).toHaveText(`${songs[0].title} ${songs[0].artist}`);
  await expect(friend.getByRole("listitem").filter({ hasText: songs[0].title }).getByRole("button")).toHaveAttribute("aria-current", "true");
  await friend.getByRole("listitem").filter({ hasText: songs[1].title }).getByRole("button").click();
  await expect(friend).not.toHaveURL(link);
  // Pasted in the same tab, a link plays its song again.
  await friend.goto(link);
  await expect(friend.getByTestId("now-playing")).toHaveText(`${songs[0].title} ${songs[0].artist}`);

  // An old link, by its anchor, still plays its song, and the address takes the new form.
  const anchored = await (await browser.newContext()).newPage();
  await anchored.goto(`${BARDES}#lydia-${tag}-le-serment-de-l-ete-${tag}`);
  await expect(anchored.getByTestId("now-playing")).toHaveText(`${songs[0].title} ${songs[0].artist}`);
  await expect(anchored).toHaveURL(new RegExp(`${BARDES}\\?musique=lydia-${tag}-le-serment-de-l-ete-${tag}$`));

  // An old link, by the song's number, still plays it, and the address takes its name.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const [{ id }] = await sql`select id from songs where title = ${songs[1].title}`.finally(() => sql.end());
  const old = await (await browser.newContext()).newPage();
  await old.goto(`${BARDES}#musique-${id}`);
  await expect(old.getByTestId("now-playing")).toHaveText(`${songs[1].title} ${songs[1].artist}`);
  await expect(old).toHaveURL(new RegExp(`${BARDES}\\?musique=${songs[1].artist.toLowerCase()}-${songs[1].title.toLowerCase().replaceAll(" ", "-")}$`));
});

test("deux musiques au même artiste et au même titre ont chacune leur lien", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Lydia"));
  const tag = uniqueName("x").slice(2);
  const song = { title: `Double ${tag}`, artist: `Echo ${tag}` };
  for (let i = 0; i < 2; i++) await expect((await sendSong(page, song)).getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);

  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  const twins = listener.getByRole("listitem").filter({ hasText: song.title });
  await expect(twins).toHaveCount(2);
  const links: string[] = [];
  for (const twin of [twins.first(), twins.last()]) {
    await twin.getByRole("button").first().click();
    await expect(twin.getByRole("button").first()).toHaveAttribute("aria-current", "true");
    links.push(new URL(listener.url()).searchParams.get("musique")!);
  }
  expect(links.sort()).toEqual([`echo-${tag}-double-${tag}`, `echo-${tag}-double-${tag}-2`]);
});

test("une musique écoutée compte une écoute ; une musique passée aussitôt, non", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Sven"));
  const song = { title: uniqueName("Chant de la vaisselle"), artist: uniqueName("Sven") };
  const form = await sendSong(page, song);
  await expect(form.getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);

  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  await listener.getByRole("searchbox", { name: "Chercher une chanson ou un artiste" }).fill(song.title);
  // Repeat off: the song stops at its end instead of starting again.
  await listener.getByRole("button", { name: "Répéter la musique" }).click();
  await listener.getByRole("button", { name: "Ne plus répéter" }).click();
  const line = listener.getByRole("list", { name: "Musiques" }).getByRole("button", { name: song.title });
  await expect(line).toContainText("0 écoute");

  // Skipped to its end at once: not listened to.
  await line.click();
  await expect.poll(() => currentTime(listener)).toBeGreaterThan(0);
  await listener.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => {
    element.currentTime = element.duration;
  });
  await expect(listener.getByRole("button", { name: "Lecture", exact: true })).toBeVisible();
  await expect(line).toContainText("0 écoute");

  // Heard (the six seconds of the fixture, past half of it): one listen, kept for everyone.
  await line.click();
  await expect(line).toContainText("1 écoute", { timeout: 15_000 });
  // The count is sent without waiting: read the page again until it shows.
  await expect
    .poll(async () => {
      await listener.reload();
      return listener.getByRole("button", { name: song.title }).textContent();
    })
    .toContain("1 écoute");

  // Repeating the song (the reload repeats the album again): each time round is one more listen.
  await listener.getByRole("button", { name: "Répéter la musique" }).click();
  const again = listener.getByRole("list", { name: "Musiques" }).getByRole("button", { name: song.title });
  await again.click();
  await expect(again).toContainText("3 écoutes", { timeout: 20_000 });
  await expect(listener.getByTestId("now-playing")).toHaveText(`${song.title} ${song.artist}`);
});

test("un barde renomme ou retire ses musiques depuis leur crayon, et seulement les siennes", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Talsgar"));
  const song = { title: uniqueName("Chant du Grand Arbre"), artist: uniqueName("Talsgar") };
  const inge = discordAccount("Inge");
  await expect((await sendSong(page, song)).getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);
  await closeWindow(page);
  const list = page.getByRole("list", { name: "Musiques" });
  const row = (title: string) => list.getByRole("listitem").filter({ hasText: title });

  // Another bard has no pencil on it.
  const other = await (await browser.newContext()).newPage();
  await joinAsBard(other, inge);
  await expect(other.getByRole("listitem").filter({ hasText: song.title })).toBeVisible();
  await expect(other.getByRole("button", { name: `Modifier « ${song.title} »` })).toHaveCount(0);

  // Renamed from its pencil: the album shows the new title and artist.
  await row(song.title).getByRole("button", { name: `Modifier « ${song.title} »` }).click();
  const form = page.getByRole("dialog", { name: "Modifier la musique" }).getByRole("form", { name: "Modifier la musique" });
  await expect(form.getByLabel("Titre")).toHaveValue(song.title);
  const renamed = { title: uniqueName("Chant de l'Arbre d'Or"), artist: uniqueName("Talsgar le Vagabond") };
  await form.getByLabel("Titre").fill(renamed.title);
  await form.getByLabel("Artiste").fill(renamed.artist);
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form.getByRole("status")).toHaveText("Enregistré.");
  // An empty title is refused.
  await form.getByLabel("Titre").fill(" ");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form.getByRole("alert")).toHaveText("Donne un titre à ta musique.");
  await expectLayoutHolds(page);
  await closeWindow(page);
  await expect(row(renamed.title)).toContainText(renamed.artist);
  await expect(row(song.title)).toHaveCount(0);
  // Opened again, the window starts afresh, with the new names.
  await row(renamed.title).getByRole("button", { name: `Modifier « ${renamed.title} »` }).click();
  await expect(form.getByLabel("Titre")).toHaveValue(renamed.title);
  await expect(form.getByRole("alert")).toHaveCount(0);

  // Removed, once confirmed: gone for everyone.
  page.once("dialog", (dialog) => dialog.accept());
  await form.getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row(renamed.title)).toHaveCount(0);
  await other.reload();
  await expect(other.getByRole("listitem").filter({ hasText: renamed.title })).toHaveCount(0);

  // The server keeps to the bard's own: a song given to another bard meanwhile is refused.
  const third = { title: uniqueName("Chant d'Inge"), artist: uniqueName("Inge") };
  await expect((await sendSong(page, third)).getByRole("status")).toHaveText(`« ${third.title} » est en ligne.`);
  await closeWindow(page);
  await row(third.title).getByRole("button", { name: `Modifier « ${third.title} »` }).click();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`update songs set bard_id = (select id from bards where discord_id = ${inge.id}) where title = ${third.title}`;
  } finally {
    await sql.end();
  }
  await form.getByLabel("Artiste").fill(uniqueName("Usurpateur"));
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form.getByRole("alert")).toHaveText("Cette musique n'est pas à toi.");
  page.once("dialog", (dialog) => dialog.accept());
  await form.getByRole("button", { name: "Retirer" }).click();
  await expect(form.getByRole("alert")).toHaveText("Cette musique n'est pas à toi.");
  await closeWindow(page);
  await expect(row(third.title)).toContainText(third.artist);
});

test("une musique trop lourde ou un fichier qui n'est pas une musique est refusé", async ({ page }) => {
  await joinAsBard(page, discordAccount("Mikael"));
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
  await joinAsBard(page, discord);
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

test("en faisant défiler l'album, seules les musiques défilent : le titre et les filtres restent en haut", async ({ page, browser }) => {
  const discord = discordAccount("Sven");
  await joinAsBard(page, discord);
  // Twelve artists: their list, open, is longer than a low screen.
  const artist = uniqueName("Sven le barde");
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      insert into songs (bard_id, title, artist, path, size)
      select b.id, 'Refrain ' || n || ' ' || ${artist}, ${artist} || ' ' || (n % 12), b.id || '/refrain-' || n || '.mp3', 1000
      from bards b, generate_series(1, 25) n
      where b.discord_id = ${discord.id}`;
  } finally {
    await sql.end();
  }
  await page.goto(BARDES);
  const heading = page.getByRole("heading", { level: 1 });
  const search = page.getByRole("searchbox", { name: "Chercher une chanson ou un artiste" });
  const songs = page.getByRole("list", { name: "Musiques" });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const firstSong = await songs.getByRole("listitem").first().boundingBox();
    const top = await search.boundingBox();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(heading).toBeInViewport();
    await expect(search).toBeInViewport();
    // The heading and filters haven't moved; the songs went up under them.
    expect(await search.boundingBox(), `${width} px`).toEqual(top);
    const scrolled = await songs.getByRole("listitem").first().boundingBox();
    expect(scrolled!.y, `${width} px`).toBeLessThan(firstSong!.y - 100);
    // The visible songs start below the filters, none showing through them.
    const block = await page.locator(".bardes-top").boundingBox();
    const shown = await page.evaluate((bottom) => {
      const hit = document.elementFromPoint(window.innerWidth / 2, bottom - 2);
      return hit?.closest(".bardes-songs") === null;
    }, block!.y + block!.height);
    expect(shown, `${width} px`).toBe(true);
    // On a wide screen, the player at the bottom is as wide as the songs.
    if (width === 1280) {
      const list = (await songs.boundingBox())!;
      const player = (await page.locator(".bardes-bar").boundingBox())!;
      expect([player.x, player.width]).toEqual([list.x, list.width]);
    }
    // Going from one filter to the other, the songs stay where they were.
    const scrollY = await page.evaluate(() => window.scrollY);
    await search.click();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "Artiste" })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY), `${width} px`).toBe(scrollY);
    await page.keyboard.press("Escape");
  }
  // A phone held sideways: the heading and filters scroll away with the songs.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(heading).not.toBeInViewport();
  // Back at the top, the artists' list, open, shows over the player.
  await page.evaluate(() => window.scrollTo(0, 0));
  await search.focus();
  await page.getByRole("combobox", { name: "Artiste" }).click();
  const list = page.getByRole("listbox", { name: "Artistes" });
  await expect(list).toBeVisible();
  const box = (await list.boundingBox())!;
  const bar = (await page.locator(".bardes-bar").boundingBox())!;
  // Where the list and the player meet, the list is the one shown.
  const onTop = await page.evaluate(
    ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest("[role=listbox]")),
    { x: box.x + box.width / 2, y: Math.min(box.y + box.height, bar.y + bar.height) - 8 },
  );
  expect(onTop).toBe(true);
  await page.keyboard.press("Escape");

  // A song reached by its link, opened in a new tab, stops below the filters, not behind them.
  const last = songs.getByRole("listitem").filter({ hasText: `Refrain 25 ${artist}` });
  const link = `${BARDES}?musique=${await last.getAttribute("id")}`;
  // A phone held sideways too, where the block scrolls away: the song shows above the player.
  for (const [width, height] of [[390, 700], [1280, 700], [844, 390]]) {
    const listener = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await listener.goto(link);
    const row = listener.getByRole("list", { name: "Musiques" }).getByRole("listitem").filter({ hasText: `Refrain 25 ${artist}` });
    await expect(row).toBeInViewport();
    const block = await listener.locator(".bardes-top").boundingBox();
    await expect.poll(async () => (await row.boundingBox())!.y, `${width} px`).toBeGreaterThanOrEqual(block!.y + block!.height);
    const player = (await listener.locator(".bardes-bar").boundingBox())!;
    const shown = (await row.boundingBox())!;
    expect(shown.y + shown.height, `${width} px`).toBeLessThanOrEqual(player.y);
    await listener.close();
  }
});

test("chercher une chanson ou un artiste, et n'écouter qu'un artiste, enchaîné", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Mikael"));
  const mikael = uniqueName("Mikael le Barde");
  const sven = uniqueName("Sven le Barde");
  const songs = [
    { title: uniqueName("Ragnar le Rouge"), artist: mikael },
    { title: uniqueName("L'Écho de Vendeaume"), artist: mikael },
    { title: uniqueName("Ode à Lucia"), artist: sven },
  ];
  for (const song of songs) {
    const form = await sendSong(page, song);
    await expect(form.getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);
  }

  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  const list = listener.getByRole("list", { name: "Musiques" }).getByRole("button");
  const search = listener.getByRole("searchbox", { name: "Chercher une chanson ou un artiste" });

  // A title, found without its accent nor its case.
  await search.fill(songs[1].title.replace("L'Écho", "l'echo"));
  await expect(list).toHaveText([`${songs[1].title}${mikael}0 écoute`]);
  // An artist's name finds all their songs.
  await search.fill(mikael.toUpperCase());
  await expect(list).toHaveText([`${songs[1].title}${mikael}0 écoute`, `${songs[0].title}${mikael}0 écoute`]);
  await search.fill(uniqueName("Personne"));
  await expect(listener.getByText("Aucune musique ne correspond.")).toBeVisible();
  await search.fill("");

  // One artist only, picked by typing: the player goes through their songs alone.
  const artist = listener.getByRole("combobox", { name: "Artiste" });
  const artists = listener.getByRole("listbox", { name: "Artistes" });
  await artist.fill(sven);
  await artists.getByRole("option", { name: sven, exact: true }).click();
  await expect(list).toHaveText([`${songs[2].title}${sven}0 écoute`]);
  // The choice made, a click on the field opens the list again, without clicking elsewhere first.
  await expect(artist).not.toBeFocused();
  await expect(artists).toBeHidden();
  await artist.click();
  await expect(artists).toBeVisible();
  // Closed by Escape, the cursor still in the field, a click opens it again too.
  await artist.press("Escape");
  await expect(artists).toBeHidden();
  await artist.click();
  await expect(artists).toBeVisible();
  await artist.fill(mikael);
  await artists.getByRole("option", { name: mikael, exact: true }).click();
  await expect(list).toHaveText([`${songs[1].title}${mikael}0 écoute`, `${songs[0].title}${mikael}0 écoute`]);
  const nowPlaying = listener.getByTestId("now-playing");
  await listener.getByRole("button", { name: "Lecture", exact: true }).click();
  await expect(nowPlaying).toHaveText(`${songs[1].title} ${mikael}`);
  await listener.getByRole("button", { name: "Musique suivante" }).click();
  await expect(nowPlaying).toHaveText(`${songs[0].title} ${mikael}`);
  // Past their last song, back to their first: never another artist.
  await listener.getByRole("button", { name: "Musique suivante" }).click();
  await expect(nowPlaying).toHaveText(`${songs[1].title} ${mikael}`);
  await expectLayoutHolds(listener);
});

test("sous le pointeur, une ligne claire comme une foncée change de couleur", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Ralof"));
  const artist = uniqueName("Ralof le Barde");
  for (const title of [uniqueName("Le Ciel de Rorikbourg"), uniqueName("La Forge de Rivebois")]) {
    const form = await sendSong(page, { title, artist });
    await expect(form.getByRole("status")).toHaveText(`« ${title} » est en ligne.`);
  }

  const listener = await (await browser.newContext()).newPage();
  await listener.goto(BARDES);
  await listener.getByRole("searchbox", { name: "Chercher une chanson ou un artiste" }).fill(artist);
  const rows = listener.getByRole("list", { name: "Musiques" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);

  // Its red, green and blue, whatever its transparency.
  const background = async (index: number) =>
    (await rows.nth(index).evaluate((row) => getComputedStyle(row).backgroundColor)).match(/\d+/g)!.slice(0, 3).map(Number);
  // How far two colours are apart: under 12, the eye hardly tells them apart.
  const gap = (a: number[], b: number[]) => a.reduce((sum, channel, i) => sum + Math.abs(channel - b[i]), 0);
  // Away from the list, the rows alternate a light and a dark stripe.
  await listener.mouse.move(0, 0);
  const stripes = [await background(0), await background(1)];
  expect(gap(stripes[0], stripes[1])).toBeGreaterThan(0);
  for (const index of [0, 1]) {
    await rows.nth(index).hover();
    const hovered = await background(index);
    for (const stripe of stripes) expect(gap(hovered, stripe), `ligne ${index + 1}`).toBeGreaterThanOrEqual(12);
  }
});

test("la musique suivante est chargée pendant la précédente, et joue même sans réseau à la fin", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Olava"));
  const olava = uniqueName("Olava la Barde");
  const songs = [
    { title: uniqueName("Berceuse du Givre"), artist: olava },
    { title: uniqueName("Chant de Solitude"), artist: olava },
  ];
  for (const song of songs) {
    const form = await sendSong(page, song);
    await expect(form.getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);
  }

  const context = await browser.newContext();
  const listener = await context.newPage();
  await listener.goto(BARDES);
  await listener.getByRole("searchbox", { name: "Chercher une chanson ou un artiste" }).fill(olava);
  const nowPlaying = listener.getByTestId("now-playing");
  // The last sent comes first: it plays, then the other.
  const fetched = listener.waitForResponse((response) => response.request().resourceType() === "fetch" && /\/object\/public\//.test(response.url()));
  await listener.getByRole("button", { name: `${songs[1].title} ${olava}` }).click();
  await expect(nowPlaying).toHaveText(`${songs[1].title} ${olava}`);
  // Listened to (half the fixture's six seconds), the next one is fetched.
  await (await fetched).finished();

  // The phone asleep, its network gone: at the end of the song, the next one still plays.
  await context.setOffline(true);
  await listener.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => {
    element.currentTime = element.duration - 0.2;
  });
  await expect(nowPlaying).toHaveText(`${songs[0].title} ${olava}`);
  await expect(listener.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(() => currentTime(listener)).toBeGreaterThan(0.5);
});

test("sur Android, un son muet tourne sous les musiques et ne s'arrête pas entre deux, seulement à la pause", async ({ page, browser }) => {
  await joinAsBard(page, discordAccount("Brelyna"));
  const brelyna = uniqueName("Brelyna la Barde");
  const songs = [
    { title: uniqueName("Neige sur Fortdhiver"), artist: brelyna },
    { title: uniqueName("Le Collège en fête"), artist: brelyna },
  ];
  for (const song of songs) {
    const form = await sendSong(page, song);
    await expect(form.getByRole("status")).toHaveText(`« ${song.title} » est en ligne.`);
  }

  const phone = await browser.newContext({
    userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  });
  // Where the song is, as told to the phone's media controls (the browser doesn't read it back).
  await phone.addInitScript(() => {
    const told: MediaPositionState[] = [];
    (window as unknown as { positions: MediaPositionState[] }).positions = told;
    const tell = navigator.mediaSession.setPositionState.bind(navigator.mediaSession);
    navigator.mediaSession.setPositionState = (state) => {
      if (state) told.push(state);
      tell(state);
    };
  });
  const listener = await phone.newPage();
  await listener.goto(BARDES);
  await listener.getByRole("searchbox", { name: "Chercher une chanson ou un artiste" }).fill(brelyna);
  const silence = listener.getByTestId("bardes-silence");
  const silent = () => silence.evaluate((element: HTMLAudioElement) => element.paused);
  await listener.getByRole("button", { name: `${songs[1].title} ${brelyna}` }).click();
  await expect.poll(silent).toBe(false);
  // Every pause of the loop from now on is seen.
  await silence.evaluate((element: HTMLAudioElement) => {
    element.dataset.pauses = "0";
    element.addEventListener("pause", () => (element.dataset.pauses = String(Number(element.dataset.pauses) + 1)));
  });

  // The song ends, the next one plays: the loop never stopped in between.
  const nowPlaying = listener.getByTestId("now-playing");
  await listener.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => {
    element.currentTime = element.duration - 0.2;
  });
  await expect(nowPlaying).toHaveText(`${songs[0].title} ${brelyna}`);
  await expect.poll(() => currentTime(listener)).toBeGreaterThan(0.5);
  await expect(silence).toHaveAttribute("data-pauses", "0");
  // The phone's media controls name the song, with the bards' lute, and know it plays.
  expect(
    await listener.evaluate(() => ({
      title: navigator.mediaSession.metadata?.title,
      artist: navigator.mediaSession.metadata?.artist,
      artwork: navigator.mediaSession.metadata?.artwork.map((image) => new URL(image.src).pathname),
      state: navigator.mediaSession.playbackState,
    })),
  ).toEqual({ title: songs[0].title, artist: brelyna, artwork: [BARDES_PREVIEW.image], state: "playing" });
  // And its bar: the song's length, and where it is once moved in it.
  await listener.getByTestId("bardes-audio").evaluate((element: HTMLAudioElement) => {
    element.currentTime = 2;
  });
  const told = () => listener.evaluate(() => (window as unknown as { positions: MediaPositionState[] }).positions.at(-1));
  await expect.poll(async () => (await told())?.position ?? 0).toBeGreaterThanOrEqual(2);
  expect((await told())?.duration).toBeGreaterThan(5);
  expect(await silent()).toBe(false);

  // Paused by the listener: the loop stops too.
  await listener.getByRole("button", { name: "Pause" }).click();
  await expect.poll(silent).toBe(true);
});
