// Water moving on lakes: slow ripples over open water when zoomed in, and sparkles where the sun is high. A few frames a second at
// most (low-fi, and the screen only needs drawing again that often). Only looks. CONFIG.water.
//
// A screen can show thousands of sectors of water, so the ripples aren't drawn one by one each frame: they're painted into kept
// pictures of a few sectors each (blocks), painted again only when the ripples move on, and those are copied to the screen.

import type { Assets, Sprite } from '../engine/assets';
import { freeWhenIdle } from '../engine/idle';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { deltaX, MAP_H, MAP_W, tileIndex } from './grid';
import { noonX } from './sun';
import { isWater } from './terrain';
import type { World } from './world';

/** How often the water's look changes (0 = none on screen last frame), for Game.ts's frameSignature. */
let waterFps = 0;
export function waterSignature(w: World): number {
  return waterFps ? Math.floor(w.time * waterFps) : 0;
}

/** Lake tiles with lake all round them (open water, away from any shore). Worked out once per map. */
const openWaters = new WeakMap<Uint8Array, Uint8Array>();
function openWater(terrain: Uint8Array): Uint8Array {
  let open = openWaters.get(terrain);
  if (open) return open;
  open = new Uint8Array(terrain.length);
  for (let ty = 1; ty < MAP_H - 1; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1 && all; dx++) all = isWater(terrain[tileIndex(tx + dx, ty + dy)]);
      if (all) open[ty * MAP_W + tx] = 1;
    }
  openWaters.set(terrain, open);
  return open;
}

/** A steady "random" number for a tile, so its look doesn't change each time it's drawn. */
function tileHash(tx: number, ty: number): number {
  let h = Math.imul(tx, 374761393) + Math.imul(ty, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Which of the ripples' pictures a tile shows: one of a few looks, each with 4 pictures it goes through. */
const rippleAt = (h: number, looks: number, step: number) => (h % looks) * 4 + ((step + (h >>> 8)) % 4);

// ---------- The kept blocks ----------

/** Tiles across a block (the map is a whole number of them wide). */
const BLOCK = 8;
interface Block {
  ctx: CanvasRenderingContext2D;
  /** The ripples' step it was last painted at. */
  step: number;
  /** The last frame it was on screen. */
  used: number;
}
/** By place on the map. null: no open water there. */
const blocks = new Map<number, Block | null>();
/** What they're all made for: another scale or map starts over. */
let madeFor: { scale: number; open: Uint8Array } | null = null;
/** The ripples' pictures side by side, at that scale. */
let small: HTMLCanvasElement | null = null;
let frame = 0;
function forget() {
  blocks.clear();
  madeFor = null;
  small = null;
}
const usedBlocks = freeWhenIdle(forget);

function smallRipples(ripples: Sprite, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size * ripples.frames.length;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = size < ripples.frames[0].w;
  ripples.frames.forEach((f, i) => ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, i * size, 0, size, size));
  return c;
}

/** The ripples of block (bx, by) at this step (null: none there: no open water, or it's all frozen). `ice`: where there's ice now, which lies still. */
function rippleBlock(bx: number, by: number, step: number, looks: number, scale: number, open: Uint8Array, ice: Uint8Array): HTMLCanvasElement | null {
  const key = by * MAP_W + bx;
  let block = blocks.get(key);
  if (block === null) return null;
  if (block && block.step === step) {
    block.used = frame;
    return block.ctx.canvas;
  }
  const px = CONFIG.map.tileSize * scale;
  const size = small!.height;
  let water = false;
  for (let j = 0; j < BLOCK; j++)
    for (let i = 0; i < BLOCK; i++) {
      const tx = bx * BLOCK + i;
      const ty = by * BLOCK + j;
      if (ty >= MAP_H || !open[ty * MAP_W + tx]) continue;
      water = true;
      if (ice[ty * MAP_W + tx]) continue;
      if (!block) {
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.canvas.width = ctx.canvas.height = Math.ceil(BLOCK * px) + 1;
        blocks.set(key, (block = { ctx, step, used: frame }));
      } else if (block.step !== step) {
        block.ctx.clearRect(0, 0, block.ctx.canvas.width, block.ctx.canvas.height);
        block.step = step;
      }
      block.ctx.drawImage(small!, rippleAt(tileHash(tx, ty), looks, step) * size, 0, size, size, Math.round(i * px), Math.round(j * px), size, size);
    }
  // (Frozen over since it was painted: let go of. No open water at all: never looked at again.)
  if (!block || block.step !== step) {
    if (water) blocks.delete(key);
    else blocks.set(key, null);
    return null;
  }
  block.used = frame;
  return block.ctx.canvas;
}

// ---------- Drawing ----------

export function drawWater(r: PixelRenderer, assets: Assets, w: World, copies: number[]) {
  const cfg = CONFIG.water;
  const ts = CONFIG.map.tileSize;
  waterFps = 0;
  const scale = r.worldScale;
  if (scale * ts < cfg.minTilePx) return;
  const ripples = assets.get('terrain.water');
  const sparkle = assets.get('terrain.sparkle');
  const looks = Math.floor(ripples.frames.length / 4);
  const open = openWater(w.terrain);
  const v = r.view;
  const noon = noonX(w.dayPhase);
  const step = Math.floor(w.time * cfg.rippleFps);
  // (While the zoom is moving, the scale is new each frame: nothing to keep yet.)
  const keep = looks > 0 && r.settled;
  if (keep) {
    usedBlocks();
    frame++;
    if (madeFor?.scale !== scale || madeFor.open !== open) {
      forget();
      madeFor = { scale, open };
      small = smallRipples(ripples, Math.round(ts * scale));
    }
  }
  let sparkled = false;
  let drew = false;
  for (const off of copies) {
    const x0 = Math.max(0, Math.floor((v.x - off) / ts));
    const x1 = Math.min(MAP_W - 1, Math.floor((v.x + v.w - off) / ts));
    const y0 = Math.max(1, Math.floor(v.y / ts));
    const y1 = Math.min(MAP_H - 2, Math.floor((v.y + v.h) / ts));
    if (keep)
      for (let by = Math.floor(y0 / BLOCK); by <= Math.floor(y1 / BLOCK); by++)
        for (let bx = Math.floor(x0 / BLOCK); bx <= Math.floor(x1 / BLOCK); bx++) {
          const picture = rippleBlock(bx, by, step, looks, scale, open, w.ice);
          if (!picture) continue;
          drew = true;
          r.drawKept(picture, bx * BLOCK * ts + off, by * BLOCK * ts);
        }
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        if (!open[ty * MAP_W + tx] || w.ice[ty * MAP_W + tx]) continue;
        const sunny = Math.abs(deltaX(noon, tx)) < cfg.sparkleTiles;
        if (keep && !sunny) continue;
        const h = tileHash(tx, ty);
        const cx = tx * ts + ts / 2 + off;
        const cy = ty * ts + ts / 2;
        if (looks && !keep) {
          drew = true;
          r.drawSprite(onePiece(ripples, rippleAt(h, looks, step)), cx, cy);
        }
        // Sunlight glinting off the water, near noon only.
        if (sunny && (h >>> 16) / 65536 < cfg.sparkleShare) {
          sparkled = true;
          r.drawSprite(sparkle, cx + ((h >>> 4) % 20) - 10, cy + ((h >>> 12) % 20) - 10, 0, w.time + (h % 97) / 12);
        }
      }
  }
  // (Blocks that have left the screen: let go of.)
  if (keep) for (const [key, block] of blocks) if (block && block.used !== frame) blocks.delete(key);
  waterFps = sparkled ? sparkle.fps : drew ? cfg.rippleFps : 0;
}

/** One frame of a sheet as a sprite of its own (made once, then kept). */
const pieces = new Map<Sprite, Sprite[]>();
function onePiece(sheet: Sprite, i: number): Sprite {
  let list = pieces.get(sheet);
  if (!list) pieces.set(sheet, (list = []));
  return (list[i] ??= { ...sheet, frames: [sheet.frames[i]] });
}
