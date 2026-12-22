// Makes the planet's surface. Rules only, no drawing.
//
// Every tile has a height level, like a paper contour model (see LEVEL): 5 depths of water,
// 5 steps of land and 5 steps of mountain. What a tile is (lake, mountain, snow...) comes from
// its height, and rivers run downhill: into a lake (a river), or into a hollow where they dry
// up (a dry riverbed ending in a dry lake).

import { toPoleAt, icyPatch } from './cold';
import { CONFIG } from './config';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS, START_TILE, distance, wrapX } from './grid';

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
  /** Running water, from the high ground down into a lake (can't be built on or crossed). */
  river: 7,
  /** A dried-up lake at the end of a dry riverbed: a pale salt flat (just looks; can be built on). */
  dryLake: 8,
} as const;

/**
 * Height levels (one per tile): 0-4 water (0 the deepest), 5-9 land, 10-14 mountain.
 * Snow is the top mountain level (one level lower in the cold, near the poles).
 */
export const LEVEL = { land: 5, mountain: 10, top: 14, steps: 5 } as const;
export type Band = 'water' | 'land' | 'mountain';
export function bandOf(level: number): Band {
  return level < LEVEL.land ? 'water' : level < LEVEL.mountain ? 'land' : 'mountain';
}
export type TerrainKind = keyof typeof TERRAIN;

/** Mountains, lakes and rivers: nothing can be built on them, and slime can't spread onto them. */
export function isObstacle(t: number) {
  return t === TERRAIN.mountain || t === TERRAIN.lake || t === TERRAIN.snow || t === TERRAIN.river;
}
export const isWater = (t: number) => t === TERRAIN.lake || t === TERRAIN.river;
export const isMountain = (t: number) => t === TERRAIN.mountain || t === TERRAIN.snow;

/**
 * A planet's surface: `map` = the map (MAP_W x MAP_H), `poles` = the polar regions beyond its
 * top and bottom (POLE_ROWS rows each, north first; only seen on the globe).
 */
export interface PlanetTerrain {
  map: Uint8Array;
  poles: Uint8Array;
  /** Every tile's height level (see LEVEL), for the whole planet: GLOBE_H rows, north pole first. */
  height: Uint8Array;
  /** Makes this planet's cold (frost, tendrils, ice: see cold.ts) its own. */
  coldSeed: number;
}

/**
 * A new random surface for the whole planet, with the start area (the middle) kept clear.
 * The polar regions come from the same height as the map, so it all looks like one planet.
 */
export function makeTerrain(): PlanetTerrain {
  const cfg = CONFIG.terrain;
  const all = MAP_W * GLOBE_H;
  const off = POLE_ROWS * MAP_W; // where the map's rows start in the planet's
  const mapRows = <T extends Uint8Array | Float32Array>(a: T) => a.subarray(off, off + MAP_W * MAP_H) as T;

  // The ground's height: rolling hills, with bowls pressed in here and there (where lakes collect).
  const hills = noiseField(cfg.featureSize, GLOBE_H);
  const bowls = noiseField(cfg.featureSize * 0.8, GLOBE_H);
  const bowlLevel = cutoff(bowls, 0.75);
  const elev = new Float32Array(all);
  for (let i = 0; i < all; i++) elev[i] = hills[i] - Math.max(0, bowls[i] - bowlLevel) * cfg.basinDepth;
  // The start area: smoothed toward middling land, so it's open and buildable.
  const mapElev = mapRows(elev);
  const middle = cutoff(mapElev, 0.5);
  for (let i = 0; i < mapElev.length; i++) {
    const d = distance(i % MAP_W, Math.floor(i / MAP_W), START_TILE.tx, START_TILE.ty);
    const c = d < cfg.clearRadius ? 1 : d < cfg.clearRadius * 2 ? 1 - (d - cfg.clearRadius) / cfg.clearRadius : 0;
    mapElev[i] += (middle - mapElev[i]) * c;
  }

  // Height levels: water below the water line, mountains above the peak line, land between,
  // each cut into 5 even steps. (Lines set so the map has its share of lakes and mountains.)
  const waterLine = cutoff(mapElev, cfg.lakeShare);
  const peakLine = cutoff(mapElev, 1 - cfg.mountainShare);
  const summit = cutoff(mapElev, 0.998);
  const landStep = (peakLine - waterLine) / LEVEL.steps;
  const peakStep = (summit - peakLine) / LEVEL.steps;
  const height = new Uint8Array(all);
  for (let i = 0; i < all; i++) {
    const e = elev[i];
    height[i] =
      e < waterLine ? 0
      : e < peakLine ? LEVEL.land + Math.min(LEVEL.steps - 1, Math.floor((e - waterLine) / landStep))
      : LEVEL.mountain + Math.min(LEVEL.steps - 1, Math.floor((e - peakLine) / peakStep));
  }
  // Water gets deeper one step per tile from the shore (so lakes are deepest in the middle).
  const shore = stepsFrom(height, (h) => h >= LEVEL.land);
  for (let i = 0; i < all; i++) if (height[i] < LEVEL.land) height[i] = LEVEL.land - Math.min(LEVEL.steps, shore[i]);

  // What each tile is, from its height. Snow on the top step (a step lower where it's cold).
  const coldSeed = Math.floor(Math.random() * 1000);
  const kinds = new Uint8Array(all);
  for (let i = 0; i < all; i++) {
    const h = height[i];
    const x = i % MAP_W;
    const y = (i - x) / MAP_W;
    const snowAt = LEVEL.top - (toPoleAt(x, y, coldSeed) > cfg.coldSnowAt ? 1 : 0);
    kinds[i] = h < LEVEL.land ? TERRAIN.lake : h < LEVEL.mountain ? TERRAIN.ground : h >= snowAt ? TERRAIN.snow : TERRAIN.mountain;
  }

  // Rivers and dry riverbeds, on the map (they run downhill).
  const map = mapRows(kinds);
  for (let n = 0; n < cfg.rivers; n++) traceRiver(map, mapRows(height), mapElev);

  // Icy ground where the polar cold reaches (a few patches inside the map, near its top and bottom).
  for (let y = 0; y < GLOBE_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const i = y * MAP_W + x;
      if (kinds[i] !== TERRAIN.ground) continue;
      const toPole = toPoleAt(x, y, coldSeed);
      if (toPole < -0.1) continue;
      const my = y - POLE_ROWS;
      if (my >= 0 && my < MAP_H && distance(x, my, START_TILE.tx, START_TILE.ty) < cfg.clearRadius * 2) continue;
      if (icyPatch(x, y, coldSeed, toPole) > 0.5) kinds[i] = TERRAIN.ice;
    }

  const poles = new Uint8Array(MAP_W * POLE_ROWS * 2);
  poles.set(kinds.subarray(0, off), 0);
  poles.set(kinds.subarray(off + MAP_W * MAP_H), off);
  return { map: map.slice(), poles, height, coldSeed };
}

/** For every tile, how many steps (4 directions, wrapping left-right) to the nearest tile where `from` is true (0 there). */
function stepsFrom(height: Uint8Array, from: (h: number) => boolean): Uint16Array {
  const rows = height.length / MAP_W;
  const dist = new Uint16Array(height.length).fill(65535);
  let edge: number[] = [];
  height.forEach((h, i) => {
    if (from(h)) {
      dist[i] = 0;
      edge.push(i);
    }
  });
  for (let step = 1; edge.length; step++) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % MAP_W;
      const y = (i - x) / MAP_W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (y + dy < 0 || y + dy >= rows) continue;
        const j = (y + dy) * MAP_W + wrapX(x + dx);
        if (dist[j] === 65535) {
          dist[j] = step;
          next.push(j);
        }
      }
    }
    edge = next;
  }
  return dist;
}

/**
 * One river, from high ground next to the mountains, always taking the lowest way down.
 * If it reaches a lake or another river, it's a river. If it gets stuck in a hollow, it
 * has dried up: a dry riverbed, ending in a small dry lake.
 */
function traceRiver(kind: Uint8Array, height: Uint8Array, elev: Float32Array) {
  const cfg = CONFIG.terrain;
  const at = (x: number, y: number) => (y < 0 || y >= MAP_H ? -1 : y * MAP_W + wrapX(x));
  const nearStart = (i: number) => distance(i % MAP_W, Math.floor(i / MAP_W), START_TILE.tx, START_TILE.ty) < cfg.clearRadius * 1.5;
  const sides = (i: number) => {
    const x = i % MAP_W;
    const y = (i - x) / MAP_W;
    return [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].filter((j) => j >= 0);
  };
  // Where it starts: high land at the foot of a mountain.
  let source = -1;
  for (let tries = 0; tries < 500 && source < 0; tries++) {
    const i = Math.floor(Math.random() * kind.length);
    if (kind[i] !== TERRAIN.ground || height[i] < LEVEL.mountain - 2 || nearStart(i)) continue;
    if (sides(i).some((j) => isMountain(kind[j]))) source = i;
  }
  if (source < 0) return;

  const path = [source];
  const visited = new Set(path);
  let wet = false;
  while (path.length < cfg.riverLength) {
    const here = path[path.length - 1];
    const next = sides(here);
    if (next.some((j) => isWater(kind[j]) && j !== path[path.length - 2])) {
      wet = true;
      break;
    }
    // The lowest way on (a little randomness, so it wanders across flat ground).
    let best = -1;
    let bestElev = Infinity;
    for (const j of next) {
      if (visited.has(j) || isObstacle(kind[j]) || nearStart(j)) continue;
      const e = elev[j] + Math.random() * cfg.riverWander;
      if (e < bestElev) [best, bestElev] = [j, e];
    }
    // Nowhere lower to go: a hollow.
    if (best < 0 || bestElev > elev[here] + cfg.riverWander) break;
    path.push(best);
    visited.add(best);
  }
  if (!wet && path.length < cfg.riverbedMin) return;
  for (const i of path) kind[i] = wet ? TERRAIN.river : TERRAIN.riverbed;
  if (wet) return;

  // The dry lake: the lowest ground around where it ended, a few tiles of it.
  const size = cfg.dryLakeSize[0] + Math.floor(Math.random() * (cfg.dryLakeSize[1] - cfg.dryLakeSize[0] + 1));
  const lake = [path[path.length - 1]];
  const seen = new Set(lake);
  while (lake.length < size) {
    let best = -1;
    for (const i of lake)
      for (const j of sides(i))
        if (!seen.has(j) && (kind[j] === TERRAIN.ground || kind[j] === TERRAIN.riverbed) && !nearStart(j) && (best < 0 || elev[j] < elev[best])) best = j;
    if (best < 0) break;
    seen.add(best);
    lake.push(best);
  }
  for (const i of lake) kind[i] = TERRAIN.dryLake;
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

/** The field value that this fraction of tiles is below. */
function cutoff(field: Float32Array, fraction: number): number {
  const sorted = Float32Array.from(field).sort();
  return sorted[Math.floor(fraction * (sorted.length - 1))];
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
