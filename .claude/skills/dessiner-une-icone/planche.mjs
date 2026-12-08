// Renders a sheet of icon variants to show the owner: each one big, in the
// creature list beside the emojis it lives with, and in a map pin.
// Usage: node .claude/skills/dessiner-une-icone/planche.mjs <variants.mjs> <sheet.png>
// The module exports VARIANTS = [{ label, svg }] (svg: any inline markup, 24×24),
// and may export NAME (the creature's name) and NEIGHBOURS = [[emoji, name], …].
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [source, out] = process.argv.slice(2);
if (!source || !out) {
  console.error("Usage : node planche.mjs <variantes.mjs> <planche.png>");
  process.exit(1);
}
const mod = await import(pathToFileURL(resolve(source)).href);
const name = mod.NAME ?? "Nouvelle créature";
const neighbours = mod.NEIGHBOURS ?? [["🐺", "Loup"], ["🐻", "Ours"]];
const pin = (inner) => `<div class="pin"><span>${inner}</span></div>`;
const emoji = (e) => `<span class="e">${e}</span>`;
// Numbered in the order shown: « le 3e » is the third row, whatever its label.
const rows = mod.VARIANTS.map((v, i) => {
  const list = [[`<span class="m">${v.svg}</span>`, name], ...neighbours.map(([e, n]) => [emoji(e), n])];
  return `<div class="row"><b>${i + 1}</b><div class="big">${v.svg}<i>${v.label ?? ""}</i></div>
<ul>${list.map(([mark, n]) => `<li>${mark}${n}</li>`).join("")}</ul>
<div class="pins">${pin(v.svg)}${neighbours.map(([e]) => pin(e)).join("")}</div></div>`;
}).join("");
const html = `<!doctype html><meta charset=utf8><style>
body{margin:0;background:#222420;color:#eee;font:28px sans-serif;padding:16px 32px;width:1216px}
.row{display:flex;align-items:center;gap:40px;border-bottom:2px solid #444;padding:14px 0}
b{width:40px;font-size:40px}.big{display:flex;flex-direction:column;align-items:center;width:190px}
.big svg{width:190px;height:190px}.big i{font-size:20px;color:#bbb}
ul{list-style:none;margin:0;padding:0;width:360px}li{display:flex;align-items:center;gap:10px;line-height:1.5}
.e{font-family:"Noto Color Emoji";font-size:26px;width:34px;text-align:center}.m svg{width:34px;height:34px}
.pins{display:flex;gap:30px;zoom:2}
.pin{width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-size:20px;background:#1f2723;border:2px solid #cfae6e;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px #0008}
.pin>span{display:flex;transform:rotate(45deg);font-family:"Noto Color Emoji"}.pin svg{width:22px;height:22px}
</style><body>${rows}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 400 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log(out);
