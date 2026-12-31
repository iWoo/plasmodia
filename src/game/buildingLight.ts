// Buildings in sunlight: the shadows they cast, soft highlights on their domes and glass that
// follow the sun, and glints of metal and glass around noon. Drawing only: where the sun is
// comes from sun.ts (sunAt). What each building has is in its config (`light`).
//
// Shadows are made from each building's own picture (its shape, filled dark), so new art
// gets matching shadows. Most buildings' shadows are their shape stretched from the
// building out along the sun's direction, as a solid thing standing up casts. Buildings up on
// a pole (solar panels) cast their shape moved away, joined back to the building by the pole's
// shadow. A tower's shadow is put together from its parts, each stretched from its own height. Each shadow shape is made once and kept (by building, direction and length).
//
// A shadow that falls on something higher (a higher terrace, or another building) moves back
// toward the building that casts it, as it would on a raised surface: the sun sits a bit north
// so this is mostly northward, and the higher the surface, the further it moves.
//
// Order (render.ts): terrain, then shadows on the ground, then the buildings, then shadows on
// buildings, highlights and glints, then night over it all.

import type { Assets, Frame, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG, type BuildingType, type Tower } from './config';
import { MAP_H, MAP_W, deltaX, tileIndex } from './grid';
import { noonX, steppedNoon, sunAt } from './sun';
import { defOf, type Building, type World } from './world';

/** A building on screen: which copy of the map it's on (x offset in game pixels). */
export interface Placed {
  b: Building;
  off: number;
}

/** Shadows, highlights and glints only show this close in. */
export function sunlightShows(r: PixelRenderer) {
  return CONFIG.map.tileSize * r.worldScale >= CONFIG.sunlight.minTilePx;
}

/**
 * What the sunlight on screen depends on (for skipping frames that wouldn't change): the
 * sun's step, and while something on screen glints, the glints' animation.
 */
export function sunlightSignature(r: PixelRenderer, w: World, onScreen: Placed[], assets: Assets): string {
  if (!sunlightShows(r)) return '';
  // (While something glints: its fade, in 20 steps.)
  const glint = Math.max(0, ...onScreen.map((p) => glintStrength(w, p.b)));
  return `${steppedNoon(w.dayPhase)}|${glint > 0 ? Math.round(glint * 20) : ''}|${assets.get('terrain.sparkle').frames.length}`;
}

// ---------- Shadows ----------

/** What one building's shadow is doing this frame. */
interface Cast {
  p: Placed;
  shape: Shape;
  /** Where the shape goes (game pixels, its top-left). */
  x: number;
  y: number;
  /** Shadow per pixel of height. */
  dx: number;
  dy: number;
  alpha: number;
}

/** Shadows on the ground (before the buildings are drawn). Returns what's needed for shadowsOnBuildings. */
export function shadowsOnGround(r: PixelRenderer, assets: Assets, w: World, onScreen: Placed[]): Cast[] {
  const casts: Cast[] = [];
  const noon = steppedNoon(w.dayPhase);
  const ts = CONFIG.map.tileSize;
  const cfg = CONFIG.sunlight;
  for (const p of onScreen) {
    const def = defOf(p.b.type);
    if (!def.light) continue;
    const sun = sunAt(noon, p.b.tx + def.tilesWide / 2);
    if (sun.strength <= 0.01) continue;
    const dy = Math.max(sun.dy, def.light.tower?.south ?? 0);
    const sprite = assets.get(def.sprite);
    const shape = shadowShape(p.b.type, sprite, Math.round(sun.dx * def.light.height), Math.round(dy * def.light.height));
    const left = p.b.tx * ts + p.off + (def.tilesWide * ts) / 2 - sprite.anchorX;
    const top = p.b.ty * ts + (def.tilesHigh * ts) / 2 - sprite.anchorY;
    casts.push({ p, shape, x: left + shape.x, y: top + shape.y, dx: sun.dx, dy, alpha: cfg.shadowDarkness * sun.strength });
  }

  r.drawRaw((ctx) => {
    ctx.imageSmoothingEnabled = r.worldScale < 1;
    for (const c of casts) {
      // The tiles it falls on, grouped by how much higher than the building's own ground they are.
      const lift = new Map<number, number[][]>();
      const home = tileIndex(c.p.b.tx, c.p.b.ty);
      forTilesUnder(c, (tx, ty, i) => {
        const up = Math.max(0, w.height[i] - w.height[home]) * cfg.terraceHeight;
        const list = lift.get(up) ?? [];
        list.push([tx, ty]);
        lift.set(up, list);
      });
      if (lift.size <= 1 && lift.has(0)) {
        drawShape(r, ctx, c, 0, c.alpha);
        continue;
      }
      // Each height's part of the shadow, moved back toward the building by that height.
      for (const [up, tiles] of lift) {
        ctx.save();
        clipToTiles(r, ctx, tiles);
        drawShape(r, ctx, c, up, c.alpha);
        ctx.restore();
      }
    }
  });
  return casts;
}

/** The shade on a building: the shadows falling on it, cut to its shape, in its picture's own pixels. */
interface Shade {
  /** What it was made from (see shadowsOnBuildings). */
  key: string;
  ctx: CanvasRenderingContext2D;
}
const shades = new WeakMap<Building, Shade>();

/**
 * Shadows that fall on other buildings, drawn over them (after they're drawn), moved back by their height.
 * Each building's shade is kept, and made again only when a shadow on it has moved by a pixel: painting a small
 * picture and then drawing it, over and over in one frame, is very slow on phones.
 */
export function shadowsOnBuildings(r: PixelRenderer, assets: Assets, w: World, casts: Cast[]) {
  // (Compared as they land on this screen. A little early, so it's there before the zoom stops.)
  if (r.scales.screen < r.scaleForStep(CONFIG.sunlight.onBuildingsZoom) * 0.9) return;
  const ts = CONFIG.map.tileSize;
  const ws = r.worldScale;
  // The shadows on each building, for each copy of it on screen (by its picture's left edge).
  const shaded = new Map<Building, Map<number, Cast[]>>();
  for (const c of casts) {
    const hit = new Set<Building>();
    forTilesUnder(c, (_tx, _ty, i) => {
      const other = w.tiles[i];
      if (other && other !== c.p.b && defOf(other.type).light) hit.add(other);
    });
    for (const other of hit) {
      const def = defOf(other.type);
      // (The other building's copy of the map nearest this one's.)
      const left = c.p.b.tx * ts + c.p.off + deltaX(c.p.b.tx, other.tx) * ts + (def.tilesWide * ts) / 2 - assets.get(def.sprite).anchorX;
      let copies = shaded.get(other);
      if (!copies) shaded.set(other, (copies = new Map()));
      const list = copies.get(left);
      if (list) list.push(c);
      else copies.set(left, [c]);
    }
  }
  r.drawRaw((ctx) => {
    ctx.imageSmoothingEnabled = ws < 1;
    for (const [other, copies] of shaded) {
      const def = defOf(other.type);
      const sprite = assets.get(def.sprite);
      const f = sprite.frames[0];
      const top = other.ty * ts + (def.tilesHigh * ts) / 2 - sprite.anchorY;
      for (const [left, list] of copies) {
        // Where each shadow goes on its picture.
        const parts = list.map((c) => {
          const up = def.light!.height + Math.max(0, w.height[tileIndex(other.tx, other.ty)] - w.height[tileIndex(c.p.b.tx, c.p.b.ty)]) * CONFIG.sunlight.terraceHeight;
          return { shape: c.shape, x: Math.round(c.x - c.dx * up - left), y: Math.round(c.y - c.dy * up - top) };
        });
        const key = `${def.sprite}|${parts.map((s) => `${s.shape.key},${s.x},${s.y}`).join('|')}`;
        let shade = shades.get(other);
        if (shade?.key !== key) {
          shade = { key, ctx: shade?.ctx ?? document.createElement('canvas').getContext('2d')! };
          shades.set(other, shade);
          paintShade(shade.ctx, f, parts);
        }
        const at = r.toFrame(left, top);
        ctx.globalAlpha = Math.max(...list.map((c) => c.alpha));
        ctx.drawImage(shade.ctx.canvas, Math.round(at.x), Math.round(at.y), f.w * ws, f.h * ws);
      }
    }
  });
}

/** Paints a building's shade: solid where a shadow falls (however many do), and only on the building, not the ground showing round it. */
function paintShade(ctx: CanvasRenderingContext2D, f: Frame, parts: { shape: Shape; x: number; y: number }[]) {
  const { canvas } = ctx;
  // (Setting its size also clears it.)
  canvas.width = f.w;
  canvas.height = f.h;
  for (const s of parts) ctx.drawImage(s.shape.canvas, s.x, s.y);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(maskOf(f), 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/** Calls `fn` for each map tile a shadow's shape covers. */
function forTilesUnder(c: Cast, fn: (tx: number, ty: number, i: number) => void) {
  const ts = CONFIG.map.tileSize;
  const x0 = Math.floor(c.x / ts);
  const y0 = Math.floor(c.y / ts);
  const x1 = Math.floor((c.x + c.shape.canvas.width - 1) / ts);
  const y1 = Math.floor((c.y + c.shape.canvas.height - 1) / ts);
  for (let ty = Math.max(0, y0); ty <= Math.min(MAP_H - 1, y1); ty++)
    for (let tx = x0; tx <= x1; tx++) fn(tx, ty, tileIndex(tx, ty)); // (tileIndex wraps x, so any copy of the map works)
}

/** Draws a shadow, moved back toward its building by `up` pixels of height. */
function drawShape(r: PixelRenderer, ctx: CanvasRenderingContext2D, c: Cast, up: number, alpha: number) {
  const ws = r.worldScale;
  const at = r.toFrame(c.x - Math.round(c.dx * up), c.y - Math.round(c.dy * up));
  ctx.globalAlpha = alpha;
  ctx.drawImage(c.shape.canvas, Math.round(at.x), Math.round(at.y), c.shape.canvas.width * ws, c.shape.canvas.height * ws);
  ctx.globalAlpha = 1;
}

/** Limits drawing to some tiles (x on the copy of the map the shadow is on). */
function clipToTiles(r: PixelRenderer, ctx: CanvasRenderingContext2D, tiles: number[][]) {
  const ts = CONFIG.map.tileSize;
  const ws = r.worldScale;
  ctx.beginPath();
  for (const [tx, ty] of tiles) {
    const a = r.toFrame(tx * ts, ty * ts);
    ctx.rect(Math.round(a.x), Math.round(a.y), Math.round(ts * ws), Math.round(ts * ws));
  }
  ctx.clip();
}

interface Shape {
  /** Its building, direction and length. */
  key: string;
  canvas: HTMLCanvasElement;
  /** Where its top-left is, from the building picture's top-left (art pixels). */
  x: number;
  y: number;
}
const shapes = new Map<string, Shape>();
/** The pixels all of them hold together. */
let kept = 0;
const masks = new Map<Frame, HTMLCanvasElement>();

/** A building's shadow shape for a shadow reaching (ox, oy) art pixels from it. Made once and kept. */
function shadowShape(type: BuildingType, sprite: Sprite, ox: number, oy: number): Shape {
  const key = `${type}|${ox}|${oy}`;
  let shape = shapes.get(key);
  if (shape) return shape;
  const f = sprite.frames[0];
  const mask = maskOf(f);
  const x0 = Math.min(0, ox);
  const y0 = Math.min(0, oy);
  const canvas = document.createElement('canvas');
  canvas.width = f.w + Math.abs(ox);
  canvas.height = f.h + Math.abs(oy);
  const pixels = canvas.width * canvas.height;
  if (kept + pixels > CONFIG.sunlight.keptPixels) {
    shapes.clear();
    kept = 0;
  }
  kept += pixels;
  const ctx = canvas.getContext('2d')!;
  const light = defOf(type).light;
  if (light?.tower) paintTower(ctx, mask, light.tower, light.height, ox, oy, -x0, -y0);
  else if (light?.pole) {
    // Up on a pole: the shape moved away, and the pole's shadow joining it back to the building.
    ctx.drawImage(mask, ox - x0, oy - y0);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = CONFIG.sunlight.poleWidth;
    ctx.beginPath();
    ctx.moveTo(f.w / 2 - x0, f.h / 2 - y0);
    ctx.lineTo(f.w / 2 + ox - x0, f.h / 2 + oy - y0);
    ctx.stroke();
  } else {
    // A solid thing standing up: the shape stretched out along the shadow.
    const steps = Math.max(1, Math.abs(ox), Math.abs(oy));
    for (let i = 0; i <= steps; i++) ctx.drawImage(mask, Math.round((ox * i) / steps) - x0, Math.round((oy * i) / steps) - y0);
  }
  // Pixel-art edges: each pixel in the shadow or not (it's drawn see-through as a whole).
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] >= 128 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  shape = { key, canvas, x: x0, y: y0 };
  shapes.set(key, shape);
  return shape;
}

/** A tower's shadow, reaching (ox, oy) at its full height: a cone, the arms that stick out of it higher up, and the low rest of the picture. (left, top): where the building's picture is. */
function paintTower(ctx: CanvasRenderingContext2D, mask: HTMLCanvasElement, tower: Tower, height: number, ox: number, oy: number, left: number, top: number) {
  const { at, radius, arms, armWidth, armHeights, low } = tower;
  /** Paints one part at each step between two heights, moved along the shadow. */
  const extrude = (from: number, to: number, paint: (x: number, y: number, up: number) => void) => {
    const steps = Math.max(1, Math.ceil((Math.max(Math.abs(ox), Math.abs(oy)) * (to - from)) / height));
    for (let i = 0; i <= steps; i++) {
      const up = (from + ((to - from) * i) / steps) / height;
      paint(left + ox * up, top + oy * up, up);
    }
  };
  extrude(0, low, (x, y) => ctx.drawImage(mask, Math.round(x), Math.round(y)));
  ctx.fillStyle = ctx.strokeStyle = '#000';
  extrude(0, height, (x, y, up) => {
    ctx.beginPath();
    ctx.arc(x + at[0], y + at[1], radius[0] + (radius[1] - radius[0]) * up, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.lineWidth = armWidth;
  extrude(armHeights[0], armHeights[1], (x, y) => {
    ctx.beginPath();
    for (const arm of arms) {
      ctx.moveTo(x + at[0], y + at[1]);
      ctx.lineTo(x + arm[0], y + arm[1]);
    }
    ctx.stroke();
  });
}

/** A picture's shape, filled black. */
function maskOf(f: Frame): HTMLCanvasElement {
  let m = masks.get(f);
  if (m) return m;
  m = document.createElement('canvas');
  m.width = f.w;
  m.height = f.h;
  const ctx = m.getContext('2d')!;
  ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, 0, 0, f.w, f.h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, f.w, f.h);
  masks.set(f, m);
  return m;
}

// ---------- Highlights and glints ----------

/** How many directions a highlight can sit in round its dome. */
const HIGHLIGHT_STEPS = 48;
const highlights = new Map<string, HTMLCanvasElement>();
const pixelsOfFrame = new Map<Frame, ImageData>();

/**
 * Soft patches of light on domes and glass, on the side facing the sun: from the side in the
 * morning, round to the top (north) at noon, quickest around noon, fading away at dusk.
 * Then glints of metal and glass for a few seconds either side of noon.
 */
export function sunOnBuildings(r: PixelRenderer, assets: Assets, w: World, onScreen: Placed[]) {
  const cfg = CONFIG.sunlight;
  const noon = steppedNoon(w.dayPhase);
  const ts = CONFIG.map.tileSize;
  const ws = r.worldScale;
  const sparkle = assets.get('terrain.sparkle');
  r.drawRaw((ctx) => {
    ctx.imageSmoothingEnabled = ws < 1;
    ctx.globalCompositeOperation = 'screen';
    for (const p of onScreen) {
      const def = defOf(p.b.type);
      const spots = def.light?.highlights;
      if (!spots || p.b.status !== 'ok') continue;
      const sun = sunAt(noon, p.b.tx + def.tilesWide / 2);
      const alpha = cfg.highlight * sun.strength * (0.4 + 0.6 * Math.max(0, sun.up));
      if (alpha <= 0.01) continue;
      // Toward the sun: against the shadow.
      const angle = Math.atan2(-sun.dy, -sun.dx);
      const step = ((Math.round((angle / (2 * Math.PI)) * HIGHLIGHT_STEPS) % HIGHLIGHT_STEPS) + HIGHLIGHT_STEPS) % HIGHLIGHT_STEPS;
      const sprite = assets.get(def.sprite);
      const f = sprite.frames[0];
      const at = r.toFrame(p.b.tx * ts + p.off + (def.tilesWide * ts) / 2 - sprite.anchorX, p.b.ty * ts + (def.tilesHigh * ts) / 2 - sprite.anchorY);
      ctx.globalAlpha = alpha;
      spots.forEach((spot, k) => {
        const pic = highlightOf(p.b.type, f, spot, k, step);
        ctx.drawImage(pic, Math.round(at.x), Math.round(at.y), f.w * ws, f.h * ws);
      });
    }
    // Glints on metal and glass: steady (the buildings don't move, unlike water), fading in and
    // out round noon. The sparkle picture at its brightest moment.
    ctx.globalCompositeOperation = 'lighter';
    for (const p of onScreen) {
      const def = defOf(p.b.type);
      const points = def.light?.glints;
      const env = glintStrength(w, p.b);
      if (!points || env <= 0) continue;
      const sprite = assets.get(def.sprite);
      const left = p.b.tx * ts + p.off + (def.tilesWide * ts) / 2 - sprite.anchorX;
      const top = p.b.ty * ts + (def.tilesHigh * ts) / 2 - sprite.anchorY;
      const frame = sparkle.frames[Math.min(sparkle.frames.length - 1, cfg.glintFrame)];
      points.forEach(([gx, gy]) => {
        const at = r.toFrame(left + gx, top + gy);
        const size = Math.max(1, ws);
        ctx.globalAlpha = env;
        ctx.drawImage(frame.image, frame.sx, frame.sy, frame.w, frame.h, Math.round(at.x - (frame.w * size) / 2), Math.round(at.y - (frame.h * size) / 2), frame.w * size, frame.h * size);
      });
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });
}

/** How strongly a building glints now: 1 at its noon, fading smoothly to 0 glintSeconds before and after. */
function glintStrength(w: World, b: Building): number {
  const def = defOf(b.type);
  if (!def.light?.glints || b.status !== 'ok') return 0;
  const seconds = (deltaX(noonX(w.dayPhase), b.tx + def.tilesWide / 2) / MAP_W) * CONFIG.day.length;
  const k = Math.max(0, 1 - Math.abs(seconds) / CONFIG.sunlight.glintSeconds);
  return k * k * (3 - 2 * k);
}

/**
 * A highlight picture, the size of the building's picture: a soft patch of white near the
 * edge of the dome (x, y, radius) facing direction `step`, only where the dome and the
 * building's picture are. A few flat levels of brightness, for a pixel-art look. Made once and kept.
 */
function highlightOf(type: BuildingType, f: Frame, spot: [number, number, number], k: number, step: number): HTMLCanvasElement {
  const key = `${type}|${k}|${step}`;
  let pic = highlights.get(key);
  if (pic) return pic;
  const src = framePixels(f);
  const [cx, cy, radius] = spot;
  const a = (step / HIGHLIGHT_STEPS) * 2 * Math.PI;
  const hx = cx + Math.cos(a) * radius * 0.55;
  const hy = cy + Math.sin(a) * radius * 0.55;
  const hr = radius * CONFIG.sunlight.highlightSize;
  pic = document.createElement('canvas');
  pic.width = f.w;
  pic.height = f.h;
  const ctx = pic.getContext('2d')!;
  const img = ctx.createImageData(f.w, f.h);
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius) continue;
      const o = (y * f.w + x) * 4;
      if (src.data[o + 3] < 128) continue;
      const v = 1 - Math.hypot(x + 0.5 - hx, y + 0.5 - hy) / hr;
      if (v <= 0) continue;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
      img.data[o + 3] = v > 0.6 ? 255 : v > 0.3 ? 150 : 70;
    }
  ctx.putImageData(img, 0, 0);
  highlights.set(key, pic);
  return pic;
}

function framePixels(f: Frame): ImageData {
  let img = pixelsOfFrame.get(f);
  if (img) return img;
  const c = document.createElement('canvas');
  c.width = f.w;
  c.height = f.h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, 0, 0, f.w, f.h);
  img = ctx.getImageData(0, 0, f.w, f.h);
  pixelsOfFrame.set(f, img);
  return img;
}
