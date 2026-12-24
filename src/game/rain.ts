// Rainstorms: clouds that drift over the planet on the wind for a few minutes. Rules only, no
// drawing (rainRender.ts). Under one, Water Generators make more, the slime's outer edge washes
// away and doesn't grow, it's a little cooler (never below freezing), and any heatwave is
// broken. Where it's already freezing no rain falls. CONFIG.weather.rain has the numbers.
//
// A storm's cloud keeps its shape as it moves, so the shape is worked out once (not saved).

import { fbm } from './cold';
import { CONFIG } from './config';
import { MAP_H, MAP_W, deltaX, wrapX } from './grid';
import { windAt } from './wind';
import type { World } from './world';

export interface Storm {
  /** Where its middle is when it begins, and how far it drifts each second (tiles). */
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  /** Tiles from its middle to its edge, about (it's ragged). */
  radius: number;
  /** World.time when it began, and how many seconds it lasts in all. */
  startedAt: number;
  life: number;
}

const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);

/** Starts and ends storms. */
export function updateStorms(w: World, dt: number) {
  const c = CONFIG.weather.rain;
  const s = w.weather;
  s.storms = s.storms.filter((x) => w.time < x.startedAt + x.life);
  s.nextStormIn -= dt;
  if (s.nextStormIn > 0) return;
  s.nextStormIn = between(c.every);
  if (CONFIG.weather.enabled && s.storms.length < c.most) s.storms.push(newStorm(w));
}

function newStorm(w: World): Storm {
  const c = CONFIG.weather.rain;
  // Where it will be halfway through: near the Command Center, or anywhere.
  let tx = Math.random() * MAP_W;
  let ty = Math.random() * MAP_H;
  if (Math.random() < CONFIG.weather.nearShare) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * CONFIG.weather.nearRange;
    tx = w.home.tx + Math.cos(a) * d;
    ty = w.home.ty + Math.sin(a) * d;
  }
  // It drifts the way the wind blows there as it begins.
  const wind = windAt(Math.max(0, Math.min(MAP_H - 1, ty)), w.time);
  const speed = between(c.speed) / Math.max(0.01, Math.hypot(wind.x, wind.y));
  const life = between(c.seconds);
  const vx = wind.x * speed;
  const vy = wind.y * speed;
  return { tx: wrapX(tx - (vx * life) / 2), ty: ty - (vy * life) / 2, vx, vy, radius: Math.round(between(c.radius)), startedAt: w.time, life };
}

/** Where a storm's middle is now (tiles; ty can be past the map's top or bottom). */
export function stormAt(s: Storm, time: number): { tx: number; ty: number } {
  const t = time - s.startedAt;
  return { tx: wrapX(s.tx + s.vx * t), ty: s.ty + s.vy * t };
}

/** How far a storm has gathered, 0 to 1: up at its start, down at its end. */
export function gathered(s: Storm, time: number): number {
  const t = time - s.startedAt;
  return Math.max(0, Math.min(1, t / CONFIG.weather.rain.gatherSeconds, (s.life - t) / CONFIG.weather.rain.gatherSeconds));
}

/** A storm's cloud: how thick it is (0 to 1) on a square of tiles `reach` either side of its middle, row by row. */
export interface Cloud {
  reach: number;
  size: number;
  thick: Float32Array;
}
/** How far past its radius the ragged edge can reach (1.4 = 40%). */
const EDGE = 1.4;
const clouds = new WeakMap<Storm, Cloud>();

export function cloudOf(s: Storm): Cloud {
  const have = clouds.get(s);
  if (have) return have;
  const reach = Math.ceil(s.radius * EDGE);
  const size = reach * 2 + 1;
  const thick = new Float32Array(size * size);
  const seed = (s.startedAt * 7.3) % 1000;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - reach, y - reach) / s.radius;
      if (d > EDGE) continue;
      // Thick in the middle, thinning at a ragged edge.
      thick[y * size + x] = Math.max(0, Math.min(1, (1 - d + (fbm(x / 9 + seed, y / 9 + seed, 0, 3) - 0.5) * 2 * (EDGE - 1)) * 2.5));
    }
  const cloud = { reach, size, thick };
  clouds.set(s, cloud);
  return cloud;
}

/** How thick the cloud over a tile is (0: none, 1: the middle of a storm). */
export function cloudAt(w: World, tx: number, ty: number): number {
  let most = 0;
  for (const s of w.weather.storms) {
    const at = stormAt(s, w.time);
    const { reach, size, thick } = cloudOf(s);
    const x = Math.round(deltaX(at.tx, tx)) + reach;
    const y = Math.round(ty - at.ty) + reach;
    if (x >= 0 && y >= 0 && x < size && y < size) most = Math.max(most, thick[y * size + x] - (1 - gathered(s, w.time)));
  }
  return most;
}

/** Calls fn with each tile under a cloud, and how thick it is there (a tile under two storms comes up twice). */
export function forClouds(w: World, fn: (i: number, thick: number) => void) {
  for (const s of w.weather.storms) {
    const at = stormAt(s, w.time);
    const { reach, size, thick } = cloudOf(s);
    const thin = 1 - gathered(s, w.time);
    const x0 = Math.round(at.tx) - reach;
    const y0 = Math.round(at.ty) - reach;
    for (let y = Math.max(0, -y0); y < size && y0 + y < MAP_H; y++)
      for (let x = 0; x < size; x++) {
        const c = thick[y * size + x] - thin;
        if (c > 0) fn((y0 + y) * MAP_W + wrapX(x0 + x), c);
      }
  }
}

/** Changes when any cloud has moved on a tile, or thickened or thinned a step. */
export function stormKey(w: World): string {
  return w.weather.storms
    .map((s) => {
      const at = stormAt(s, w.time);
      return `${Math.round(at.tx)},${Math.round(at.ty)},${Math.round(gathered(s, w.time) * 5)}`;
    })
    .join(';');
}

/** The storms from a save (older saves have none). */
export function readStorms(saved: unknown): Storm[] {
  if (!Array.isArray(saved)) return [];
  return (saved as Storm[]).filter((s) => !!s && [s.tx, s.ty, s.vx, s.vy, s.radius, s.startedAt, s.life].every((v) => Number.isFinite(v)) && s.radius > 0 && s.radius < 100);
}
