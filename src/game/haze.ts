// The haze of polluted air (CONFIG.haze): seen from orbit, a layer just outside the planet, with pixels of its own; close up,
// a tint over the land. Both show the same haze, so a patch seen from orbit is there when you zoom in on it. It clears in
// patches as the air recovers, and drifts slowly. None of it is drawn once the air is clean.

import { freeWhenIdle } from '../engine/idle';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS } from './grid';
import { lightFromHeight, noonX } from './sun';
import type { World } from './world';

/** The two layers of noise that drift past each other are this big, for the whole planet. */
const W = 512;
const H = 256;

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Each layer's average and spread (standard deviation): how much of the planet the patches cover depends on them (see thickness). */
const MIDDLE = 0.506;
const SPREAD = 0.128;

/**
 * Soft noise, 0 to 1, over the whole planet. It's made in space and read off where the ball's surface runs through it, so a patch is
 * as big near the poles as anywhere. (Made flat and wrapped round the ball, they'd be squeezed into spokes there.) cells: how many
 * patches round the equator. Made in small steps.
 */
function* noise(cells: number, seed: number): Generator<void, Float32Array> {
  const out = new Float32Array(W * H);
  let state = seed;
  const next = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cos = Float32Array.from({ length: W }, (_, x) => Math.cos((x / W) * Math.PI * 2));
  const sin = Float32Array.from({ length: W }, (_, x) => Math.sin((x / W) * Math.PI * 2));
  let size = 1;
  for (let octave = 0; octave < 4; octave++, size /= 2) {
    // The ball's radius in cells, and the box of random numbers it sits in.
    const R = (cells * 2 ** octave) / (Math.PI * 2);
    const n = Math.ceil(R * 2) + 3;
    const box = Float32Array.from({ length: n * n * n }, next);
    const middle = R + 0.63;
    for (let y = 0; y < H; y++) {
      const lat = (0.5 - (y + 0.5) / H) * Math.PI;
      const ring = Math.cos(lat) * R;
      const gy = middle + Math.sin(lat) * R;
      const y0 = Math.floor(gy);
      const fy = smooth(gy - y0);
      for (let x = 0; x < W; x++) {
        const gx = middle + cos[x] * ring;
        const gz = middle + sin[x] * ring;
        const x0 = Math.floor(gx);
        const z0 = Math.floor(gz);
        const fx = smooth(gx - x0);
        const fz = smooth(gz - z0);
        const i = (y0 * n + z0) * n + x0;
        const k = i + n;
        const up = i + n * n;
        const far = up + n;
        const low = (box[i] * (1 - fx) + box[i + 1] * fx) * (1 - fz) + (box[k] * (1 - fx) + box[k + 1] * fx) * fz;
        const high = (box[up] * (1 - fx) + box[up + 1] * fx) * (1 - fz) + (box[far] * (1 - fx) + box[far + 1] * fx) * fz;
        out[y * W + x] += (low * (1 - fy) + high * fy) * size;
      }
      if (y % 32 === 31) yield;
    }
  }
  // (Counted by how much of the ball each row covers.)
  let all = 0;
  let sum = 0;
  let squares = 0;
  for (let y = 0; y < H; y++) {
    const share = Math.cos((0.5 - (y + 0.5) / H) * Math.PI);
    for (let x = 0; x < W; x++) {
      const v = out[y * W + x];
      all += share;
      sum += v * share;
      squares += v * v * share;
    }
  }
  const average = sum / all;
  const spread = Math.sqrt(squares / all - average * average);
  for (let i = 0; i < out.length; i++) out[i] = MIDDLE + ((out[i] - average) / spread) * SPREAD;
  return out;
}
let layers: { wide: Float32Array; fine: Float32Array } | null = null;
const makeLayers = (function* () {
  layers = { wide: yield* noise(6, 71), fine: yield* noise(13, 72) };
})();
/** Makes the noise, until it's done or this time has come (performance.now). */
function readyLayers(until = Infinity): NonNullable<typeof layers> | null {
  while (!layers && performance.now() < until) makeLayers.next();
  return layers;
}

/** Whether there's any haze to draw. */
export const hazy = (w: World) => w.pollution.air > 0 && (CONFIG.haze.thick > 0 || CONFIG.haze.tint > 0);

/** How far it has drifted (0 to 1: once round), in steps small enough not to see. */
const drift = () => (Math.floor((performance.now() / 1000) * 5) / 5 / CONFIG.haze.driftSeconds) % 1000;
/** Changes whenever it should be drawn again. */
export const hazeSignature = (w: World) => (hazy(w) ? `${drift()}|${w.pollution.air.toFixed(3)}` : '');

let planet: { key: string; thick: Float32Array } | null = null;
/**
 * How thick the haze is over the whole planet (0 to 1, for each noise pixel). Worked out again only when it has drifted
 * or thinned a step, so turning the globe costs next to nothing.
 */
function thickness(w: World): Float32Array {
  const key = `${hazeSignature(w)}|${CONFIG.haze.patchy}`;
  if (planet?.key === key) return planet.thick;
  const { wide, fine } = readyLayers()!;
  const { patchy } = CONFIG.haze;
  const thick = planet?.thick ?? new Float32Array(W * H);
  const clean = 1 - w.pollution.air;
  const even = w.pollution.air;
  // (The last of it fades out evenly.)
  const last = smooth(w.pollution.air * 8);
  const by = drift() * W;
  // (Between two columns of noise, a mix of both: it glides rather than hops.)
  const a = Math.floor(by);
  const fa = by - a;
  const b = Math.floor(by * 1.35 + 90);
  const fb = by * 1.35 + 90 - b;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const n = (wide[row + ((x + a) % W)] * (1 - fa) + wide[row + ((x + a + 1) % W)] * fa) * 0.6 + (fine[row + ((x + b) % W)] * (1 - fb) + fine[row + ((x + b + 1) % W)] * fb) * 0.4;
      // (The noise is mostly between 0.3 and 0.7: the thinnest patches clear first.)
      const patch = smooth(((n - 0.3) / 0.4 - clean * 1.25 + 0.25) / 0.5);
      thick[row + x] = (even * (1 - patchy) + patch * patchy) * last;
    }
  }
  planet = { key, thick };
  return thick;
}

function colour(): number[] {
  const n = parseInt(CONFIG.haze.color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---------- Close up ----------

/** The haze over the whole flat map, small and stretched: how solid it is (0 to 1) for each of its pixels. */
export interface FlatHaze {
  w: number;
  h: number;
  solid: Float32Array;
  color: number[];
}
const flat = document.createElement('canvas');
let flatKey = '';
let flatHaze: FlatHaze | null = null;

/** Brings the flat map's haze up to date (null: none). */
export function flatHazeNow(w: World): FlatHaze | null {
  if (!hazy(w)) return (flatHaze = null);
  const cfg = CONFIG.haze;
  const key = `${hazeSignature(w)}|${cfg.color}|${cfg.tint}|${cfg.patchy}|${cfg.shades}`;
  if (flatHaze && key === flatKey) return flatHaze;
  flatKey = key;
  const h = Math.round((H * MAP_H) / GLOBE_H);
  const top = Math.floor((H * POLE_ROWS) / GLOBE_H);
  if (flatHaze?.h !== h) flatHaze = { w: W, h, solid: new Float32Array(W * h), color: colour() };
  flatHaze.color = colour();
  const [r, g, b] = flatHaze.color;
  const thick = thickness(w);
  const { shades } = cfg;
  flat.width = W;
  flat.height = h;
  const ctx = flat.getContext('2d')!;
  const img = ctx.createImageData(W, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const k = (flatHaze.solid[i] = (Math.round(thick[(y + top) * W + x] * shades) / shades) * cfg.tint);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = k * 255;
    }
  ctx.putImageData(img, 0, 0);
  return flatHaze;
}

/** The tint over the land, on each copy of the map on screen. */
export function drawFlatHaze(r: PixelRenderer, w: World, copies: number[]) {
  if (!flatHazeNow(w)) return;
  const ts = CONFIG.map.tileSize;
  r.drawRaw((ctx, fw, fh) => {
    ctx.imageSmoothingEnabled = true;
    // (It's soft already: 'high' looks the same and takes several times longer.)
    ctx.imageSmoothingQuality = 'low';
    for (const off of copies) {
      const a = r.toFrame(off, 0);
      const z = r.toFrame(off + MAP_W * ts, MAP_H * ts);
      const x = Math.round(a.x);
      // Only the part on screen, with 2 of its pixels to spare all round for the smoothing.
      const kx = (Math.round(z.x) - x) / flat.width;
      const ky = (z.y - a.y) / flat.height;
      const x0 = Math.max(0, Math.floor(-x / kx) - 2);
      const y0 = Math.max(0, Math.floor(-a.y / ky) - 2);
      const pw = Math.min(flat.width, Math.ceil((fw - x) / kx) + 2) - x0;
      const ph = Math.min(flat.height, Math.ceil((fh - a.y) / ky) + 2) - y0;
      if (pw > 0 && ph > 0) ctx.drawImage(flat, x0, y0, pw, ph, x + x0 * kx, a.y + y0 * ky, pw * kx, ph * ky);
    }
  });
}

// ---------- From orbit ----------

const ball = document.createElement('canvas');
let ballKey = '';
/** For each of the ball's pixels, worked out in advance: where on the planet it is, and how much haze is seen through there. */
let table: { size: number; tilt: number; at: Int32Array; u: Float32Array; row: Int32Array; edge: Float32Array; cosLat: Float32Array } | null = null;
const used = freeWhenIdle(() => {
  ball.width = ball.height = 0;
  ballKey = '';
  table = making = null;
});

/** The table on its way, and how many of its rows are done. */
let making: { size: number; tilt: number; rows: number; at: number[]; u: number[]; row: number[]; edge: number[]; cosLat: number[] } | null = null;
/** Makes the table, unless it's there, until it's done or this time has come (performance.now): then the rest comes next time. */
function makeTable(size: number, tilt: number, until = Infinity) {
  if (table?.size === size && table.tilt === tilt) return;
  const outer = 1 + CONFIG.haze.reach;
  if (making?.size !== size || making.tilt !== tilt) making = { size, tilt, rows: 0, at: [], u: [], row: [], edge: [], cosLat: [] };
  const { at, u, row, edge, cosLat } = making;
  for (; making.rows < size; making.rows++) {
    if (performance.now() >= until) return;
    const py = making.rows;
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * 2 - 1;
      const y = 1 - ((py + 0.5) / size) * 2;
      const d2 = x * x + y * y;
      if (d2 >= 1) continue;
      const z = Math.sqrt(1 - d2);
      // (Tipped toward us with the globe: latLon in globeRender.ts.)
      const lat = Math.asin(Math.max(-1, Math.min(1, y * Math.cos(tilt) + z * Math.sin(tilt))));
      const lon = Math.atan2(x, -y * Math.sin(tilt) + z * Math.cos(tilt));
      at.push(py * size + px);
      u.push((lon / (2 * Math.PI)) * W);
      row.push(Math.min(H - 1, Math.floor((0.5 - lat / Math.PI) * H)) * W);
      cosLat.push(Math.cos(lat));
      // Seen through more of it toward the planet's edge; past that it thins out to nothing.
      const past = Math.sqrt(d2) * outer;
      edge.push(past > 1 ? 0.75 * (1 - (past - 1) / (outer - 1)) : 0.55 + 0.45 * (1 - Math.sqrt(1 - past * past)));
    }
  }
  table = { size, tilt, at: Int32Array.from(at), u: Float32Array.from(u), row: Int32Array.from(row), edge: Float32Array.from(edge), cosLat: Float32Array.from(cosLat) };
  making = null;
}

/** How many pixels across the haze's picture is, round a globe of this radius. */
const ballSize = (full: number, frameScale: number) => Math.max(16, Math.min(480, Math.round((full * (1 + CONFIG.haze.reach) * 2) / Math.max(1, CONFIG.haze.pixel / frameScale))));

/** Gets the haze ready beforehand, until this time (performance.now): call it again for the rest. */
export function getHazeReady(w: World, full: number, tilt: number, frameScale: number, until: number) {
  if (hazy(w) && readyLayers(until)) makeTable(ballSize(full, frameScale), tilt, until);
}

/**
 * The haze round the globe. g: where the globe is in the frame; full: its radius at its usual size, while it's changing
 * size (it's stretched meanwhile). view: the map column facing you. alpha: how solid all of it is (at 0 it only gets ready, a little each frame).
 */
export function drawHaze(ctx: CanvasRenderingContext2D, w: World, g: { cx: number; cy: number; r: number }, full: number, view: number, tilt: number, frameScale: number, alpha: number) {
  if (!hazy(w)) return;
  used();
  const cfg = CONFIG.haze;
  const outer = 1 + cfg.reach;
  if (alpha <= 0) return getHazeReady(w, full, tilt, frameScale, performance.now() + CONFIG.globe.readyMs);
  const size = ballSize(full, frameScale);
  makeTable(size, tilt);
  // (In quarter tiles, like the globe under it.)
  const turned = Math.round(view * 4) / 4;
  const noon = Math.round(noonX(w.dayPhase) * 4) / 4;
  const key = [size, tilt, turned, noon, hazeSignature(w), JSON.stringify(cfg)].join('|');
  if (key !== ballKey) {
    ballKey = key;
    ball.width = ball.height = size;
    const c = ball.getContext('2d')!;
    const img = c.createImageData(size, size);
    const out = new Uint32Array(img.data.buffer);
    const thick = thickness(w);
    const [r, gr, b] = colour();
    const { at, u, row, edge, cosLat } = table!;
    const offset = (turned / MAP_W) * W;
    const { shades } = cfg;
    // (How lit it is, for each column from the sun and each step of height: looked up, not worked out for every pixel.)
    const cos = Float32Array.from({ length: W }, (_, i) => Math.cos((2 * Math.PI * i) / W));
    const light = Float32Array.from({ length: 257 }, (_, i) => 0.08 + 0.92 * lightFromHeight(i / 128 - 1));
    const sun = Math.round((noon / MAP_W) * W);
    for (let i = 0; i < at.length; i++) {
      const x = Math.floor(u[i] + offset + 2 * W);
      const k = (Math.round(thick[row[i] + (x % W)] * edge[i] * shades) / shades) * cfg.thick;
      if (k <= 0) continue;
      const lit = light[Math.round((cosLat[i] * cos[(x - sun + 2 * W) % W] + 1) * 128)];
      out[at[i]] = (Math.round(k * 255) << 24) | (Math.round(b * lit) << 16) | (Math.round(gr * lit) << 8) | Math.round(r * lit);
    }
    c.putImageData(img, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  const R = g.r * outer;
  ctx.drawImage(ball, g.cx - R, g.cy - R, R * 2, R * 2);
  ctx.restore();
}
