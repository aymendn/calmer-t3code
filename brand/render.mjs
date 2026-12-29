// Draws Calmer's icon as calmer.png and as the image files in brand/public, which replace T3 Code's.
// Run `npm run icons` after a change. It needs .upstream, for its image library.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { drawGlass, sharp, VERSIONS } from "./glass.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const large = await drawGlass(VERSIONS.pixels, { size: 1024 }).png().toBuffer();
// Below 48 pixels the glass blurs, so small sizes use the flat icon the sidebar has too.
const small = here("calmer-small.svg");
const png = (size) =>
  sharp(size < 48 ? small : large, size < 48 ? { density: (72 * size) / 64 } : {})
    .resize(size, size)
    .png()
    .toBuffer();

mkdirSync(here("public"), { recursive: true });
writeFileSync(here("calmer.png"), await png(512));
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
