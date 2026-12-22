// Steam from geothermal vents (and Geothermal Generators): see-through puffs that rise from
// the vent, spread out, grow and fade, and drift with the wind (wind.ts). Drawn each frame as
// small chunky blobs, never kept in a picture. Only looks: nothing here changes the game.
// CONFIG.steam has the numbers.

import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H } from './grid';
import { windAt } from './wind';
import type { World } from './world';

/** A puff: where it is (game pixels, on the map without its copy offset), how it moves, when it started, how long it lasts. */
interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
}

/** Something steaming: its tile, and how much it steams (1 = a vent). */
export interface SteamSource {
  tx: number;
  ty: number;
  rate: number;
}

/** Each source's puffs (by tile), and its part-made next puff. */
const sources = new Map<string, { puffs: Puff[]; carry: number }>();
let lastTime = -1;
let shown = false;

/** Changes while steam is on screen (so the frame is drawn again): for Game.ts's frameSignature. */
export function steamSignature(w: World): number {
  return shown ? Math.floor(w.time * 30) : 0;
}

function hash(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smoothly wandering 0 to 1 over time, its own for each seed. */
function surge(t: number, period: number, seed: number) {
  const x = t / Math.max(0.1, period);
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * s;
}

/** Moves the puffs on and draws them, for sources on screen (each copy of the map). */
export function drawSteam(r: PixelRenderer, w: World, copies: number[], list: SteamSource[]) {
  const c = CONFIG.steam;
  const ts = CONFIG.map.tileSize;
  const dt = lastTime < 0 ? 0 : Math.min(0.25, Math.max(0, w.time - lastTime));
  lastTime = w.time;
  shown = false;
  const v = r.view;
  const margin = ts * 4;
  const rgb = parseInt(c.color.replace('#', ''), 16);
  const red = (rgb >> 16) & 255;
  const green = (rgb >> 8) & 255;
  const blue = rgb & 255;
  const seen = new Set<string>();
  for (const s of list) {
    const cx = s.tx * ts + ts / 2;
    const cy = s.ty * ts + ts / 2;
    const offs = copies.filter((off) => cx + off > v.x - margin && cx + off < v.x + v.w + margin && cy > v.y - margin && cy < v.y + v.h + margin);
    if (!offs.length) continue;
    const key = `${s.tx},${s.ty}`;
    seen.add(key);
    let src = sources.get(key);
    if (!src) sources.set(key, (src = { puffs: [], carry: 0 }));
    // New puffs: the rate surges up and down.
    const seed = s.tx * 977 + s.ty;
    const rate = (c.perSecond[0] + (c.perSecond[1] - c.perSecond[0]) * surge(w.time, c.surgeSeconds, seed)) * s.rate;
    src.carry += rate * dt;
    while (src.carry >= 1) {
      src.carry--;
      const a = Math.random() * Math.PI * 2;
      const speed = c.spread * (0.3 + Math.random() * 0.7);
      src.puffs.push({
        x: cx + (Math.random() - 0.5) * 4,
        y: cy + (Math.random() - 0.5) * 4,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        born: w.time - Math.random() * dt,
        life: c.life[0] + Math.random() * (c.life[1] - c.life[0]),
      });
    }
    // Move them: their own drift, plus the wind (taken on as they rise).
    const wind = windAt(Math.min(MAP_H - 1, s.ty), w.time);
    src.puffs = src.puffs.filter((p) => w.time - p.born < p.life);
    for (const p of src.puffs) {
      const k = Math.min(1, (w.time - p.born) / (p.life * 0.5)) * c.windFollow;
      p.x += (p.vx + wind.x * k) * dt;
      p.y += (p.vy + wind.y * k) * dt;
    }
    // Draw them: a rounded blob of whole game pixels, growing and fading.
    for (const p of src.puffs) {
      const age = (w.time - p.born) / p.life;
      const size = Math.max(1, Math.round(c.size[0] + (c.size[1] - c.size[0]) * age));
      const alpha = c.alpha * (1 - age) ** 1.3 * Math.min(1, age * 8);
      if (alpha < 0.01) continue;
      const colour = `rgba(${red},${green},${blue},${alpha.toFixed(3)})`;
      const inner = Math.max(1, Math.round(size * 0.6));
      for (const off of offs) {
        const x = Math.round(p.x + off - size / 2);
        const y = Math.round(p.y - size / 2);
        const d = Math.round((size - inner) / 2);
        r.fillRect(x + d, y, inner, size, colour);
        if (size > 2) {
          r.fillRect(x, y + d, d, inner, colour);
          r.fillRect(x + d + inner, y + d, size - d - inner, inner, colour);
        }
      }
      shown = true;
    }
  }
  // Forget sources no longer near the screen.
  for (const key of [...sources.keys()]) if (!seen.has(key)) sources.delete(key);
}
