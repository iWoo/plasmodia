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
/** A shaded dome between a dark and a light colour. */
const dome = (dark, light, shine) => (nx, ny) => {
  const l = domeLight(nx, ny);
  return shine && l > 0.93 ? C(shine) : mix(C(dark), C(light), l);
};
/** A soft shadow down and to the right of everything already drawn (things standing up off the ground). */
function dropShadow(img, off = 2) {
  const solid = (x, y) => img.alpha(x, y) > 200;
  const add = [];
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) if (!solid(x, y) && solid(x - off, y - off)) add.push([x, y]);
  for (const [x, y] of add) paint(img, x, y, C('#0a0609', 120));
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

// ---------- Ground: 8 variations of plain soil, side by side ----------
// They share the same faint background texture, so any two join up; most add a few small
// details of their own (kept away from the edges), so the map doesn't look like a repeating pattern.
const soil = fbm(11, [16, 8, 4]);
const specks = noise(13, 2);
const GROUND_DARK = C('#291e25');
const GROUND = C('#2f2329');
const GROUND_LIGHT = C('#35282d');
function pebble(img, x, y, w, h) {
  rect(img, x + 1, y + 1, w, h, C('#140d12', 150)); // its shadow
  rect(img, x, y, w, h, C('#4a3a3b'));
  paint(img, x, y, C('#5e4a48')); // lit corner
}
const VARIANTS = 8;
const ground = new Img(T * VARIANTS, T);
for (let v = 0; v < VARIANTS; v++) {
  const tile = new Img(T, T);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const n = soil(x, y);
      tile.set(x, y, n < 0.36 ? GROUND_DARK : n > 0.66 ? GROUND_LIGHT : GROUND);
    }
  const rand = rng(100 + v);
  const spot = () => 4 + Math.floor(rand() * (T - 10));
  // A few loose specks on every variation, each in its own places.
  for (let i = 0; i < 4; i++) tile.set(spot(), spot(), rand() < 0.5 ? C('#3e2f32') : C('#20171d'));
  if (v === 3) for (let i = 0; i < 3; i++) pebble(tile, spot(), spot(), 1 + Math.floor(rand() * 2), 1 + Math.floor(rand() * 2));
  if (v === 4) {
    // A small crater: the rim catches the light on its far side, the near inside is in shadow.
    disc(tile, 12 + rand() * 8, 12 + rand() * 8, 5, (nx, ny, d) => {
      if (d > 0.7) return C(nx + ny > 0 ? '#45353a' : '#1d151b');
      return C(nx + ny < -0.2 ? '#1b1319' : '#2a1f25');
    });
  }
  if (v === 5) {
    // A jagged crack in dried mud.
    let x = 5;
    let y = 8 + Math.floor(rand() * 16);
    while (x < T - 5) {
      tile.set(x, y, C('#1d141a'));
      if (rand() < 0.65) x += 1;
      else y = Math.max(4, Math.min(T - 5, y + (rand() < 0.5 ? 1 : -1)));
    }
  }
  if (v === 6) {
    for (let i = 0; i < 5; i++) pebble(tile, 10 + Math.floor(rand() * 10), 10 + Math.floor(rand() * 10), 1, 1);
    pebble(tile, 17, 19, 3, 2);
  }
  if (v === 7) {
    // A low, flat rock.
    disc(tile, 16, 15, 4.5, (nx, ny) => mix(C('#2c2128'), C('#4a3b3e'), domeLight(nx, ny) * 1.2));
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) if (tile.alpha(x, y) && specks(x, y) > 2) tile.set(x, y, GROUND);
  }
  ground.blit(tile, v * T, 0);
}
save('terrain/ground.png', ground);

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
 * Pixel-art look: the image's colours cut down to a few (`count`), with a small checkerboard
 * pattern (ordered dithering) where it shades from one to the next, instead of smooth gradients.
 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function limitPalette(img, count, spread = 16) {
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
    const d = (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * spread;
    const k = nearest(col(i).map((v) => v + d));
    img.data[i] = pal[k][0];
    img.data[i + 1] = pal[k][1];
    img.data[i + 2] = pal[k][2];
  }
}

function terrainSheet(file, { inset, wobble = 0, seed, color, colors = 6 }) {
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
  limitPalette(img, colors);
  save(file, img);
}

// Mountains: rock rising toward the middle, ridges lit on their top-left faces, a shadow to the bottom-right.
{
  const ridges = fbm(21, [16, 8, 4]);
  const extra = [null, fbm(31, [8, 4]), fbm(41, [8, 4])];
  const height = (p, x, y, variant) => {
    const rise = clamp01(p.dist(x - p.x, y - p.y) / 9);
    let r = ridges(x, y);
    // The extra middle tiles have a peak or a crag in the middle (away from the edges where quarters meet).
    if (variant) {
      const k = clamp01(1 - Math.hypot(x - 16, y - 16) / 11);
      r = r * (1 - k) + (variant === 1 ? 0.55 + 0.6 * k : extra[variant](x, y) * 1.3) * k;
    }
    return rise * (0.45 + 0.55 * r);
  };
  terrainSheet('terrain/mountain.png', {
    inset: 3,
    wobble: 1.5,
    seed: 5,
    color: (p) => {
      if (p.d <= 0) return p.dist(-2, -2) > 0 ? C('#0a0609', 130) : null; // cast shadow
      const h = (dx, dy) => height(p, p.x + dx, p.y + dy, p.variant);
      // Slopes rising toward the bottom-right face the light (top-left).
      const slope = (h(1, 1) - h(-1, -1)) * 6;
      const base = mix(C('#2c2128'), C('#4a3a42'), h(0, 0));
      let c = slope > 0 ? mix(base, C('#8a6a62'), slope) : mix(base, C('#170f15'), -slope);
      if (h(0, 0) > 0.82) c = mix(c, C('#a98274'), (h(0, 0) - 0.82) * 4); // peaks catch the last light
      if (p.d < 1.2) c = C('#160e13');
      return c;
    },
  });
}

// Lakes: dark water, deeper toward the middle, with a pale shore and faint dusk reflections.
{
  const ripples = noise(51, 8);
  const glints = fbm(61, [16, 8]);
  terrainSheet('terrain/lake.png', {
    inset: 4,
    wobble: 1.5,
    seed: 7,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 1.5) return C('#4b3c39'); // shore
      const depth = clamp01((p.d - 1.5) / 9);
      let c = mix(C('#2a4250'), C('#122230'), depth);
      if (p.dist(-2, -2) < 1.5) c = mix(c, C('#0b141c'), 0.6); // the bank's shadow on the water
      const streak = ripples(p.x * 0.5, p.y * 2);
      if (streak > 0.8 && glints(p.x, p.y) > 0.62) c = mix(c, C('#6a5a78'), 0.45); // the evening sky reflected
      else if (streak > 0.86) c = mix(c, C('#34505e'), 0.5);
      return c;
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

// Dust: patches of paler, finer soil. Soft, speckled edges.
{
  const fine = fbm(91, [8, 4, 2]);
  terrainSheet('terrain/dust.png', {
    inset: 3,
    wobble: 2.5,
    seed: 11,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 2.5 && (p.x + p.y) % 2) return null;
      return fine(p.x, p.y) > 0.55 ? C('#45332f') : C('#3c2d2c');
    },
  });
}

// Ice: frozen patches (near the cold poles). Pale blue-grey, with fine cracks and a frosty rim.
{
  const sheen = fbm(101, [16, 8, 4]);
  const cracks = fbm(111, [8, 4]);
  terrainSheet('terrain/ice.png', {
    colors: 5,
    inset: 3,
    wobble: 2,
    seed: 13,
    color: (p) => {
      if (p.d <= 0) return null;
      if (p.d < 2 && (p.x * 3 + p.y) % 3 === 0) return null; // frosty, broken rim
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
function building(file, draw) {
  const img = new Img(T, T);
  draw(img);
  outline(img);
  dropShadow(img, 2);
  save(file, img);
}

// Command Module: a round hub with four docking arms, a dome on top and warm window lights.
building('buildings/command-module.png', (img) => {
  for (const [x, y, w, h] of [[13, 2, 6, 28], [2, 13, 28, 6]]) {
    rect(img, x, y, w, h, C('#4a4e5a'));
    rect(img, x, y, w, 1, C('#6a6e7a'));
    rect(img, x, y, 1, h, C('#6a6e7a'));
  }
  for (const [x, y] of [[14, 2], [14, 28], [2, 14], [28, 14]]) rect(img, x, y, 4, 2, C('#2a2c34')); // docking ports
  disc(img, 16, 16, 10, (nx, ny, d) => (d > 0.85 ? C('#3a3e48') : mix(C('#4e525e'), C('#6a6e7a'), domeLight(nx, ny))));
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    paint(img, Math.round(16 + Math.cos(ang) * 8.2 - 0.5), Math.round(16 + Math.sin(ang) * 8.2 - 0.5), C('#ffb050'));
  }
  disc(img, 16, 16, 6, dome('#4a4e5c', '#c8ccd8', '#f0f2f8'));
  paint(img, 3, 15, C('#ff4a3a')); // beacon
});

// Solar Panel: four dark blue panels on a frame, catching a gleam on their top-left edges.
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
    rect(img, x, y, 11, 1, C('#4a6aa8'));
    rect(img, x, y, 1, 11, C('#4a6aa8'));
    for (let i = 0; i < 4; i++) paint(img, x + 2 + i, y + 5 - i, C('#3a5890')); // gleam
  }
  disc(img, 16, 16, 2, dome('#3a3e48', '#9aa0b0'));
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
  disc(img, 25, 26, 4, (nx, ny) => (domeLight(nx, ny) > 0.8 ? C('#b8b8c8') : mix(C('#3a3a48'), C('#6a6a7a'), domeLight(nx, ny))));
});

// Water Generator: a round tank with a ribbed lid, a glowing blue light, and pipes out to the sides.
building('buildings/water-generator.png', (img) => {
  rect(img, 1, 14, 30, 4, C('#4a505c'));
  rect(img, 1, 14, 30, 1, C('#6a7280'));
  rect(img, 25, 3, 5, 6, C('#3a404c'));
  rect(img, 25, 3, 5, 1, C('#5a6270'));
  disc(img, 16, 16, 11, (nx, ny, d) => {
    if (d > 0.86) return mix(C('#4a5260'), C('#8a94a4'), domeLight(nx, ny));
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
    let c = mix(C('#1a3a1e'), C('#4a8a34'), (l - 0.3) * 2);
    if (domeLight(nx, ny) > 0.9) c = mix(c, C('#d8f0dc'), 0.6); // shine on the glass
    return c;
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
  disc(img, 22, 9, 4, (nx, ny, d) => (d < 0.35 ? C('#30333c') : mix(C('#6a6e7a'), C('#d0d4dc'), domeLight(-nx, -ny)))); // dish
  disc(img, 16, 20, 6, (nx, ny, d) => {
    const l = domeLight(nx, ny);
    return l > 0.92 ? C('#e8ffe8') : mix(C('#1e5a2e'), C('#7dff8a'), l * (1 - d * 0.3));
  });
  for (const [x, y] of [[6, 25], [9, 25]]) paint(img, x, y, C('#ffb050')); // window lights
});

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
chip('chips/yield.png', '#ffd24a');
chip('chips/cost.png', '#7dff8a');
chip('chips/durability.png', '#4aa8ff');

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
