// The slime over a building that ran out of hit points, in the look of the slime around it
// (slimeRender.ts): it creeps in from the sides that touch slime, with the same see-through
// film, bright growing edge and forking tubes, until the building is covered. While it's being
// consumed the film and the tubes thicken until little of the building shows.
// Each building has one small picture, painted again only when it has visibly grown (a few steps).

import type { Sprite } from '../engine/assets';
import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { defOf, type Building, type World } from './world';

interface Cover {
  key: string;
  ctx: CanvasRenderingContext2D;
  sprite: Sprite;
}
/** (Forgotten with its building.) */
const covers = new WeakMap<Building, Cover>();

/** How far along it is, in whole steps: up to `steps` while overgrown, up to twice that while being consumed (0: not overgrown). */
export function overgrowthStep(b: Building): number {
  if (b.status === 'ok') return 0;
  const { overgrownTime, consumeTime, overgrowth } = CONFIG.slime;
  const whole = b.status === 'overgrown' ? overgrownTime : consumeTime;
  const done = Math.min(1, Math.max(0, 1 - b.statusLeft / whole));
  return Math.min(overgrowth.steps, 1 + Math.floor(done * overgrowth.steps)) + (b.status === 'consumed' ? overgrowth.steps : 0);
}

/** Which sides have slime next to them: 1 north, 2 east, 4 south, 8 west (all of them if none has: the laser burned it away). */
function slimySides(w: World, b: Building): number {
  const { tilesWide, tilesHigh } = defOf(b.type);
  const at = (tx: number, ty: number) => ty >= 0 && ty < MAP_H && !!w.slime[ty * MAP_W + wrapX(tx)];
  let sides = 0;
  for (let i = 0; i < tilesWide; i++) {
    if (at(b.tx + i, b.ty - 1)) sides |= 1;
    if (at(b.tx + i, b.ty + tilesHigh)) sides |= 4;
  }
  for (let j = 0; j < tilesHigh; j++) {
    if (at(b.tx + tilesWide, b.ty + j)) sides |= 2;
    if (at(b.tx - 1, b.ty + j)) sides |= 8;
  }
  return sides || 15;
}

/** The slime to draw over an overgrown building, centred on it. */
export function overgrowthSprite(w: World, b: Building): Sprite {
  const def = defOf(b.type);
  const ts = CONFIG.map.tileSize;
  const W = def.tilesWide * ts;
  const H = def.tilesHigh * ts;
  const sides = slimySides(w, b);
  const step = overgrowthStep(b);
  const key = `${sides}|${step}`;
  let cover = covers.get(b);
  if (cover?.key === key) return cover.sprite;
  if (!cover) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    cover = { key, ctx: canvas.getContext('2d')!, sprite: { frames: [{ image: canvas, sx: 0, sy: 0, w: W, h: H }], fps: 0, loop: true, anchorX: W / 2, anchorY: H / 2 } };
    covers.set(b, cover);
  }
  cover.key = key;
  paint(cover.ctx, W, H, sides, step, b.ty * MAP_W + b.tx);
  return cover.sprite;
}

/** One straight piece of tube, in pixels; `r`: its half-width. */
type Tube = [x0: number, y0: number, x1: number, y1: number, r: number];

function paint(ctx: CanvasRenderingContext2D, W: number, H: number, sides: number, step: number, seed: number) {
  const { look, overgrowth: cfg } = CONFIG.slime;
  // How much of it is covered (0 to 1), and how far it's been consumed (0 to 1).
  const covered = cfg.start + (1 - cfg.start) * Math.min(1, step / cfg.steps);
  const eaten = Math.max(0, step - cfg.steps) / cfg.steps;
  const rand = random(seed);
  // Uneven edges: smooth random values on a coarse and a fine grid.
  const rough = [8, 3].map((cell) => {
    const across = Math.ceil(W / cell) + 2;
    const values = Array.from({ length: across * (Math.ceil(H / cell) + 2) }, () => rand() - 0.5);
    return (x: number, y: number) => {
      const i = Math.floor(x / cell);
      const j = Math.floor(y / cell);
      const u = x / cell - i;
      const v = y / cell - j;
      const at = (a: number, c: number) => values[(j + c) * across + i + a];
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
    };
  });
  const tubes = tubesIn(W, H, sides, rand, cfg.tube * (1 + cfg.thicken * eaten));

  // Where they are: 1 = tube, 2 = the bright middle of a thick one.
  const kinds = new Uint8Array(W * H);
  for (const [x0, y0, x1, y1, r] of tubes) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const long = dx * dx + dy * dy || 1;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - r)); y <= Math.min(H - 1, Math.max(y0, y1) + r); y++)
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - r)); x <= Math.min(W - 1, Math.max(x0, x1) + r); x++) {
        const t = Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / long));
        const d = Math.hypot(x + 0.5 - x0 - dx * t, y + 0.5 - y0 - dy * t);
        if (d <= r) kinds[y * W + x] = Math.max(kinds[y * W + x], r >= 1.5 && d <= r * 0.45 ? 2 : 1);
      }
  }

  const img = ctx.createImageData(W, H);
  const put = (k: number, [r, g, b]: number[], alpha: number) => {
    img.data[k * 4] = r;
    img.data[k * 4 + 1] = g;
    img.data[k * 4 + 2] = b;
    img.data[k * 4 + 3] = Math.round(alpha * 255);
  };
  const band = rgb(look.band);
  const vein = rgb(look.vein);
  const core = rgb(look.core);
  const [young, old] = cfg.film.map(rgb);
  const film = young.map((c, i) => c + (old[i] - c) * eaten);
  const filmAlpha = cfg.filmAlpha[0] + (cfg.filmAlpha[1] - cfg.filmAlpha[0]) * eaten;
  // (Coming in from one side only, it has the whole building to cross.)
  const far = (sides & 5) === 5 || (sides & 10) === 10 ? Math.min(W, H) / 2 : Math.max(W, H);
  const front = covered * (far + 6);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // How far in from the nearest slimy side this is.
      let from = Infinity;
      if (sides & 1) from = Math.min(from, y);
      if (sides & 2) from = Math.min(from, W - 1 - x);
      if (sides & 4) from = Math.min(from, H - 1 - y);
      if (sides & 8) from = Math.min(from, x);
      const left = front - from - rough[0](x, y) * 9 - rough[1](x, y) * 4;
      if (left <= 0) continue;
      const k = y * W + x;
      if (left < cfg.edge && covered < 1) {
        put(k, band, 1);
        continue;
      }
      if (kinds[k]) put(k, kinds[k] === 2 ? core : vein, 1);
      else put(k, film, filmAlpha);
    }
  ctx.putImageData(img, 0, 0);
}

/** Tubes from the middle of each slimy side, bending in to meet near the middle, with finer ones forking off. */
function tubesIn(W: number, H: number, sides: number, rand: () => number, width: number): Tube[] {
  const out: Tube[] = [];
  const mx = W * (0.4 + rand() * 0.2);
  const my = H * (0.4 + rand() * 0.2);
  const starts = [
    [W * (0.35 + rand() * 0.3), 0, 0, 1],
    [W, H * (0.35 + rand() * 0.3), -1, 0],
    [W * (0.35 + rand() * 0.3), H, 0, -1],
    [0, H * (0.35 + rand() * 0.3), 1, 0],
  ];
  starts.forEach(([x0, y0, dx, dy], n) => {
    // (The same random numbers are used up either way, so a new side doesn't move the other tubes.)
    const bends = [rand(), rand(), rand(), rand(), rand(), rand()];
    if (!(sides & (1 << n))) return;
    const r = (width * CONFIG.map.tileSize) / 2;
    const steps = 8;
    // A smooth bend: straight in from the side, then round to the middle.
    const cx = x0 + (dx * W) / 3;
    const cy = y0 + (dy * H) / 3;
    const point = (t: number) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * mx, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * my];
    for (let i = 0; i < steps; i++) {
      const [ax, ay] = point(i / steps);
      const [bx, by] = point((i + 1) / steps);
      out.push([ax, ay, bx, by, r * (1 - (0.4 * i) / steps)]);
    }
    // Two branches, one each way, each with a fork (only one where tubes come in from most sides, or they'd clot).
    const many = [1, 2, 4, 8].filter((s) => sides & s).length > 2;
    [1, -1].forEach((side, k) => {
      if (many && k !== n % 2) return;
      const [ax, ay] = point(0.25 + 0.35 * k + bends[k] * 0.15);
      const heading = Math.atan2(dy, dx) + side * (0.7 + bends[2 + k] * 0.5);
      branch(out, ax, ay, heading, W * (0.34 + bends[4 + k] * 0.14), side, r * 0.5, 1);
    });
  });
  return out;
}

function branch(out: Tube[], x: number, y: number, heading: number, length: number, side: number, r: number, forks: number) {
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    // (Leaning back the way its tube was going, as the slime's own branches do.)
    heading -= side * 0.13;
    const nx = x + (Math.cos(heading) * length) / steps;
    const ny = y + (Math.sin(heading) * length) / steps;
    out.push([x, y, nx, ny, Math.max(0.55, r)]);
    x = nx;
    y = ny;
    if (i === 2 && forks > 0) branch(out, x, y, heading + side * 0.9, length * 0.55, side, r * 0.7, forks - 1);
  }
}

function rgb(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A steady random number generator from a seed. */
function random(seed: number) {
  let a = (seed + 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
