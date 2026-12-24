// Draws the planet's surface (height levels of land, water and mountain; ice, rivers, riverbeds), and close up the
// things that rarely change on it too: buildings and slime. How the terrain pieces join up
// is in terrainPixels.ts.
//
// Speed: drawing tens of thousands of tiles every frame would be far too slow, so
// pictures are put together ahead of time and kept:
//   - When the art loads, smaller copies of it are made (16, 8, 4 and 2 pixels per tile).
//   - Zoomed far out (4 pixels per tile or less): one picture of the WHOLE map, at 2 or 1
//     pixels per tile, made in the background (jobs.ts) when a map appears. At 4 pixels per
//     tile it's in bands (CONFIG.memory.stripRows tall), each made in the background the first
//     time it's on screen and let go when unseen for a while, to save memory; until a band is
//     ready, the 2-pixel picture shows there. Drawn side by side when the view is wider than
//     the map (it wraps). Buildings and slime are drawn on top by render.ts.
//   - Closer in: pictures of 16x16 tiles ("chunks") at 8, 16 or 32 pixels per tile, made
//     when first needed and kept, with the buildings and slime already painted in. When
//     something on a chunk's tiles changes (World.changed), just that chunk is made again,
//     a piece at a time over several frames (the old picture shows until it's done). Chunks that
//     have changed keep a second picture (their base: ground and ice, nothing on it), so
//     that only the tiles whose ice changed need painting again.
//     Until a chunk is ready, the whole-map picture shows in its place.
//   - Old chunks are forgotten when over a memory budget (smaller on phones).

import type { Assets, Frame, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_PX_W, MAP_W, POLE_ROWS, copiesInView, wrapX } from './grid';
import { iceDifference, iceGrid, paintIce, paintIceArea, type IceGrid } from './iceRender';
import { mapStripJob, wholeMapJob } from './jobs';
import { slimeBlocksChanged } from './slimeRender';
import { LAYERS, artSizes, coldPass, compose, type ArtSizes, type Pixels, type TerrainArt } from './terrainPixels';
import type { World } from './world';

export const CHUNK = 16;
/**
 * At most this many pixels of chunk pictures are kept (4 bytes each): about 96 MB on a
 * computer, 32 MB on a phone or tablet (touch screen), where memory is tighter.
 */
const PIXEL_BUDGET = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 8_000_000 : 24_000_000;
/** Milliseconds per frame that may be spent making chunks (at least one is made each frame). */
const TIME_BUDGET = 5;
/** Of PIXEL_BUDGET, how much more may go on the chunks' bases. */
const BASE_SHARE = 0.4;
/** A chunk made again in full is done about this many pixels at a time (whole rows of tiles). */
const PIECE_PIXELS = 32768;
/** Things on a tile can stick out this many tiles past it (bigger art), so changes near a chunk's edge redo the next chunk too. */
export const OVERHANG = 2;

/** Paints the buildings and slime on tiles (tx0, ty0) to +CHUNK, at p pixels per tile (render.ts does this). */
export type PaintObjects = (ctx: CanvasRenderingContext2D, tx0: number, ty0: number, p: number) => void;

interface Chunk {
  sprite: Sprite;
  ctx: CanvasRenderingContext2D;
  pixels: number;
  usedFrame: number;
  /** Something on its tiles changed: make it again (the old picture shows until then). */
  dirty: boolean;
  /** Its ground and ice, and the ice that's painted on it (only for chunks that have changed). */
  base?: { ctx: CanvasRenderingContext2D; ice: IceGrid; used: number };
  /** Being made again: the areas of its base still to paint (tiles in the chunk: x, y, width, height). */
  todo?: Area[];
}
type Area = [x: number, y: number, w: number, h: number];

/** The art at every size (made again only if the art changes). */
let art: { key: Frame[]; full: TerrainArt; sizes: ArtSizes; id: number } | null = null;
let artCount = 0;
/** Pictures of the current map (null until the background job sends them). */
let map: {
  terrain: Uint8Array;
  height: Uint8Array;
  coldSeed: number;
  /** The 4-pixel bands made so far (by band number), and when each was last drawn (performance.now()). */
  strips: Map<number, { sprite: Sprite; used: number }>;
  /** Bands being made in the background. */
  asked: Set<number>;
  whole2: Sprite | null;
  whole1: Sprite | null;
  planet: Pixels | null;
} | null = null;
const chunks = new Map<string, Chunk>();
let pixelsKept = 0;
let basePixels = 0;
let frameNo = 0;

/** What drawTerrain did. */
export interface TerrainDrawn {
  /** Buildings and slime were drawn with it (in the chunks); false when zoomed far out. */
  objects: boolean;
  /** Something is still being made: draw again next frame, even if nothing else changed. */
  unfinished: boolean;
}

export function drawTerrain(r: PixelRenderer, assets: Assets, w: World, paint: PaintObjects): TerrainDrawn {
  const ts = CONFIG.map.tileSize;
  prepareArt(assets);
  if (map?.terrain !== w.terrain) prepareMap(w);
  const m = map!;
  frameNo++;
  markChanged(w);

  const ws = r.worldScale;
  // Screen (buffer) pixels each tile covers: the smallest picture that still has enough detail.
  const need = ts * ws;
  if (need <= 4) {
    if (need > 2) return { objects: false, unfinished: !drawStrips(r, m) };
    const whole = need <= 1 ? m.whole1 : m.whole2;
    if (whole) drawWhole(r, whole);
    forgetStrips(m);
    return { objects: false, unfinished: !whole };
  }
  const p = need <= 8 ? 8 : need <= 16 ? 16 : ts;
  const span = CHUNK * ts;
  const v = r.view;
  // Left-right, chunks carry on past the edges (the map wraps); up-down they stop.
  const cx0 = Math.floor(v.x / span);
  const cx1 = Math.floor((v.x + v.w) / span);
  const cy0 = Math.max(0, Math.floor(v.y / span));
  const cy1 = Math.min(MAP_H / CHUNK - 1, Math.floor((v.y + v.h) / span));
  const started = performance.now();
  let made = 0;
  let unfinished = false;
  const timeLeft = () => made === 0 || performance.now() - started < TIME_BUDGET;

  const ready: [Chunk, number, number][] = [];
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const real = wrapX(cx, MAP_W / CHUNK);
      const key = `${real},${cy},${p}`;
      let chunk = chunks.get(key);
      if (!chunk && timeLeft()) {
        chunk = makeChunk(w, real, cy, p, paint);
        chunks.set(key, chunk);
        made++;
      }
      while (chunk && (chunk.dirty || chunk.todo) && timeLeft()) {
        made++;
        // (Changed again already: that's for the next frame, so the others get their turn.)
        if (remakePiece(chunk, w, real, cy, p, paint)) break;
      }
      if (chunk) ready.push([chunk, cx, cy]);
      if (!chunk || chunk.dirty || chunk.todo) unfinished = true;
    }
  // Chunks not made yet: the whole-map picture shows through until they are.
  if (ready.length < (cx1 - cx0 + 1) * (cy1 - cy0 + 1)) drawStrips(r, m);
  else forgetStrips(m);
  // (Drawn where they are on screen: cx can be past the edge, on a copy of the map.)
  for (const [chunk, cx, cy] of ready) {
    chunk.usedFrame = frameNo;
    const f = chunk.sprite.frames[0];
    // Below full size, positions round to whole pixels, so each chunk is drawn 1 pixel bigger: no gaps between them.
    const drawn = ws * span + (ws < 1 ? 1 : 0);
    r.drawSprite(chunk.sprite, cx * span, cy * span, 0, 0, 1, false, drawn / (ws * f.w));
  }
  forgetOld();
  return { objects: true, unfinished };
}

/**
 * The whole planet's surface at 1 pixel per tile, polar regions included (GLOBE_H rows, for
 * the globe), once the background job has made it. Asks for it if it isn't being made yet.
 */
export function planetPixels(assets: Assets, w: World): Pixels | null {
  prepareArt(assets);
  if (map?.terrain !== w.terrain) prepareMap(w);
  return map!.planet;
}

/** Goes through the tiles that changed since last time and marks their chunks to be made again. */
export function markChanged(w: World) {
  if (!w.changed.length) return;
  const across = MAP_W / CHUNK;
  const marked = new Set<number>();
  for (const i of w.changed) {
    const tx = i % MAP_W;
    const ty = Math.floor(i / MAP_W);
    // The tile's chunk, and the next one over when the tile is near an edge.
    for (const dy of [-OVERHANG, 0, OVERHANG])
      for (const dx of [-OVERHANG, 0, OVERHANG]) {
        const y = ty + dy;
        if (y < 0 || y >= MAP_H) continue;
        marked.add(Math.floor(y / CHUNK) * across + Math.floor(wrapX(tx + dx) / CHUNK));
      }
  }
  w.changed.length = 0;
  slimeBlocksChanged(marked);
  for (const c of marked)
    for (const p of [8, 16, 32]) {
      const chunk = chunks.get(`${c % across},${Math.floor(c / across)},${p}`);
      if (chunk) chunk.dirty = true;
    }
}

/**
 * The close-up pictures (32 pixels per tile) round these tiles need making again: for the
 * slime's tubes, which change shape all along a patch as it grows (slimeRender.ts). The
 * farther-out pictures don't have the slime in them.
 */
export function markSlimeChunks(tiles: Iterable<number>) {
  const across = MAP_W / CHUNK;
  const seen = new Set<string>();
  for (const i of tiles) {
    const tx = i % MAP_W;
    const ty = Math.floor(i / MAP_W);
    for (const dy of [-OVERHANG, 0, OVERHANG])
      for (const dx of [-OVERHANG, 0, OVERHANG]) {
        const y = ty + dy;
        if (y < 0 || y >= MAP_H) continue;
        const key = `${Math.floor(wrapX(tx + dx) / CHUNK) % across},${Math.floor(y / CHUNK)},32`;
        if (seen.has(key)) continue;
        seen.add(key);
        const chunk = chunks.get(key);
        if (chunk) chunk.dirty = true;
      }
  }
}

/** Whether a close-up picture showing this tile (or its edges) is still waiting to be made again. */
export function chunkWaiting(tx: number, ty: number): boolean {
  for (const dy of [-1, 1])
    for (const dx of [-1, 1]) {
      const chunk = chunks.get(`${Math.floor(wrapX(tx + dx) / CHUNK)},${Math.floor((ty + dy) / CHUNK)},32`);
      if (chunk?.dirty || chunk?.todo) return true;
    }
  return false;
}

/**
 * The zoomed-out map at 4 pixels per tile: the bands on screen, asking for any not made yet
 * (the 2-pixel picture shows under them until they're ready). Returns whether all were there.
 */
function drawStrips(r: PixelRenderer, m: NonNullable<typeof map>): boolean {
  const rows = CONFIG.memory.stripRows;
  const span = rows * CONFIG.map.tileSize;
  const v = r.view;
  const s0 = Math.max(0, Math.floor(v.y / span));
  const s1 = Math.min(Math.ceil(MAP_H / rows) - 1, Math.floor((v.y + v.h) / span));
  const now = performance.now();
  let all = true;
  for (let s = s0; s <= s1; s++) if (!m.strips.has(s)) all = false;
  if (!all && m.whole2) drawWhole(r, m.whole2);
  for (let s = s0; s <= s1; s++) {
    const strip = m.strips.get(s);
    if (strip) {
      strip.used = now;
      drawWhole(r, strip.sprite, s * span);
    } else if (!m.asked.has(s)) {
      m.asked.add(s);
      // One row more than the band (except the last), so the next band covers the join: no gap between them.
      const row0 = s * rows;
      const n = Math.min(rows + 1, MAP_H - row0);
      void mapStripJob(art!.id, art!.full, m.terrain, m.height, m.coldSeed, row0, n).then((px) => {
        m.asked.delete(s);
        if (map !== m) return;
        m.strips.set(s, { sprite: toCanvasSprite(px).sprite, used: performance.now() });
      });
    }
  }
  forgetStrips(m, now);
  return all;
}

/** Lets go of bands not drawn for CONFIG.memory.stripIdleSeconds. */
function forgetStrips(m: NonNullable<typeof map>, now = performance.now()) {
  const limit = CONFIG.memory.stripIdleSeconds * 1000;
  for (const [s, strip] of m.strips)
    if (now - strip.used > limit) {
      (strip.sprite.frames[0].image as HTMLCanvasElement).width = 0;
      m.strips.delete(s);
    }
}

/** A whole-map-wide picture (at `y` game pixels down), once for each copy of the map on screen (it wraps left-right). */
function drawWhole(r: PixelRenderer, whole: Sprite, y = 0) {
  const v = r.view;
  const ws = r.worldScale;
  // Each copy 1 screen pixel wider, so where two copies meet (the map's wrap point) there's no faint gap.
  const scale = (MAP_PX_W * ws + 1) / (ws * whole.frames[0].w);
  for (const x of copiesInView(v.x, v.w)) r.drawSprite(whole, x, y, 0, 0, 1, false, scale);
}

/** Drops the longest-unused chunks while over the memory budget (never ones on screen now). */
function forgetOld() {
  if (pixelsKept <= PIXEL_BUDGET) return;
  const old = [...chunks].filter(([, c]) => c.usedFrame !== frameNo).sort((a, b) => a[1].usedFrame - b[1].usedFrame);
  for (const [key, c] of old) {
    if (pixelsKept <= PIXEL_BUDGET) break;
    chunks.delete(key);
    pixelsKept -= c.pixels;
    if (c.base) basePixels -= c.pixels;
  }
}

// ---------- Getting ready ----------

/** Reads the terrain art and makes its smaller copies (only when the art is new). */
function prepareArt(assets: Assets) {
  const ts = CONFIG.map.tileSize;
  const soil = assets.get('terrain.soil').frames[0];
  const rocks = assets.get('terrain.rocks').frames[0];
  const sheets = LAYERS.map((l) => assets.get(l.sprite).frames[0]);
  const mountain = assets.get('terrain.mountain').frames[0];
  const snow = assets.get('terrain.snow').frames[0];
  const craters = assets.get('terrain.craters').frames[0];
  const key = [soil, rocks, ...sheets, mountain, snow, craters];
  if (art && art.key.length === key.length && art.key.every((f, i) => f === key[i])) return;

  const full: TerrainArt = {
    soil: framePixels(soil),
    rocks: framePixels(rocks),
    mountain: sheetPixels(mountain),
    snow: sheetPixels(snow),
    layers: sheets.map(sheetPixels),
    craters: framePixels(craters),
  };
  art = { key, full, sizes: artSizes(full, ts), id: ++artCount };
  // The map pictures were made from the old art.
  map = null;
  chunks.clear();
  pixelsKept = basePixels = 0;
}

/** A terrain sheet's pixels (4 x 3 tiles). */
function sheetPixels(f: Frame): Pixels {
  const ts = CONFIG.map.tileSize;
  const c = document.createElement('canvas');
  c.width = ts * 4;
  c.height = ts * 3;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(f.image, f.sx, f.sy, c.width, c.height, 0, 0, c.width, c.height);
  return pixelsOf(ctx.getImageData(0, 0, c.width, c.height));
}

const pixelsOf = (img: ImageData): Pixels => ({ data: img.data, w: img.width, h: img.height });
function framePixels(f: Frame): Pixels {
  const c = document.createElement('canvas');
  c.width = f.w;
  c.height = f.h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, 0, 0, f.w, f.h);
  return pixelsOf(ctx.getImageData(0, 0, f.w, f.h));
}

/** A new map: asks the background worker for the whole-map pictures, and forgets the old chunks. */
function prepareMap(w: World) {
  const terrain = w.terrain;
  const m: NonNullable<typeof map> = { terrain, height: w.height, coldSeed: w.coldSeed, strips: new Map(), asked: new Set(), whole2: null, whole1: null, planet: null };
  map = m;
  chunks.clear();
  pixelsKept = basePixels = 0;
  void wholeMapJob(art!.full, terrain, w.poles, w.planetHeight, w.coldSeed).then((pics) => {
    // (Another map may have appeared while it was being made.)
    if (map !== m) return;
    m.whole2 = toCanvasSprite(pics.two).sprite;
    m.whole1 = toCanvasSprite(pics.one).sprite;
    m.planet = pics.globe;
  });
}

/** The ground on tw x th tiles from (tx0, ty0), with the cold on it, toward the poles. */
function ground(p: number, tx0: number, ty0: number, tw: number, th: number): Pixels {
  return coldPass(compose(art!.sizes, map!.terrain, map!.height, p, tx0, ty0, tw, th), tx0, ty0 + POLE_ROWS, p, map!.coldSeed);
}

/** Makes a new chunk's picture, all at once: terrain and ice first, then the slime on it. */
function makeChunk(w: World, cx: number, cy: number, p: number, paint: PaintObjects): Chunk {
  const px = ground(p, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
  const chunk: Chunk = { ...toCanvasSprite(px), pixels: px.w * px.h, usedFrame: frameNo, dirty: false };
  pixelsKept += chunk.pixels;
  paintIce(chunk.ctx, w, cx * CHUNK, cy * CHUNK, p);
  paint(chunk.ctx, cx * CHUNK, cy * CHUNK, p);
  return chunk;
}

/** Does the next piece of making a changed chunk again. True when it's done (and showing). */
function remakePiece(chunk: Chunk, w: World, cx: number, cy: number, p: number, paint: PaintObjects): boolean {
  const tx0 = cx * CHUNK;
  const ty0 = cy * CHUNK;
  if (!chunk.todo) {
    // Starting: which tiles' ice is different from what's on its base? (Without one: all of it.)
    chunk.dirty = false;
    const ice = iceGrid(w, tx0, ty0);
    if (chunk.base) {
      chunk.todo = areasOf(iceDifference(chunk.base.ice, ice), p);
      chunk.base.ice = ice;
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = CHUNK * p;
      chunk.base = { ctx: canvas.getContext('2d')!, ice, used: frameNo };
      basePixels += chunk.pixels;
      chunk.todo = areasOf(null, p);
    }
  }
  const base = chunk.base!;
  base.used = frameNo;
  const area = chunk.todo.pop();
  if (area) {
    const [x, y, tw, th] = area;
    putPixels(base.ctx, ground(p, tx0 + x, ty0 + y, tw, th), x * p, y * p);
    // (All from the ice as it was at the start, so the pieces fit together.)
    paintIceArea(base.ctx, base.ice, tx0, ty0, p, 0, 0, x, y, tw, th);
    return false;
  }
  chunk.ctx.drawImage(base.ctx.canvas, 0, 0);
  paint(chunk.ctx, tx0, ty0, p);
  chunk.todo = undefined;
  forgetBases();
  return true;
}

/** Splits the marked tiles of a chunk into areas to paint one at a time: strips along each row, or (most of them, or null: all) whole rows. */
function areasOf(marked: Uint8Array | null, p: number): Area[] {
  const out: Area[] = [];
  if (!marked || marked.reduce((n, v) => n + v, 0) > marked.length / 2) {
    const rows = Math.min(CHUNK, Math.max(1, Math.floor(PIECE_PIXELS / (CHUNK * p * p))));
    for (let y = 0; y < CHUNK; y += rows) out.push([0, y, CHUNK, Math.min(rows, CHUNK - y)]);
    return out;
  }
  for (let y = 0; y < CHUNK; y++)
    for (let x = 0; x < CHUNK; x++) {
      if (!marked[y * CHUNK + x]) continue;
      const from = x;
      while (x < CHUNK && marked[y * CHUNK + x]) x++;
      out.push([from, y, x - from, 1]);
    }
  return out;
}

/** Drops the longest-unused bases while over their budget (never ones being painted). */
function forgetBases() {
  const most = PIXEL_BUDGET * BASE_SHARE;
  if (basePixels <= most) return;
  const old = [...chunks.values()].filter((c) => c.base && !c.todo).sort((a, b) => a.base!.used - b.base!.used);
  for (const c of old) {
    if (basePixels <= most) break;
    c.base!.ctx.canvas.width = 0;
    c.base = undefined;
    basePixels -= c.pixels;
  }
}

function putPixels(ctx: CanvasRenderingContext2D, px: Pixels, x = 0, y = 0) {
  ctx.putImageData(new ImageData(px.data as Uint8ClampedArray<ArrayBuffer>, px.w, px.h), x, y);
}

function toCanvasSprite(px: Pixels): { sprite: Sprite; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = px.w;
  canvas.height = px.h;
  const ctx = canvas.getContext('2d')!;
  putPixels(ctx, px);
  const sprite: Sprite = { frames: [{ image: canvas, sx: 0, sy: 0, w: canvas.width, h: canvas.height }], fps: 0, loop: true, anchorX: 0, anchorY: 0 };
  return { sprite, ctx };
}
