// How the ice and snow look (the rules are in ice.ts). Kept simple: from high above, ice has
// little detail. (On lakes it has a look of its own: lakeIce.ts.) Snow where it forms (on the peaks and toward the poles), bluer-grey glacier
// ice where it has flowed down into the valleys, and meltwater pools where it melted, in pale
// then deep blue. Edges are soft and a little ragged (like the slime's), slopes facing away
// from the light are shaded, in a few flat tones like pixel art.
//
// - Close up (8, 16 and 32 pixels per tile) it's painted into the terrain pictures
//   (terrainRender.ts), which are made again where it changes.
// - Zoomed out and on the globe: one colour per tile (iceColour, for landFar.ts and globeRender.ts).

import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { ICE_BLOCK, ICE_WANT, iceMargin, iceWant } from './ice';
import { lakeDiffers, lakeGrid, lakeIceColour, lakePainter, type LakeGrid } from './lakeIce';
import type { Pixels } from './terrainPixels';
import type { World } from './world';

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
  // (A whole number of cells round the planet, so there's no line where the map wraps.)
  const period = Math.round(MAP_W / cell);
  const u = (x * period) / MAP_W;
  const v = y / cell;
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const fx = u - x0;
  const fy = v - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const h = (ix: number, iy: number) => hash(((ix % period) + period) % period, iy, seed);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

/** The colour of the ice on one tile, zoomed out and on the globe (snow, glacier, a lake's or a pool), or null. r, g, b: what's under it. */
export function iceColour(w: World, i: number, r: number, g: number, b: number): [number, number, number] | null {
  const look = CONFIG.ice.look;
  if (w.ice[i]) return lakeIceColour(w, i, r, g, b) ?? rgbOf(iceWant(i) === ICE_WANT.snow || iceMargin(i) > 0 ? look.snow : look.glacier);
  if (w.pools[i]) return rgbOf(look.pool);
  return null;
}

const scratch = document.createElement('canvas');
const scratchCtx = scratch.getContext('2d')!;

/** The ice on a block of tiles and one tile more each side, as it was when this was made: ice, pools, how snowy (1) or glacier (0), and its slope toward the light (height steps). */
export interface IceGrid {
  ice: Float32Array;
  pool: Float32Array;
  snowy: Float32Array;
  slope: Float32Array;
  /** The ice on lakes (null: none). */
  lake: LakeGrid | null;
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
  const slope = new Float32Array(G * G);
  let any = false;
  for (let j = 0; j < G; j++) {
    const ty = Math.min(MAP_H - 1, Math.max(0, ty0 + j - 1));
    for (let i = 0; i < G; i++) {
      const t = ty * MAP_W + wrapX(tx0 + i - 1);
      const k = j * G + i;
      ice[k] = w.ice[t];
      pool[k] = w.pools[t];
      snowy[k] = iceWant(t) === ICE_WANT.snow || iceMargin(t) > 0 ? 1 : 0;
      // The light comes from the top left. (Worked out here, from the map: the tiles round the block need theirs too, or its edges show.)
      const row = ty * MAP_W;
      const x = tx0 + i - 1;
      slope[k] = (w.height[row + wrapX(x - 1)] - w.height[row + wrapX(x + 1)] + w.height[Math.max(0, ty - 1) * MAP_W + wrapX(x)] - w.height[Math.min(MAP_H - 1, ty + 1) * MAP_W + wrapX(x)]) / 4;
      if (i > 0 && j > 0 && i <= B && j <= B && (w.ice[t] || w.pools[t])) any = true;
    }
  }
  return { ice, pool, snowy, slope, lake: lakeGrid(w, tx0 - 1, ty0 - 1, G), any, look: lookNo };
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
          changed ||= from.ice[k] !== to.ice[k] || from.pool[k] !== to.pool[k] || lakeDiffers(from.lake, to.lake, k);
          icy ||= to.ice[k] > 0;
          snow ||= from.snowy[k] !== to.snowy[k];
        }
      if (changed || (icy && snow)) out[(j - 1) * B + i - 1] = 1;
    }
  return out;
}

/**
 * Paints the ice on a block of tiles (tx0, ty0, ICE_BLOCK square) at p pixels per tile into
 * ctx, with its top-left corner at (ox, oy). Nothing is painted where there's no ice. ground: the block's ground, without it.
 */
export function paintIce(ctx: CanvasRenderingContext2D, w: World, tx0: number, ty0: number, p: number, ground: Pixels, ox = 0, oy = 0, edges?: IceEdges) {
  paintIceArea(ctx, iceGrid(w, tx0, ty0), tx0, ty0, p, ox, oy, 0, 0, B, B, ground, edges);
}

/** The pixels on the lit edge of a block's lake ice (iceGlitter.ts), for each of its tiles that has any: across + down * the block's width in pixels. */
export type IceEdges = Map<number, number[]>;

/** The same, for only some of the block's tiles: tw x th of them from (ax, ay) in it (ground: only theirs too). edges: brought up to date for them. */
export function paintIceArea(ctx: CanvasRenderingContext2D, grid: IceGrid, tx0: number, ty0: number, p: number, ox: number, oy: number, ax: number, ay: number, tw: number, th: number, ground: Pixels, edges?: IceEdges) {
  if (edges) for (let y = ay; y < ay + th; y++) for (let x = ax; x < ax + tw; x++) edges.delete(y * B + x);
  if (!grid.any) return;
  const look = CONFIG.ice.look;
  const { ice, pool, snowy, slope } = grid;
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
  const lake = grid.lake && lakePainter(grid.lake, G, tx0, ty0, p, ax, ay, tw, th);
  const under = ground.data;
  const pack = (r: number, g: number, b: number) => ((255 << 24) | (Math.max(0, Math.min(255, Math.round(b))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(r)))) >>> 0;
  // How much ice there is (0.5 and up: it's ice), for each pixel and one more each side, so a lake's edge knows what's beside it.
  const E = W + 2;
  const amount = new Float32Array(E * (H + 2));
  for (let y = -1; y <= H; y++) {
    const v = ay + (y + 0.5) / p;
    const j0 = Math.floor(v - 0.5);
    const wy = v - 0.5 - j0;
    for (let x = -1; x <= W; x++) {
      const u = ax + (x + 0.5) / p;
      const i0 = Math.floor(u - 0.5);
      const wx = u - 0.5 - i0;
      const a = (j0 + 1) * G + i0 + 1;
      const top = ice[a] + (ice[a + 1] - ice[a]) * wx;
      const bot = ice[a + G] + (ice[a + G + 1] - ice[a + G]) * wx;
      let c = top + (bot - top) * wy;
      if (c > 0 && c < 1) c += (noise(tx0 + u, ty0 + v, 0.6, 5) - 0.5) * look.roughness + (noise(tx0 + u, ty0 + v, 0.2, 9) - 0.5) * look.roughness * 0.4;
      amount[(y + 1) * E + x + 1] = c;
    }
  }
  /** Which way a pixel of ice has none beside it: 1 toward the light (up, left), -1 away from it, 0 neither (or both). */
  const facing = (e: number) => Math.sign(+(amount[e - E] < 0.5) + +(amount[e - 1] < 0.5) - +(amount[e + E] < 0.5) - +(amount[e + 1] < 0.5));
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
      const e = (y + 1) * E + x + 1;
      const c = amount[e];
      const k = y * W + x;
      if (c >= 0.5) {
        if (lake && lake.at(u, v, a, wx, wy, under[k * 4], under[k * 4 + 1], under[k * 4 + 2], facing(e))) {
          const [r, g, b] = lake.colour;
          out[k] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
          if (edges && lake.edge.lit) {
            const tile = Math.floor(v) * B + Math.floor(u);
            const at = (ay * p + y) * B * p + ax * p + x;
            const here = edges.get(tile);
            if (here) here.push(at);
            else edges.set(tile, [at]);
          }
          continue;
        }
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

/** The look settings changed (Look settings → Ice): everything with ice on it is painted again. */
export function iceLookChanged(w: World) {
  lookNo++;
  for (let i = 0; i < w.ice.length; i++) if (w.ice[i] || w.pools[i]) w.changed.push(i);
  w.version++;
}
