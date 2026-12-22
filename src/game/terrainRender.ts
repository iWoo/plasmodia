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
// Speed: drawing 65,000 tiles every frame would be far too slow, so the surface is
// put together ahead of time:
//   - When the art loads, smaller copies of it are made (16, 8, 4 and 2 pixels per tile).
//   - When a map appears (new colony or a save loaded), pictures of the WHOLE map are
//     made at once, at 8, 4, 2 and 1 pixels per tile. Zoomed out, one of them is all that's
//     drawn (side by side when the view is wider than the map: it wraps).
//   - Closer in, the map is drawn in pictures of 16x16 tiles ("chunks") at 16 or 32 pixels
//     per tile, made when first needed and kept. Until a chunk is ready, the whole-map
//     picture shows in its place.
// Pictures are put together by copying pixels directly, which is much faster than drawing.

import type { Assets, Frame, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_PX_W, MAP_W, copiesInView, wrapX } from './grid';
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
const CHUNK = 16;
/** At most this many pixels of chunk pictures are kept (about 4 bytes each). */
const PIXEL_BUDGET = 24_000_000;
/** Milliseconds per frame that may be spent making chunks (at least one is made each frame). */
const TIME_BUDGET = 5;

/** Pixels of art (red, green, blue, alpha), at one size. */
interface Pixels {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}
/** One piece of art at every size: pixels per tile -> pixels. */
type Sizes = Map<number, Pixels>;

interface Chunk {
  sprite: Sprite;
  pixels: number;
  usedFrame: number;
}

/** The art at every size (made again only if the art changes). */
let art: { key: Frame[]; ground: Sizes; groundCount: number; layers: Sizes[] } | null = null;
/** Pictures of the current map. */
let map: { terrain: Uint8Array; whole8: Sprite; whole4: Sprite; whole2: Sprite; whole1: Sprite } | null = null;
const chunks = new Map<string, Chunk>();
let pixelsKept = 0;
let frameNo = 0;

export function drawTerrain(r: PixelRenderer, assets: Assets, w: World) {
  const ts = CONFIG.map.tileSize;
  prepareArt(assets);
  if (map?.terrain !== w.terrain) prepareMap(w.terrain);
  const m = map!;
  frameNo++;

  const ws = r.worldScale;
  // Screen (buffer) pixels each tile covers: the smallest picture that still has enough detail.
  const need = ts * ws;
  if (need <= 8) {
    drawWhole(r, need <= 1 ? m.whole1 : need <= 2 ? m.whole2 : need <= 4 ? m.whole4 : m.whole8);
    return;
  }
  const p = need <= 16 ? 16 : ts;
  const span = CHUNK * ts;
  const v = r.view;
  // Left-right, chunks carry on past the edges (the map wraps); up-down they stop.
  const cx0 = Math.floor(v.x / span);
  const cx1 = Math.floor((v.x + v.w) / span);
  const cy0 = Math.max(0, Math.floor(v.y / span));
  const cy1 = Math.min(MAP_H / CHUNK - 1, Math.floor((v.y + v.h) / span));
  const started = performance.now();
  let made = 0;
  let missing = false;

  const ready: [Chunk, number, number][] = [];
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const real = wrapX(cx, MAP_W / CHUNK);
      const key = `${real},${cy},${p}`;
      let chunk = chunks.get(key);
      if (!chunk && (made === 0 || performance.now() - started < TIME_BUDGET)) {
        chunk = makeChunk(m.terrain, real, cy, p);
        chunks.set(key, chunk);
        pixelsKept += chunk.pixels;
        made++;
      }
      if (chunk) ready.push([chunk, cx, cy]);
      else missing = true;
    }
  // Chunks not made yet: the whole-map picture shows through until they are.
  if (missing) drawWhole(r, m.whole8);
  // (Drawn where they are on screen: cx can be past the edge, on a copy of the map.)
  for (const [chunk, cx, cy] of ready) {
    chunk.usedFrame = frameNo;
    const f = chunk.sprite.frames[0];
    // Below full size, positions round to whole pixels, so each chunk is drawn 1 pixel bigger: no gaps between them.
    const drawn = ws * span + (ws < 1 ? 1 : 0);
    r.drawSprite(chunk.sprite, cx * span, cy * span, 0, 0, 1, false, drawn / (ws * f.w));
  }
  forgetOld();
}

/** The whole-map picture, once for each copy of the map on screen (it wraps left-right). */
function drawWhole(r: PixelRenderer, whole: Sprite) {
  const v = r.view;
  for (const x of copiesInView(v.x, v.w)) r.drawSprite(whole, x, 0, 0, 0, 1, false, MAP_PX_W / whole.frames[0].w);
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

// ---------- Getting ready ----------

/** Reads the terrain art and makes its smaller copies (only when the art is new). */
function prepareArt(assets: Assets) {
  const ts = CONFIG.map.tileSize;
  const groundFrames = assets.get('terrain.ground').frames;
  const sheets = LAYERS.map((l) => assets.get(l.sprite).frames[0]);
  const key = [...groundFrames, ...sheets];
  if (art && art.key.length === key.length && art.key.every((f, i) => f === key[i])) return;

  // All the ground variations side by side.
  const strip = document.createElement('canvas');
  strip.width = ts * groundFrames.length;
  strip.height = ts;
  const sctx = strip.getContext('2d')!;
  groundFrames.forEach((f, i) => sctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, i * ts, 0, ts, ts));
  art = {
    key,
    ground: allSizes(sctx.getImageData(0, 0, strip.width, strip.height)),
    groundCount: groundFrames.length,
    layers: sheets.map((f) => {
      const c = document.createElement('canvas');
      c.width = ts * 4;
      c.height = ts * 3;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(f.image, f.sx, f.sy, c.width, c.height, 0, 0, c.width, c.height);
      return allSizes(ctx.getImageData(0, 0, c.width, c.height));
    }),
  };
  // The map pictures were made from the old art.
  map = null;
  chunks.clear();
  pixelsKept = 0;
}

/** The art at full size, then halved again and again down to 2 pixels per tile. */
function allSizes(full: ImageData): Sizes {
  const sizes: Sizes = new Map();
  let p = CONFIG.map.tileSize;
  let px: Pixels = { data: full.data, w: full.width, h: full.height };
  sizes.set(p, px);
  while (p > 2) {
    px = halve(px);
    p /= 2;
    sizes.set(p, px);
  }
  return sizes;
}

/** Half the size: each new pixel is the average of 4 (weighted by how solid each is, so edges don't go dark). */
function halve(src: Pixels): Pixels {
  const w = src.w >> 1;
  const h = src.h >> 1;
  const out = new Uint8ClampedArray(w * h * 4);
  const s = src.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((y * 2 + dy) * src.w + x * 2 + dx) * 4;
        const al = s[i + 3];
        r += s[i] * al;
        g += s[i + 1] * al;
        b += s[i + 2] * al;
        a += al;
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
      }
      out[o + 3] = a / 4;
    }
  return { data: out, w, h };
}

/** Makes the two whole-map pictures for a new map. */
function prepareMap(terrain: Uint8Array) {
  const whole8 = toSprite(compose(terrain, 8, 0, 0, MAP_W, MAP_H));
  const whole4 = toSprite(compose(terrain, 4, 0, 0, MAP_W, MAP_H));
  const two = compose(terrain, 2, 0, 0, MAP_W, MAP_H);
  const whole2 = toSprite(two);
  // 1 pixel per tile: quarters can't be half a pixel, so it's the 2-pixel picture halved.
  const one = halve({ data: two.data, w: two.width, h: two.height });
  const whole1 = toSprite(new ImageData(one.data, one.w, one.h));
  map = { terrain, whole8, whole4, whole2, whole1 };
  chunks.clear();
  pixelsKept = 0;
}

function makeChunk(terrain: Uint8Array, cx: number, cy: number, p: number): Chunk {
  const sprite = toSprite(compose(terrain, p, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK));
  const f = sprite.frames[0];
  return { sprite, pixels: f.w * f.h, usedFrame: frameNo };
}

function toSprite(img: ImageData): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext('2d')!.putImageData(img, 0, 0);
  return { frames: [{ image: canvas, sx: 0, sy: 0, w: canvas.width, h: canvas.height }], fps: 0, loop: true, anchorX: 0, anchorY: 0 };
}

// ---------- Putting tiles together ----------

/** A picture of `tw` x `th` tiles from (tx0, ty0), at `p` pixels per tile. */
function compose(terrain: Uint8Array, p: number, tx0: number, ty0: number, tw: number, th: number): ImageData {
  const a = art!;
  const half = p / 2;
  const tx1 = Math.min(MAP_W, tx0 + tw);
  const ty1 = Math.min(MAP_H, ty0 + th);
  const out = new ImageData(tw * p, th * p);
  const kindAt = (x: number, y: number) =>
    // Left-right the map wraps. Above and below it counts as more of the same, so masses run off the edge instead of stopping short.
    y < 0 || y >= MAP_H ? -1 : terrain[y * MAP_W + wrapX(x)];

  // Plain ground everywhere first: one of its variations per tile, picked at random (but always the same for a tile).
  const ground = a.ground.get(p)!;
  for (let ty = ty0; ty < ty1; ty++)
    for (let tx = tx0; tx < tx1; tx++)
      copy(ground, (hash(tx, ty) % a.groundCount) * p, 0, out, (tx - tx0) * p, (ty - ty0) * p, p, false);

  LAYERS.forEach((layer, li) => {
    const sheet = a.layers[li].get(p)!;
    const joined = (x: number, y: number) => {
      const k = kindAt(x, y);
      return k === -1 || layer.joins.includes(k);
    };
    for (let ty = ty0; ty < ty1; ty++)
      for (let tx = tx0; tx < tx1; tx++) {
        if (terrain[ty * MAP_W + tx] !== layer.kind) continue;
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
            copy(sheet, col * p + qx, row * p + qy, out, (tx - tx0) * p + qx, (ty - ty0) * p + qy, half, true);
          }
      }
  });
  return out;
}

/** Copies an n x n square of pixels; `blend`: see-through pixels mix with what's already there. */
function copy(src: Pixels, sx: number, sy: number, dst: ImageData, dx: number, dy: number, n: number, blend: boolean) {
  const s = src.data;
  const d = dst.data;
  for (let y = 0; y < n; y++) {
    let si = ((sy + y) * src.w + sx) * 4;
    let di = ((dy + y) * dst.width + dx) * 4;
    for (let x = 0; x < n; x++, si += 4, di += 4) {
      const al = s[si + 3];
      if (!blend || al === 255) {
        d[di] = s[si];
        d[di + 1] = s[si + 1];
        d[di + 2] = s[si + 2];
        d[di + 3] = 255;
      } else if (al > 0) {
        const k = al / 255;
        d[di] += (s[si] - d[di]) * k;
        d[di + 1] += (s[si + 1] - d[di + 1]) * k;
        d[di + 2] += (s[si + 2] - d[di + 2]) * k;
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
