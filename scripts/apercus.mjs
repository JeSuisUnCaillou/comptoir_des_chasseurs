// Draws the PNG images of link previews from the app's SVG marks: Discord
// shows no SVG. Run `npm run apercus` after changing public/icon.svg or
// public/bardes.svg, and commit the PNGs.
import { chromium } from "@playwright/test";
import { resolve } from "node:path";

const IMAGES = { "public/icon.svg": "public/apercu-codex.png", "public/bardes.svg": "public/apercu-bardes.png" };
const SIDE = 512;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE } });
for (const [svg, png] of Object.entries(IMAGES)) {
  await page.goto(`file://${resolve(svg)}`);
  await page.screenshot({ path: png, omitBackground: true });
  console.log(`${svg} → ${png}`);
}
await browser.close();
