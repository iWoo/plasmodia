// Draws the planet's surface: ground, dust, riverbeds, lakes and mountains.
//
// Joined-up masses: each terrain kind has a sheet of art (see "Terrain sheets" in
// docs/design.md), 4 tiles wide and 3 tall:
//   columns 0-2: a 3x3 mass (corners, sides and middle)
//   column 3:    row 0 = inner corners (a middle tile with a notch in each corner),
//                rows 1-2 = two more middle tiles, for variety.
// Every map tile is drawn as four quarters. Each quarter picks its piece from the
// neighbours on its side, so any shape of mass gets proper edges and corners.
//
// Drawing 65,000 tiles every frame would be slow, so the surface is drawn into
// pictures of 16x16 tiles ("chunks"), made when first needed and kept. Zoomed out,
// smaller copies are made instead, to save memory.

import type { Assets, Frame, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { TERRAIN } from './terrain';
import type { World } from './world';

/** The joined-up kinds, in the order they're drawn (later ones on top), with the kinds each joins up with. */
const LAYERS: { kind: number; sprite: string; joins: number[] }[] = [
  { kind: TERRAIN.dust, sprite: 'terrain.dust', joins: [TERRAIN.dust] },
  // Riverbeds run into lakes (the lake is drawn over the end).
  { kind: TERRAIN.riverbed, sprite: 'terrain.riverbed', joins: [TERRAIN.riverbed, TERRAIN.lake] },
  { kind: TERRAIN.lake, sprite: 'terrain.lake', joins: [TERRAIN.lake] },
  { kind: TERRAIN.mountain, sprite: 'terrain.mountain', joins: [TERRAIN.mountain] },
];
/** Shown while a chunk is still being made. */
const PLAIN_GROUND = '#2b2027';
const CHUNK = 16;
/** At most this many pixels of chunk pictures are kept (about 4 bytes each). */
const PIXEL_BUDGET = 20_000_000;
/** Milliseconds per frame that may be spent making chunks (at least one is made each frame). */
const TIME_BUDGET = 6;

interface Chunk {
  sprite: Sprite;
  pixels: number;
  usedFrame: number;
}

let source: { terrain: Uint8Array; ground: Sprite } | null = null;
const chunks = new Map<string, Chunk>();
let pixelsKept = 0;
let frameNo = 0;

export function drawTerrain(r: PixelRenderer, assets: Assets, w: World) {
  const ts = CONFIG.map.tileSize;
  const size = CONFIG.map.size;
  const ground = assets.get('terrain.ground');
  // A new map (new colony, or a save loaded) or new art: start again.
  if (source?.terrain !== w.terrain || source.ground !== ground) {
    chunks.clear();
    pixelsKept = 0;
    source = { terrain: w.terrain, ground };
  }
  frameNo++;

  const ws = r.worldScale;
  // Copies at 1, 1/2, 1/4... size: the smallest that still has a pixel for every screen pixel.
  const res = ws >= 1 ? 1 : 2 ** Math.max(-5, Math.ceil(Math.log2(ws)));
  const span = CHUNK * ts;
  const v = r.view;
  const cx0 = Math.max(0, Math.floor(v.x / span));
  const cy0 = Math.max(0, Math.floor(v.y / span));
  const cx1 = Math.min(Math.ceil(size / CHUNK) - 1, Math.floor((v.x + v.w) / span));
  const cy1 = Math.min(Math.ceil(size / CHUNK) - 1, Math.floor((v.y + v.h) / span));
  const started = performance.now();
  let made = 0;

  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const key = `${cx},${cy},${res}`;
      let chunk = chunks.get(key);
      if (!chunk && (made === 0 || performance.now() - started < TIME_BUDGET)) {
        chunk = makeChunk(assets, w.terrain, cx, cy, res);
        chunks.set(key, chunk);
        pixelsKept += chunk.pixels;
        made++;
      }
      // Not made yet: a copy at another size will do for now, or plain ground.
      chunk ??= anyCopy(cx, cy);
      const x = cx * span;
      const y = cy * span;
      if (!chunk) {
        r.fillRect(x, y, span, span, PLAIN_GROUND);
        continue;
      }
      chunk.usedFrame = frameNo;
      const f = chunk.sprite.frames[0];
      // Zoomed out, positions round to whole pixels, so each chunk is drawn 1 pixel bigger: no gaps between them.
      const drawn = ws * span + (ws < 1 ? 1 : 0);
      r.drawSprite(chunk.sprite, x, y, 0, 0, 1, false, drawn / (ws * f.w));
    }
  forgetOld();
}

function anyCopy(cx: number, cy: number): Chunk | undefined {
  for (let k = 0; k <= 5; k++) {
    const c = chunks.get(`${cx},${cy},${2 ** -k}`);
    if (c) return c;
  }
  return undefined;
}

/** Drops the longest-unused chunks while over the memory budget (never ones on screen now). */
function forgetOld() {
  if (pixelsKept <= PIXEL_BUDGET) return;
  const old = [...chunks].filter(([, c]) => c.usedFrame !== frameNo).sort((a, b) => a[1].usedFrame - b[1].usedFrame);
  for (const [key, c] of old) {
    if (pixelsKept <= PIXEL_BUDGET) break;
    chunks.delete(key);
    pixelsKept -= c.pixels;
  }
}

function makeChunk(assets: Assets, terrain: Uint8Array, cx: number, cy: number, res: number): Chunk {
  const ts = CONFIG.map.tileSize;
  const span = CHUNK * ts;
  let canvas = document.createElement('canvas');
  canvas.width = canvas.height = span;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  drawTiles(ctx, assets, terrain, cx * CHUNK, cy * CHUNK);
  // Smaller copies: halve again and again (smoothly), which looks better than shrinking in one go.
  for (let s = 1; s > res; s /= 2) canvas = halve(canvas);
  return {
    sprite: { frames: [{ image: canvas, sx: 0, sy: 0, w: canvas.width, h: canvas.height }], fps: 0, loop: true, anchorX: 0, anchorY: 0 },
    pixels: canvas.width * canvas.height,
    usedFrame: frameNo,
  };
}

function halve(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, src.width / 2);
  c.height = Math.max(1, src.height / 2);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Draws the 16x16 tiles starting at (tx0, ty0) into a chunk picture. */
function drawTiles(ctx: CanvasRenderingContext2D, assets: Assets, terrain: Uint8Array, tx0: number, ty0: number) {
  const ts = CONFIG.map.tileSize;
  const half = ts / 2;
  const size = CONFIG.map.size;
  const kindAt = (x: number, y: number) =>
    // Off the map counts as more of the same, so masses run off the edge instead of stopping short.
    x < 0 || y < 0 || x >= size || y >= size ? -1 : terrain[y * size + x];
  const tx1 = Math.min(size, tx0 + CHUNK);
  const ty1 = Math.min(size, ty0 + CHUNK);

  // Plain ground everywhere first: one of its variations per tile, picked at random (but always the same for a tile).
  const ground = assets.get('terrain.ground');
  for (let ty = ty0; ty < ty1; ty++)
    for (let tx = tx0; tx < tx1; tx++) {
      const f = ground.frames[hash(tx, ty) % ground.frames.length];
      ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, (tx - tx0) * ts, (ty - ty0) * ts, ts, ts);
    }

  for (const layer of LAYERS) {
    const sheet: Frame = assets.get(layer.sprite).frames[0];
    const joined = (x: number, y: number) => {
      const k = kindAt(x, y);
      return k === -1 || layer.joins.includes(k);
    };
    for (let ty = ty0; ty < ty1; ty++)
      for (let tx = tx0; tx < tx1; tx++) {
        if (terrain[ty * size + tx] !== layer.kind) continue;
        // A tile surrounded on all 8 sides uses one of the middle tiles whole, for variety.
        let full = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) full &&= joined(tx + dx, ty + dy);
        for (const sy of [-1, 1])
          for (const sx of [-1, 1]) {
            const side = joined(tx + sx, ty);
            const upDown = joined(tx, ty + sy);
            const corner = joined(tx + sx, ty + sy);
            let col: number;
            let row: number;
            if (!side && !upDown) [col, row] = [sx < 0 ? 0 : 2, sy < 0 ? 0 : 2]; // outer corner
            else if (side && !upDown) [col, row] = [1, sy < 0 ? 0 : 2]; // top or bottom edge
            else if (!side && upDown) [col, row] = [sx < 0 ? 0 : 2, 1]; // left or right edge
            else if (!corner) [col, row] = [3, 0]; // inner corner
            else if (full) [col, row] = [[1, 3, 3][hash(tx, ty) % 3], [1, 1, 2][hash(tx, ty) % 3]]; // a middle tile
            else [col, row] = [1, 1];
            const qx = sx < 0 ? 0 : half;
            const qy = sy < 0 ? 0 : half;
            ctx.drawImage(
              sheet.image,
              sheet.sx + col * ts + qx,
              sheet.sy + row * ts + qy,
              half,
              half,
              (tx - tx0) * ts + qx,
              (ty - ty0) * ts + qy,
              half,
              half,
            );
          }
      }
  }
}

/** A tile's own fixed random number. */
function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
