// Draws Calmer's icon as calmer.svg and as the image files in brand/public, which replace T3 Code's.
// Run `npm run icons` after a change. It needs .upstream, for its browser.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const rows = [" #### ", "##  ##", "##    ", "##    ", "##  ##", " #### "];
const colors = ["#ffffff", "#e3eeff", "#c2daff", "#9cc3ff", "#78adff", "#5a99ff"];

// Pixels are 8 of 64 units, so they stay sharp at 16, 32 and 64. Small icons drop the grid and gaps.
function icon(small) {
  const size = small ? 8 : 7;
  let pixels = "";
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 6; x++) {
      const lit = rows[y][x] === "#";
      const corner = x % 5 === 0 && y % 5 === 0;
      if (!lit && (small || corner)) continue;
      const at = (n) => 8 + n * 8 + (8 - size) / 2;
      pixels += `<rect x="${at(x)}" y="${at(y)}" width="${size}" height="${size}" rx="${small ? 0 : 1.4}" fill="${lit ? colors[y] : "#fff"}"${lit ? "" : ' opacity=".06"'}/>`;
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="b" x2="0" y2="1"><stop stop-color="#1d315c"/><stop offset="1" stop-color="#111d38"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#b)"/>${pixels}</svg>`;
}

const { chromium } = createRequire(here("../.upstream/apps/web/package.json"))("playwright");
const browser = await chromium.launch();
const page = await browser.newPage();
async function png(size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${icon(size <= 32)}`,
  );
  return page.screenshot({ omitBackground: true });
}

mkdirSync(here("public"), { recursive: true });
writeFileSync(here("calmer.svg"), `${icon(false)}\n`);
for (const [name, size] of [
  ["favicon-16x16.png", 16],
  ["favicon-32x32.png", 32],
  ["apple-touch-icon.png", 180],
  ["icon-192x192.png", 192],
  ["icon-512x512.png", 512],
])
  writeFileSync(here(`public/${name}`), await png(size));

// An .ico is a table of sizes followed by the PNGs themselves.
const sizes = [16, 32, 48, 64];
const images = [];
for (const size of sizes) images.push(await png(size));
const table = Buffer.alloc(6 + 16 * sizes.length);
table.writeUInt16LE(1, 2);
table.writeUInt16LE(sizes.length, 4);
let offset = table.length;
images.forEach((image, i) => {
  const at = 6 + 16 * i;
  table.writeUInt8(sizes[i], at);
  table.writeUInt8(sizes[i], at + 1);
  table.writeUInt16LE(1, at + 4);
  table.writeUInt16LE(32, at + 6);
  table.writeUInt32LE(image.length, at + 8);
  table.writeUInt32LE(offset, at + 12);
  offset += image.length;
});
writeFileSync(here("public/favicon.ico"), Buffer.concat([table, ...images]));
await browser.close();
