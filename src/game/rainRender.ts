// Rainstorms on the map (the rules are in rain.ts): the cloud's shadow on the ground and, close
// up, the falling rain; from further away, the cloud itself. The globe mixes the clouds into
// its surface (globeRender.ts, cloudLayer). Kept light: each cloud's picture is made once and
// only moved, and the rain is a few hundred tiny strokes. CONFIG.weather.rain.look.

import type { Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_PX_W, MAP_W, wrapX } from './grid';
import { tileTemperature } from './ice';
import { cloudAt, cloudOf, forClouds, gathered, stormAt, stormKey, type Storm } from './rain';
import type { World } from './world';

/** Pixels per tile in a cloud's picture (chunky: 8 game pixels each). */
const PX = 4;

let falling = false;
const clock = () => performance.now() / 1000;

/** Changes while a storm shows (so the frame is drawn again): for Game.ts's frameSignature. */
export function rainSignature(w: World): string {
  if (!w.weather.storms.length) return '';
  return falling ? String(Math.floor(clock() * CONFIG.weather.rain.look.fps)) : stormKey(w);
}

function hash(a: number, b: number, c: number) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const pictures = new WeakMap<Storm, { cloud: Sprite; shadow: Sprite; look: string }>();

/** A storm's cloud and its shadow: the same shape in two colours, in a few flat steps of thickness. */
function picturesOf(s: Storm) {
  const { cloudColor, shadowColor } = CONFIG.weather.rain.look;
  const look = cloudColor + shadowColor;
  const have = pictures.get(s);
  if (have?.look === look) return have;
  const { size, thick } = cloudOf(s);
  const make = (hex: string): Sprite => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size * PX;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size * PX, size * PX);
    const n = parseInt(hex.slice(1), 16);
    for (let y = 0; y < size * PX; y++)
      for (let x = 0; x < size * PX; x++) {
        // (Smoothly between the tiles' middles.)
        const u = Math.max(0, Math.min(size - 1.001, (x + 0.5) / PX - 0.5));
        const v = Math.max(0, Math.min(size - 1.001, (y + 0.5) / PX - 0.5));
        const k = Math.floor(v) * size + Math.floor(u);
        const fx = u % 1;
        const fy = v % 1;
        const c = (thick[k] * (1 - fx) + thick[k + 1] * fx) * (1 - fy) + (thick[k + size] * (1 - fx) + thick[k + size + 1] * fx) * fy;
        img.data.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, (Math.ceil(c * 4) / 4) * 255], (y * size * PX + x) * 4);
      }
    ctx.putImageData(img, 0, 0);
    return { frames: [{ image: canvas, sx: 0, sy: 0, w: canvas.width, h: canvas.height }], fps: 0, loop: true, anchorX: canvas.width / 2, anchorY: canvas.height / 2 };
  };
  const made = { cloud: make(cloudColor), shadow: make(shadowColor), look };
  pictures.set(s, made);
  return made;
}

/** Draws the storms on screen (each copy of the map). */
export function drawRain(r: PixelRenderer, w: World, copies: number[]) {
  falling = false;
  if (!w.weather.storms.length) return;
  const { look } = CONFIG.weather.rain;
  const ts = CONFIG.map.tileSize;
  const tilePx = ts * r.worldScale;
  const v = r.view;
  // The cloud from far away, clearing on the way down so it never hides the field station.
  const cloudy = Math.max(0, Math.min(1, (24 - tilePx) / 16));
  let near = false;
  for (const s of w.weather.storms) {
    const at = stormAt(s, w.time);
    const up = gathered(s, w.time);
    const half = (cloudOf(s).size * ts) / 2;
    const y = (at.ty + 0.5) * ts;
    // (Its picture can cross the map's seam: the copies either side too.)
    for (const off of new Set(copies.flatMap((o) => [o - MAP_PX_W, o, o + MAP_PX_W]))) {
      const x = (at.tx + 0.5) * ts + off;
      if (x + half < v.x || x - half > v.x + v.w || y + half < v.y || y - half > v.y + v.h) continue;
      const pics = picturesOf(s);
      if (cloudy < 1) r.drawSprite(pics.shadow, x, y, 0, 0, look.shadow * up * (1 - cloudy), false, ts / PX);
      if (cloudy > 0) r.drawSprite(pics.cloud, x, y, 0, 0, look.cloud * up * cloudy, false, ts / PX);
      near = true;
    }
  }
  if (near && tilePx >= 16) drawDrops(r, w, tilePx);
}

/** The rain: each square of the ground gets one drop after another, each at a new spot in it: a short falling stroke, then a splash. */
function drawDrops(r: PixelRenderer, w: World, tilePx: number) {
  const { look } = CONFIG.weather.rain;
  const ts = CONFIG.map.tileSize;
  const v = r.view;
  // (As far apart on screen at every zoom, so there are never too many.)
  const cell = look.dropEvery / (tilePx / ts);
  const px = Math.max(1, ts / tilePx);
  const now = Math.floor(clock() * look.fps) / look.fps;
  falling = true;
  for (let cy = Math.floor(v.y / cell); cy * cell < v.y + v.h; cy++)
    for (let cx = Math.floor(v.x / cell); cx * cell < v.x + v.w; cx++) {
      const age = now / look.dropSeconds + hash(cx, cy, 1);
      const n = Math.floor(age);
      const x = (cx + hash(cx, cy, n * 2 + 2)) * cell;
      const y = (cy + hash(cx, cy, n * 2 + 3)) * cell;
      const tx = wrapX(Math.floor(x / ts));
      const ty = Math.floor(y / ts);
      if (ty < 0 || ty >= MAP_H || hash(cx, n, cy) > cloudAt(w, tx, ty) || tileTemperature(ty * MAP_W + tx) <= 0) continue;
      const t = age - n;
      if (t < 0.6) {
        const high = (0.6 - t) * look.fall * px;
        r.fillRect(x, y - high - look.length * px, px, look.length * px, look.dropColor, look.drop);
      } else {
        // A splash: a dot, then a little ring opening out.
        const wide = t < 0.8 ? 1 : 2;
        const alpha = look.drop * (1 - (t - 0.6) / 0.4);
        r.fillRect(x - wide * px, y, px, px, look.dropColor, alpha);
        r.fillRect(x + wide * px, y, px, px, look.dropColor, alpha);
        r.fillRect(x, y - (wide - 1) * px, px, px, look.dropColor, alpha);
      }
    }
}

let layer: Float32Array | null = null;
let covered: number[] = [];

/** For the globe: how thick the clouds are over each tile (null: a clear sky). */
export function cloudLayer(w: World): Float32Array | null {
  if (!w.weather.storms.length) return null;
  layer ??= new Float32Array(MAP_W * MAP_H);
  for (const i of covered) layer[i] = 0;
  covered = [];
  forClouds(w, (i, thick) => {
    covered.push(i);
    layer![i] = Math.max(layer![i], Math.ceil(thick * 4) / 4);
  });
  return layer;
}
