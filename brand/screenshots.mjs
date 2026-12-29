// Turns the Readme test's screenshots into the README's images, with rounded corners.
// Run it with `npm run screenshots`, which takes the screenshots first.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const sharp = createRequire(`${root}.upstream/node_modules/.pnpm/node_modules/`)("sharp");

/** Name and corner radius. The window is drawn at 2x and the details at 3x, so nothing is resized. */
const IMAGES = { dark: 26, light: 26, profiles: 36, approval: 36, context: 30, usage: 26 };

for (const [name, radius] of Object.entries(IMAGES)) {
  const image = sharp(`${root}test-output/readme-${name}.png`);
  const { width, height } = await image.metadata();
  const frame = (paint) =>
    Buffer.from(
      `<svg width="${width}" height="${height}"><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius}" ${paint}/></svg>`,
    );
  await image
    .composite([
      { input: frame('fill="none" stroke="#808080" stroke-opacity=".35" stroke-width="2"') },
      { input: frame('fill="#fff"'), blend: "dest-in" },
    ])
    // Lossless, as compression blurs small text on a flat color.
    .webp({ lossless: true, effort: 6 })
    .toFile(`${root}docs/${name}.webp`);
}
