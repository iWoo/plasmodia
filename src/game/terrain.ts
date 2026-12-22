// Makes the planet's surface: mountains and lakes (obstacles), plus dust patches and
// dry riverbeds (just looks; they can be built on). Rules only, no drawing.

import { CONFIG } from './config';

/** What each map tile is. Saved as one number per tile, so never change these numbers. */
export const TERRAIN = {
  ground: 0,
  dust: 1,
  riverbed: 2,
  mountain: 3,
  lake: 4,
} as const;
export type TerrainKind = keyof typeof TERRAIN;

/** Mountains and lakes: nothing can be built on them, and slime can't spread onto them. */
export function isObstacle(t: number) {
  return t === TERRAIN.mountain || t === TERRAIN.lake;
}

/** A new random surface for the whole map, with the start area (the middle) kept clear. */
export function makeTerrain(): Uint8Array {
  const cfg = CONFIG.terrain;
  const size = CONFIG.map.size;
  const mid = (size - 1) / 2;
  const t = new Uint8Array(size * size);

  // Smooth random "height" fields. Higher than some level = mountain, etc.
  const mountains = noiseField(size, cfg.featureSize);
  const lakes = noiseField(size, cfg.featureSize * 0.8);
  const dust = noiseField(size, cfg.featureSize * 0.6);

  // Keep the start area clear: push the fields down near the middle.
  const clear = (i: number) => {
    const d = Math.hypot((i % size) - mid, Math.floor(i / size) - mid);
    return d < cfg.clearRadius ? 10 : d < cfg.clearRadius * 2 ? (1 - (d - cfg.clearRadius) / cfg.clearRadius) * 0.6 : 0;
  };
  for (let i = 0; i < t.length; i++) {
    const c = clear(i);
    mountains[i] -= c;
    lakes[i] -= c;
  }

  // Mountains: the highest share of tiles.
  const all = [...t.keys()];
  for (const i of topShare(all, mountains, cfg.mountainShare)) t[i] = TERRAIN.mountain;
  // Lakes sit in the low ground, away from the mountains.
  const lowLevel = cutoff(mountains, 0.55);
  const lowland = all.filter((i) => t[i] === TERRAIN.ground && mountains[i] < lowLevel);
  for (const i of topShare(lowland, lakes, cfg.lakeShare, all.length)) t[i] = TERRAIN.lake;
  // Dust patches on what's left.
  const open = all.filter((i) => t[i] === TERRAIN.ground);
  for (const i of topShare(open, dust, cfg.dustShare, all.length)) t[i] = TERRAIN.dust;

  for (let n = 0; n < cfg.riverbeds; n++) carveRiverbed(t, size);
  return t;
}

/** The `share` (of `outOf` tiles) of `among` with the highest field values. */
function topShare(among: number[], field: Float32Array, share: number, outOf = among.length): number[] {
  const count = Math.min(among.length, Math.round(share * outOf));
  return [...among].sort((a, b) => field[b] - field[a]).slice(0, count);
}

/** The field value that this fraction of tiles is below. */
function cutoff(field: Float32Array, fraction: number): number {
  const sorted = Float32Array.from(field).sort();
  return sorted[Math.floor(fraction * (sorted.length - 1))];
}

/**
 * A dry riverbed: starts beside a mountain and wanders off, turning gently, until it
 * reaches a lake, another riverbed, the map edge, or its length.
 */
function carveRiverbed(t: Uint8Array, size: number) {
  const cfg = CONFIG.terrain;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : t[y * size + x]);

  // Start on open ground next to a mountain (where water would have run off).
  let x = 0;
  let y = 0;
  let found = false;
  for (let tries = 0; tries < 500 && !found; tries++) {
    x = Math.floor(Math.random() * size);
    y = Math.floor(Math.random() * size);
    const open = at(x, y) === TERRAIN.ground || at(x, y) === TERRAIN.dust;
    found = open && [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].includes(TERRAIN.mountain);
  }
  if (!found) return;

  const length = cfg.riverbedLength[0] + Math.random() * (cfg.riverbedLength[1] - cfg.riverbedLength[0]);
  let angle = Math.random() * Math.PI * 2;
  let fx = x + 0.5;
  let fy = y + 0.5;
  const mid = (size - 1) / 2;
  for (let step = 0; step < length; step++) {
    t[y * size + x] = TERRAIN.riverbed;
    angle += (Math.random() - 0.5) * 0.7;
    // Move one tile at a time, sideways or up/down (never diagonally), so the bed stays joined up.
    let nx = x;
    let ny = y;
    for (let turn = 0; turn < 8; turn++) {
      fx += Math.cos(angle) * 0.7;
      fy += Math.sin(angle) * 0.7;
      const tx = Math.floor(fx);
      const ty = Math.floor(fy);
      if (tx !== x && ty !== y) {
        // It wants to go diagonally: take the side step first.
        if (Math.abs(fx - (x + 0.5)) > Math.abs(fy - (y + 0.5))) nx = tx;
        else ny = ty;
      } else {
        nx = tx;
        ny = ty;
      }
      if (nx !== x || ny !== y) break;
    }
    const next = at(nx, ny);
    if (next === -1 || next === TERRAIN.lake || next === TERRAIN.riverbed) return;
    // Keep the start area clear and go around mountains.
    if (next === TERRAIN.mountain || Math.hypot(nx - mid, ny - mid) < cfg.clearRadius) {
      angle += Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
      fx = x + 0.5;
      fy = y + 0.5;
      continue;
    }
    x = nx;
    y = ny;
  }
}

/** Smooth random values (about -1 to 1) for every tile: bumps about `scale` tiles across, plus smaller detail. */
function noiseField(size: number, scale: number): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1;
  for (let octave = 0; octave < 4; octave++) {
    const cell = scale / 2 ** octave;
    const n = Math.ceil(size / cell) + 2;
    const grid = Float32Array.from({ length: n * n }, () => Math.random() * 2 - 1);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const gx = x / cell;
        const gy = y / cell;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const sx = smooth(gx - x0);
        const sy = smooth(gy - y0);
        const g = (i: number, j: number) => grid[j * n + i];
        const top = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
        const bottom = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
        out[y * size + x] += (top + (bottom - top) * sy) * amp;
      }
    amp *= 0.5;
  }
  return out;
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}
