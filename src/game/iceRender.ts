// How the ice and snow look (the rules are in ice.ts). Kept simple: from high above, ice has
// little detail. Snow where it forms (on the peaks and toward the poles), bluer-grey glacier
// ice where it has flowed down into the valleys, and meltwater pools where it melted, in pale
// then deep blue. Edges are soft and a little ragged (like the slime's), slopes facing away
// from the light are shaded, in a few flat tones like pixel art.
//
// - Close up (8, 16 and 32 pixels per tile) it's painted into the terrain pictures
//   (terrainRender.ts), which are made again where it changes.
// - Zoomed far out: one picture of the whole map at 2 pixels per tile (icePicture), changed
//   a block at a time where the ice changed.
// - The globe colours its tiles itself (globeRender.ts, iceColour).

import type { Sprite } from '../engine/assets';
import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { ICE_BLOCK, ICE_WANT, iceMargin, iceWant, takeIceChanges } from './ice';
import type { World } from './world';

const BLOCKS_X = MAP_W / ICE_BLOCK;

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth random values, 0 to 1, `cell` tiles across (the map wraps every MAP_W tiles). */
function noise(x: number, y: number, cell: number, seed: number) {
  const u = x / cell;
  const v = y / cell;
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const fx = u - x0;
  const fy = v - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const period = Math.round(MAP_W / cell);
  const h = (ix: number, iy: number) => hash(((ix % period) + period) % period, iy, seed);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

/** The colour of the ice on one tile, for the globe (snow, glacier or a pool), or null. */
export function iceColour(w: World, i: number): [number, number, number] | null {
  const look = CONFIG.ice.look;
  if (w.ice[i]) return rgbOf(iceWant(i) === ICE_WANT.snow || iceMargin(i) > 0 ? look.snow : look.glacier);
  if (w.pools[i]) return rgbOf(look.pool);
  return null;
}

const scratch = document.createElement('canvas');
const scratchCtx = scratch.getContext('2d')!;

/** The ice on a block of tiles and one tile more each side, as it was when this was made: ice, pools, how snowy (1) or glacier (0), height. */
export interface IceGrid {
  ice: Float32Array;
  pool: Float32Array;
  snowy: Float32Array;
  high: Float32Array;
  /** There's some ice or a pool on the block. */
  any: boolean;
  /** Which look settings it's for (changes when they do). */
  look: number;
}
const B = ICE_BLOCK;
const G = B + 2;
let lookNo = 0;

export function iceGrid(w: World, tx0: number, ty0: number): IceGrid {
  const ice = new Float32Array(G * G);
  const pool = new Float32Array(G * G);
  const snowy = new Float32Array(G * G);
  const high = new Float32Array(G * G);
  let any = false;
  for (let j = 0; j < G; j++) {
    const ty = Math.min(MAP_H - 1, Math.max(0, ty0 + j - 1));
    for (let i = 0; i < G; i++) {
      const t = ty * MAP_W + wrapX(tx0 + i - 1);
      const k = j * G + i;
      ice[k] = w.ice[t];
      pool[k] = w.pools[t];
      snowy[k] = iceWant(t) === ICE_WANT.snow || iceMargin(t) > 0 ? 1 : 0;
      high[k] = w.height[t];
      if (i > 0 && j > 0 && i <= B && j <= B && (w.ice[t] || w.pools[t])) any = true;
    }
  }
  return { ice, pool, snowy, high, any, look: lookNo };
}

/** Which of a block's tiles (ICE_BLOCK x ICE_BLOCK) look different from one grid to another: ones that changed, and their neighbours (edges blend). */
export function iceDifference(from: IceGrid, to: IceGrid): Uint8Array {
  const out = new Uint8Array(B * B);
  if (from.look !== to.look) return out.fill(1);
  for (let j = 1; j <= B; j++)
    for (let i = 1; i <= B; i++) {
      let changed = false;
      let icy = false;
      let snow = false;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const k = (j + dj) * G + i + di;
          changed ||= from.ice[k] !== to.ice[k] || from.pool[k] !== to.pool[k];
          icy ||= to.ice[k] > 0;
          snow ||= from.snowy[k] !== to.snowy[k];
        }
      if (changed || (icy && snow)) out[(j - 1) * B + i - 1] = 1;
    }
  return out;
}

/**
 * Paints the ice on a block of tiles (tx0, ty0, ICE_BLOCK square) at p pixels per tile into
 * ctx, with its top-left corner at (ox, oy). Nothing is painted where there's no ice.
 */
export function paintIce(ctx: CanvasRenderingContext2D, w: World, tx0: number, ty0: number, p: number, ox = 0, oy = 0) {
  paintIceArea(ctx, iceGrid(w, tx0, ty0), tx0, ty0, p, ox, oy, 0, 0, B, B);
}

/** The same, for only some of the block's tiles: tw x th of them from (ax, ay) in it. */
export function paintIceArea(ctx: CanvasRenderingContext2D, grid: IceGrid, tx0: number, ty0: number, p: number, ox: number, oy: number, ax: number, ay: number, tw: number, th: number) {
  if (!grid.any) return;
  const look = CONFIG.ice.look;
  const { ice, pool, snowy, high } = grid;
  const W = tw * p;
  const H = th * p;
  if (scratch.width < W || scratch.height < H) {
    scratch.width = Math.max(scratch.width, W);
    scratch.height = Math.max(scratch.height, H);
  }
  const img = scratchCtx.createImageData(W, H);
  const out = new Uint32Array(img.data.buffer);
  const snow = rgbOf(look.snow);
  const glacier = rgbOf(look.glacier);
  const poolEdge = rgbOf(look.poolEdge);
  const poolDeep = rgbOf(look.pool);
  const rimBand = Math.min(0.3, 1.2 / p);
  // The light comes from the top left: each tile's slope that way (height steps), for shading.
  const slope = new Float32Array(G * G);
  for (let j = 1; j < G - 1; j++)
    for (let i = 1; i < G - 1; i++) {
      const k = j * G + i;
      slope[k] = (high[k - 1] - high[k + 1] + high[k - G] - high[k + G]) / 4;
    }
  const pack = (r: number, g: number, b: number) => ((255 << 24) | (Math.max(0, Math.min(255, Math.round(b))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(r)))) >>> 0;
  for (let y = 0; y < H; y++) {
    const v = ay + (y + 0.5) / p;
    const fy = v - 0.5;
    const j0 = Math.floor(fy);
    const wy = fy - j0;
    for (let x = 0; x < W; x++) {
      const u = ax + (x + 0.5) / p;
      const fx = u - 0.5;
      const i0 = Math.floor(fx);
      const wx = fx - i0;
      const a = (j0 + 1) * G + i0 + 1;
      const mix = (f: Float32Array) => {
        const top = f[a] + (f[a + 1] - f[a]) * wx;
        const bot = f[a + G] + (f[a + G + 1] - f[a + G]) * wx;
        return top + (bot - top) * wy;
      };
      const gx = tx0 + u;
      const gy = ty0 + v;
      let c = mix(ice);
      if (c > 0 && c < 1) c += (noise(gx, gy, 0.6, 5) - 0.5) * look.roughness + (noise(gx, gy, 0.2, 9) - 0.5) * look.roughness * 0.4;
      const k = y * W + x;
      if (c >= 0.5) {
        // (In flat tones: snow, glacier, and one between.)
        const s = Math.round(mix(snowy) * 2) / 2;
        let r = glacier[0] + (snow[0] - glacier[0]) * s;
        let g = glacier[1] + (snow[1] - glacier[1]) * s;
        let b = glacier[2] + (snow[2] - glacier[2]) * s;
        // Light and shade on the slopes and an uneven surface (in flat tones), a darker edge.
        let l = Math.max(-1, Math.min(1, mix(slope))) * look.shade + (noise(gx, gy, 1.5, 3) - 0.5) * 2 * look.mottle;
        if (look.tones > 0) l = Math.round(l / look.tones) * look.tones;
        l += 1;
        if (c < 0.5 + rimBand) l -= look.rim;
        r *= l;
        g *= l;
        b *= l;
        out[k] = pack(r, g, b);
        continue;
      }
      let q = mix(pool);
      if (q <= 0) continue;
      if (q < 1) q += (noise(gx, gy, 0.5, 21) - 0.5) * look.roughness;
      if (q < 0.5) continue;
      const deep = q > 0.8 ? poolDeep : poolEdge;
      out[k] = pack(deep[0], deep[1], deep[2]);
    }
  }
  // (Replaces what was there, see-through parts too.)
  scratchCtx.putImageData(img, 0, 0);
  ctx.drawImage(scratch, 0, 0, W, H, ox + ax * p, oy + ay * p, W, H);
}

// ---------- The far-out picture ----------

/** Pixels per tile in the far-out picture. */
const FAR = 2;
let far: { sprite: Sprite; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; ice: Uint8Array | null; settled: number; look: string } | null = null;

/** Paints one block of the far picture again (cleared first). */
function farBlock(w: World, b: number) {
  if (!far) return;
  const bx = b % BLOCKS_X;
  const by = Math.floor(b / BLOCKS_X);
  const n = ICE_BLOCK * FAR;
  far.ctx.clearRect(bx * n, by * n, n, n);
  paintIce(far.ctx, w, bx * ICE_BLOCK, by * ICE_BLOCK, FAR, bx * n, by * n);
}

/** The whole map's ice at 2 pixels per tile, for far zoom (drawn ICE_BLOCK tiles a block). Up to date with the world. */
export function icePicture(w: World): Sprite {
  if (!far) {
    const canvas = document.createElement('canvas');
    canvas.width = MAP_W * FAR;
    canvas.height = MAP_H * FAR;
    const ctx = canvas.getContext('2d')!;
    const sprite: Sprite = { frames: [{ image: canvas, sx: 0, sy: 0, w: canvas.width, h: canvas.height }], fps: 0, loop: true, anchorX: 0, anchorY: 0 };
    far = { sprite, canvas, ctx, ice: null, settled: -1, look: '' };
  }
  const { blocks, settled } = takeIceChanges();
  const look = JSON.stringify(CONFIG.ice.look);
  if (far.ice !== w.ice || far.settled !== settled || far.look !== look) {
    // All of it again (a new planet or save, the ice settled at once, or a new look).
    far.ice = w.ice;
    far.settled = settled;
    far.look = look;
    far.ctx.clearRect(0, 0, far.canvas.width, far.canvas.height);
    const count = BLOCKS_X * (MAP_H / ICE_BLOCK);
    for (let b = 0; b < count; b++) farBlock(w, b);
  } else for (const b of blocks) farBlock(w, b);
  return far.sprite;
}

/** The look settings changed (Look settings → Ice): everything with ice on it is painted again. */
export function iceLookChanged(w: World) {
  lookNo++;
  for (let i = 0; i < w.ice.length; i++) if (w.ice[i] || w.pools[i]) w.changed.push(i);
  w.version++;
}
