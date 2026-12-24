// Weather: heatwaves and cold snaps, big areas that get much hotter or colder for a few
// minutes. Rules only, no drawing (Thermal View shows them; the ice melts and grows by itself).
//
// One starts at a random spot: anywhere on the planet, or (CONFIG.weather.nearShare of them)
// somewhere round the Command Center. Its air settles over the land like a liquid poured out
// there: it fills the low ground first and spills over the lowest way out, until it covers as
// many tiles as it has. The deeper a tile lies under the air's top, the more it's felt, so
// valleys get the worst of it, slopes fade out and peaks stand clear. As it comes and goes the
// air rises out of the low ground and drains back into it.
//
// An event's shape is worked out once (from its spot, its size and the land), not saved.

import { fbm } from './cold';
import { CONFIG } from './config';
import { MAP_H, MAP_W, deltaX, wrapX } from './grid';
import { LEVEL } from './terrain';
import type { World } from './world';

export type WeatherKind = 'heat' | 'cold';

export interface WeatherEvent {
  kind: WeatherKind;
  /** Where its air came down. */
  tx: number;
  ty: number;
  /** How many tiles it covers. */
  size: number;
  /** Degrees it adds where it's deepest (below 0: colder). */
  degrees: number;
  /** World.time when it began. */
  startedAt: number;
  /** Seconds it stays at full strength (between rising and draining away). */
  hold: number;
}

export interface Weather {
  events: WeatherEvent[];
  /** Seconds until the next one. */
  nextIn: number;
}

const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);

export function newWeather(): Weather {
  return { events: [], nextIn: CONFIG.weather.firstAfter };
}

/** Starts and ends events. */
export function updateWeather(w: World, dt: number) {
  const c = CONFIG.weather;
  w.weather.events = w.weather.events.filter((e) => w.time < e.startedAt + c.riseSeconds * 2 + e.hold);
  w.weather.nextIn -= dt;
  if (w.weather.nextIn > 0) return;
  w.weather.nextIn = between(c.every);
  if (c.enabled && w.weather.events.length < c.most) w.weather.events.push(newEvent(w));
}

function newEvent(w: World): WeatherEvent {
  const c = CONFIG.weather;
  let tx = Math.floor(Math.random() * MAP_W);
  let ty = Math.floor(Math.random() * MAP_H);
  if (Math.random() < c.nearShare) {
    // Somewhere in a circle round the Command Center.
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * c.nearRange;
    tx = wrapX(Math.round(w.home.tx + Math.cos(a) * d));
    ty = Math.max(0, Math.min(MAP_H - 1, Math.round(w.home.ty + Math.sin(a) * d)));
  }
  const kind: WeatherKind = Math.random() < c.heatShare ? 'heat' : 'cold';
  return { kind, tx, ty, size: Math.round(between(c.size)), degrees: between(kind === 'heat' ? c.heat : c.cold), startedAt: w.time, hold: between(c.hold) };
}

/** How far an event has risen, 0 to 1: up, held, and back down. In steps, as the whole temperature map is worked out again for each. */
function risen(e: WeatherEvent, time: number): number {
  const c = CONFIG.weather;
  const t = time - e.startedAt;
  const up = Math.min(1, t / c.riseSeconds, (c.riseSeconds * 2 + e.hold - t) / c.riseSeconds);
  return Math.max(0, Math.round(up * c.steps) / c.steps);
}

/** Changes when the weather does (as far as the temperatures go). */
export function weatherKey(w: World): string {
  return w.weather.events.map((e) => `${e.tx},${e.ty},${e.startedAt},${risen(e, w.time)}`).join(';');
}

/** An event's tiles, and how deep under its air each one is: 0 (its edge) to 1 (full strength). */
interface Shape {
  land: Float32Array;
  tiles: Int32Array;
  depth: Float32Array;
}
const shapes = new WeakMap<WeatherEvent, Shape>();

/** Adds the weather to `warmth` (degrees on each tile). `land`: the land's height levels, smoothed. Where events overlap, the strongest heat and the strongest cold count, not their sum. */
export function addWeather(w: World, land: Float32Array, warmth: Float32Array) {
  for (const kind of ['heat', 'cold'] as const) {
    const events = w.weather.events.filter((e) => e.kind === kind);
    if (!events.length) continue;
    const felt = new Map<number, number>();
    for (const e of events) {
      const up = risen(e, w.time);
      if (!up) continue;
      const { tiles, depth } = shapeOf(e, w, land);
      for (let k = 0; k < tiles.length; k++) {
        // (While it rises or drains, only the deepest ground is under it.)
        const d = depth[k] - (1 - up);
        if (d <= 0) continue;
        const degrees = d * e.degrees;
        if (Math.abs(degrees) > Math.abs(felt.get(tiles[k]) ?? 0)) felt.set(tiles[k], degrees);
      }
    }
    for (const [i, degrees] of felt) warmth[i] += degrees;
  }
}

function shapeOf(e: WeatherEvent, w: World, land: Float32Array): Shape {
  const have = shapes.get(e);
  if (have?.land === land) return have;
  const shape = { land, ...settle(e, w.coldSeed, land) };
  shapes.set(e, shape);
  return shape;
}

/**
 * Pours an event's air out at its spot: always onto the lowest tile next to what it covers
 * already. "Low" is the land's height, plus a little for the distance (so that it doesn't run
 * off down one long valley) and a little unevenness (so that it's ragged on flat land).
 */
function settle(e: WeatherEvent, seed: number, land: Float32Array): { tiles: Int32Array; depth: Float32Array } {
  const c = CONFIG.weather;
  const level = (i: number) => {
    const tx = i % MAP_W;
    const ty = (i - tx) / MAP_W;
    const ragged = (fbm(tx / 12 + seed + 50, ty / 12, MAP_W / 12, 3) - 0.5) * 2 * c.ragged;
    // (The sea and the lowest land count as one level: otherwise most of it runs out to sea.)
    return Math.max(land[i], LEVEL.land + c.floor) + Math.hypot(deltaX(e.tx, tx), ty - e.ty) * c.spread + ragged;
  };
  const size = Math.min(e.size, MAP_W * MAP_H);
  const tiles = new Int32Array(size);
  const depth = new Float32Array(size);
  const seen = new Uint8Array(MAP_W * MAP_H);
  const heap = new LowestFirst();
  const add = (i: number) => {
    if (seen[i]) return;
    seen[i] = 1;
    heap.push(i, level(i));
  };
  add(e.ty * MAP_W + e.tx);
  let n = 0;
  let top = -Infinity;
  let bottom = Infinity;
  while (n < size && heap.size) {
    const h = heap.lowest;
    const i = heap.pop();
    tiles[n] = i;
    depth[n++] = h;
    top = Math.max(top, h);
    bottom = Math.min(bottom, h);
    const tx = i % MAP_W;
    add(i - tx + wrapX(tx - 1));
    add(i - tx + wrapX(tx + 1));
    if (i >= MAP_W) add(i - MAP_W);
    if (i < MAP_W * (MAP_H - 1)) add(i + MAP_W);
  }
  // From heights to how deep under the air's top they are.
  const full = Math.max(0.01, Math.min(c.depth, top - bottom));
  for (let k = 0; k < n; k++) depth[k] = Math.min(1, (top - depth[k]) / full);
  return { tiles: tiles.subarray(0, n), depth: depth.subarray(0, n) };
}

/** Tiles waiting their turn, the lowest first (a binary heap). */
class LowestFirst {
  private tiles: number[] = [];
  private levels: number[] = [];

  get size() {
    return this.tiles.length;
  }
  get lowest() {
    return this.levels[0];
  }

  push(tile: number, level: number) {
    const { tiles, levels } = this;
    let k = tiles.length;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (levels[up] <= level) break;
      tiles[k] = tiles[up];
      levels[k] = levels[up];
      k = up;
    }
    tiles[k] = tile;
    levels[k] = level;
  }

  pop(): number {
    const { tiles, levels } = this;
    const first = tiles[0];
    const tile = tiles.pop()!;
    const level = levels.pop()!;
    const n = tiles.length;
    if (!n) return first;
    let k = 0;
    for (;;) {
      let down = k * 2 + 1;
      if (down >= n) break;
      if (down + 1 < n && levels[down + 1] < levels[down]) down++;
      if (levels[down] >= level) break;
      tiles[k] = tiles[down];
      levels[k] = levels[down];
      k = down;
    }
    tiles[k] = tile;
    levels[k] = level;
    return first;
  }
}

/** The weather from a save (older saves have none). */
export function readWeather(saved: unknown): Weather {
  const weather = newWeather();
  const s = saved as Partial<Weather> | undefined;
  if (typeof s?.nextIn === 'number' && Number.isFinite(s.nextIn)) weather.nextIn = s.nextIn;
  if (Array.isArray(s?.events))
    weather.events = s.events.filter(
      (e) =>
        !!e && (e.kind === 'heat' || e.kind === 'cold') && [e.tx, e.ty, e.size, e.degrees, e.startedAt, e.hold].every((v) => Number.isFinite(v)) &&
        Number.isInteger(e.tx) && Number.isInteger(e.ty) && Number.isInteger(e.size) && e.tx >= 0 && e.tx < MAP_W && e.ty >= 0 && e.ty < MAP_H && e.size > 0,
    );
  return weather;
}
