// The cold toward the poles: frost and slime tendrils (the slime likes the cold). (The ice and
// snow come and go with the temperature: ice.ts.)
// Rules only, no drawing, so both the terrain maker (ice and tendrils that reach into the
// map) and the globe (frost, tendrils and ice over the polar regions) use the same numbers,
// and line up exactly where they meet.
//
// Positions are on the whole planet: `col` = map column, `row` = planet row (0 = north pole,
// GLOBE_H - 1 = south pole; the whole planet is the map now, so these are the map's rows).
// `seed` makes each planet's cold different.

import { CONFIG } from './config';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS } from './grid';

/** How cold a spot is. All 0 to 1 except toPole. */
export interface Cold {
  /** How far toward the pole, with the cold line's wobble: below 0 in the warm band, 0 where the cold starts, 1 at the pole. */
  toPole: number;
  /** Frost paling the ground. */
  frost: number;
  /** Slime tendrils. */
  slime: number;
}

/** Degrees of latitude that are warm on each side of the equator (CONFIG.terrain.warmRows); the cold starts beyond. */
const BAND_DEG = (CONFIG.terrain.warmRows / GLOBE_H) * 90;

/** How far toward the pole (see Cold.toPole). Cheap: use it to skip spots that are nowhere near cold. */
export function toPoleAt(col: number, row: number, seed: number): number {
  const lat = 90 - ((row + 0.5) / GLOBE_H) * 180;
  const plain = (Math.abs(lat) - BAND_DEG) / (90 - BAND_DEG);
  // The cold line wobbles along the planet, differently in the north and the south, so it
  // isn't a straight line round the globe (and sometimes reaches a little into the map).
  const side = lat > 0 ? 0 : 1;
  const wobble = (fbm(col / 70 + seed, side * 13 + seed * 0.37, MAP_W / 70, 3) - 0.5) * 0.22;
  return plain + wobble;
}

export function coldAt(col: number, row: number, seed: number): Cold {
  const toPole = toPoleAt(col, row, seed);
  const s = seed * 0.61;
  const ragged = (fbm(col / 18 + 7 + s, row / 18, MAP_W / 18, 3) - 0.5) * 0.25;
  // Frost creeps in gently.
  const frost = smooth(-0.04, 0.75, toPole + ragged * 0.5) * 0.6;
  // Tendrils: thin lines where a smooth noise crosses its middle; more of them nearer the cold.
  const vein = 1 - Math.abs(2 * fbm(col / 22 + 40 + s, row / 22, MAP_W / 22, 4) - 1);
  const vein2 = 1 - Math.abs(2 * fbm(col / 9 + 90 + s, row / 9, MAP_W / 9, 3) - 1);
  // Thin near the map, wider and more of them toward the pole; fading out a little way into the map.
  const more = smooth(-0.1, 0.5, toPole);
  const lines = Math.max(smooth(0.965 - more * 0.17, 0.99 - more * 0.12, vein), 0.6 * smooth(0.975 - more * 0.12, 0.995, vein2));
  const slime = lines * smooth(-0.1, 0.15, toPole);
  return { toPole, frost, slime };
}

/** Whether the cold's own slime starts on a tile (col, row), on ground that lets it. */
export const coldSlimeAt = (col: number, row: number, seed: number) => toPoleAt(col, row, seed) >= -0.1 && coldAt(col, row, seed).slime > 0.35;

// ---------- Smooth noise (the same every time for the same numbers) ----------

/** Smooth random values, 0 to 1, in layers of finer detail. `period`: repeats every this many across (0 = never), so it joins up round the planet. */
export function fbm(x: number, y: number, period: number, layers: number) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let f = 1;
  for (let i = 0; i < layers; i++) {
    sum += noise(x * f, y * f, period * f) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / total;
}

function noise(x: number, y: number, period: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = Math.round(period);
  const h = (ix: number, iy: number) => hash01(p > 0 ? ((ix % p) + p) % p : ix, iy);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

function hash01(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function smooth(a: number, b: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How cold each spot of the globe looks, worked out once for a planet (it doesn't depend on the map). Slow, so it's
 * made in the background when there's time (jobs.ts): frost (pales the ground, growing toward the poles) and the ice caps at the very top and bottom. Three numbers
 * per spot, 0 to 1 (the middle one, slime tendrils, is 0 where the map is: its slime is real).
 */
export function coldLayer(seed: number): Float32Array {
  const cold = new Float32Array(MAP_W * GLOBE_H * 3);
  for (let row = 0; row < GLOBE_H; row++) {
    const onMap = row >= POLE_ROWS && row < POLE_ROWS + MAP_H;
    for (let col = 0; col < MAP_W; col++) {
      if (toPoleAt(col, row, seed) < -0.15) continue;
      const c = coldAt(col, row, seed);
      const i = (row * MAP_W + col) * 3;
      cold[i] = c.frost;
      cold[i + 1] = onMap ? 0 : c.slime;
    }
  }
  return cold;
}
