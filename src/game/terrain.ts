// Makes the planet's surface: mountains and lakes (obstacles), plus dust patches and
// dry riverbeds (just looks; they can be built on). Rules only, no drawing.

import { toPoleAt, icyPatch } from './cold';
import { CONFIG } from './config';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS, START_TILE, distance, tileIndex, wrapX } from './grid';

/** What each map tile is. Saved as one number per tile, so never change these numbers. */
export const TERRAIN = {
  ground: 0,
  dust: 1,
  riverbed: 2,
  mountain: 3,
  lake: 4,
  /** Frozen ground, where the polar cold reaches (can be built on). */
  ice: 5,
  /** Snow on the highest mountain tops (a mountain: can't be built on or crossed). */
  snow: 6,
} as const;
export type TerrainKind = keyof typeof TERRAIN;

/** Mountains and lakes: nothing can be built on them, and slime can't spread onto them. */
export function isObstacle(t: number) {
  return t === TERRAIN.mountain || t === TERRAIN.lake || t === TERRAIN.snow;
}

/**
 * A planet's surface: `map` = the map (MAP_W x MAP_H), `poles` = the polar regions beyond its
 * top and bottom (POLE_ROWS rows each, north first; only seen on the globe).
 */
export interface PlanetTerrain {
  map: Uint8Array;
  poles: Uint8Array;
  /** Makes this planet's cold (frost, tendrils, ice: see cold.ts) its own. */
  coldSeed: number;
}

/**
 * A new random surface for the whole planet, with the start area (the middle) kept clear.
 * The polar regions come from the same random fields as the map, so mountains, lakes and
 * dust carry on past the map's edges.
 */
export function makeTerrain(): PlanetTerrain {
  const cfg = CONFIG.terrain;
  const t = new Uint8Array(MAP_W * MAP_H);

  // Smooth random "height" fields, for the whole planet. Higher than some level = mountain, etc.
  const planetMountains = noiseField(cfg.featureSize, GLOBE_H);
  const planetLakes = noiseField(cfg.featureSize * 0.8, GLOBE_H);
  const planetDust = noiseField(cfg.featureSize * 0.6, GLOBE_H);
  // The map's own rows (the same numbers, not a copy).
  const rows = (f: Float32Array) => f.subarray(POLE_ROWS * MAP_W, (POLE_ROWS + MAP_H) * MAP_W);
  const mountains = rows(planetMountains);
  const lakes = rows(planetLakes);
  const dust = rows(planetDust);

  // Keep the start area clear: push the fields down near the middle.
  const clear = (i: number) => {
    const d = distance(i % MAP_W, Math.floor(i / MAP_W), START_TILE.tx, START_TILE.ty);
    return d < cfg.clearRadius ? 10 : d < cfg.clearRadius * 2 ? (1 - (d - cfg.clearRadius) / cfg.clearRadius) * 0.6 : 0;
  };
  for (let i = 0; i < t.length; i++) {
    const c = clear(i);
    mountains[i] -= c;
    lakes[i] -= c;
  }

  // Mountains: the highest share of tiles.
  const all = [...t.keys()];
  const peaks = topShare(all, mountains, cfg.mountainShare);
  for (const i of peaks) t[i] = TERRAIN.mountain;
  // Lakes sit in the low ground, away from the mountains.
  const lowLevel = cutoff(mountains, 0.55);
  const lowland = all.filter((i) => t[i] === TERRAIN.ground && mountains[i] < lowLevel);
  const pools = topShare(lowland, lakes, cfg.lakeShare, all.length);
  for (const i of pools) t[i] = TERRAIN.lake;
  // Dust patches on what's left.
  const open = all.filter((i) => t[i] === TERRAIN.ground);
  const patches = topShare(open, dust, cfg.dustShare, all.length);
  for (const i of patches) t[i] = TERRAIN.dust;

  for (let n = 0; n < cfg.riverbeds; n++) carveRiverbed(t);

  // The polar regions: the same levels as on the map, so it all looks like one planet.
  const lowest = (picked: number[], f: Float32Array) => picked.reduce((m, i) => Math.min(m, f[i]), Infinity);
  const mountainLevel = lowest(peaks, mountains);
  const lakeLevel = lowest(pools, lakes);
  const dustLevel = lowest(patches, dust);
  const poles = new Uint8Array(MAP_W * POLE_ROWS * 2);
  for (let p = 0; p < poles.length; p++) {
    // North rows are the planet's first rows; south rows come after the map.
    const i = p < MAP_W * POLE_ROWS ? p : p + MAP_W * MAP_H;
    if (planetMountains[i] >= mountainLevel) poles[p] = TERRAIN.mountain;
    else if (planetMountains[i] < lowLevel && planetLakes[i] >= lakeLevel) poles[p] = TERRAIN.lake;
    else if (planetDust[i] >= dustLevel) poles[p] = TERRAIN.dust;
  }

  // The cold: icy patches where it reaches (a few inside the map near its top and bottom),
  // and snow on the highest mountain tops, anywhere.
  const coldSeed = Math.floor(Math.random() * 1000);
  const planet = planetRows(t, poles);
  const tops = [...planetMountains.keys()].filter((i) => planet[i] === TERRAIN.mountain);
  const snowLevel = tops.length ? cutoff(Float32Array.from(tops, (i) => planetMountains[i]), 0.985) : Infinity;
  const kind = (x: number, y: number) => (y < 0 || y >= GLOBE_H ? TERRAIN.mountain : planet[y * MAP_W + wrapX(x)]);
  const changed = planet.slice();
  for (let y = 0; y < GLOBE_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const i = y * MAP_W + x;
      const k = planet[i];
      if (k === TERRAIN.mountain && planetMountains[i] >= snowLevel) {
        // Only in the middle of a mountain mass (mountain all round).
        let inner = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) inner &&= isObstacle(kind(x + dx, y + dy)) && kind(x + dx, y + dy) !== TERRAIN.lake;
        if (inner) changed[i] = TERRAIN.snow;
        continue;
      }
      if (k !== TERRAIN.ground && k !== TERRAIN.dust && k !== TERRAIN.riverbed) continue;
      const toPole = toPoleAt(x, y, coldSeed);
      if (toPole < -0.1) continue;
      // Not in the start area.
      const my = y - POLE_ROWS;
      if (my >= 0 && my < MAP_H && distance(x, my, START_TILE.tx, START_TILE.ty) < cfg.clearRadius * 2) continue;
      if (icyPatch(x, y, coldSeed, toPole) > 0.5) changed[i] = TERRAIN.ice;
    }
  t.set(changed.subarray(MAP_W * POLE_ROWS, MAP_W * (POLE_ROWS + MAP_H)));
  poles.set(changed.subarray(0, MAP_W * POLE_ROWS), 0);
  poles.set(changed.subarray(MAP_W * (POLE_ROWS + MAP_H)), MAP_W * POLE_ROWS);
  return { map: t, poles, coldSeed };
}

/**
 * Polar regions for a map saved before they existed: the map's own rows reflected outward
 * from its top and bottom edges, so they join up without a seam.
 */
export function mirroredPoles(map: Uint8Array): Uint8Array {
  const poles = new Uint8Array(MAP_W * POLE_ROWS * 2);
  for (let k = 0; k < POLE_ROWS; k++) {
    const from = Math.min(k, MAP_H - 1);
    // North: k rows above the top edge. South: k rows below the bottom edge.
    poles.set(map.subarray(from * MAP_W, (from + 1) * MAP_W), (POLE_ROWS - 1 - k) * MAP_W);
    poles.set(map.subarray((MAP_H - 1 - from) * MAP_W, (MAP_H - from) * MAP_W), (POLE_ROWS + k) * MAP_W);
  }
  return poles;
}

/** The planet's terrain all in one: GLOBE_H rows, north pole first (the map in the middle). */
export function planetRows(map: Uint8Array, poles: Uint8Array): Uint8Array {
  const out = new Uint8Array(MAP_W * GLOBE_H);
  out.set(poles.subarray(0, MAP_W * POLE_ROWS), 0);
  out.set(map, MAP_W * POLE_ROWS);
  out.set(poles.subarray(MAP_W * POLE_ROWS), MAP_W * (POLE_ROWS + MAP_H));
  return out;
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
function carveRiverbed(t: Uint8Array) {
  const cfg = CONFIG.terrain;
  const at = (x: number, y: number) => {
    const i = tileIndex(x, y);
    return i < 0 ? -1 : t[i];
  };

  // Start on open ground next to a mountain (where water would have run off).
  let x = 0;
  let y = 0;
  let found = false;
  for (let tries = 0; tries < 500 && !found; tries++) {
    x = Math.floor(Math.random() * MAP_W);
    y = Math.floor(Math.random() * MAP_H);
    const open = at(x, y) === TERRAIN.ground || at(x, y) === TERRAIN.dust;
    found = open && [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].includes(TERRAIN.mountain);
  }
  if (!found) return;

  const length = cfg.riverbedLength[0] + Math.random() * (cfg.riverbedLength[1] - cfg.riverbedLength[0]);
  let angle = Math.random() * Math.PI * 2;
  let fx = x + 0.5;
  let fy = y + 0.5;
  for (let step = 0; step < length; step++) {
    t[tileIndex(x, y)] = TERRAIN.riverbed;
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
    if (next === TERRAIN.mountain || distance(nx, ny, START_TILE.tx, START_TILE.ty) < cfg.clearRadius) {
      angle += Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
      fx = x + 0.5;
      fy = y + 0.5;
      continue;
    }
    // (Across the seam, the bed carries on from the other side.)
    const wrapped = wrapX(nx);
    fx += wrapped - nx;
    x = wrapped;
    y = ny;
  }
}

/**
 * Smooth random values (about -1 to 1) for every tile: bumps about `scale` tiles across, plus smaller detail.
 * It joins up across the left-right seam (the map wraps), so there's no visible line there.
 */
function noiseField(scale: number, height: number): Float32Array {
  const out = new Float32Array(MAP_W * height);
  let amp = 1;
  for (let octave = 0; octave < 4; octave++) {
    // A whole number of cells across the map, so the last one meets the first.
    const across = Math.max(1, Math.round(MAP_W / (scale / 2 ** octave)));
    const cell = MAP_W / across;
    const rows = Math.ceil(height / cell) + 2;
    const grid = Float32Array.from({ length: across * rows }, () => Math.random() * 2 - 1);
    const g = (i: number, j: number) => grid[j * across + (i % across)];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < MAP_W; x++) {
        const gx = x / cell;
        const gy = y / cell;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const sx = smooth(gx - x0);
        const sy = smooth(gy - y0);
        const top = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
        const bottom = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
        out[y * MAP_W + x] += (top + (bottom - top) * sy) * amp;
      }
    amp *= 0.5;
  }
  return out;
}

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}
