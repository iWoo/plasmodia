// How the slime mould looks on the flat map: a network of veins like real slime mould on a
// dish, worked out from where it grew rather than drawn from art pieces.
//
// - Veins: from each vent, a few thick veins head outward in all directions. Each bends only
//   gradually (a little random turn each step, eased back toward its own outward direction),
//   and forks in two whenever the veins have spread too far apart, so they fan out evenly,
//   getting thinner each time. Short side twigs come off them. Worked out once per vent (the
//   same every time, from the vent's position), further out as its patch grows. The slime
//   reaching in from the cold poles gets parallel veins coming in from the map's edge.
// - The veins only show where there is slime (so the slime's real edge, where it has grown,
//   is what you see), with a slightly ragged edge, over a fine lace of mesh.
// - The growing edge: small twigs at the outermost slime pulse, quickly where it can grow,
//   slowly where sunlight stops it (CONFIG.slime.tips). Drawn each frame, not kept.
// - Close up, the slime is painted into the terrain pictures (terrainRender.ts chunks). At 8
//   and 16 pixels per tile it's one simpler picture of the whole map instead (4 pixels per
//   tile, no mesh), changed only where the slime changed, so the terrain pictures never need
//   making again for it.

import type { Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_W, deltaX, wrapX } from './grid';
import { isObstacle } from './terrain';
import type { World } from './world';

/** Tiles per block (the same as terrainRender's chunks). */
const BLOCK = 16;
const BLOCKS_X = MAP_W / BLOCK;
const BLOCKS_Y = MAP_H / BLOCK;

/** One straight piece of vein (tile units, x not wrapped), `r` its half-width (tiles), `owner` the vent (-1: the cold). */
interface Seg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
  owner: number;
}

// ---------- Which vent each slime tile belongs to ----------

/** For each tile: the vent whose patch it's in (-1: none, or the cold's slime). */
let owners: { terrain: Uint8Array; owner: Int16Array; seen: number[]; reach: number[] } | null = null;

function ownersOf(w: World) {
  if (!owners || owners.terrain !== w.terrain) {
    owners = { terrain: w.terrain, owner: new Int16Array(MAP_W * MAP_H).fill(-1), seen: [], reach: [] };
    veins = null;
  }
  const o = owners;
  w.vents.forEach((v, n) => {
    let from = o.seen[n] ?? 0;
    o.reach[n] ??= 0;
    for (; from < v.patch.length; from++) {
      const i = v.patch[from];
      if (o.owner[i] < 0) o.owner[i] = n;
      const d = Math.hypot(deltaX(v.tx, i % MAP_W), Math.floor(i / MAP_W) - v.ty);
      if (d > o.reach[n]) o.reach[n] = d;
    }
    o.seen[n] = from;
  });
  return o;
}

// ---------- The veins ----------

/** Each vent's veins (and how far out they go), the cold's, and all of them by block. */
let veins: { vents: { radius: number; segs: Seg[] }[]; cold: Seg[] | null; byBlock: Map<number, Seg[]> } | null = null;

/** The veins, worked out further out for any vent whose patch has grown past them. */
function veinsOf(w: World) {
  const o = ownersOf(w);
  veins ??= { vents: [], cold: null, byBlock: new Map() };
  const vs = veins;
  let changed = false;
  w.vents.forEach((v, n) => {
    const have = vs.vents[n];
    if (have && have.radius >= o.reach[n] + 2) return;
    const radius = o.reach[n] + 8;
    vs.vents[n] = { radius, segs: ventVeins(w, v.tx, v.ty, n, radius) };
    changed = true;
  });
  if (!vs.cold) {
    vs.cold = coldVeins(w, o.owner);
    changed = true;
  }
  if (changed) {
    vs.byBlock.clear();
    const add = (s: Seg) => {
      for (const [x, y] of [
        [s.x0, s.y0],
        [s.x1, s.y1],
      ]) {
        const key = Math.floor(Math.max(0, Math.min(MAP_H - 1, y)) / BLOCK) * BLOCKS_X + Math.floor(wrapX(Math.floor(x)) / BLOCK);
        let list = vs.byBlock.get(key);
        if (!list) vs.byBlock.set(key, (list = []));
        if (list[list.length - 1] !== s) list.push(s);
      }
    };
    for (const v of vs.vents) v?.segs.forEach(add);
    vs.cold.forEach(add);
  }
  return vs;
}

/** A steady random number generator from a seed. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Whether veins stop here: off the map's top or bottom, or a mountain, lake or river. */
function blocked(w: World, x: number, y: number) {
  if (y < 0 || y >= MAP_H) return true;
  return isObstacle(w.terrain[Math.floor(y) * MAP_W + wrapX(Math.floor(x))]);
}

/**
 * A vent's veins out to `radius` tiles. Each vein has a share of the directions round the
 * vent; it eases toward the middle of its share, and forks into two halves when its share
 * has spread wider than two vein spacings. (Each branch's random numbers come from its own
 * seed, so working them out further later gives the same veins nearer in.)
 */
function ventVeins(w: World, vx: number, vy: number, owner: number, radius: number): Seg[] {
  const look = CONFIG.slime.look;
  const out: Seg[] = [];
  const step = 0.5;
  const base = hash2(vx, vy);
  const first = rng(base)() * Math.PI * 2;
  const n = Math.max(1, Math.round(look.primaries));
  const share0 = (Math.PI * 2) / n;
  // x, y, heading, the middle of its share, share, half-width, distance from the vent, seed.
  const todo: [number, number, number, number, number, number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const target = first + k * share0;
    todo.push([vx + 0.5, vy + 0.5, target, target, share0, look.width / 2, 0, hash2(base, k)]);
  }
  let budget = 60000;
  while (todo.length && budget > 0) {
    const [x0, y0, heading0, target, share, r, dist0, seed] = todo.pop()!;
    let x = x0;
    let y = y0;
    let heading = heading0;
    let dist = dist0;
    const rand = rng(seed);
    let nextTwig = look.twigEvery * (0.5 + rand());
    while (dist < radius && budget-- > 0) {
      heading += (target - heading) * look.pull + (rand() - 0.5) * look.wobble;
      const nx = x + Math.cos(heading) * step;
      const ny = y + Math.sin(heading) * step;
      if (blocked(w, nx, ny)) break;
      out.push({ x0: x, y0: y, x1: nx, y1: ny, r, owner });
      x = nx;
      y = ny;
      dist += step;
      nextTwig -= step;
      if (nextTwig <= 0) {
        nextTwig = look.twigEvery * (0.5 + rand());
        twig(w, out, x, y, heading + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.5), look.twigLength[0] + rand() * (look.twigLength[1] - look.twigLength[0]), owner, rand);
      }
      // Spread too wide: fork into two, each with half the share.
      if (share * dist > look.spacing * 2 && r > look.minWidth / 2) {
        const keep = Math.max(look.minWidth / 2, r * look.widthKeep);
        todo.push([x, y, heading - look.fork / 2, target - share / 4, share / 2, keep, dist, hash2(seed, 1)]);
        todo.push([x, y, heading + look.fork / 2, target + share / 4, share / 2, keep, dist, hash2(seed, 2)]);
        break;
      }
    }
  }
  return out;
}

/** A short, thin side twig, curling a little as it goes. */
function twig(w: World, out: Seg[], x: number, y: number, heading: number, length: number, owner: number, rand: () => number) {
  const r = CONFIG.slime.look.minWidth / 2;
  const turn = (rand() - 0.5) * 0.6;
  for (let d = 0; d < length; d += 0.25) {
    heading += turn * 0.25;
    const nx = x + Math.cos(heading) * 0.25;
    const ny = y + Math.sin(heading) * 0.25;
    if (blocked(w, nx, ny)) return;
    out.push({ x0: x, y0: y, x1: nx, y1: ny, r, owner });
    x = nx;
    y = ny;
  }
}

/** The cold's slime: veins coming in straight-ish from the map's top and bottom edges, as deep as it reaches. */
function coldVeins(w: World, owner: Int16Array): Seg[] {
  const look = CONFIG.slime.look;
  let top = 0;
  let bottom = 0;
  for (let i = 0; i < w.slime.length; i++) {
    if (!w.slime[i] || owner[i] >= 0) continue;
    const ty = Math.floor(i / MAP_W);
    if (ty < MAP_H / 2) top = Math.max(top, ty + 1);
    else bottom = Math.max(bottom, MAP_H - ty);
  }
  const out: Seg[] = [];
  const step = 0.5;
  for (const [y0, dir, depth] of [
    [0, 1, top],
    [MAP_H, -1, bottom],
  ]) {
    if (depth <= 0) continue;
    const spacing = Math.max(1, look.coldSpacing);
    for (let k = 0; k * spacing < MAP_W; k++) {
      const rand = rng(hash2(k, y0 + 7));
      let x = k * spacing + rand() * spacing;
      let y = y0 + dir * 0.01;
      const target = (dir * Math.PI) / 2;
      let heading = target;
      let nextTwig = look.twigEvery * rand();
      const r = (look.width / 2) * look.widthKeep * look.widthKeep;
      for (let d = 0; d < depth + 2; d += step) {
        heading += (target - heading) * look.pull + (rand() - 0.5) * look.wobble;
        const nx = x + Math.cos(heading) * step;
        const ny = y + Math.sin(heading) * step;
        if (blocked(w, nx, ny)) break;
        out.push({ x0: x, y0: y, x1: nx, y1: ny, r, owner: -1 });
        x = nx;
        y = ny;
        nextTwig -= step;
        if (nextTwig <= 0) {
          nextTwig = look.twigEvery * (0.5 + rand());
          twig(w, out, x, y, heading + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.5), look.twigLength[0] + rand() * (look.twigLength[1] - look.twigLength[0]), -1, rand);
        }
      }
    }
  }
  return out;
}

// ---------- Painting it ----------

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Smooth random values (0 to 1) on a grid every `cell` tiles, wrapping round the map. */
function noise(x: number, y: number, cell: number, seed: number) {
  const across = Math.round(MAP_W / cell);
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const v = (a: number, b: number) => hash2((((a % across) + across) % across) + seed, b) / 4294967296;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * sx;
  const bot = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * sx;
  return top + (bot - top) * sy;
}

/** The fine lace between the veins: a picture that repeats every 4 tiles (at 32 pixels per tile), 1 where a thread is. */
const MESH = 128;
let mesh: Uint8Array | null = null;
function meshPicture() {
  if (mesh) return mesh;
  mesh = new Uint8Array(MESH * MESH);
  const cells = 10;
  const cs = MESH / cells;
  const rand = rng(12345);
  const pts: [number, number][] = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + rand() * 0.7) * cs, (j + 0.15 + rand() * 0.7) * cs]);
  for (let y = 0; y < MESH; y++)
    for (let x = 0; x < MESH; x++) {
      let d1 = Infinity;
      let d2 = Infinity;
      const ci = Math.floor(x / cs);
      const cj = Math.floor(y / cs);
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const i = (ci + di + cells) % cells;
          const j = (cj + dj + cells) % cells;
          const [px, py] = pts[j * cells + i];
          const ox = px + (ci + di - i) * cs - x;
          const oy = py + (cj + dj - j) * cs - y;
          const d = Math.hypot(ox, oy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
      mesh[y * MESH + x] = d2 - d1 < 1.1 ? 1 : 0;
    }
  return mesh;
}

const scratch = document.createElement('canvas');
const scratchCtx = scratch.getContext('2d')!;

/**
 * Paints the slime on a block of tiles (tx0, ty0, BLOCK square) at p pixels per tile into ctx,
 * with its top-left corner at (ox, oy). Below 8 pixels per tile it's the simpler stand-in:
 * veins over a plain see-through fill, no lace.
 */
export function paintSlime(ctx: CanvasRenderingContext2D, w: World, tx0: number, ty0: number, p: number, ox = 0, oy = 0) {
  const look = CONFIG.slime.look;
  const N = BLOCK * p;
  // The slime around the block (one tile more each side): 1 where there is slime (not under a building), and whose it is.
  const G = BLOCK + 2;
  const has = new Uint8Array(G * G);
  const own = new Int16Array(G * G).fill(-1);
  const o = ownersOf(w);
  let any = false;
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const ty = ty0 + j - 1;
      if (ty < 0 || ty >= MAP_H) continue;
      const t = ty * MAP_W + wrapX(tx0 + i - 1);
      if (w.slime[t] && !w.tiles[t]) {
        has[j * G + i] = 1;
        any = true;
      }
      own[j * G + i] = o.owner[t];
    }
  if (!any) return;
  const vs = veinsOf(w);

  // The veins: 1 = vein, 2 = its bright middle (thick ones only).
  const vein = new Uint8Array(N * N);
  const bx = Math.floor(tx0 / BLOCK);
  const by = Math.floor(ty0 / BLOCK);
  for (let dby = -1; dby <= 1; dby++)
    for (let dbx = -1; dbx <= 1; dbx++) {
      const yb = by + dby;
      if (yb < 0 || yb >= BLOCKS_Y) continue;
      const list = vs.byBlock.get(yb * BLOCKS_X + wrapX(bx + dbx, BLOCKS_X));
      if (!list) continue;
      for (const s of list) {
        // In pixels from the block's corner (the map wraps: the nearest way round).
        const x0 = deltaX(tx0, s.x0) * p;
        const y0 = (s.y0 - ty0) * p;
        const x1 = x0 + (s.x1 - s.x0) * p;
        const y1 = (s.y1 - ty0) * p;
        const r = Math.max(0.5, s.r * p);
        const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r));
        const maxX = Math.min(N - 1, Math.ceil(Math.max(x0, x1) + r));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r));
        const maxY = Math.min(N - 1, Math.ceil(Math.max(y0, y1) + r));
        if (minX > maxX || minY > maxY) continue;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len2 = dx * dx + dy * dy || 1;
        const core = r >= 1.5 ? r * 0.45 : -1;
        for (let y = minY; y <= maxY; y++)
          for (let x = minX; x <= maxX; x++) {
            const px = x + 0.5;
            const py = y + 0.5;
            const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2));
            const d = Math.hypot(px - x0 - dx * t, py - y0 - dy * t);
            if (d > r) continue;
            // Not into another vent's slime (a vent's veins: its own slime, or no one's; the cold's: no one's).
            const who = own[(Math.floor(y / p) + 1) * G + Math.floor(x / p) + 1];
            if (who >= 0 && who !== s.owner) continue;
            const k = y * N + x;
            const v = d <= core ? 2 : 1;
            if (v > vein[k]) vein[k] = v;
          }
      }
    }

  if (scratch.width < N || scratch.height < N) {
    scratch.width = N;
    scratch.height = N;
  }
  const img = scratchCtx.createImageData(N, N);
  const out = new Uint32Array(img.data.buffer);
  const pack = (c: [number, number, number], a: number) => ((Math.round(a * 255) << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const veinC = pack(rgbOf(look.vein), 1);
  const coreC = pack(rgbOf(look.core), 1);
  const standIn = p < 8;
  const meshC = pack(rgbOf(look.mesh), look.meshAlpha);
  const fillC = pack(rgbOf(look.fill), standIn ? look.standInFill : look.fillAlpha);
  const lace = standIn ? null : meshPicture();
  const meshScale = 32 / p;
  for (let y = 0; y < N; y++) {
    const v = (y + 0.5) / p;
    const fy = v - 0.5;
    const j0 = Math.floor(fy);
    const wy = fy - j0;
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / p;
      const fx = u - 0.5;
      const i0 = Math.floor(fx);
      const wx = fx - i0;
      // How much slime is here (from the tiles' middles), roughened, cut off at a half.
      const a = (j0 + 1) * G + i0 + 1;
      const top = has[a] + (has[a + 1] - has[a]) * wx;
      const bot = has[a + G] + (has[a + G + 1] - has[a + G]) * wx;
      let c = top + (bot - top) * wy;
      if (c <= 0) continue;
      if (c < 1) c += (noise(tx0 + u, ty0 + v, 0.5, 11) - 0.5) * look.roughness + (noise(tx0 + u, ty0 + v, 0.125, 23) - 0.5) * look.roughness * 0.5;
      if (c < 0.5) continue;
      const k = y * N + x;
      if (vein[k] === 2) out[k] = coreC;
      else if (vein[k] === 1) out[k] = veinC;
      else if (lace && lace[(Math.floor((ty0 * 32 + y * meshScale) % MESH) * MESH) + Math.floor(((tx0 * 32 + x * meshScale) % MESH))]) out[k] = meshC;
      else out[k] = fillC;
    }
  }
  scratchCtx.clearRect(0, 0, N, N);
  scratchCtx.putImageData(img, 0, 0);
  ctx.drawImage(scratch, 0, 0, N, N, ox, oy, N, N);
}

// ---------- The stand-in at 8 and 16 pixels per tile ----------

/** Pixels per tile of the stand-in picture. */
const STAND_IN = 4;
let standIn: { terrain: Uint8Array; sprite: Sprite; ctx: CanvasRenderingContext2D; dirty: Set<number> } | null = null;

/** Blocks of 16 x 16 tiles whose slime changed (terrainRender.ts's markChanged tells this). */
export function slimeBlocksChanged(blocks: Iterable<number>) {
  if (!standIn) return;
  for (const b of blocks) standIn.dirty.add(b);
}

/** The stand-in picture of all the slime, brought up to date (only the blocks that changed are painted again). */
export function slimeStandIn(w: World): Sprite {
  if (!standIn || standIn.terrain !== w.terrain) {
    const canvas = standIn?.sprite.frames[0].image as HTMLCanvasElement | undefined ?? document.createElement('canvas');
    canvas.width = MAP_W * STAND_IN;
    canvas.height = MAP_H * STAND_IN;
    const ctx = canvas.getContext('2d')!;
    const sprite: Sprite = { frames: [{ image: canvas, sx: 0, sy: 0, w: canvas.width, h: canvas.height }], fps: 0, loop: true, anchorX: 0, anchorY: 0 };
    const dirty = new Set<number>();
    for (let b = 0; b < BLOCKS_X * BLOCKS_Y; b++) dirty.add(b);
    standIn = { terrain: w.terrain, sprite, ctx, dirty };
  }
  const s = standIn;
  for (const b of s.dirty) {
    const tx0 = (b % BLOCKS_X) * BLOCK;
    const ty0 = Math.floor(b / BLOCKS_X) * BLOCK;
    const N = BLOCK * STAND_IN;
    s.ctx.clearRect(tx0 * STAND_IN, ty0 * STAND_IN, N, N);
    paintSlime(s.ctx, w, tx0, ty0, STAND_IN, tx0 * STAND_IN, ty0 * STAND_IN);
  }
  s.dirty.clear();
  return s.sprite;
}

// ---------- The pulsing tips at the growing edge ----------

/** Tip pictures, one per direction (pointing outward), made once. */
let tipPics: Sprite[] | null = null;
const TIP_DIRS = 32;
const TIP_SIZE = 64;
function tipSprites(): Sprite[] {
  if (tipPics) return tipPics;
  const tips = CONFIG.slime.tips;
  const c = rgbOf(tips.color);
  tipPics = [];
  for (let d = 0; d < TIP_DIRS; d++) {
    const canvas = document.createElement('canvas');
    canvas.width = TIP_SIZE;
    canvas.height = TIP_SIZE;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(TIP_SIZE, TIP_SIZE);
    const a = (d / TIP_DIRS) * Math.PI * 2;
    const rand = rng(d + 99);
    const ts = CONFIG.map.tileSize;
    // A little fan of fine twigs from near the tile's middle, out past its edge.
    for (let k = 0; k < 3; k++) {
      let h = a + (k - 1) * 0.45 + (rand() - 0.5) * 0.2;
      let x = TIP_SIZE / 2 + Math.cos(a) * ts * 0.15 + (rand() - 0.5) * ts * 0.3 * Math.sin(a);
      let y = TIP_SIZE / 2 + Math.sin(a) * ts * 0.15 - (rand() - 0.5) * ts * 0.3 * Math.cos(a);
      const len = ts * tips.length * (0.7 + rand() * 0.5);
      for (let s = 0; s < len; s += 0.5) {
        h += (a - h) * 0.03;
        x += Math.cos(h) * 0.5;
        y += Math.sin(h) * 0.5;
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        if (ix < 0 || iy < 0 || ix >= TIP_SIZE || iy >= TIP_SIZE) break;
        const o = (iy * TIP_SIZE + ix) * 4;
        // Brightest at the end.
        const alpha = 0.45 + 0.55 * (s / len);
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = Math.max(img.data[o + 3], Math.round(alpha * 255));
      }
    }
    ctx.putImageData(img, 0, 0);
    tipPics.push({ frames: [{ image: canvas, sx: 0, sy: 0, w: TIP_SIZE, h: TIP_SIZE }], fps: 0, loop: true, anchorX: TIP_SIZE / 2, anchorY: TIP_SIZE / 2 });
  }
  return tipPics;
}

/** Whether tips were on screen last frame (so the frame must be drawn again for the pulse). */
let tipsShown = false;
export function slimeTipSignature(w: World): number {
  return tipsShown ? Math.floor(w.time * 24) : 0;
}

/** The pulsing twigs at the slime's growing edge (on screen, each copy of the map). */
export function drawSlimeTips(r: PixelRenderer, w: World, copies: number[]) {
  tipsShown = false;
  const ts = CONFIG.map.tileSize;
  const tips = CONFIG.slime.tips;
  const o = ownersOf(w);
  const pics = tipSprites();
  const v = r.view;
  const light = w.cache.light;
  for (const off of copies) {
    const tx0 = Math.floor((v.x - off) / ts) - 1;
    const tx1 = Math.floor((v.x + v.w - off) / ts) + 1;
    const ty0 = Math.max(0, Math.floor(v.y / ts) - 1);
    const ty1 = Math.min(MAP_H - 1, Math.floor((v.y + v.h) / ts) + 1);
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || tx >= MAP_W) continue;
        const i = ty * MAP_W + tx;
        if (!w.slime[i] || w.tiles[i]) continue;
        // At the edge: next to a tile it could still grow onto.
        let edge = false;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const y = ty + dy;
          if (y < 0 || y >= MAP_H) continue;
          const j = y * MAP_W + wrapX(tx + dx);
          if (!w.slime[j] && !w.tiles[j] && !isObstacle(w.terrain[j])) edge = true;
        }
        if (!edge) continue;
        // Pointing away from its vent (the cold's: away from its pole).
        const who = o.owner[i];
        let ax: number;
        let ay: number;
        if (who >= 0 && w.vents[who]) {
          ax = deltaX(w.vents[who].tx, tx);
          ay = ty - w.vents[who].ty;
          if (!ax && !ay) continue;
        } else {
          ax = 0;
          ay = ty < MAP_H / 2 ? 1 : -1;
        }
        const dir = Math.round((Math.atan2(ay, ax) / (Math.PI * 2)) * TIP_DIRS + TIP_DIRS) % TIP_DIRS;
        // Quick while it can grow, slow where sunlight stops it.
        const hz = light[tx] > 0.5 ? tips.sunHz : tips.growHz;
        const phase = ((i * 2654435761) >>> 0) / 4294967296;
        const pulse = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (w.time * hz + phase * 0.3));
        r.drawSprite(pics[dir], tx * ts + ts / 2 + off, ty * ts + ts / 2, 0, 0, tips.dim + (1 - tips.dim) * pulse);
        tipsShown = true;
      }
  }
}
