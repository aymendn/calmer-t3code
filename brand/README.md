# Calmer's icon

A pixel C made of glass, on an almost black tile.

| File | What it is |
| --- | --- |
| `calmer.png` | The icon, 512 pixels wide |
| `calmer-small.svg` | The flat icon for sizes under 48 pixels. `src/CalmerIcon.tsx` draws the same one in the sidebar |
| `glass.mjs` | Draws the glass icon, and the two other versions we designed |
| `render.mjs` | Writes every icon file (`npm run icons`) |
| `screenshots.mjs` | Rounds the corners of the images for the main README (`npm run screenshots`) |
| `public/` | The icon files that go into the app |

## The look

- **Tile:** `#221f1f` to `#0b0909`, close to OpenCode's `#131010`. Only its top left and bottom right edges catch the light.
- **Glass:** white at the top left, fading to gray.
- **Color:** ice blue `#84b0ff`, violet `#ac96ff`, rose `#ff96be` and peach `#ffbe8c`. Never a full rainbow, always soft, and only on the lower right end of the C and the tile's bottom right edge.

## How the glass works

1. The C is drawn from a grid of squares, and its corners are rounded.
2. Each point's distance to the edge gives the glass its height: flat in the middle, curved at the edges.
3. The slope of that height bends a soft light that sits behind the glass.
4. Steep parts reflect the light, and take some color if they are in the colored area.

## Using it for animation or video

```sh
node brand/glass.mjs pixels 1024 icon.png   # or liquid, or cut
```

From code, `drawGlass` also takes the light's direction, and can draw the tile and the C as separate layers:

```js
import { drawGlass, VERSIONS } from "./brand/glass.mjs";

await drawGlass(VERSIONS.pixels, { size: 1024, tile: false }).png().toFile("letter.png");
await drawGlass(VERSIONS.pixels, { size: 1024, glyph: false }).png().toFile("tile.png");
await drawGlass({ ...VERSIONS.liquid, bend: 20 }, { light: 90 }).png().toFile("lit-from-above.png");
```

Any number in `VERSIONS` can change from frame to frame. A frame takes a few seconds, which is fine for a video. For a live web page, move steps 3 and 4 into a WebGL shader, as they only look at one point at a time.
