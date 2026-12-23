// Wrecks lying turned (Salvage.angle), with short shadows from the sun. Drawing only.
//
// Turning pixel art by any angle on screen would blur or break up its pixels, so each wreck's
// picture is turned once at its own pixel size (each new pixel takes the nearest old one) and
// kept. Wrecks are low and half buried, so their shadows are their turned shape stretched only
// a little way along the sun's direction (CONFIG.salvage.shadowHeight).

import type { Assets, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { steppedNoon, sunAt } from './sun';
import { salvageSize, salvageSprite, type Salvage, type World } from './world';

const turned = new Map<string, Sprite>();
const shadows = new Map<string, { canvas: HTMLCanvasElement; x: number; y: number }>();

/** A wreck's picture turned `angle` degrees clockwise (to the nearest degree), made once and kept. */
export function turnedSprite(assets: Assets, name: string, angle: number): Sprite {
  const deg = ((Math.round(angle) % 360) + 360) % 360;
  const sprite = assets.get(name);
  if (deg === 0) return sprite;
  const key = `${name}|${deg}`;
  const kept = turned.get(key);
  if (kept) return kept;
  const f = sprite.frames[0];
  // The picture's pixels.
  const src = document.createElement('canvas');
  src.width = f.w;
  src.height = f.h;
  const sctx = src.getContext('2d')!;
  sctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, 0, 0, f.w, f.h);
  const from = sctx.getImageData(0, 0, f.w, f.h).data;
  // A canvas big enough for it turned, each pixel taking the nearest one of the picture.
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const w = Math.ceil(Math.abs(f.w * cos) + Math.abs(f.h * sin));
  const h = Math.ceil(Math.abs(f.w * sin) + Math.abs(f.h * cos));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const out = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2;
      const dy = y + 0.5 - h / 2;
      const sx = Math.floor(dx * cos + dy * sin + f.w / 2);
      const sy = Math.floor(-dx * sin + dy * cos + f.h / 2);
      if (sx < 0 || sy < 0 || sx >= f.w || sy >= f.h) continue;
      const i = (sy * f.w + sx) * 4;
      out.data.set(from.subarray(i, i + 4), (y * w + x) * 4);
    }
  ctx.putImageData(out, 0, 0);
  const made: Sprite = { frames: [{ image: canvas, sx: 0, sy: 0, w, h }], fps: 0, loop: true, anchorX: w / 2, anchorY: h / 2 };
  if (turned.size > 2000) turned.clear();
  turned.set(key, made);
  return made;
}

/** Where a wreck's middle is (game pixels, on the map without a copy's offset). */
function middleOf(s: Salvage) {
  const ts = CONFIG.map.tileSize;
  const size = salvageSize(s);
  return { x: (s.tx + size.w / 2) * ts, y: (s.ty + size.h / 2) * ts };
}

/** Draws a wreck or ruin (turned as it lies) at a copy of the map (`off`). */
export function drawWreck(r: PixelRenderer, assets: Assets, w: World, s: Salvage, off: number) {
  const m = middleOf(s);
  r.drawSprite(turnedSprite(assets, salvageSprite(s), s.angle ?? 0), m.x + off, m.y, 0, w.time);
}

/** The short shadows of the wrecks on screen (before the wrecks are drawn). `list`: each wreck and its map copy's offset. */
export function drawWreckShadows(r: PixelRenderer, assets: Assets, w: World, list: { s: Salvage; off: number }[]) {
  const noon = steppedNoon(w.dayPhase);
  const height = CONFIG.salvage.shadowHeight;
  const darkness = CONFIG.sunlight.shadowDarkness;
  const casts: { canvas: HTMLCanvasElement; x: number; y: number; alpha: number }[] = [];
  for (const { s, off } of list) {
    const m = middleOf(s);
    const sun = sunAt(noon, m.x / CONFIG.map.tileSize);
    if (sun.strength <= 0.01) continue;
    const sprite = turnedSprite(assets, salvageSprite(s), s.angle ?? 0);
    const shape = shadowOf(sprite, `${salvageSprite(s)}|${Math.round(s.angle ?? 0)}`, Math.round(sun.dx * height), Math.round(sun.dy * height));
    casts.push({ canvas: shape.canvas, x: m.x + off - sprite.anchorX + shape.x, y: m.y - sprite.anchorY + shape.y, alpha: darkness * sun.strength });
  }
  if (!casts.length) return;
  r.drawRaw((ctx) => {
    ctx.imageSmoothingEnabled = r.worldScale < 1;
    const ws = r.worldScale;
    for (const c of casts) {
      const at = r.toFrame(c.x, c.y);
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(c.canvas, Math.round(at.x), Math.round(at.y), c.canvas.width * ws, c.canvas.height * ws);
    }
    ctx.globalAlpha = 1;
  });
}

/** A picture's shape, filled black and stretched (ox, oy) art pixels along the shadow. Made once and kept. */
function shadowOf(sprite: Sprite, name: string, ox: number, oy: number) {
  const key = `${name}|${ox}|${oy}`;
  const kept = shadows.get(key);
  if (kept) return kept;
  const f = sprite.frames[0];
  const mask = document.createElement('canvas');
  mask.width = f.w;
  mask.height = f.h;
  const mctx = mask.getContext('2d')!;
  mctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, 0, 0, f.w, f.h);
  mctx.globalCompositeOperation = 'source-in';
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, f.w, f.h);
  const x0 = Math.min(0, ox);
  const y0 = Math.min(0, oy);
  const canvas = document.createElement('canvas');
  canvas.width = f.w + Math.abs(ox);
  canvas.height = f.h + Math.abs(oy);
  const ctx = canvas.getContext('2d')!;
  const steps = Math.max(1, Math.abs(ox), Math.abs(oy));
  for (let i = 0; i <= steps; i++) ctx.drawImage(mask, Math.round((ox * i) / steps) - x0, Math.round((oy * i) / steps) - y0);
  // Pixel-art edges: each pixel in the shadow or not (it's drawn see-through as a whole).
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] >= 128 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  const shape = { canvas, x: x0, y: y0 };
  if (shadows.size > 3000) shadows.clear();
  shadows.set(key, shape);
  return shape;
}
