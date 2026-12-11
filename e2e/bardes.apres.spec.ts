import path from "node:path";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { uniqueName } from "./helpers";

// Fills the whole album, which every bard would hit: after the other tests, one at a time.
test.describe.configure({ mode: "serial" });

const BARDES = "/les-bardes-de-libre-ciel";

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
    await page.getByText("Envoyer une musique", { exact: true }).click();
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
