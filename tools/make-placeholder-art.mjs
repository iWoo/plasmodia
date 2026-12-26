// Generates simple placeholder PNGs in public/assets/. Never overwrites unless run with --force.
// --only <start>: only files whose path starts with this (e.g. --only terrain/ --force remakes just the terrain).
import { deflateSync } from 'node:zlib';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../public/assets/', import.meta.url));
const FORCE = process.argv.includes('--force');
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;

// ---------- Tiny PNG writer ----------
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(img) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0);
  ihdr.writeUInt32BE(img.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) {
    raw[y * (img.w * 4 + 1)] = 0; // filter: none
    Buffer.from(img.data.buffer, y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Simple pixel canvas ----------
class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }
  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x, y, c) {
    if (!this.inside(x, y)) return;
    this.data.set(c, (y * this.w + x) * 4);
  }
  alpha(x, y) {
    return this.inside(x, y) ? this.data[(y * this.w + x) * 4 + 3] : 0;
  }
  // Copy another image into this one at (ox, oy).
  blit(src, ox, oy) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3]) this.set(ox + x, oy + y, src.data.subarray(i, i + 4));
      }
  }
}

const hex = (s, a = 255) => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
  a,
];
const CLEAR = [0, 0, 0, 0];

function save(file, img) {
  const path = join(OUT_DIR, file);
  if (ONLY && !file.startsWith(ONLY)) return;
  if (existsSync(path) && !FORCE) return console.log(`kept    ${file}`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(img));
  console.log(`created ${file}`);
}

// ---------- Art helpers ----------
// Everything is seen from straight above, lit from the top-left, at dusk: dark, muted
// colours, with warm lights. Tiles are 32x32.
const T = 32;

/** A repeatable random number generator (the same art every run). */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth random values 0-1 that repeat every `period` pixels, so tiles join up without seams. */
function noise(seed, cell, period = T) {
  const rand = rng(seed);
  const n = period / cell;
  const grid = Array.from({ length: n * n }, rand);
  const g = (i, j) => grid[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = x / cell;
    const gy = y / cell;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const sx = sm(gx - x0);
    const sy = sm(gy - y0);
    const top = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
    const bot = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
    return top + (bot - top) * sy;
  };
}
/** Several sizes of noise together (big shapes plus detail). */
function fbm(seed, cells, period = T) {
  const layers = cells.map((c, i) => noise(seed + i * 101, c, period));
  return (x, y) => {
    let v = 0;
    let total = 0;
    layers.forEach((f, i) => {
      const a = 1 / 2 ** i;
      v += f(x, y) * a;
      total += a;
    });
    return v / total;
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * clamp01(t)));
const C = (s, a = 255) => hex(s, a);

/** Puts a colour on a pixel, blending by its alpha (so shadows darken what's under them). */
function paint(img, x, y, c) {
  if (!img.inside(x, y)) return;
  const i = (y * img.w + x) * 4;
  const a = c[3] / 255;
  const under = img.data[i + 3] / 255;
  const outA = a + under * (1 - a);
  if (outA === 0) return;
  for (let k = 0; k < 3; k++) img.data[i + k] = Math.round((c[k] * a + img.data[i + k] * under * (1 - a)) / outA);
  img.data[i + 3] = Math.round(outA * 255);
}
function rect(img, x, y, w, h, c) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) paint(img, i, j, c);
}
/** A filled circle; `color(nx, ny, d)` gets the position from the middle (-1 to 1) and the distance (0 middle, 1 edge). */
function disc(img, cx, cy, r, color) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const nx = (x + 0.5 - cx) / r;
      const ny = (y + 0.5 - cy) / r;
      const d = Math.hypot(nx, ny);
      if (d <= 1) {
        const c = color(nx, ny, d);
        if (c) paint(img, x, y, c);
      }
    }
}
/** How brightly a dome lights up at a point (light from the top-left, a bit above). */
function domeLight(nx, ny) {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  const [lx, ly, lz] = [-0.55, -0.55, 0.63];
  return clamp01(nx * lx + ny * ly + nz * lz);
}
/**
 * Soft shading for buildings, lit from straight above: no direction and no shiny highlight,
 * because the game adds the sun's highlights, glints and shadows itself as the sun moves.
 */
function topLight(nx, ny) {
  return clamp01(Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)));
}
/** A 1-pixel darker line around the edge of what's drawn. */
function outline(img, color = '#120d12') {
  const solid = (x, y) => img.alpha(x, y) > 200;
  const add = [];
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (solid(x, y) && (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1))) add.push([x, y]);
  for (const [x, y] of add) paint(img, x, y, C(color, 170));
}

// ---------- Ground: one big seamless soil picture, 8 x 7 tiles ----------
// Plain soil in a few close shades, no details. The game reads it twice (the second time
// turned sideways), so the pattern only repeats every 56 tiles; the small details (rocks.png)
// are scattered over it anywhere, off the grid.
const GROUND_DARK = C('#291e25');
const GROUND = C('#2f2329');
const GROUND_LIGHT = C('#35282d');
{
  const W = T * 8;
  const H = T * 7;
  /** Smooth noise that repeats every W x H pixels (cells must divide both). */
  const periodic = (seed, cell) => {
    const rand = rng(seed);
    const gw = W / cell;
    const gh = H / cell;
    const grid = Array.from({ length: gw * gh }, rand);
    const g = (i, j) => grid[(((j % gh) + gh) % gh) * gw + (((i % gw) + gw) % gw)];
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const fx = x / cell;
      const fy = y / cell;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const a = sm(fx - i);
      const b = sm(fy - j);
      const top = g(i, j) + (g(i + 1, j) - g(i, j)) * a;
      const bottom = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * a;
      return top + (bottom - top) * b;
    };
  };
  const layers = [[32, 0.5], [16, 0.28], [8, 0.14], [4, 0.08]].map(([cell, amp], k) => [periodic(11 + k * 7, cell), amp]);
  const soil = new Img(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (const [f, amp] of layers) n += f(x, y) * amp;
      soil.set(x, y, n < 0.4 ? GROUND_DARK : n > 0.6 ? GROUND_LIGHT : GROUND);
    }
  save('terrain/soil.png', soil);
}

// ---------- Small details scattered over the ground (off the grid) ----------
// 12 pieces in 16x16 slots, see-through round them: pebbles, flat rocks, cracks, tiny
// craters and specks. Lit from the top-left like the rest of the terrain.
function pebble(img, x, y, w, h) {
  rect(img, x + 1, y + 1, w, h, C('#140d12', 150)); // its shadow
  rect(img, x, y, w, h, C('#4a3a3b'));
  paint(img, x, y, C('#5e4a48')); // lit corner
}
{
  const S = 16;
  const COUNT = 12;
  const strip = new Img(S * COUNT, S);
  for (let f = 0; f < COUNT; f++) {
    const img = new Img(S, S);
    const rand = rng(700 + f);
    const near = (r) => 8 - r + Math.floor(rand() * (r * 2));
    if (f < 3) {
      // A few pebbles together.
      const n = 2 + f;
      for (let i = 0; i < n; i++) pebble(img, near(4), near(4), 1 + Math.floor(rand() * 2), 1 + Math.floor(rand() * 2));
    } else if (f < 5) {
      // A low, flat rock.
      const r = f === 3 ? 3 : 4.5;
      disc(img, 8.5, 8.5, r + 0.8, () => C('#140d12', 110)); // its shadow (offset by the rock drawn over it)
      disc(img, 8, 8, r, (nx, ny) => mix(C('#2c2128'), C('#4a3b3e'), domeLight(nx, ny) * 1.2));
    } else if (f < 7) {
      // A jagged crack in dried mud.
      let x = 2;
      let y = 5 + Math.floor(rand() * 6);
      while (x < S - 2) {
        img.set(x, y, C('#1d141a', 220));
        if (rand() < 0.65) x += 1;
        else y = Math.max(2, Math.min(S - 3, y + (rand() < 0.5 ? 1 : -1)));
      }
    } else if (f < 9) {
      // A tiny crater: the rim catches the light on its far side, the near inside is in shadow.
      disc(img, 8, 8, f === 7 ? 3 : 4, (nx, ny, d) => {
        if (d > 0.7) return C(nx + ny > 0 ? '#45353a' : '#1d151b', 200);
        return C(nx + ny < -0.2 ? '#1b1319' : '#2a1f25', 200);
      });
    } else {
      // Loose specks.
      for (let i = 0; i < 3 + (f - 9) * 2; i++) img.set(near(6), near(6), rand() < 0.5 ? C('#3e2f32') : C('#20171d'));
    }
    strip.blit(img, f * S, 0);
  }
  save('terrain/rocks.png', strip);
}

// ---------- Joined-up terrain sheets ----------
// 4 tiles wide, 3 tall: columns 0-2 = a 3x3 mass (corners, sides, middle); column 3 = inner
// corners (row 0) and two more middle tiles (rows 1-2). terrainRender.ts puts them together.
//
// Each piece is worked out from "how far inside the mass is this pixel" (d): positive inside,
// 0 at the edge. Every piece uses the same edge line and the same repeating textures, so
// quarters from different pieces always line up.
function pieceDist(piece, px, py, inset, wobble) {
  if (piece.inner) {
    // A middle tile with a notch in each corner (where a diagonal neighbour is missing).
    const F = 3;
    let d = 99;
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const lx = fx ? T - px : px;
      const ly = fy ? T - py : py;
      const qx = lx - (inset - F);
      const qy = ly - (inset - F);
      d = Math.min(d, qx > 0 && qy > 0 ? Math.hypot(qx, qy) - F : Math.max(qx, qy) - F);
    }
    return d;
  }
  const { n, s, w, e } = piece;
  const R = T / 2 - inset;
  const mid = T / 2;
  // Rounded outer corners.
  for (const [on, cx, cy] of [[n && w, -1, -1], [n && e, 1, -1], [s && w, -1, 1], [s && e, 1, 1]]) {
    if (!on) continue;
    const inX = cx < 0 ? px < mid : px > mid;
    const inY = cy < 0 ? py < mid : py > mid;
    if (inX && inY) return R - Math.hypot(px - mid, py - mid);
  }
  let d = 99;
  if (n) d = Math.min(d, py - inset + wobble(px));
  if (s) d = Math.min(d, T - inset - py + wobble(px + 7));
  if (w) d = Math.min(d, px - inset + wobble(py + 13));
  if (e) d = Math.min(d, T - inset - px + wobble(py + 21));
  return d;
}
const PIECES = [];
for (let row = 0; row < 3; row++)
  for (let col = 0; col < 3; col++) PIECES.push({ col, row, n: row === 0, s: row === 2, w: col === 0, e: col === 2, variant: 0 });
PIECES.push({ col: 3, row: 0, inner: true, variant: 0 });
PIECES.push({ col: 3, row: 1, variant: 1 });
PIECES.push({ col: 3, row: 2, variant: 2 });

/** An edge that wiggles a little, but sits exactly on the line where quarters meet (so they join up). */
function wobbler(seed, amount) {
  const f = noise(seed, 8);
  return (a) => (f(a, 3) - 0.5) * 2 * amount * Math.sin((Math.PI * (((a % 16) + 16) % 16)) / 16);
}

/**
 * Pixel-art look: the image's colours cut down to a few (`count`). With `dither`, a small
 * checkerboard pattern (ordered dithering) where it shades from one to the next; without it,
 * flat bands of colour, then stray single pixels are tidied into their neighbours so each
 * colour sits in solid clusters, as if placed by hand.
 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function limitPalette(img, count, { dither = true, spread = 16 } = {}) {
  const px = [];
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3]) px.push(i);
  if (!px.length) return;
  const col = (i) => [img.data[i], img.data[i + 1], img.data[i + 2]];
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  // The main colours: start spread from dark to light, then settle on the middles of their groups (k-means).
  const sorted = [...px].sort((a, b) => lum(col(a)) - lum(col(b)));
  let pal = Array.from({ length: count }, (_, k) => col(sorted[Math.floor(((k + 0.5) / count) * (sorted.length - 1))]));
  const nearest = (c) => {
    let best = 0;
    let bd = Infinity;
    pal.forEach((p, k) => {
      const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
      if (d < bd) [bd, best] = [d, k];
    });
    return best;
  };
  for (let round = 0; round < 12; round++) {
    const sum = pal.map(() => [0, 0, 0, 0]);
    for (const i of px) {
      const c = col(i);
      const k = nearest(c);
      sum[k][0] += c[0];
      sum[k][1] += c[1];
      sum[k][2] += c[2];
      sum[k][3]++;
    }
    pal = pal.map((p, k) => (sum[k][3] ? sum[k].slice(0, 3).map((v) => Math.round(v / sum[k][3])) : p));
  }
  for (const i of px) {
    const x = (i / 4) % img.w;
    const y = Math.floor(i / 4 / img.w);
    const d = dither ? (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * spread : 0;
    const k = nearest(col(i).map((v) => v + d));
    img.data[i] = pal[k][0];
    img.data[i + 1] = pal[k][1];
    img.data[i + 2] = pal[k][2];
  }
  if (!dither) for (let pass = 0; pass < 2; pass++) tidyStrays(img);
}

/**
 * A pixel whose colour none of its 4 neighbours share takes the colour most of them have.
 * Only looks within its own 32x32 tile (pieces of a sheet sit side by side), and never
 * changes which pixels are see-through.
 */
function tidyStrays(img) {
  const key = (x, y) => {
    const i = (y * img.w + x) * 4;
    return img.data[i + 3] ? (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2] : -1;
  };
  const changes = [];
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const me = key(x, y);
      if (me < 0) continue;
      const counts = new Map();
      let same = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (Math.floor(nx / T) !== Math.floor(x / T) || Math.floor(ny / T) !== Math.floor(y / T)) continue;
        if (!img.inside(nx, ny)) continue;
        const k = key(nx, ny);
        if (k < 0) continue;
        if (k === me) same = true;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      if (same || !counts.size) continue;
      const [best, n] = [...counts].sort((a, b) => b[1] - a[1])[0];
      if (n >= 2) changes.push([x, y, best]);
    }
  for (const [x, y, k] of changes) img.set(x, y, [k >> 16, (k >> 8) & 255, k & 255, img.alpha(x, y)]);
}

function terrainSheet(file, { inset, wobble = 0, seed, color, colors = 6, dither = true }) {
  const img = new Img(T * 4, T * 3);
  const wob = wobbler(seed, wobble);
  for (const piece of PIECES) {
    const dist = (x, y) => pieceDist(piece, x, y, inset, wob);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const c = color({ x, y, d: dist(x + 0.5, y + 0.5), dist: (dx, dy) => dist(x + 0.5 + dx, y + 0.5 + dy), variant: piece.variant });
        if (c) paint(img, piece.col * T + x, piece.row * T + y, c);
      }
  }
  limitPalette(img, colors, { dither });
  save(file, img);
}

// Mountains: rock rising toward the middle, ridges lit on their top-left faces, a shadow to the bottom-right.
{
  // (No finer layer: at 4 pixels it repeats so often the lit bumps form a grid of dots.)
  const ridges = fbm(21, [16, 8]);
  const extra = [null, fbm(31, [8, 4]), fbm(41, [8, 4])];
  const height = (p, x, y, variant) => {
    const rise = clamp01(p.dist(x - p.x, y - p.y) / 9);
    let r = ridges(x, y);
    // The extra middle tiles have a peak or a crag in the middle (away from the edges where quarters meet).
    if (variant) {
      // Off-centre (differently in each), so a field of them doesn't line up into a grid.
      const [fx, fy] = variant === 1 ? [12, 19] : [20, 13];
      const k = clamp01(1 - Math.hypot(x - fx, y - fy) / 9);
      r = r * (1 - k) + (variant === 1 ? 0.55 + 0.6 * k : extra[variant](x, y) * 1.3) * k;
    }
    return rise * (0.45 + 0.55 * r);
  };
  terrainSheet('terrain/mountain.png', {
    dither: false,
    inset: 3,
    wobble: 1.5,
    seed: 5,
    color: (p) => {
      if (p.d <= 0) return p.dist(-2, -2) > 0 ? C('#0a0609', 130) : null; // cast shadow
      const h = (dx, dy) => height(p, p.x + dx, p.y + dy, p.variant);
      // Slopes rising toward the bottom-right face the light (top-left).
      const slope = (h(1, 1) - h(-1, -1)) * 2;
      const base = mix(C('#2c2128'), C('#4a3a42'), h(0, 0));
      let c = slope > 0 ? mix(base, C('#8a6a62'), slope) : mix(base, C('#170f15'), -slope);
      // Peaks catch the last light (only the peak tiles: on the repeating rock it would make a grid of dots).
      if (p.variant && h(0, 0) > 0.82) c = mix(c, C('#a98274'), (h(0, 0) - 0.82) * 4);
      if (p.d < 1.2) c = C('#160e13');
      return c;
    },
  });
}

// Rivers: a narrow channel of running water with pale banks, drawn over the ground (they run into lakes).
{
  const flow = fbm(61, [8, 4]);
  terrainSheet('terrain/river.png', {
    dither: false,
    colors: 5,
    inset: 10,
    wobble: 1.5,
    seed: 17,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 1.2) return C('#4b3c39'); // bank
      if (p.dist(-1.5, -1.5) < 1.2) return C('#1b2a33'); // the top-left bank's shadow on the water
      return flow(p.x, p.y) > 0.62 ? C('#3b5966') : C('#2c4553');
    },
  });
}

// Dry riverbeds: a narrow sunken channel of pale sand and pebbles. Its top-left bank throws a shadow into it.
{
  const sand = fbm(71, [8, 4, 2]);
  const stones = rng(81);
  const pebbles = new Set();
  for (let i = 0; i < 26; i++) pebbles.add(Math.floor(stones() * T) + Math.floor(stones() * T) * T);
  terrainSheet('terrain/riverbed.png', {
    dither: false,
    inset: 9,
    wobble: 2,
    seed: 9,
    color: (p) => {
      if (p.d <= 0) return null;
      let c = sand(p.x, p.y) > 0.55 ? C('#56443f') : C('#4a3a37');
      if (pebbles.has(p.x + p.y * T) && p.d > 2) c = C('#6e5a52');
      if (p.dist(-1.5, -1.5) < 0.5) c = C('#1f161b'); // shadow from the top-left bank
      else if (p.dist(1.5, 1.5) < 0.5) c = C('#64504a'); // the far bank catches the light
      return c;
    },
  });
}

// Dry lakes: where a dried-up river ends. A pale, flat salt pan, cracked into plates, with a low rim.
{
  const crust = fbm(141, [8, 4]);
  const plates = fbm(151, [8, 4]);
  terrainSheet('terrain/dry-lake.png', {
    dither: false,
    colors: 5,
    inset: 4,
    wobble: 2.5,
    seed: 19,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 1.2) return C('#3f302f'); // low rim
      if (p.dist(-1.5, -1.5) < 1) return C('#4d3f3d'); // shade under the top-left rim
      if (Math.abs(plates(p.x, p.y) - 0.5) < 0.035) return C('#4f4240'); // cracks
      return crust(p.x, p.y) > 0.55 ? C('#6e605a') : C('#655751');
    },
  });
}

// Ice: frozen patches (near the cold poles). Pale blue-grey, with fine cracks and a frosty rim.
{
  const sheen = fbm(101, [16, 8, 4]);
  const cracks = fbm(111, [8, 4]);
  const rim = noise(131, 4);
  terrainSheet('terrain/ice.png', {
    colors: 5,
    dither: false,
    inset: 3,
    wobble: 2,
    seed: 13,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 2 && rim(p.x, p.y) > 0.6) return null; // frosty, broken rim
      let c = mix(C('#5d6878'), C('#8494a6'), sheen(p.x, p.y));
      if (Math.abs(cracks(p.x, p.y) - 0.5) < 0.03) c = mix(c, C('#3a4250'), 0.7);
      if (p.dist(-1.5, -1.5) < 0.5) c = mix(c, C('#2e3440'), 0.5); // shade along the top-left rim
      return c;
    },
  });
}

// Snow: caps on the highest mountain tops. Drawn on top of the mountain art, so its edges are soft and broken.
{
  const drift = fbm(121, [16, 8, 4]);
  terrainSheet('terrain/snow.png', {
    colors: 4,
    dither: false,
    inset: 6,
    wobble: 3,
    seed: 15,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 2.5 && drift(p.x * 2, p.y * 2) < 0.5) return null; // patchy edge, rock showing through
      // Lit on the top-left faces, bluish in the shade.
      const lit = drift(p.x - 1, p.y - 1) - drift(p.x + 1, p.y + 1);
      return lit > 0 ? mix(C('#b8c0cc'), C('#d8dce4'), lit * 4) : mix(C('#b8c0cc'), C('#7a8496'), -lit * 4);
    },
  });
}

// ---------- Craters: just looks, placed anywhere on the map (not on the grid) ----------
// 6 sizes, smallest first, each centred in a 64x64 slot. See-through, so they shade whatever
// ground they land on. Lit from the top-left: the far (bottom-right) inner wall catches the
// light, the near one is in shadow, and the raised rim is lit on its top-left outside.
{
  const SLOT = 64;
  const radii = [4, 6, 9, 13, 19, 27];
  const strip = new Img(SLOT * radii.length, SLOT);
  radii.forEach((R, f) => {
    const bumps = noise(301 + f, 8, 64);
    const img = new Img(SLOT, SLOT);
    const c = SLOT / 2;
    for (let y = 0; y < SLOT; y++)
      for (let x = 0; x < SLOT; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c;
        const a = Math.atan2(dy, dx);
        // A slightly uneven circle.
        const r = R * (0.92 + 0.16 * bumps(32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20));
        const d = Math.hypot(dx, dy) / r;
        const facing = (-dx - dy) / (Math.hypot(dx, dy) || 1); // 1 = this side faces the top-left
        const rim = Math.max(1, R * 0.18) / r;
        if (d < 1 - rim) {
          // Inside the bowl.
          if (facing > 0.2 && d > 0.45) img.set(x, y, C('#0c0609', 110)); // shadowed near wall
          else if (facing < -0.35 && d > 0.55) img.set(x, y, C('#6a5650', 60)); // lit far wall
          else img.set(x, y, C('#140c10', 55)); // floor
        } else if (d < 1 + rim) {
          img.set(x, y, facing > 0 ? C('#5e4a46', 70) : C('#120a0e', 60)); // rim
        } else if (R > 10 && d < 1.6 && bumps(x * 2, y * 2) > 0.72) {
          img.set(x, y, C('#4a3a38', 40)); // dust thrown out by the bigger ones
        }
      }
    strip.blit(img, f * SLOT, 0);
  });
  save('terrain/craters.png', strip);
}

// ---------- Water: ripples (drawn moving over open water) and sparkles ----------
// Ripples: 2 looks x 4 frames, side by side (frame = look * 4 + step). Short pale dashes that
// drift a pixel each step, kept away from the edges so no line shows between tiles.
{
  const water = new Img(T * 8, T);
  for (let look = 0; look < 2; look++) {
    const rand = rng(401 + look);
    const dashes = Array.from({ length: 3 }, () => ({ x: 4 + Math.floor(rand() * 20), y: 3 + Math.floor(rand() * 26), len: 2 + Math.floor(rand() * 4), phase: Math.floor(rand() * 4) }));
    for (let f = 0; f < 4; f++) {
      const img = new Img(T, T);
      for (const d of dashes) {
        const step = (f + d.phase) % 4;
        const shift = [0, 1, 2, 1][step];
        const fade = step === 3 ? 0.5 : 1;
        for (let i = 0; i < d.len; i++) img.set(d.x + shift + i, d.y, C('#7a9cb0', Math.round(80 * fade)));
        img.set(d.x + shift + 1, d.y + 1, C('#040a10', Math.round(60 * fade))); // a dark trough under it
      }
      water.blit(img, (look * 4 + f) * T, 0);
    }
  }
  save('terrain/water.png', water);
}
// Sparkle: 8 frames of 7x7 (mostly nothing, then a quick twinkle), for sunlight on water.
{
  const shapes = ['', '', '', '', 'dot', 'small', 'big', 'small'];
  const sparkle = new Img(7 * 8, 7);
  shapes.forEach((s, f) => {
    const ox = f * 7;
    const put = (x, y, a) => sparkle.set(ox + 3 + x, 3 + y, C('#fff4d6', a));
    if (s === 'dot') put(0, 0, 200);
    if (s === 'small' || s === 'big') {
      put(0, 0, 255);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x, y, 170);
    }
    if (s === 'big') for (const [x, y] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) put(x, y, 90);
  });
  save('terrain/sparkle.png', sparkle);
}

// ---------- Slime mould: a 32x32 tile that joins up with its neighbours, with glowing veins ----------
{
  const body = fbm(201, [16, 8, 4]);
  const veins = fbm(211, [16, 8]);
  const slime = new Img(T, T);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const b = body(x, y);
      let c = mix(C('#2c3a14'), C('#4e5e1a'), (b - 0.3) * 2);
      const v = Math.abs(veins(x, y) - 0.5);
      if (v < 0.018) c = C('#b4d040');
      else if (v < 0.04) c = mix(c, C('#7e9a2a'), 0.6);
      slime.set(x, y, c);
    }
  save('slime/slime.png', slime);
}

// ---------- Slime web: see-through pieces of branching strands, like slime mould on a dish ----------
// 48 frames side by side: frame = variant * 16 + links, where links says which sides the main
// strands cross into the next tile (north 1, east 2, south 4, west 8). render.ts picks the frame.
// Where they cross a side, main strands are always the same: straight, 2 pixels wide, across
// the middle of the side, so they meet the next tile's strand with no seam. Everything else
// (twigs, the fine web) stays 3+ pixels inside the tile.
{
  const VARIANTS = 3;
  const sheet = new Img(T * 16 * VARIANTS, T);
  const SIDES = [
    { bit: 1, x: 16, y: 0, dx: 0, dy: 1 }, // north: enters from the top, heading down
    { bit: 2, x: T, y: 16, dx: -1, dy: 0 }, // east
    { bit: 4, x: 16, y: T, dx: 0, dy: -1 }, // south
    { bit: 8, x: 0, y: 16, dx: 1, dy: 0 }, // west
  ];
  const IN = 3; // twigs and web stay this far inside
  for (let v = 0; v < VARIANTS; v++)
    for (let links = 0; links < 16; links++) {
      const rand = rng(5000 + v * 16 + links);
      const r = (a, b) => a + rand() * (b - a);
      // Each pixel keeps its strongest part: 1 film, 2 web, 3 twig, 4 strand, 5 node, 6 tip.
      const part = new Uint8Array(T * T);
      const mark = (x, y, k) => {
        x = Math.floor(x);
        y = Math.floor(y);
        if (x < 0 || y < 0 || x >= T || y >= T) return;
        if (part[y * T + x] < k) part[y * T + x] = k;
      };
      const inside = (x, y) => x >= IN && y >= IN && x < T - IN && y < T - IN;
      /** A line of 1-pixel dots (or 2 wide when `thick`). */
      const line = (x0, y0, x1, y1, k, thick = false) => {
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
        for (let s = 0; s <= n; s++) {
          const x = x0 + ((x1 - x0) * s) / n;
          const y = y0 + ((y1 - y0) * s) / n;
          if (!thick) mark(x, y, k);
          else for (const [ox, oy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) mark(x + ox, y + oy, k);
        }
      };
      /** A twig that forks as it goes (dendritic), ending in a bright tip. */
      const twig = (x, y, ang, len, depth) => {
        let px = x;
        let py = y;
        const steps = Math.max(2, Math.round(len));
        for (let s = 0; s < steps; s++) {
          ang += r(-0.35, 0.35);
          const nx = px + Math.cos(ang);
          const ny = py + Math.sin(ang);
          if (!inside(nx, ny)) break;
          line(px, py, nx, ny, 3);
          px = nx;
          py = ny;
        }
        if (depth > 0 && rand() < 0.8) {
          twig(px, py, ang + r(0.4, 0.9), len * r(0.5, 0.75), depth - 1);
          twig(px, py, ang - r(0.4, 0.9), len * r(0.5, 0.75), depth - 1);
        } else mark(px, py, 6);
      };
      const sides = SIDES.filter((sd) => links & sd.bit);
      const n = sides.length;
      // Where the strands meet: near the middle, a little off so tiles don't look the same.
      // A dead end (one link) stops partway in and spreads into a fan of twigs.
      let hx = 16 + r(-4, 4);
      let hy = 16 + r(-4, 4);
      if (n === 1) {
        const sd = sides[0];
        const reach = r(13, 18);
        hx = sd.x + sd.dx * reach + sd.dy * r(-3, 3);
        hy = sd.y + sd.dy * reach + sd.dx * r(-3, 3);
      }
      const strands = []; // points along main strands, for twigs to grow from
      for (const sd of sides) {
        // Straight in from the side for 4 pixels, then curving to the meeting point.
        const sx = sd.x + sd.dx * 4;
        const sy = sd.y + sd.dy * 4;
        line(sd.x + sd.dx * 0.5, sd.y + sd.dy * 0.5, sx, sy, 4, true);
        const cx = sx + sd.dx * 5 + sd.dy * r(-5, 5);
        const cy = sy + sd.dy * 5 + sd.dx * r(-5, 5);
        let lx = sx;
        let ly = sy;
        for (let s = 1; s <= 16; s++) {
          const t = s / 16;
          const x = (1 - t) ** 2 * sx + 2 * (1 - t) * t * cx + t * t * hx;
          const y = (1 - t) ** 2 * sy + 2 * (1 - t) * t * cy + t * t * hy;
          // Strands thin toward the middle when several meet; full width to a dead end.
          line(lx, ly, x, y, 4, n === 1 || t < 0.7);
          strands.push([x, y, Math.atan2(y - ly, x - lx)]);
          lx = x;
          ly = y;
        }
      }
      // Twigs off the main strands, angled away from them.
      const twigCount = n === 0 ? 0 : 2 + Math.floor(rand() * 3);
      for (let k = 0; k < twigCount && strands.length; k++) {
        const [x, y, a] = strands[Math.floor(r(0.3, 1) * strands.length) % strands.length];
        if (!inside(x, y)) continue;
        twig(x, y, a + (rand() < 0.5 ? 1 : -1) * r(0.6, 1.2), r(4, 7), 1 + Math.floor(rand() * 2));
      }
      // The end of the line: a fan of forking twigs (dead end), a thick knot (junction), or a small patch (alone).
      if (n === 1) {
        const a = Math.atan2(sides[0].dy, sides[0].dx);
        const fan = 3 + Math.floor(rand() * 3);
        for (let k = 0; k < fan; k++) twig(hx, hy, a + ((k / (fan - 1)) - 0.5) * 2.4 + r(-0.2, 0.2), r(4, 7), 2);
      } else if (n === 0) {
        for (let k = 0; k < 6; k++) twig(16, 16, (k / 6) * Math.PI * 2 + r(-0.3, 0.3), r(3, 6), 1);
        hx = 16;
        hy = 16;
      }
      const knot = n >= 3 ? 2.6 : n === 2 ? 1.6 : 1.8;
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) if (Math.hypot(x + 0.5 - hx, y + 0.5 - hy) <= knot) mark(x, y, 5);
      // The fine web: scattered points, each joined to its two nearest (a net between the strands).
      const pts = [[hx, hy]];
      const webCount = 9 + n * 2 + Math.floor(rand() * 4);
      for (let k = 0; k < webCount; k++) pts.push([r(IN + 1, T - IN - 1), r(IN + 1, T - IN - 1)]);
      for (let k = 1; k < pts.length; k++) {
        const near = pts
          .map((q, j) => [Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]), j])
          .filter(([d, j]) => j !== k && d < 12)
          .sort((a, b) => a[0] - b[0])
          .slice(0, 3);
        for (const [, j] of near) line(pts[k][0], pts[k][1], pts[j][0], pts[j][1], 2);
      }
      // A faint film of slime around the strands (2 pixels).
      const solid = part.slice();
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) {
          if (solid[y * T + x]) continue;
          let near = false;
          for (let oy = -2; oy <= 2 && !near; oy++)
            for (let ox = -2; ox <= 2 && !near; ox++) {
              const qx = x + ox;
              const qy = y + oy;
              if (qx >= 0 && qy >= 0 && qx < T && qy < T && solid[qy * T + qx] >= 4 && ox * ox + oy * oy <= 4) near = true;
            }
          if (near) part[y * T + x] = 1;
        }
      const COLORS = [null, C('#3a4a16', 120), C('#6a7e22', 235), C('#8ea42c'), C('#b4cc3a'), C('#c8dc50'), C('#e4f27a')];
      const img = new Img(T, T);
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) {
          const k = part[y * T + x];
          if (!k) continue;
          // Strands get a darker rim on their bottom-right side (lit from the top-left).
          let c = COLORS[k];
          if (k === 4 && x + 1 < T && y + 1 < T && part[(y + 1) * T + x + 1] < 3 && part[y * T + x + 1] < 4) c = C('#7e9a2a');
          img.set(x, y, c);
        }
      sheet.blit(img, (v * 16 + links) * T, 0);
    }
  save('slime/web.png', sheet);
}

// A slime vent: a crater with a glowing, pulsing middle (2 frames side by side).
{
  const vent = new Img(T * 2, T);
  for (let f = 0; f < 2; f++) {
    const img = new Img(T, T);
    disc(img, 16, 16, 13, (nx, ny, d) => {
      if (d > 0.78) return C(nx + ny > 0 ? '#4e3f3e' : '#1a1217'); // rim: far side lit, near side in shadow
      if (d > 0.62) return C('#3a4a18'); // slime oozing over the lip
      return mix(C('#0e0a0c'), C('#22180f'), d);
    });
    const glow = f ? 6 : 4.5;
    disc(img, 16, 16, glow + 2, (nx, ny, d) => C('#9ab832', Math.round(120 * (1 - d))));
    disc(img, 16, 16, glow, (nx, ny, d) => mix(C('#f0ff9a'), C('#a8c43a'), d));
    vent.blit(img, f * T, 0);
  }
  save('slime/vent.png', vent);
}

// ---------- Buildings: 32x32, seen from above ----------
// No shadow and no shiny highlights in the art: the game draws shadows, highlights and
// glints that follow the sun (buildingLight.ts).
function building(file, draw) {
  const img = new Img(T, T);
  draw(img);
  outline(img);
  save(file, img);
  // And its ruin (what's left when a Command Center is lost): buildings/ruins/<same name>.
  save(file.replace('buildings/', 'buildings/ruins/'), ruin(img, file.length * 7919));
}

/**
 * A burnt-out, broken copy of some art: colours drained and darkened, soot, holes knocked
 * through, and rubble scattered round it.
 */
function ruin(src, seed) {
  const rand = rng(seed);
  const soot = fbm(seed, [8, 4, 2], 32);
  const img = new Img(src.w, src.h);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      if (!src.data[i + 3]) continue;
      const [r, g, b] = src.data.subarray(i, i + 3);
      const grey = (r + g + b) / 3;
      const burnt = soot(x, y);
      // Drained of colour, darker, sooty where the noise is high.
      const k = 0.55 - Math.max(0, burnt - 0.5) * 0.9;
      const c = [r, g, b].map((v) => Math.round((v * 0.3 + grey * 0.7) * k + 14));
      img.set(x, y, [...c, 255]);
    }
  // Holes knocked through.
  for (let n = 0; n < 4; n++) {
    const cx = 4 + rand() * (src.w - 8);
    const cy = 4 + rand() * (src.h - 8);
    const r = 1.5 + rand() * 2.5;
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r) img.set(x, y, CLEAR);
  }
  // Rubble round it and in the holes.
  for (let n = 0; n < src.w * 0.8; n++) {
    const x = Math.floor(rand() * src.w);
    const y = Math.floor(rand() * src.h);
    paint(img, x, y, rand() < 0.5 ? C('#3a3436') : C('#5a5254'));
  }
  // A last ember or two.
  for (let n = 0; n < 2; n++) paint(img, Math.floor(4 + rand() * (src.w - 8)), Math.floor(4 + rand() * (src.h - 8)), C('#c8501a'));
  outline(img);
  return img;
}

// Command Center: a round hub with four docking arms, a dome on top and warm window lights.
building('buildings/command-module.png', (img) => {
  for (const [x, y, w, h] of [[13, 2, 6, 28], [2, 13, 28, 6]]) {
    rect(img, x, y, w, h, C('#4a4e5a'));
    rect(img, x, y, w, 1, C('#6a6e7a'));
    rect(img, x, y, 1, h, C('#6a6e7a'));
  }
  for (const [x, y] of [[14, 2], [14, 28], [2, 14], [28, 14]]) rect(img, x, y, 4, 2, C('#2a2c34')); // docking ports
  disc(img, 16, 16, 10, (nx, ny, d) => (d > 0.85 ? C('#3a3e48') : mix(C('#4e525e'), C('#6a6e7a'), topLight(nx, ny))));
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    paint(img, Math.round(16 + Math.cos(ang) * 8.2 - 0.5), Math.round(16 + Math.sin(ang) * 8.2 - 0.5), C('#ffb050'));
  }
  disc(img, 16, 16, 6, (nx, ny) => mix(C('#4a4e5c'), C('#aeb2be'), topLight(nx, ny)));
  paint(img, 3, 15, C('#ff4a3a')); // beacon
});

// Solar Panel: four dark blue panels on a frame (on a tall pole: see its shadow in the game).
building('buildings/solar-panel.png', (img) => {
  rect(img, 3, 3, 26, 26, C('#3a3e48'));
  for (const [x, y] of [[4, 4], [17, 4], [4, 17], [17, 17]]) {
    rect(img, x, y, 11, 11, C('#18264a'));
    for (let i = 0; i < 11; i++) {
      for (const k of [3, 7]) {
        paint(img, x + k, y + i, C('#24386a'));
        paint(img, x + i, y + k, C('#24386a'));
      }
    }
    rect(img, x, y, 11, 1, C('#34508a'));
    rect(img, x, y, 1, 11, C('#34508a'));
  }
  disc(img, 16, 16, 2, (nx, ny) => mix(C('#3a3e48'), C('#8a90a0'), topLight(nx, ny)));
});

// Mine: an open pit stepping down in rings, with a yellow crane over it and a pile of ore.
building('buildings/mine.png', (img) => {
  disc(img, 15, 15, 13, (nx, ny, d) => {
    const ring = Math.floor(d * 5);
    // Inside a pit, the far (bottom-right) walls face the light.
    const lit = nx + ny > 0.15;
    const steps = ['#120c0f', '#2a1f22', '#3a2c2c', '#4a3a36', '#56443e'];
    const c = C(steps[ring] ?? '#56443e');
    return lit && ring > 0 ? mix(c, C('#7a6258'), 0.35) : c;
  });
  for (let i = 0; i < 16; i++) {
    paint(img, 4 + i, 4 + i, C('#c89a3a'));
    paint(img, 5 + i, 4 + i, C('#8a6a2a'));
  }
  rect(img, 3, 3, 4, 4, C('#a07a2a'));
  disc(img, 25, 26, 4, (nx, ny) => mix(C('#3a3a48'), C('#6a6a7a'), topLight(nx, ny)));
});

// Water Generator: a round tank with a ribbed lid, a glowing blue light, and pipes out to the sides.
building('buildings/water-generator.png', (img) => {
  rect(img, 1, 14, 30, 4, C('#4a505c'));
  rect(img, 1, 14, 30, 1, C('#6a7280'));
  rect(img, 25, 3, 5, 6, C('#3a404c'));
  rect(img, 25, 3, 5, 1, C('#5a6270'));
  disc(img, 16, 16, 11, (nx, ny, d) => {
    if (d > 0.86) return mix(C('#4a5260'), C('#7a8494'), topLight(nx, ny));
    const ring = Math.floor(d * 6) % 2;
    return ring ? C('#3a4250') : C('#424a58');
  });
  disc(img, 16, 16, 3.5, (nx, ny, d) => mix(C('#c8f0ff'), C('#2a8ac8'), d));
});

// Bio-Generator: a glass dome full of green plants, with a glowing core.
building('buildings/bio-generator.png', (img) => {
  const leaves = fbm(301, [8, 4, 2]);
  disc(img, 16, 16, 13, (nx, ny, d) => {
    const x = Math.round(16 + nx * 13);
    const y = Math.round(16 + ny * 13);
    if (d > 0.9) return C('#5a6068');
    if (x % 6 === 0 || y % 6 === 0) return C('#6a7a70'); // glass frame
    const l = leaves(x, y);
    return mix(C('#1a3a1e'), C('#4a8a34'), (l - 0.3) * 2);
  });
  disc(img, 16, 16, 3, (nx, ny, d) => mix(C('#e8ffb0'), C('#7ab83a'), d));
});

// Research Lab: a square block with roof vents, a small dish, and a glowing green dome.
building('buildings/research-lab.png', (img) => {
  rect(img, 3, 3, 26, 26, C('#4e525e'));
  rect(img, 3, 3, 26, 1, C('#7a7e8a'));
  rect(img, 3, 3, 1, 26, C('#7a7e8a'));
  rect(img, 3, 28, 26, 1, C('#30333c'));
  rect(img, 28, 3, 1, 26, C('#30333c'));
  for (const y of [7, 10, 13]) rect(img, 6, y, 7, 1, C('#22242c')); // vents
  disc(img, 22, 9, 4, (nx, ny, d) => (d < 0.35 ? C('#30333c') : mix(C('#9a9eaa'), C('#6a6e7a'), topLight(nx, ny)))); // dish (a shallow bowl: lighter toward its rim)
  disc(img, 16, 20, 6, (nx, ny, d) => {
    return mix(C('#1e5a2e'), C('#6ad87a'), topLight(nx, ny) * (1 - d * 0.3));
  });
  for (const [x, y] of [[6, 25], [9, 25]]) paint(img, x, y, C('#ffb050')); // window lights
});

// Geothermal Generator: a ring of heavy pipework round a capped well, with orange heat
// glowing through vents (it's built on a geothermal vent).
building('buildings/geothermal-generator.png', (img) => {
  for (const [x, y, w, h] of [[2, 14, 28, 4], [14, 2, 4, 28]]) {
    rect(img, x, y, w, h, C('#4a4448'));
    rect(img, x, y, w, 1, C('#6e6668'));
    rect(img, x, y, 1, h, C('#6e6668'));
  }
  disc(img, 16, 16, 11, (nx, ny, d) => (d > 0.84 ? mix(C('#4e4a50'), C('#7a7478'), topLight(nx, ny)) : C('#3a3438')));
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.round(16 + Math.cos(ang) * 7 - 0.5);
    const y = Math.round(16 + Math.sin(ang) * 7 - 0.5);
    paint(img, x, y, C('#ff8a2a'));
  }
  disc(img, 16, 16, 4.5, (nx, ny, d) => mix(C('#ffe08a'), C('#c8501a'), d));
  disc(img, 16, 16, 2, (nx, ny) => mix(C('#5a5458'), C('#9a9498'), topLight(nx, ny)));
});

// Climate Regulator: a squat block of radiator fins with coils between them: glowing orange-hot,
// glowing blue, or dark when it's off.
const climateRegulator = (coil, bright, core, rim) => (img) => {
  rect(img, 4, 4, 24, 24, C('#4a4246'));
  rect(img, 4, 4, 24, 1, C('#786c70'));
  rect(img, 4, 4, 1, 24, C('#786c70'));
  rect(img, 4, 27, 24, 1, C('#2a2428'));
  rect(img, 27, 4, 1, 24, C('#2a2428'));
  for (let x = 7; x <= 23; x += 4) {
    rect(img, x, 7, 2, 18, C('#5e5458'));
    rect(img, x, 7, 1, 18, C('#8a7e82'));
    rect(img, x + 2, 8, 1, 16, C(coil));
    for (let y = 9; y < 24; y += 3) paint(img, x + 2, y, C(bright));
  }
  disc(img, 16, 16, 3, (nx, ny, d) => mix(C(core), C(rim), d));
};
building('buildings/climate-regulator.png', climateRegulator('#ff7a2a', '#ffd08a', '#fff0b0', '#e0601a'));
// (The other two share its ruin.)
for (const [name, ...colours] of [
  ['cool', '#2a9aff', '#a8e4ff', '#e4f8ff', '#1a6ae0'],
  ['off', '#262226', '#3a3438', '#4e464a', '#2a262a'],
]) {
  const img = new Img(T, T);
  climateRegulator(...colours)(img);
  outline(img);
  save(`buildings/climate-regulator-${name}.png`, img);
}

// ---------- Storage buildings ----------

// Battery Bank: a low block of three cells with charge bars glowing yellow, and terminals.
building('buildings/battery-bank.png', (img) => {
  rect(img, 3, 6, 26, 21, C('#3e424e'));
  rect(img, 3, 6, 26, 1, C('#6a6e7a'));
  rect(img, 3, 6, 1, 21, C('#6a6e7a'));
  rect(img, 3, 26, 26, 1, C('#262830'));
  for (const x of [6, 14, 22]) {
    rect(img, x, 9, 5, 15, C('#22242c'));
    for (let y = 0; y < 5; y++) rect(img, x + 1, 21 - y * 3, 3, 2, y < 4 ? C('#ffd24a') : C('#5a4a1a'));
    rect(img, x + 1, 4, 3, 2, C('#8a8e9a')); // terminal
  }
});

// Metal Depot: a loading pad with stacks of metal ingots and a small crane arm.
building('buildings/metal-depot.png', (img) => {
  rect(img, 2, 2, 28, 28, C('#34363e'));
  rect(img, 2, 2, 28, 1, C('#565a66'));
  rect(img, 2, 2, 1, 28, C('#565a66'));
  for (let i = 0; i < 26; i += 4) paint(img, 3 + i, 29, C('#c89a3a')); // hazard edge
  for (const [x, y] of [[5, 5], [5, 17], [17, 17]]) {
    for (let k = 0; k < 3; k++) {
      rect(img, x, y + k * 3, 10, 2, C('#8a94a2'));
      rect(img, x, y + k * 3, 10, 1, C('#c8d0dc'));
    }
  }
  rect(img, 18, 5, 9, 2, C('#c89a3a')); // crane arm
  rect(img, 25, 5, 2, 9, C('#a07a2a'));
});

// Water Tank: a round tank with a ribbed roof, a blue gauge window and a ladder.
building('buildings/water-tank.png', (img) => {
  disc(img, 16, 16, 13, (nx, ny, d) => {
    if (d > 0.88) return mix(C('#4a5260'), C('#7a8494'), topLight(nx, ny));
    const rib = Math.floor(Math.atan2(ny, nx) / (Math.PI / 6) + 12) % 2;
    return mix(rib ? C('#3a4452') : C('#424c5a'), C('#5a6474'), topLight(nx, ny) * 0.5);
  });
  disc(img, 16, 16, 3, (nx, ny) => mix(C('#4a5260'), C('#8a94a2'), topLight(nx, ny)));
  rect(img, 6, 13, 4, 6, C('#1a3a5a'));
  rect(img, 7, 15, 2, 3, C('#4ad0e0')); // gauge
  for (let y = 20; y < 29; y += 2) rect(img, 22, y, 4, 1, C('#8a8e9a')); // ladder
});

// Food Silo: a tall round silo seen from above, its roof in segments, a hatch, and warm bands.
building('buildings/food-silo.png', (img) => {
  disc(img, 16, 16, 12, (nx, ny, d) => {
    if (d > 0.88) return C('#5a5048');
    const seg = Math.floor(Math.atan2(ny, nx) / (Math.PI / 4) + 8) % 2;
    const ring = Math.floor(d * 4) === 2;
    const base = seg ? C('#7a6a4e') : C('#8a7a5a');
    return ring ? mix(base, C('#9ab84a'), 0.5) : mix(base, C('#b8a47a'), topLight(nx, ny) * (1 - d));
  });
  disc(img, 16, 16, 2.5, (nx, ny) => mix(C('#4a4038'), C('#8a7a6a'), topLight(nx, ny)));
  rect(img, 19, 7, 4, 4, C('#5a5048')); // hatch
  rect(img, 20, 8, 2, 2, C('#e8ffb0'));
});

// Salvager: a small tracked rig with a crane arm, a claw and a hopper of scrap, sparks at the cutter.
building('buildings/salvager.png', (img) => {
  for (const x of [4, 24]) {
    rect(img, x, 6, 4, 20, C('#24262c'));
    for (let y = 7; y < 26; y += 3) rect(img, x, y, 4, 1, C('#3a3c44')); // tracks
  }
  rect(img, 8, 9, 16, 14, C('#5a5048'));
  rect(img, 8, 9, 16, 1, C('#8a7a6a'));
  rect(img, 8, 9, 1, 14, C('#8a7a6a'));
  rect(img, 10, 16, 8, 5, C('#2a2628')); // hopper
  for (const [x, y] of [[11, 17], [14, 18], [16, 17], [12, 19]]) paint(img, x, y, C('#8a94a2')); // scrap
  for (let i = 0; i < 9; i++) {
    paint(img, 18 + Math.floor(i / 2), 12 - i, C('#c89a3a')); // crane arm
    paint(img, 19 + Math.floor(i / 2), 12 - i, C('#8a6a2a'));
  }
  rect(img, 21, 2, 5, 2, C('#6a6e7a')); // claw
  paint(img, 21, 4, C('#6a6e7a'));
  paint(img, 25, 4, C('#6a6e7a'));
  paint(img, 23, 5, C('#ffe08a')); // sparks
  paint(img, 22, 6, C('#ff8a2a'));
  paint(img, 24, 6, C('#ff8a2a'));
});

// ---------- Wrecks: what's left of old industry and wars, seen from above ----------
// Scorched, rusted and broken, in the same dusk colours as the buildings.
function wreck(file, tw, th, seed, draw) {
  const img = new Img(tw * T, th * T);
  draw(img, rng(seed), fbm(seed, [16, 8, 4, 2], 32));
  // Rust and soot over everything drawn.
  const rust = fbm(seed + 7, [8, 4, 2], 32);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (!img.alpha(x, y)) continue;
      const v = rust(x, y);
      if (v > 0.68) paint(img, x, y, C('#7a3e22', 90));
      else if (v < 0.32) paint(img, x, y, C('#141012', 110));
    }
  outline(img);
  save(file, img);
}

// Crashed Ship: a long hull broken in two, nose buried, engines cold, wing torn off.
wreck('wrecks/crashed-ship.png', 3, 2, 911, (img, rand) => {
  const hull = (x0, y0, x1, y1, w) => {
    const steps = Math.hypot(x1 - x0, y1 - y0);
    for (let t = 0; t <= steps; t++) {
      const x = x0 + ((x1 - x0) * t) / steps;
      const y = y0 + ((y1 - y0) * t) / steps;
      disc(img, x, y, w * (0.7 + 0.3 * Math.sin((t / steps) * Math.PI)), (nx, ny) => mix(C('#3e424e'), C('#7a7e8a'), topLight(nx, ny)));
    }
  };
  hull(10, 42, 38, 34, 9); // back half
  hull(58, 26, 86, 18, 8); // front half, split off
  disc(img, 88, 17, 5, (nx, ny) => mix(C('#2a2c34'), C('#4a4e5a'), topLight(nx, ny))); // buried nose
  for (const [x, y] of [[8, 34], [8, 44]]) disc(img, x, y, 4, (nx, ny, d) => (d < 0.5 ? C('#120d12') : C('#4a4448'))); // engines
  for (let i = 0; i < 16; i++) rect(img, 18 + i, 48 + Math.floor(i / 2), 4, 4, mix(C('#3e424e'), C('#6a6e7a'), 1 - i / 16)); // the wing left on
  for (let i = 0; i < 7; i++) paint(img, 20 + i * 2, 39 - Math.floor(i / 2), C('#ffb050', 90)); // dead window lights
  for (let n = 0; n < 50; n++) paint(img, 42 + Math.floor(rand() * 14), 22 + Math.floor(rand() * 16), rand() < 0.5 ? C('#5a5e6a') : C('#2a2c34')); // debris at the break
});

// Wrecked Battle Mech: a fallen walker, torso cracked open, legs sprawled, one arm a cannon.
wreck('wrecks/battle-mech.png', 2, 2, 523, (img, rand) => {
  const limb = (x0, y0, x1, y1, w, c0, c1) => {
    const steps = Math.hypot(x1 - x0, y1 - y0);
    for (let t = 0; t <= steps; t++) disc(img, x0 + ((x1 - x0) * t) / steps, y0 + ((y1 - y0) * t) / steps, w, (nx, ny) => mix(C(c0), C(c1), topLight(nx, ny)));
  };
  limb(30, 36, 14, 56, 3.5, '#3a3c44', '#5a5e6a'); // legs
  limb(36, 36, 52, 54, 3.5, '#3a3c44', '#5a5e6a');
  limb(24, 26, 8, 14, 3, '#4a4448', '#6e6668'); // arm
  limb(40, 24, 58, 10, 3.5, '#3a3c44', '#5a5e6a'); // cannon arm
  disc(img, 58, 9, 3, (nx, ny, d) => (d < 0.5 ? C('#120d12') : C('#2a2c34'))); // barrel
  disc(img, 32, 30, 11, (nx, ny) => mix(C('#4a4e5a'), C('#7a7e8a'), topLight(nx, ny))); // torso
  for (let i = 0; i < 12; i++) paint(img, 26 + i, 28 + (i % 3), C('#120d12')); // the crack
  disc(img, 32, 21, 4, (nx, ny) => mix(C('#2a2c34'), C('#5a5e6a'), topLight(nx, ny))); // head
  paint(img, 33, 21, C('#ff4a3a')); // one red eye, still faintly lit
  for (let n = 0; n < 24; n++) paint(img, 20 + Math.floor(rand() * 24), 36 + Math.floor(rand() * 14), C('#5a5254'));
});

// Ruined Factory: a big roofless shell of halls and walls, chimneys fallen, machines inside.
wreck('wrecks/ruined-factory.png', 3, 3, 307, (img, rand, noise) => {
  rect(img, 6, 6, 84, 84, C('#2a2426'));
  // Walls, broken in places.
  for (const [x, y, w, h] of [[6, 6, 84, 4], [6, 86, 84, 4], [6, 6, 4, 84], [86, 6, 4, 84], [46, 6, 3, 50], [6, 50, 50, 3]])
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (noise(i, j) > 0.36) paint(img, i, j, mix(C('#4e4a50'), C('#7a7478'), noise(i * 2, j * 2)));
  // Roof plates left on, in the big hall.
  for (let k = 0; k < 6; k++) rect(img, 54 + (k % 2) * 16, 14 + Math.floor(k / 2) * 22, 14, 18, k === 3 ? CLEAR : C('#3a3e48'));
  // Machines.
  for (const [x, y] of [[16, 18], [28, 30], [18, 64], [36, 70]]) {
    rect(img, x, y, 10, 8, C('#4a4e5a'));
    rect(img, x, y, 10, 1, C('#7a7e8a'));
    paint(img, x + 4, y + 3, C('#c89a3a'));
  }
  // Fallen chimneys.
  for (const [x0, y0, x1, y1] of [[70, 74, 92, 92], [60, 60, 50, 88]]) {
    const steps = Math.hypot(x1 - x0, y1 - y0);
    for (let t = 0; t <= steps; t++) disc(img, x0 + ((x1 - x0) * t) / steps, y0 + ((y1 - y0) * t) / steps, 3, (nx, ny) => mix(C('#5a3a2e'), C('#8a5a44'), topLight(nx, ny)));
  }
  for (let n = 0; n < 160; n++) paint(img, 8 + Math.floor(rand() * 80), 8 + Math.floor(rand() * 80), rand() < 0.5 ? C('#3a3436') : C('#5a5254'));
});

// ---------- More wrecks, with a darker, more worn finish (to sit with the hand-finished ones) ----------
function wreckWorn(file, tw, th, seed, draw) {
  const img = new Img(tw * T, th * T);
  draw(img, rng(seed), fbm(seed, [16, 8, 4, 2], 32));
  // Darker and more weathered, like the hand-finished wrecks: dimmed, heavy rust and soot.
  const rust = fbm(seed + 7, [8, 4, 2], 32);
  const grit = fbm(seed + 13, [4, 2], 32);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (!img.alpha(x, y)) continue;
      const i = (y * img.w + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = Math.round(img.data[i + k] * 0.72);
      const v = rust(x, y);
      if (v > 0.62) paint(img, x, y, C(grit(x, y) > 0.5 ? '#a2542a' : '#7a3e22', 150));
      else if (v < 0.36) paint(img, x, y, C('#100c0e', 150));
    }
  outline(img);
  save(file, img);
}

// ---------- Shape helpers ----------
const shade = (dark, light) => (nx, ny) => mix(C(dark), C(light), topLight(nx, ny));
/** A thick line (a row of discs). */
function limb(img, x0, y0, x1, y1, w, dark, light) {
  const steps = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
  for (let t = 0; t <= steps; t++) disc(img, x0 + ((x1 - x0) * t) / steps, y0 + ((y1 - y0) * t) / steps, w, shade(dark, light));
}
/** A thin line, one pixel wide. */
function line(img, x0, y0, x1, y1, c, thick = 1) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let t = 0; t <= steps; t++)
    for (let d = 0; d < thick; d++) paint(img, Math.round(x0 + ((x1 - x0) * t) / steps) + d, Math.round(y0 + ((y1 - y0) * t) / steps), c);
}
/** A turned rectangle round (cx, cy), w x h, turned `a` radians; `color(u, v)` gets the spot inside it (-1 to 1 each way). */
function box(img, cx, cy, w, h, a, color) {
  const r = Math.hypot(w, h) / 2 + 1;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const u = (dx * cos + dy * sin) / (w / 2);
      const v = (-dx * sin + dy * cos) / (h / 2);
      if (Math.abs(u) <= 1 && Math.abs(v) <= 1) {
        const c = color(u, v);
        if (c) paint(img, x, y, c);
      }
    }
}
/** Panel shading for a box: lighter in the middle, darker at the edges. */
const plate = (dark, light) => (u, v) => mix(C(dark), C(light), 1 - Math.max(Math.abs(u), Math.abs(v)) ** 3);
/** A filled shape through these points. */
function poly(img, pts, color) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y + 0.5 !== yj > y + 0.5 && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) continue;
      const c = typeof color === 'function' ? color(x, y) : color;
      if (c) paint(img, x, y, c);
    }
}
function debris(img, rand, x, y, w, h, n0, colors = ['#5a5e6a', '#2a2c34', '#5a5254']) {
  const n = Math.round(n0 * 0.5);
  for (let k = 0; k < n; k++) paint(img, x + Math.floor(rand() * w), y + Math.floor(rand() * h), C(colors[Math.floor(rand() * colors.length)]));
}

// 1. Downed Dropship (3x2): a boxy cargo lander on its side, rear ramp open, one engine pod torn off.
wreckWorn('wrecks/downed-dropship.png', 3, 2, 1201, (img, rand) => {
  box(img, 44, 32, 56, 26, -0.18, plate('#3a3e48', '#7a7e8a'));
  for (let i = 0; i < 6; i++) box(img, 26 + i * 7.5, 35 - i * 1.4, 1, 22, -0.18, () => C('#2a2c34'));
  box(img, 12, 38, 14, 20, -0.18, plate('#2a2c34', '#5a5e6a')); // the ramp, down
  box(img, 70, 26, 12, 18, -0.18, plate('#4a4e5a', '#8a8e9a')); // cockpit block
  for (let i = 0; i < 3; i++) paint(img, 73, 21 + i * 3, C('#ffb050', 110)); // dead cockpit lights
  disc(img, 40, 14, 6, shade('#3e424e', '#6a6e7a')); // engine pod still on
  disc(img, 40, 14, 2.5, () => C('#120d12'));
  disc(img, 84, 52, 6, shade('#3e424e', '#6a6e7a')); // the one torn off
  disc(img, 84, 52, 2.5, () => C('#120d12'));
  line(img, 50, 46, 80, 50, C('#2a2c34'));
  debris(img, rand, 56, 40, 26, 18, 40);
});

// 2. Fallen Satellite (2x2): its body crumpled, one solar wing still on, the other snapped off.
wreckWorn('wrecks/fallen-satellite.png', 2, 2, 1307, (img, rand) => {
  const cells = (cx, cy, w, h, a) =>
    box(img, cx, cy, w, h, a, (u, v) => {
      const gu = Math.abs(((u + 1) * 4) % 1 - 0.5) > 0.42;
      const gv = Math.abs(((v + 1) * 1.5) % 1 - 0.5) > 0.4;
      return gu || gv ? C('#8a8e9a') : mix(C('#1c2440'), C('#3a4a78'), 0.5 + 0.5 * v);
    });
  cells(18, 22, 26, 12, 0.35); // wing on
  box(img, 18, 22, 3, 3, 0.35, () => C('#8a8e9a'));
  cells(48, 48, 24, 11, -0.6); // wing off
  box(img, 34, 32, 14, 14, 0.2, plate('#5a5254', '#b89a5a')); // gold-foil body
  disc(img, 40, 24, 6, (nx, ny, d) => mix(C('#6a6e7a'), C('#c8ccd6'), 1 - d)); // dish
  line(img, 40, 24, 44, 19, C('#2a2c34'));
  debris(img, rand, 26, 36, 24, 14, 26, ['#b89a5a', '#5a5e6a', '#2a2c34']);
});


// 4. Crashed Fighter (2x2): a delta-wing jet, nose down, one wing sheared off and lying apart.
wreckWorn('wrecks/crashed-fighter.png', 2, 2, 1511, (img, rand) => {
  poly(img, [[30, 6], [42, 40], [36, 44], [26, 44], [20, 40]], (x, y) => mix(C('#3e424e'), C('#7a7e8a'), 1 - Math.abs(x - 31) / 12)); // body
  poly(img, [[22, 34], [6, 46], [22, 44]], C('#4a4e5a')); // wing on
  poly(img, [[44, 52], [60, 58], [50, 44]], C('#4a4e5a')); // wing off
  poly(img, [[27, 14], [33, 14], [32, 24], [28, 24]], (x, y) => mix(C('#20344a'), C('#6a9ac0'), (24 - y) / 10)); // canopy
  for (const x of [27, 33]) disc(img, x, 45, 2.5, (nx, ny, d) => (d < 0.5 ? C('#120d12') : C('#4a4448'))); // exhausts
  debris(img, rand, 34, 38, 20, 16, 24);
});

// 5. Cracked Reactor (3x3): a round containment dome, one segment caved in over a faint glow.
wreckWorn('wrecks/cracked-reactor.png', 3, 3, 1613, (img, rand, noise) => {
  disc(img, 48, 48, 44, (nx, ny, d) => (d > 0.86 && noise(nx * 40 + 48, ny * 40 + 48) > 0.4 ? mix(C('#4e4a50'), C('#7a7478'), d) : null)); // outer wall
  disc(img, 48, 48, 32, (nx, ny) => mix(C('#4a4e5a'), C('#9a9ea8'), domeLight(nx, ny))); // the dome
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    line(img, 48 + Math.cos(a) * 6, 48 + Math.sin(a) * 6, 48 + Math.cos(a) * 31, 48 + Math.sin(a) * 31, C('#3a3e48', 160));
  }
  // The caved-in segment and the glow inside.
  poly(img, [[48, 48], [72, 30], [78, 46], [70, 58]], (x, y) => C('#120d12'));
  disc(img, 66, 46, 7, (nx, ny, d) => C('#3ad8b0', Math.round(150 * (1 - d))));
  paint(img, 66, 46, C('#c8fff0'));
  debris(img, rand, 60, 56, 24, 20, 50);
});


// 7. Container Spill (2x2): shipping containers scattered at angles, one burst open.
wreckWorn('wrecks/container-spill.png', 2, 2, 1823, (img, rand) => {
  const container = (cx, cy, a, dark, light, open) =>
    box(img, cx, cy, 24, 10, a, (u, v) => {
      if (open && u > 0.55) return Math.abs(v) > 0.7 ? C(dark) : C('#120d12');
      return Math.floor((u + 1) * 8) % 2 ? C(dark) : C(light);
    });
  container(20, 14, 0.1, '#6a2a1e', '#8a3a2a', false);
  container(42, 22, 0.9, '#2a3a54', '#3a4e6a', false);
  container(18, 34, -0.25, '#4a5232', '#5e6840', true);
  container(42, 48, 0.15, '#6a2a1e', '#8a3a2a', false);
  debris(img, rand, 28, 30, 18, 14, 30, ['#c89a3a', '#5a5e6a', '#2a2c34']);
});

// 8. Escape Pod (2x2): a small capsule in a scorched crater, its parachute draped beside it.
wreckWorn('wrecks/escape-pod.png', 2, 2, 1931, (img, rand, noise) => {
  disc(img, 28, 30, 22, (nx, ny, d) => (noise(nx * 30 + 30, ny * 30 + 30) + d * 0.6 < 1.05 ? C('#1c1614', Math.round(200 * (1 - d * d))) : null)); // crater scorch
  disc(img, 28, 30, 9, (nx, ny) => mix(C('#5a5e6a'), C('#c8ccd6'), domeLight(nx, ny))); // capsule
  disc(img, 25, 27, 2.5, () => C('#20344a')); // porthole
  paint(img, 24, 26, C('#6a9ac0'));
  // The parachute: pale cloth in folds, lines to the pod.
  for (let k = 0; k < 4; k++) poly(img, [[44 + k * 4, 42 + k * 2], [60, 46 + k * 3], [58, 52 + k * 3], [42 + k * 4, 48 + k * 2]], k % 2 ? C('#d8c8a8') : C('#b8a888'));
  for (const y of [42, 46, 50]) line(img, 34, 34, 44, y, C('#8a8478'));
  debris(img, rand, 14, 40, 20, 12, 16);
});

// 9. Gun Emplacement (2x2): an octagonal bunker ring round a turret, one twin barrel snapped.
wreckWorn('wrecks/gun-emplacement.png', 2, 2, 2039, (img, rand, noise) => {
  const oct = (r) => Array.from({ length: 8 }, (_, k) => [32 + Math.cos(Math.PI / 8 + (k * Math.PI) / 4) * r, 32 + Math.sin(Math.PI / 8 + (k * Math.PI) / 4) * r]);
  poly(img, oct(28), (x, y) => (noise(x, y) > 0.34 ? mix(C('#4e4a50'), C('#7a7478'), noise(x * 2, y * 2)) : null));
  poly(img, oct(20), C('#2a2426'));
  disc(img, 32, 32, 10, shade('#3e424e', '#7a7e8a'));
  limb(img, 36, 28, 54, 12, 1.4, '#2a2c34', '#5a5e6a'); // barrel
  limb(img, 38, 31, 46, 23, 1.4, '#2a2c34', '#5a5e6a'); // snapped barrel
  limb(img, 50, 18, 56, 22, 1.4, '#2a2c34', '#5a5e6a'); // its broken end
  paint(img, 30, 30, C('#120d12'));
  debris(img, rand, 10, 40, 30, 16, 28, ['#5a5254', '#3a3436', '#7a7478']);
});

// 10. Bucket-wheel Excavator (3x3): a giant mining machine fallen, its boom and digging wheel stretched out.
wreckWorn('wrecks/bucket-wheel-excavator.png', 3, 3, 2141, (img, rand) => {
  for (const s of [-1, 1]) box(img, 26 + s * 4, 62 + s * 12, 34, 9, -0.15, (u) => (Math.floor((u + 1) * 10) % 2 ? C('#1c1a1c') : C('#3a3634'))); // crawler tracks
  box(img, 28, 62, 30, 22, -0.15, plate('#6a5a2e', '#b89a4a')); // body, old yellow
  box(img, 26, 62, 10, 8, -0.15, plate('#2a2c34', '#5a5e6a')); // cab
  // The boom: a long lattice out to the wheel.
  for (let i = 0; i < 48; i++) {
    const x = 40 + i;
    const y = 56 - i * 0.62;
    rect(img, x, Math.round(y - 4), 1, 2, C('#b89a4a'));
    rect(img, x, Math.round(y + 3), 1, 2, C('#b89a4a'));
    if (i % 5 === 0) line(img, x, y - 3, x + 4, y + 3, C('#8a7a3a'), 2);
  }
  // The wheel, with its buckets round the rim.
  disc(img, 82, 22, 13, (nx, ny, d) => (d > 0.78 ? C('#6a5a2e') : d < 0.18 ? C('#4a4448') : null));
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    disc(img, 82 + Math.cos(a) * 13, 22 + Math.sin(a) * 13, 2.5, shade('#3a3634', '#6a6668'));
  }
  for (let k = 0; k < 5; k++) line(img, 82, 22, 82 + Math.cos(k * 1.26) * 11, 22 + Math.sin(k * 1.26) * 11, C('#6a5a2e'));
  debris(img, rand, 50, 60, 40, 30, 60, ['#8a7a3a', '#5a5254', '#2a2c34']);
});

// 11. Toppled Radar Mast (2x2): a lattice mast lying across, its dish face-up at the end.
wreckWorn('wrecks/toppled-radar.png', 2, 2, 2243, (img, rand) => {
  rect(img, 4, 46, 12, 12, C('#4a4448')); // footing
  for (let i = 0; i < 34; i++) {
    const x = 12 + i;
    const y = 50 - i * 0.7;
    rect(img, x, Math.round(y - 3), 1, 2, C('#9a9498'));
    rect(img, x, Math.round(y + 2), 1, 2, C('#9a9498'));
    if (i % 4 === 0) line(img, x, y - 2, x + 3, y + 2, C('#7a7478'), 2);
  }
  disc(img, 48, 20, 13, (nx, ny, d) => mix(C('#6a6e7a'), C('#d0d4dc'), 1 - d * 0.8)); // dish
  disc(img, 48, 20, 13, (nx, ny, d) => (Math.abs(d - 0.55) < 0.06 ? C('#5a5e6a', 160) : null));
  disc(img, 48, 20, 2, () => C('#2a2c34')); // feed
  poly(img, [[53, 26], [62, 24], [60, 34]], C('#120d12')); // a bite out of the rim
  debris(img, rand, 30, 30, 26, 22, 26);
});

// 12. Ruptured Pipeline (3x1): a section of big pipe broken in two, a valve wheel at the joint.
wreckWorn('wrecks/ruptured-pipeline.png', 3, 1, 2347, (img, rand) => {
  const pipe = (x0, x1, y0, y1) => {
    for (let x = x0; x <= x1; x++) {
      const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      for (let d = -6; d <= 6; d++) paint(img, x, Math.round(y + d), mix(C('#3e424e'), C('#8a8e9a'), 1 - Math.abs(d + 2) / 8));
    }
  };
  pipe(2, 44, 17, 15);
  pipe(54, 94, 19, 13);
  for (const x of [20, 74]) rect(img, x, 8, 3, 16, C('#5a5e6a')); // flanges
  disc(img, 44, 15, 5, (nx, ny, d) => (d > 0.6 ? C('#8a3a2a') : null)); // valve wheel
  line(img, 40, 15, 48, 15, C('#8a3a2a'));
  line(img, 44, 11, 44, 19, C('#8a3a2a'));
  disc(img, 50, 20, 5, (nx, ny, d) => C('#1a2a2a', Math.round(150 * (1 - d)))); // a dark spill
  debris(img, rand, 42, 8, 16, 18, 20);
});

// ---------- Geothermal vents: 32x32, a cracked mound of mineral crust round a hole ----------
// Awake: the crust is pale and wet, the hole glows. Dormant: dull, dry and dark.
function geoVent(file, awake) {
  const img = new Img(T, T);
  const crust = fbm(awake ? 811 : 812, [8, 4, 2]);
  disc(img, 16, 16, 12, (nx, ny, d) => {
    const x = Math.round(16 + nx * 12);
    const y = Math.round(16 + ny * 12);
    const c = crust(x, y);
    if (d < 0.28) return awake ? mix(C('#ffd070'), C('#c04a18'), d / 0.28) : C('#141014');
    if (d < 0.4) return awake ? C('#6a3a26') : C('#2a2226');
    const terrace = Math.floor(d * 4) % 2 ? 0.15 : 0;
    const base = awake ? mix(C('#8a7a6a'), C('#d8cfb8'), c + terrace) : mix(C('#3a3034'), C('#5a4e4c'), c + terrace);
    return d > 0.9 ? mix(base, C('#2f2329'), 0.6) : base;
  });
  save(file, img);
}
geoVent('geothermal/vent.png', true);
geoVent('geothermal/vent-dormant.png', false);

// ---------- Computer chips: 32x32 icons (a board with gold pins and a coloured core) ----------
function chip(file, core) {
  const img = new Img(T, T);
  for (let i = 0; i < 5; i++)
    for (const k of [0, 1]) {
      const p = 7 + i * 4;
      rect(img, p, k ? 26 : 3, 2, 3, C('#c8a040'));
      rect(img, k ? 26 : 3, p, 3, 2, C('#c8a040'));
    }
  rect(img, 6, 6, 20, 20, C('#1e3a26'));
  rect(img, 6, 6, 20, 1, C('#3a6a46'));
  rect(img, 6, 6, 1, 20, C('#3a6a46'));
  for (const [x, y, w, h] of [[8, 9, 4, 1], [20, 22, 4, 1], [9, 20, 1, 4], [22, 8, 1, 4]]) rect(img, x, y, w, h, C('#c8a040', 180));
  rect(img, 11, 11, 10, 10, C(core));
  rect(img, 11, 11, 10, 1, mix(C(core), C('#ffffff'), 0.5));
  rect(img, 11, 11, 1, 10, mix(C(core), C('#ffffff'), 0.5));
  rect(img, 11, 20, 10, 1, mix(C(core), C('#000000'), 0.4));
  rect(img, 20, 11, 1, 10, mix(C(core), C('#000000'), 0.4));
  outline(img);
  save(file, img);
}
chip('chips/cluster.png', '#c07aff');
chip('chips/learning.png', '#ffd24a');
chip('chips/efficient.png', '#7dff8a');
chip('chips/armoured.png', '#4aa8ff');
chip('chips/insulated.png', '#e4f6ff');
chip('chips/heatshield.png', '#ff6a3a');

// ---------- CRT screen effect: the tube's colour stripes (ui.crt-mask) ----------
// One row, tiled across the screen: each pixel is one stripe (red, green, blue). Paint your
// own pattern to change the look (see crt.ts).
{
  const mask = new Img(3, 1);
  mask.set(0, 0, C('#ff6a5a'));
  mask.set(1, 0, C('#6aff6a'));
  mask.set(2, 0, C('#6a7aff'));
  save('ui/crt-mask.png', mask);
}

// ---------- The sun, seen from space (sky.sun) ----------
// A disc 23 pixels across, drawn in sky pixels (each CONFIG.sky.pixel screen pixels). Brightest
// in the middle, darker and redder toward the edge (like a real star), with a few faint
// mottled spots. The glow and flares round it are added by the game (sky.ts).
{
  const S = 23;
  const sun = new Img(S, S);
  const rings = ['#fffbea', '#fff1b4', '#ffdc7c', '#ffb84c', '#f48c34'].map((c) => C(c));
  const rand = rng(7);
  const r0 = S / 2;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - r0, y + 0.5 - r0) / r0;
      if (d > 1) continue;
      // Bands by distance from the middle (limb darkening), nudged a little at random for a mottled surface.
      const k = Math.min(rings.length - 1, Math.max(0, Math.floor(d ** 1.6 * rings.length + (rand() - 0.5) * 0.9)));
      sun.set(x, y, rings[k]);
    }
  save('sky/sun.png', sun);
}

// ---------- Globe camera buttons: 32x32 ----------
// A satellite at the top and the planet's curved edge across the bottom (concentric circles,
// worked out so the curves stay round). Geostationary: a dotted line straight down from the
// satellite to the planet, with a small X on the ground below it (the field station). Orbit: a dashed
// arc behind the satellite, following the planet's curve (its path round the planet).
function cameraIcon(file, orbit) {
  const S = 32;
  const img = new Img(S, S);
  // Everything is centred on column 16 (pixel middles at x + 0.5).
  const cx = 16.5;
  const planetY = 40.5;
  const planetR = 15.6;
  const satY = 7;
  const rim = C('#9a7ae0');
  const ground = C('#221636');
  const line = C('#cfe0ff');
  // The planet: dark, with a lit edge.
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - planetY);
      if (d <= planetR) img.set(x, y, d > planetR - 1.2 ? rim : ground);
    }
  if (orbit) {
    // The orbit: a circle round the planet through the satellite, dashed (3 on, 2 off).
    const R = planetY - (satY + 0.5);
    const half = Math.asin(Math.min(1, cx / R)) + 0.05;
    // (From the middle outward, both sides at once, so they match.)
    for (let a = 0; a <= half; a += 0.3 / R) {
      if ((a * R) % 5 >= 3) continue;
      const y = Math.floor(planetY - Math.cos(a) * R);
      const dx = Math.sin(a) * R;
      img.set(Math.floor(cx + dx), y, line);
      img.set(Math.floor(cx - dx), y, line);
    }
  } else {
    // Straight down to the ground, dotted (2 on, 2 off), then the field station's X just inside the edge.
    for (let y = 13; y < planetY - planetR - 1; y += 4) {
      img.set(16, y, line);
      img.set(16, y + 1, line);
    }
    const mark = C('#ffcf60');
    const top = Math.round(planetY - planetR) + 2;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2]]) img.set(16 + dx, top + dy, mark);
  }
  // The satellite (over the orbit): a body with two solar panels on struts, and a short antenna.
  const panel = C('#2d4fa0');
  const panelGrid = C('#1a2c60');
  const panelLight = C('#5a82d8');
  for (const x0 of [9, 20])
    for (let y = 6; y <= 9; y++)
      for (let x = x0; x < x0 + 4; x++) img.set(x, y, y === 6 ? panelLight : y === 8 || x === x0 + 2 ? panelGrid : panel);
  const strut = C('#8a90a0');
  for (const x of [13, 14, 18, 19]) img.set(x, 7, strut);
  for (let y = 5; y <= 10; y++)
    for (let x = 15; x <= 17; x++) img.set(x, y, y === 5 ? C('#eef1f6') : x === 17 ? strut : C('#c9ced8'));
  img.set(16, 11, C('#c9ced8'));
  save(file, img);
}
cameraIcon('icons/camera-geostationary.png', false);
cameraIcon('icons/camera-orbit.png', true);

// ---------- Salvage drone: a 9x9 quadcopter seen from above, two frames (its rotors spin) ----------
{
  const frames = [
    [
      'rr.....rr',
      'rka...akr',
      '.akk.kka.',
      '..khhbk..',
      '...hlb...',
      '..kbbbk..',
      '.akk.kka.',
      'rka...akr',
      'rr.....rr',
    ],
    [
      '.r.....r.',
      'rkr...rkr',
      '.akk.kka.',
      '..khhbk..',
      '...hlb...',
      '..kbbbk..',
      '.akk.kka.',
      'rkr...rkr',
      '.r.....r.',
    ],
  ];
  const colors = { k: '#1c1a22', a: '#4a5160', b: '#6b7484', h: '#a9b4c2', l: '#ffb347' };
  const sheet = new Img(18, 9);
  frames.forEach((rows, n) =>
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (c === 'r') sheet.set(n * 9 + x, y, C('#d6dee8', 110));
        else if (colors[c]) sheet.set(n * 9 + x, y, C(colors[c]));
      }),
    ),
  );
  save('fx/drone.png', sheet);
}

// ---------- Ice crystals on the camera's lens (fx.lensfrost) ----------
// A 256 x 256 tile that repeats seamlessly (crystals over an edge carry on at the other side),
// clear except for scattered white octagons, each fading out toward a random side. The game
// tiles it over the screen twice, at two sizes and turned, so the repeat doesn't show (see
// lensFrost in config.ts), and only ever shows a narrow band of it, briefly, when the sun is
// at the planet's edge. Two crystals in each square of a 4 x 4 grid (spread evenly: clumps
// would make the repeat easy to spot), plus a couple of pairs that overlap. Where crystals
// overlap, the one on top adds to the one below (brighter where both are).
{
  const W = 256;
  const H = 256;
  const frost = new Img(W, H);
  const rand = rng(1234);
  /** One crystal: middle (cx, cy), inner radius `size`, fading away from direction `dir`. */
  const crystal = (cx, cy, size, dir, strength) => {
    const dx = Math.cos(dir);
    const dy = Math.sin(dir);
    const reach = Math.ceil(size);
    for (let y = -reach; y <= reach; y++)
      for (let x = -reach; x <= reach; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        // Inside a regular octagon (flat sides, its inner radius `size`).
        if (Math.abs(px) > size || Math.abs(py) > size || Math.abs(px) + Math.abs(py) > size * Math.SQRT2) continue;
        // Faded toward one side: solid on the other.
        const t = ((px * dx + py * dy) / size + 1) / 2;
        const a = strength * Math.max(0, 1 - t) ** 1.5;
        if (a <= 0) continue;
        // (Wrapped round the edges, so the tile repeats with no seam.)
        const X = (((Math.floor(cx) + x) % W) + W) % W;
        const Y = (((Math.floor(cy) + y) % H) + H) % H;
        const below = frost.data[(Y * W + X) * 4 + 3] / 255;
        frost.set(X, Y, [255, 255, 255, Math.round(255 * (a + below * (1 - a)))]);
      }
  };
  for (let n = 0; n < 32; n++) {
    const cell = n % 16;
    const cx = ((cell % 4) + rand()) * (W / 4);
    const cy = (Math.floor(cell / 4) + rand()) * (H / 4);
    // Mostly small; a few bigger.
    crystal(cx, cy, 1.5 + rand() ** 3 * 9, rand() * Math.PI * 2, 0.35 + rand() * 0.65);
  }
  // Pairs that overlap: a medium crystal, and another partly over it (a little off to one side).
  for (let n = 0; n < 2; n++) {
    const cx = rand() * W;
    const cy = rand() * H;
    const size = 4 + rand() * 3;
    const away = rand() * Math.PI * 2;
    crystal(cx, cy, size, rand() * Math.PI * 2, 0.6 + rand() * 0.3);
    const size2 = 3 + rand() * 3;
    crystal(cx + Math.cos(away) * size * 1.1, cy + Math.sin(away) * size * 1.1, size2, rand() * Math.PI * 2, 0.6 + rand() * 0.3);
  }
  save('fx/lensfrost.png', frost);
}

// ---------- Resource icons: 16x16, in each resource's screen colour ----------
function icon(file, rows, colors) {
  const img = fromRows(rows, colors);
  save(file, img);
}
/** Draw from rows of text: each letter is a colour in `colors`, anything else is see-through. */
function fromRows(rows, colors) {
  rows.forEach((r, i) => { if (r.length !== rows[0].length) throw new Error(`row ${i} is ${r.length} wide, not ${rows[0].length}`); });
  const img = new Img(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((c, x) => img.set(x, y, colors[c] ? C(colors[c]) : CLEAR)));
  return img;
}
// Energy: a lightning bolt.
icon('icons/energy.png', [
  '................',
  '.........oooo...',
  '........oyyyo...',
  '.......oyyyo....',
  '......oyyyo.....',
  '.....oyyyo......',
  '....oyyyyoooo...',
  '...oyyyyyyyyo...',
  '...ooooyyyyo....',
  '......oyyyo.....',
  '.....oyyyo......',
  '.....oyyo.......',
  '....oyyo........',
  '....oyo.........',
  '....oo..........',
  '................',
], { o: '#3a2a08', y: '#ffd24a' });
// Metal: a stack of two ingots.
icon('icons/metal.png', [
  '................',
  '................',
  '................',
  '....oooooooo....',
  '...owwwwwwwwo...',
  '..ommmmmmmmmmo..',
  '..oddddddddddo..',
  '..oooooooooooo..',
  '.owwwwwooowwwwo.',
  'ommmmmmmommmmmmo',
  'oddddddmoddddddo',
  'oddddddodddddddo',
  'oooooooooooooooo',
  '................',
  '................',
  '................',
], { o: '#20242c', w: '#eef2f8', m: '#b8c4d0', d: '#7a8696' });
// Water: a drop.
icon('icons/water.png', [
  '................',
  '.......oo.......',
  '......oddo......',
  '......oddo......',
  '.....oddddo.....',
  '....oddddddo....',
  '....odwddddo....',
  '...odwdddddbo...',
  '...odwdddddbo...',
  '..oddwddddddbo..',
  '..odddddddddbo..',
  '..oddddddddbbo..',
  '...odddddbbbo...',
  '....obbbbbbo....',
  '.....oooooo.....',
  '................',
], { o: '#0c2a30', d: '#4ad0e0', w: '#c8f8ff', b: '#2a8aa0' });
// Food: a leaf.
icon('icons/food.png', [
  '................',
  '...........ooo..',
  '........oooggo..',
  '......ooggggggo.',
  '.....oggggglggo.',
  '....ogggggglggo.',
  '...ogggggglgggo.',
  '...ogggggglggo..',
  '..ogggggglgggo..',
  '..ogggggglggo...',
  '..ogggglgggo....',
  '..oggglggoo.....',
  '..oolgggoo......',
  '.olooooo........',
  'ol..............',
  '................',
], { o: '#0e2a10', g: '#5ac85a', l: '#a8f0a0' });
// Temperature: a thermometer.
icon('icons/temperature.png', [
  '................',
  '......oooo......',
  '.....owggwo.....',
  '.....owggwooo...',
  '.....owggwo.....',
  '.....owrrwooo...',
  '.....owrrwo.....',
  '.....owrrwooo...',
  '.....owrrwo.....',
  '....oowrrwoo....',
  '....owrrrrwo....',
  '...owrlrrrrwo...',
  '...owrrrrrrwo...',
  '....owrrrrwo....',
  '.....oooooo.....',
  '................',
], { o: '#2a1c20', w: '#eef2f8', g: '#7a8696', r: '#e0483c', l: '#ffb0a0' });

// ---------- The orbiter's upgrades (one picture per spoke of its wheel), and Telemetry ----------
// Telemetry: a dish sending a signal.
icon('icons/telemetry.png', [
  '................',
  '..........ccc...',
  '.............c..',
  '..oo......cc..c.',
  '..owoo......c.c.',
  '..owwwoo.c...cc.',
  '..owggwwco......',
  '..owgggcwo......',
  '...owgcgwo......',
  '...owwggwo......',
  '....owwwwo......',
  '.....oowoo......',
  '......omo.......',
  '.....ommmo......',
  '....ommmmmo.....',
  '....ooooooo.....',
], { o: '#20242c', w: '#eef2f8', g: '#b8c4d0', m: '#7a8696', c: '#ffb050' });
// Hull: a shield.
icon('icons/orbiter-hull.png', [
  '................',
  '..oooooooooooo..',
  '..owwwwwwwwwwo..',
  '..owmmmmmmmdwo..',
  '..owmmmmmmddwo..',
  '..owmmmmmmddwo..',
  '..owmmmmmmddwo..',
  '..owmmmmmmddwo..',
  '..owmmmmmmddwo..',
  '...owmmmmddwo...',
  '...owmmmmddwo...',
  '....owmmddwo....',
  '.....owmdwo.....',
  '......owwo......',
  '.......oo.......',
  '................',
], { o: '#0c2a30', w: '#c8f8ff', m: '#4ad0e0', d: '#2a8aa0' });
// Repair: a spanner.
icon('icons/orbiter-repair.png', [
  '................',
  '..........ooo...',
  '.........owo....',
  '........owo...o.',
  '........owo..owo',
  '........owwoowwo',
  '.......owwwwwwo.',
  '......owwwwwwo..',
  '.....owwmmooo...',
  '....owwmmo......',
  '...owwmmo.......',
  '..owwmmo........',
  '.owwmmo.........',
  '.owmmo..........',
  '..ooo...........',
  '................',
], { o: '#20242c', w: '#eef2f8', m: '#b8c4d0' });
// Reach: arrows out from the middle.
icon('icons/orbiter-reach.png', [
  '.......yy.......',
  '......yyyy......',
  '.....yyyyyy.....',
  '.......yy.......',
  '.......yy.......',
  '..y....yy....y..',
  '.yy....oo....yy.',
  'yyyyyyowwoyyyyyy',
  'yyyyyyowwoyyyyyy',
  '.yy....oo....yy.',
  '..y....yy....y..',
  '.......yy.......',
  '.......yy.......',
  '.....yyyyyy.....',
  '......yyyy......',
  '.......yy.......',
], { o: '#3a2a08', y: '#ffd24a', w: '#eef2f8' });
// Laser: a turret and its beam.
icon('icons/orbiter-laser.png', [
  '..............rr',
  '.............rrr',
  '............rwr.',
  '...........rwr..',
  '..........rwr...',
  '.........rwr....',
  '....ooo.rwr.....',
  '...ommmowr......',
  '..ommmmmo.......',
  '..omlmmmo.......',
  '..ommmmmo.......',
  '...ommmo........',
  '..ooooooo.......',
  '.odddddddo......',
  '.odddddddo......',
  '.ooooooooo......',
], { o: '#20242c', m: '#b8c4d0', l: '#eef2f8', d: '#7a8696', r: '#ff6a2a', w: '#fff4d8' });
// Cargo: a crate.
icon('icons/orbiter-cargo.png', [
  '................',
  '................',
  '.oooooooooooooo.',
  '.owwwwwwwwwwwwo.',
  '.owoooooooooowo.',
  '.owodbbbbbbdowo.',
  '.owobdbbbbdbowo.',
  '.owobbdbbdbbowo.',
  '.owobbbddbbbowo.',
  '.owobbbddbbbowo.',
  '.owobbdbbdbbowo.',
  '.owobdbbbbdbowo.',
  '.owoooooooooowo.',
  '.owwwwwwwwwwwwo.',
  '.oooooooooooooo.',
  '................',
], { o: '#2a1a0c', w: '#e0a868', b: '#a8703a', d: '#e0a868' });
// Salvage drone: four rotors round a body.
icon('icons/orbiter-drone.png', [
  '................',
  '.ooooo....ooooo.',
  'owwwwwo..owwwwwo',
  '.ooooo....ooooo.',
  '...oo......oo...',
  '....oo.oo.oo....',
  '.....ommmmo.....',
  '....ommmmmmo....',
  '....omyyyymo....',
  '.....ommmmo.....',
  '....oo.oo.oo....',
  '...oo......oo...',
  '.ooooo....ooooo.',
  'owwwwwo..owwwwwo',
  '.ooooo....ooooo.',
  '................',
], { o: '#4a5666', w: '#c8f8ff', m: '#b8c4d0', y: '#ffb050' });
// Fabrication: a printer's nozzle over what it's printing.
icon('icons/orbiter-fabrication.png', [
  '.oooooooooooooo.',
  '.ommmmmmmmmmmmo.',
  '.oooooooooooooo.',
  '.....ommmmo.....',
  '.....ommmmo.....',
  '.....odmmdo.....',
  '......oddo......',
  '.......yy.......',
  '.......yy.......',
  '................',
  '...ooo.yy.......',
  '..owwwowwoooo...',
  '..owwwwwwwwwwo..',
  '..owggggggggwo..',
  '.oooooooooooooo.',
  '................',
], { o: '#20242c', m: '#b8c4d0', d: '#7a8696', y: '#ffb050', w: '#eef2f8', g: '#4ad0e0' });
// Survey: a target over the ground.
icon('icons/orbiter-survey.png', [
  '.......rr.......',
  '.......rr.......',
  '....oooooooo....',
  '...oggggggggo...',
  '..oggggrrggggo..',
  '.ogggg....ggggo.',
  '.oggg......gggo.',
  'rrgr........rgrr',
  'rrgr........rgrr',
  '.oggg......gggo.',
  '.ogggg....ggggo.',
  '..oggggrrggggo..',
  '...oggggggggo...',
  '....oooooooo....',
  '.......rr.......',
  '.......rr.......',
], { o: '#0e2a10', g: '#5ac85a', r: '#eef2f8' });

// Standby: a power button.
icon('icons/orbiter-standby.png', [
  '................',
  '.......oo.......',
  '......occo......',
  '...oo.occo.oo...',
  '..occ.occo.cco..',
  '.occo.occo.occo.',
  '.oco..occo..oco.',
  'occo..occo..occo',
  'oco...occo...oco',
  'oco....oo....oco',
  'occo........occo',
  '.oco........oco.',
  '.occoo....oocco.',
  '..occcooooccco..',
  '...ooccccccoo...',
  '.....oooooo.....',
], { o: '#0c2a30', c: '#4ad0e0' });
// Relay: a mast sending both ways.
icon('icons/orbiter-relay.png', [
  '..y..........y..',
  '.y..y......y..y.',
  'y..y...ww...y..y',
  'y..y..owwo..y..y',
  'y..y..owwo..y..y',
  '.y..y..oo..y..y.',
  '..y....oo....y..',
  '......ommo......',
  '......ommo......',
  '......oooo......',
  '.....om..mo.....',
  '.....oommoo.....',
  '....om....mo....',
  '....om.mm.mo....',
  '...ommmmmmmmo...',
  '...oooooooooo...',
], { o: '#20242c', m: '#b8c4d0', w: '#eef2f8', y: '#ffd24a' });
// Economy: bars coming down, with an arrow.
icon('icons/orbiter-economy.png', [
  '................',
  '.g..............',
  '.gg.............',
  '..gg............',
  '...gg.....g.....',
  'oooogg...gg.....',
  'owwo.gg..gg.....',
  'owwo..ggggg.....',
  'owwooooggggg....',
  'owwoowwo..gggg..',
  'owwoowwooooo....',
  'owwoowwoowwo....',
  'owwoowwoowwooooo',
  'owwoowwoowwoowwo',
  'owwoowwoowwoowwo',
  'oooooooooooooooo',
], { o: '#2a1c08', w: '#ffb050', g: '#7dff8a' });
// Biopower: a leaf with a bolt.
icon('icons/orbiter-biopower.png', [
  '................',
  '..........ooooo.',
  '.......ooogggdo.',
  '.....oogggggddo.',
  '....oggggyygddo.',
  '...oggggyygggdo.',
  '..oggggyyggggdo.',
  '..ogggyyyyyggdo.',
  '..oggggggyygdo..',
  '..ogggggyyggdo..',
  '..oggggyygggo...',
  '..ogggyygggo....',
  '..ooggggdoo.....',
  '.oo.ooooo.......',
  'oo..............',
  '................',
], { o: '#0e2a10', g: '#5ac85a', d: '#3a9040', y: '#ffe060' });

// ---------- The ship in orbit: a rack for undeployed Command Centers, seen from above ----------
// (The Command Centers on it are cut out of buildings/command-module.png by shipRender.ts. Where
// they sit: globe.far.ship.slots in src/game/config.ts. Each well is 20 x 20.)
{
  const img = new Img(92, 47);
  const dark = C('#1c2028');
  const box = (x, y, w, h, base, light, shade) => {
    rect(img, x, y, w, h, dark);
    rect(img, x + 1, y + 1, w - 2, h - 2, base);
    rect(img, x + 1, y + 1, w - 2, 1, light);
    rect(img, x + 1, y + 1, 1, h - 2, light);
    rect(img, x + 1, y + h - 2, w - 2, 1, shade);
    rect(img, x + w - 2, y + 1, 1, h - 2, shade);
  };
  const base = C('#6a7484');
  const light = C('#aeb9c8');
  const shade = C('#454d5a');
  // Crew cabin on the left: a neck, the hull, its windows, and a docking light.
  box(9, 17, 6, 13, shade, base, dark);
  box(0, 13, 11, 21, C('#8a96a8'), C('#dbe3ec'), base);
  rect(img, 2, 17, 3, 13, dark);
  for (const y of [18, 21, 24, 27]) rect(img, 3, y, 2, 2, C('#4ad0e0'));
  rect(img, 7, 16, 2, 1, light);
  rect(img, 7, 30, 2, 1, light);
  rect(img, 7, 22, 2, 3, C('#c8f8ff'));
  // Engines on the right: fuel tanks and three nozzles, still warm.
  box(77, 5, 9, 37, shade, base, dark);
  for (const y of [7, 19, 31]) {
    box(79, y, 6, 9, C('#8a96a8'), C('#dbe3ec'), base);
    rect(img, 86, y + 1, 3, 7, dark);
    rect(img, 86, y + 2, 3, 5, base);
    rect(img, 89, y + 2, 1, 5, C('#ffb040'));
    rect(img, 90, y + 3, 1, 3, C('#d85a28'));
  }
  // The rack: a riveted frame round six dark wells, each with four clamps.
  box(13, 1, 66, 45, base, light, shade);
  for (const y of [3, 24])
    for (const x of [15, 36, 57]) {
      rect(img, x, y, 20, 20, C('#12151b'));
      rect(img, x, y, 20, 1, C('#0a0c10'));
      rect(img, x, y, 1, 20, C('#0a0c10'));
      for (const [cx, cy] of [[0, 0], [17, 0], [0, 17], [17, 17]]) rect(img, x + cx, y + cy, 3, 3, shade);
      for (const [cx, cy] of [[0, 0], [19, 0], [0, 19], [19, 19]]) rect(img, x + cx, y + cy, 1, 1, light);
    }
  save('ship/rack.png', img);
}
