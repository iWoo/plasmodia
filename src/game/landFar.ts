// The land zoomed out (4 and 8 pixels per tile in the zoom list): one small picture of the whole
// map, a pixel for each tile, enlarged with hard edges. Each tile has one flat colour from what it
// is, its height and its ice, with light and shade where the ground steps up or down. It takes
// about 1 MB and almost no time to draw, and when ice changes only those blocks are coloured again.
// (Closer in, terrainRender.ts draws the land in detail; this shows until its pictures are ready.)

import { coldAt, toPoleAt } from './cold';
import { CONFIG } from './config';
import { farChanged, forgetCells, type GroundView } from './farCells';
import { MAP_H, MAP_W, POLE_ROWS } from './grid';
import { ICE_BLOCK, takeIceChanges } from './ice';
import { iceColour } from './iceRender';
import { LEVEL, TERRAIN } from './terrain';
import { LAYERS, type Pixels } from './terrainPixels';
import { wetLook } from './waterLook';
import type { World } from './world';

type Colour = [number, number, number];
/** The frost toward the poles, and how strongly ice shows its slopes (shadow, light). */
const FROST: Colour = [122, 130, 146];
const ICE_SHADE = { shadow: 0.12, light: 0.05 };

interface FarLand {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  terrain: Uint8Array;
  ice: Uint8Array;
  settled: number;
  /** The settings it was coloured with. */
  look: string;
  /** How frosty each tile is (0 to 255). */
  frost: Uint8Array;
}
let far: FarLand | null = null;

function rgbOf(hex: string): Colour {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The usual colour of a piece of art (its solid pixels). */
function usual({ data }: Pixels): Colour {
  const sum: Colour = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] <= 200) continue;
    n++;
    for (let k = 0; k < 3; k++) sum[k] += data[i + k];
  }
  return [sum[0] / Math.max(1, n), sum[1] / Math.max(1, n), sum[2] / Math.max(1, n)];
}

function frostOf(w: World): Uint8Array {
  const out = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < out.length; i++) {
    const col = i % MAP_W;
    const row = Math.floor(i / MAP_W) + POLE_ROWS;
    // (Cheap check first: most of the planet is nowhere near the cold.)
    if (toPoleAt(col, row, w.coldSeed) >= -0.15) out[i] = Math.round(Math.min(1, coldAt(col, row, w.coldSeed).frost) * 255);
  }
  return out;
}

/** Colours a rectangle of tiles. `layers`: the art of rivers, riverbeds and dry lakes. */
function colour(f: FarLand, w: World, layers: Pixels[], x0: number, y0: number, tw: number, th: number) {
  const cfg = CONFIG.terrain;
  const { shade: dirt, tints } = wetLook(w);
  const waters = tints.map((tint) => tint(...rgbOf(cfg.colors.water)));
  const land = rgbOf(cfg.colors.land);
  const mountain = rgbOf(cfg.colors.mountain);
  const snow = rgbOf(cfg.colors.snow);
  const special = new Map(LAYERS.map((l, k) => [l.on[0], usual(layers[k])]));
  const river = special.get(TERRAIN.river);
  const rivers = river && tints.map((tint) => tint(...river));
  const height = w.height;
  /** For the ridges, water lies flat, one step below the land, however deep it is. */
  const top = (i: number) => Math.max(LEVEL.land - 1, height[i]);
  const img = f.ctx.createImageData(tw, th);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const tx = x0 + x;
      const i = (y0 + y) * MAP_W + tx;
      const e = height[i];
      const layer = special.get(w.terrain[i]);
      let c: Colour;
      let light = 1;
      if (rivers && layer === river) c = rivers[dirt(i)];
      else if (layer) c = layer;
      else if (e < LEVEL.land) {
        c = waters[dirt(i)];
        light += (e - 2) * cfg.stepShift.water;
      } else if (e < LEVEL.mountain) {
        c = land;
        light += (e - LEVEL.land - 2) * cfg.stepShift.land;
      } else {
        c = w.terrain[i] === TERRAIN.snow ? snow : mountain;
        light += (e - LEVEL.mountain - 2) * cfg.stepShift.mountain;
      }
      // (The frost is in the ground under the ice too.)
      const pale = f.frost[i] / 255;
      const under = (k: number) => c[k] * light + (FROST[k] - c[k] * light) * pale;
      const ice = iceColour(w, i, under(0), under(1), under(2));
      if (ice) {
        c = ice;
        light = 1;
      }
      // The light comes from the top left: higher than the ground that way is lit, lower is in shadow.
      let shade = 1;
      if (e >= LEVEL.land) {
        const up = y0 + y > 0 ? i - MAP_W : i;
        const left = tx > 0 ? i - 1 : i + MAP_W - 1;
        const slope = Math.max(-1, Math.min(1, (e * 2 - top(up) - top(left)) / 2));
        const { shadow, light: rim } = ice ? ICE_SHADE : { shadow: cfg.edgeShadow, light: cfg.edgeLight };
        shade += slope * (slope < 0 ? shadow : rim) * cfg.far.ridges;
      }
      const frost = ice ? 0 : pale;
      const o = (y * tw + x) * 4;
      for (let k = 0; k < 3; k++) img.data[o + k] = (c[k] * light + (FROST[k] - c[k] * light) * frost) * shade;
      img.data[o + 3] = 255;
    }
  f.ctx.putImageData(img, x0, y0);
}

/** The picture, up to date with the world (and the cells it's in told what changed: farCells.ts). */
export function updateFarLand(w: World, layers: Pixels[]): FarLand {
  const { colors, stepShift, edgeShadow, edgeLight, far: cfg } = CONFIG.terrain;
  const { snow, glacier, pool, lake } = CONFIG.ice.look;
  const look = JSON.stringify([colors, stepShift, edgeShadow, edgeLight, cfg.ridges, snow, glacier, pool, lake, wetLook(w).key]);
  const { blocks, settled } = takeIceChanges();
  if (!far || far.terrain !== w.terrain) {
    const canvas = far?.canvas ?? document.createElement('canvas');
    canvas.width = MAP_W;
    canvas.height = MAP_H;
    far = { canvas, ctx: canvas.getContext('2d')!, terrain: w.terrain, ice: w.ice, settled: -1, look, frost: frostOf(w) };
  }
  if (far.ice !== w.ice || far.settled !== settled || far.look !== look) {
    // All of it (a new planet or save, the ice settled at once, or new settings).
    far.ice = w.ice;
    far.settled = settled;
    far.look = look;
    colour(far, w, layers, 0, 0, MAP_W, MAP_H);
    forgetCells();
  } else {
    farChanged(blocks);
    const across = MAP_W / ICE_BLOCK;
    for (const b of blocks) colour(far, w, layers, (b % across) * ICE_BLOCK, Math.floor(b / across) * ICE_BLOCK, ICE_BLOCK, ICE_BLOCK);
  }
  return far;
}

/**
 * How much of the zoomed-out land shows (1 = only it, 0 = only the detailed land): it changes
 * with the zoom, so they fade into each other as it glides.
 */
export function farLandShown(r: Pick<GroundView, 'worldScale' | 'worldScaleForStep'>): number {
  const [all, none] = CONFIG.terrain.far.fade;
  // Pixels per tile the way the zoom list counts them, whatever the screen.
  const step = 1 / 8;
  const px = (r.worldScale / r.worldScaleForStep(step)) * step * CONFIG.map.tileSize;
  const t = Math.max(0, Math.min(1, (none - px) / Math.max(0.01, none - all)));
  return t > 0.999 ? 1 : t * t * (3 - 2 * t);
}

/** Draws it, on each copy of the map on screen (it wraps left-right). */
export function drawFarLand(r: GroundView, w: World, layers: Pixels[], copies: number[], alpha: number) {
  const { canvas } = updateFarLand(w, layers);
  const ts = CONFIG.map.tileSize;
  r.drawRaw((ctx) => {
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    for (const off of copies) {
      // (Edges on whole pixels, so neighbouring copies meet with no gap.)
      const a = r.toFrame(off, 0);
      const z = r.toFrame(off + MAP_W * ts, MAP_H * ts);
      const x = Math.round(a.x);
      const y = Math.round(a.y);
      ctx.drawImage(canvas, x, y, Math.round(z.x) - x, Math.round(z.y) - y);
    }
  });
}
