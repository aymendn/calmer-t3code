// Draws Calmer's glass icon, pixel by pixel. See README.md in this folder for how it works.
// Try it: node brand/glass.mjs pixels 1024 icon.png
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../.upstream/node_modules/.pnpm/node_modules/", import.meta.url));
export const sharp = require("sharp");

/** The C, on a six by six grid. */
export const ROWS = [" #### ", "##  ##", "##    ", "##    ", "##  ##", " #### "];

/** The only colors in the glass, in the order they blend: ice blue, violet, rose, peach. */
export const TINTS = ["#84b0ff", "#ac96ff", "#ff96be", "#ffbe8c"];

/** Where the color shows: an ellipse over the C's lower right end, and how far apart the tints are. */
const ZONE = { cx: 43, cy: 45, rx: 13, ry: 11, span: 34 };

/**
 * The versions we designed. "pixels" is Calmer's icon. Lengths are in 64ths of the icon.
 *   size, gap       the C's size, and the space between its squares
 *   out, inn        how round the outer and inner corners are
 *   bevel, soft     how far the rounded edge reaches in, and how much it is smoothed
 *   bend            how strongly the glass bends the light behind it
 *   lo, hi          the darkest and brightest light behind the glass
 *   edge, body      how much color the edges and the flat parts take
 *   halo            how much color falls on the tile
 */
export const VERSIONS = {
  pixels: { size: 40, gap: 0.7, out: 1.6, inn: 0, bevel: 2.6, soft: 0.16, bend: 8, lo: 0.17, hi: 1, edge: 0.75, body: 0.2, halo: 0.12, ...ZONE },
  liquid: { size: 38, gap: 0, out: 3, inn: 2, bevel: 4.4, soft: 0.55, bend: 13, lo: 0.08, hi: 1, edge: 0.85, body: 0.16, halo: 0.14, ...ZONE },
  cut: { size: 38, gap: 0, out: 1.4, inn: 0.9, bevel: 3.1, soft: 0.3, bend: 9, lo: 0.16, hi: 1, edge: 0.75, body: 0.16, halo: 0.12, ...ZONE },
};

const N = 1536; // Drawn at this size, then scaled down.
const UNIT = N / 64;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const bell = (x) => Math.exp(-(x ** 2));

const stops = TINTS.map((hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255));
function tint(position) {
  const at = clamp(position) * (stops.length - 1);
  const i = Math.min(Math.floor(at), stops.length - 2);
  return stops[i].map((v, k) => mix(v, stops[i + 1][k], step(0, 1, at - i)));
}

/** The distance from every point to the nearest one that is on (Felzenszwalb and Huttenlocher). */
function distanceTo(isOn) {
  const f = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) f[i] = isOn(i) ? 0 : 1e12;
  const g = new Float64Array(N);
  const v = new Int32Array(N);
  const z = new Float64Array(N + 1);
  const line = (start, stride) => {
    for (let q = 0; q < N; q++) g[q] = f[start + q * stride];
    let k = 0;
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1; q < N; q++) {
      let s;
      do {
        const r = v[k];
        s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r);
      } while (s <= z[k] && --k >= 0);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < N; q++) {
      while (z[k + 1] < q) k++;
      f[start + q * stride] = (q - v[k]) ** 2 + g[v[k]];
    }
  };
  for (let x = 0; x < N; x++) line(x, N);
  for (let y = 0; y < N; y++) line(y * N, 1);
  return Float32Array.from(f, Math.sqrt);
}

/** The distance to a shape's edge, in units: negative inside, positive outside. */
function edgeDistance(shape) {
  const outside = distanceTo((i) => shape[i]);
  const inside = distanceTo((i) => !shape[i]);
  return outside.map((v, i) => (v - inside[i]) / UNIT);
}

/** Rounds a shape by growing and shrinking it: inner corners first, then outer ones. */
function rounded(shape, { out, inn }) {
  const grow = (distance, by) => edgeDistance(Uint8Array.from(distance, (v) => (v <= by ? 1 : 0)));
  let distance = edgeDistance(shape);
  if (inn) distance = grow(grow(distance, inn), -inn);
  if (out) distance = grow(grow(distance, -out), out);
  return distance;
}

function blur(source, radius) {
  const r = Math.round(radius * UNIT);
  let from = source;
  for (let pass = 0; pass < 3; pass++)
    for (const [stride, next] of [[1, N], [N, 1]]) {
      const to = new Float32Array(N * N);
      for (let l = 0; l < N; l++) {
        const at = (i) => from[l * next + clamp(i, 0, N - 1) * stride];
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += at(i);
        for (let i = 0; i < N; i++) {
          to[l * next + i * stride] = sum / (2 * r + 1);
          sum += at(i + r + 1) - at(i - r);
        }
      }
      from = to;
    }
  return from;
}

function letter({ size, gap }) {
  const cell = size / 6;
  const start = 32 - size / 2;
  const shape = new Uint8Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / UNIT - start;
      const v = (y + 0.5) / UNIT - start;
      const inCell = (n) => n - Math.floor(n / cell) * cell;
      const clear = (n) => inCell(n) >= gap / 2 && inCell(n) <= cell - gap / 2;
      if (ROWS[Math.floor(v / cell)]?.[Math.floor(u / cell)] === "#" && clear(u) && clear(v)) shape[y * N + x] = 1;
    }
  return shape;
}

/** The distance to the tile's edge. Its corners curve in slowly, as on macOS and iOS. */
function tileDistance(x, y) {
  const half = 31.5;
  const radius = 15.5;
  const curve = 2.6;
  const dx = Math.abs(x - 32);
  const dy = Math.abs(y - 32);
  const corner = (Math.max(dx - half + radius, 0) ** curve + Math.max(dy - half + radius, 0) ** curve) ** (1 / curve);
  return corner > 0 ? corner - radius : Math.max(dx, dy) - half;
}

/**
 * Draws a version and returns it as a sharp image, `size` pixels wide.
 * `light` is the direction the light comes from, in degrees: 0 is right, 90 is up, 135 is the top left.
 * `tile` and `glyph` can be turned off to get the other layer alone, on a transparent background.
 */
export function drawGlass(version, { size = 512, light = 135, tile = true, glyph = true } = {}) {
  const o = version;
  const distance = rounded(letter(o), o);
  // The glass is flat in the middle and falls off in a quarter circle at its edges.
  const height = blur(
    distance.map((v) => Math.sqrt(1 - (1 - clamp(-v / o.bevel)) ** 2) * o.bevel),
    o.soft,
  );
  const shadow = blur(distance.map((v) => (v < 0 ? 1 : 0)), 2.2);
  const lightX = Math.cos((light * Math.PI) / 180);
  const lightY = -Math.sin((light * Math.PI) / 180);
  const pixels = Buffer.alloc(N * N * 4);

  // What the glass bends: light from the top left that fades in a wave, and a small glow at the end of the C.
  const behind = (x, y) => {
    const u = (x - 32) / o.size;
    const v = (y - 32) / o.size;
    const fade = step(0.62, -0.55, v + u * 0.35 + 0.13 * Math.sin(u * 5.2 + 0.6));
    const glow = bell(Math.hypot((u - 0.36) / 0.2, (v - 0.42) / 0.16));
    return clamp(mix(o.lo, o.hi, fade) + glow * 0.3);
  };

  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const px = (x + 0.5) / UNIT;
      const py = (y + 0.5) / UNIT;
      const d = distance[i];
      const cover = glyph ? clamp(0.5 - d * UNIT) : 0;
      const edge = tileDistance(px, py);
      const tileCover = clamp(0.5 - edge * UNIT);
      const alpha = tile ? tileCover : cover;
      if (alpha <= 0) continue;

      const zone = bell(Math.hypot((px - o.cx) / o.rx, (py - o.cy) / o.ry));
      const place = 0.5 + (o.cx - px + (py - o.cy) * 0.55) / o.span;

      // The tile: almost black, with an edge that catches light facing it and facing away from it.
      const shade = step(0, 0.8, py / 64);
      const color = [mix(34, 11, shade), mix(31, 9, shade), mix(31, 9, shade)].map((v) => v / 255);
      if (tile) {
        const gx = tileDistance(px + 0.25, py) - tileDistance(px - 0.25, py);
        const gy = tileDistance(px, py + 0.25) - tileDistance(px, py - 0.25);
        const facing = (gx * lightX + gy * lightY) / (Math.hypot(gx, gy) || 1);
        const lit = Math.max(step(0.62, 1, facing), step(0.66, 1, -facing) * 0.85) + 0.14 * Math.max(facing, 0);
        const rim = bell((edge + 0.45) / 0.34);
        const glow = edge < 0 ? Math.exp(edge / 2.6) : 0;
        const rimTint = tint(0.5 + (py - px) / 26);
        const under = glyph ? shadow[clamp(Math.round(y - 1.6 * UNIT), 0, N - 1) * N + x] : 0;
        const spill = glyph ? shadow[i] * (1 - step(0, 0.4, -d)) * zone * o.halo : 0;
        const spillTint = tint(place);
        for (let k = 0; k < 3; k++) {
          const hue = facing < 0 ? mix(1, rimTint[k], 0.6) : 1;
          color[k] += rim * (0.1 + lit * 0.85 * hue) + glow * lit * 0.17 * hue;
          color[k] = color[k] * (1 - under * 0.55) + spill * spillTint[k];
        }
      }

      if (cover > 0) {
        // Which way the glass faces here.
        const j = clamp(y, 2, N - 3) * N + clamp(x, 2, N - 3);
        const hx = ((height[j + 2] - height[j - 2]) * UNIT) / 4;
        const hy = ((height[j + 2 * N] - height[j - 2 * N]) * UNIT) / 4;
        const length = Math.hypot(hx, hy, 1);
        const nx = -hx / length;
        const ny = -hy / length;
        const nz = 1 / length;
        const slope = 1 - nz;
        const facing = nx * lightX + ny * lightY;

        const bent = behind(px - nx * o.bend, py - ny * o.bend);
        const film = tint(place + slope * 0.18);
        const amount = clamp((step(0.02, 0.5, slope) * o.edge + o.body) * zone);
        const steep = step(0.12, 0.6, slope);
        const front = clamp(facing * 0.86 + nz * 0.5) ** 9 * steep;
        const back = clamp(-facing * 0.9 + nz * 0.42) ** 8 * steep;
        const outline = bell((d + 0.2) / 0.2) * (0.12 + 0.55 * Math.max(step(0.1, 0.9, facing), step(0.1, 0.9, -facing) * 0.8));
        for (let k = 0; k < 3; k++) {
          let v = mix(bent, clamp(film[k] * (0.45 + bent * 0.65)), amount);
          v *= 1 - step(0.45, 1, slope) * 0.25;
          v += front * 0.75 + back * 0.5 * mix(1, film[k], zone) + outline * mix(1, film[k], zone * 0.8);
          color[k] = tile ? mix(color[k], v, cover) : v;
        }
      }
      for (let k = 0; k < 3; k++) pixels[i * 4 + k] = Math.round(clamp(color[k]) * 255);
      pixels[i * 4 + 3] = Math.round(alpha * 255);
    }
  return sharp(pixels, { raw: { width: N, height: N, channels: 4 } }).resize(size, size, { kernel: "lanczos3" });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name = "pixels", size = "1024", file = `calmer-${name}.png`] = process.argv.slice(2);
  if (!VERSIONS[name]) throw new Error(`Choose one of: ${Object.keys(VERSIONS).join(", ")}`);
  await drawGlass(VERSIONS[name], { size: Number(size) }).png().toFile(file);
  console.log(file);
}
