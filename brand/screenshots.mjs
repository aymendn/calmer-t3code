// Turns the Readme test's screenshots into the README's images: cropped, with rounded corners.
// Run it with `npm run screenshots`, which takes the screenshots first.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const sharp = createRequire(`${root}.upstream/node_modules/.pnpm/node_modules/`)("sharp");

/** Name, then the crop's left, top and width in the 2560 by 1600 screenshot. All are 8 by 5. */
const IMAGES = [
  ["dark", 0, 0, 2560, 2560],
  ["light", 0, 0, 2560, 2560],
  ["profiles", 608, 406, 1344, 1120],
  ["approval", 819, 654, 1498, 1120],
  ["context", 1411, 1021, 912, 1120],
  ["usage", 0, 1231, 578, 1120],
];

for (const [name, left, top, cropped, width] of IMAGES) {
  const height = width * 0.625;
  const radius = width === 2560 ? 28 : 24;
  const frame = (paint) =>
    Buffer.from(
      `<svg width="${width}" height="${height}"><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius}" ${paint}/></svg>`,
    );
  await sharp(`${root}test-output/readme-${name}.png`)
    .extract({ left, top, width: cropped, height: Math.floor(cropped * 0.625) })
    .resize(width, height, { fit: "fill" })
    .composite([
      { input: frame('fill="none" stroke="#808080" stroke-opacity=".35" stroke-width="2"') },
      { input: frame('fill="#fff"'), blend: "dest-in" },
    ])
    .webp({ quality: 90 })
    .toFile(`${root}docs/${name}.webp`);
}
