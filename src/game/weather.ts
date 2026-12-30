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
// An event's shape is worked out once (from its spot, its size and the land), a little at a time
// while it's on its way, and not saved. What the heat and cold do to buildings is in world.ts.

import { fbm } from './cold';
import { CONFIG } from './config';
import { MAP_H, MAP_W, deltaX, wrapX } from './grid';
import { forClouds, readStorms, stormKey, updateStorms, type Storm } from './rain';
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
  /** World.time when it arrives (later than now: it's on its way). */
  startedAt: number;
  /** Seconds it stays at full strength (between rising and draining away). */
  hold: number;
}

export interface Weather {
  events: WeatherEvent[];
  /** Seconds until the next one. */
  nextIn: number;
  /** Rainstorms (rain.ts), and the seconds until the next. */
  storms: Storm[];
  nextStormIn: number;
}

const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);

export function newWeather(): Weather {
  return { events: [], nextIn: CONFIG.weather.firstAfter, storms: [], nextStormIn: CONFIG.weather.rain.firstAfter };
}

/** Starts and ends events. */
export function updateWeather(w: World, dt: number) {
  updateStorms(w, dt);
  const c = CONFIG.weather;
  w.weather.events = w.weather.events.filter((e) => w.time < e.startedAt + c.riseSeconds * 2 + e.hold);
  w.weather.nextIn -= dt;
  if (w.weather.nextIn > 0) return;
  w.weather.nextIn = between(c.every);
  if (c.enabled && w.weather.events.length < c.most) w.weather.events.push(newEvent(w));
}

/** How strong the weather is: milder as the planet's surplus heat goes (recovery.ts). */
const calm = (w: World) => 1 - CONFIG.recovery.heat.extremes * (1 - w.pollution.heat);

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
  return { kind, tx, ty, size: Math.round(between(c.size)), degrees: between(kind === 'heat' ? c.heat : c.cold) * calm(w), startedAt: w.time + c.warnSeconds + c.surveyWarn, hold: between(c.hold) };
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
  return w.weather.events.map((e) => `${e.tx},${e.ty},${e.startedAt},${risen(e, w.time)}`).join(';') + '|' + stormKey(w);
}

/** An event's tiles, and how deep under its air each one is: 0 (its edge) to 1 (full strength). */
interface Shape {
  land: Float32Array;
  tiles: Int32Array;
  depth: Float32Array;
}
/** The shapes worked out, and the ones being worked out. */
const shapes = new WeakMap<WeatherEvent, Shape>();
const settling = new WeakMap<WeatherEvent, Settling>();

/** Degrees each tile gets from heatwaves, and from cold snaps, and both together (0 outside `tiles`). Kept, to be used again. */
let sums: { heat: Float32Array; cold: Float32Array; both: Float32Array; tiles: number[] } | null = null;

/**
 * The tiles under the weather now, and the degrees it adds to each. `land`: the land's height
 * levels, smoothed; `margin`: how much colder than freezing each tile is without the weather.
 * Where events overlap, the strongest heat and the strongest cold count, not
 * their sum.
 */
export function weatherDegrees(w: World, land: Float32Array, margin: Float32Array): { tiles: number[]; degrees: Float32Array } {
  const size = MAP_W * MAP_H;
  sums ??= { heat: new Float32Array(size), cold: new Float32Array(size), both: new Float32Array(size), tiles: [] };
  const { heat, cold, both } = sums;
  for (const i of sums.tiles) heat[i] = cold[i] = both[i] = 0;
  const tiles: number[] = (sums.tiles = []);
  for (const e of w.weather.events) {
    const up = risen(e, w.time);
    if (!up) continue;
    const shape = shapeOf(e, w, land);
    const felt = e.kind === 'heat' ? heat : cold;
    for (let k = 0; k < shape.tiles.length; k++) {
      // (While it rises or drains, only the deepest ground is under it.)
      const d = shape.depth[k] - (1 - up);
      if (d <= 0) continue;
      const i = shape.tiles[k];
      if (!heat[i] && !cold[i]) tiles.push(i);
      const degrees = d * e.degrees;
      if (Math.abs(degrees) > Math.abs(felt[i])) felt[i] = degrees;
    }
  }
  for (const i of tiles) both[i] = heat[i] + cold[i];
  // Rain: breaks the heat, and cools a little, but never as far as freezing.
  const seen = new Set<number>();
  forClouds(w, (i, thick) => {
    if (seen.has(i)) return;
    seen.add(i);
    if (!heat[i] && !cold[i]) tiles.push(i);
    const degrees = heat[i] * (1 - thick) + cold[i];
    const now = degrees - margin[i];
    both[i] = degrees - Math.min(CONFIG.weather.rain.cools * thick, Math.max(0, now - 1));
  });
  return { tiles, degrees: both };
}

/** Gets on with the first shape not finished yet, a few hundred tiles at a time. */
export function settleWeather(w: World, land: Float32Array) {
  const e = w.weather.events.find((x) => shapes.get(x)?.land !== land);
  if (e) step(e, w, land, CONFIG.weather.tilesPerStep);
}

/** An event's shape, finished now if it wasn't (a game just loaded). */
function shapeOf(e: WeatherEvent, w: World, land: Float32Array): Shape {
  const have = shapes.get(e);
  return have?.land === land ? have : step(e, w, land, Infinity)!;
}

function step(e: WeatherEvent, w: World, land: Float32Array, most: number): Shape | null {
  let s = settling.get(e);
  if (s?.land !== land) settling.set(e, (s = new Settling(e, w.coldSeed, land)));
  const shape = s.run(most);
  if (shape) {
    shapes.set(e, shape);
    settling.delete(e);
  }
  return shape;
}

/** What an event on its way (or here) will do to some tiles at its worst: the degrees it adds to each. Null while its shape isn't ready. */
export function forecast(e: WeatherEvent, tiles: number[]): number[] | null {
  const shape = shapes.get(e);
  if (!shape) return null;
  return tiles.map((i) => {
    const k = shape.tiles.indexOf(i);
    return k < 0 ? 0 : shape.depth[k] * e.degrees;
  });
}

/**
 * Pours an event's air out at its spot: always onto the lowest tile next to what it covers
 * already. "Low" is the land's height, plus a little for the distance (so that it doesn't run
 * off down one long valley) and a little unevenness (so that it's ragged on flat land).
 */
class Settling {
  private tiles: Int32Array;
  private levels: Float32Array;
  private seen = new Uint8Array(MAP_W * MAP_H);
  private heap = new LowestFirst();
  private n = 0;
  private top = -Infinity;
  private bottom = Infinity;

  private e: WeatherEvent;
  private seed: number;
  readonly land: Float32Array;

  constructor(e: WeatherEvent, seed: number, land: Float32Array) {
    this.e = e;
    this.seed = seed;
    this.land = land;
    this.tiles = new Int32Array(Math.min(e.size, MAP_W * MAP_H));
    this.levels = new Float32Array(this.tiles.length);
    this.add(e.ty * MAP_W + e.tx);
  }

  private add(i: number) {
    if (this.seen[i]) return;
    this.seen[i] = 1;
    const c = CONFIG.weather;
    const tx = i % MAP_W;
    const ty = (i - tx) / MAP_W;
    const ragged = (fbm(tx / 12 + this.seed + 50, ty / 12, MAP_W / 12, 3) - 0.5) * 2 * c.ragged;
    // (The sea and the lowest land count as one level: otherwise most of it runs out to sea.)
    this.heap.push(i, Math.max(this.land[i], LEVEL.land + c.floor) + Math.hypot(deltaX(this.e.tx, tx), ty - this.e.ty) * c.spread + ragged);
  }

  /** Covers up to `most` more tiles. Returns the shape once it's all there. */
  run(most: number): Shape | null {
    const { tiles, levels, heap } = this;
    for (let left = most; left > 0 && this.n < tiles.length && heap.size; left--) {
      const level = heap.lowest;
      const i = heap.pop();
      tiles[this.n] = i;
      levels[this.n++] = level;
      this.top = Math.max(this.top, level);
      this.bottom = Math.min(this.bottom, level);
      const tx = i % MAP_W;
      this.add(i - tx + wrapX(tx - 1));
      this.add(i - tx + wrapX(tx + 1));
      if (i >= MAP_W) this.add(i - MAP_W);
      if (i < MAP_W * (MAP_H - 1)) this.add(i + MAP_W);
    }
    if (this.n < tiles.length && heap.size) return null;
    // From heights to how deep under the air's top they are.
    const full = Math.max(0.01, Math.min(CONFIG.weather.depth, this.top - this.bottom));
    return { land: this.land, tiles: tiles.subarray(0, this.n), depth: levels.subarray(0, this.n).map((h) => Math.min(1, (this.top - h) / full)) };
  }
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
  weather.storms = readStorms(s?.storms);
  if (typeof s?.nextStormIn === 'number' && Number.isFinite(s.nextStormIn)) weather.nextStormIn = s.nextStormIn;
  if (Array.isArray(s?.events))
    weather.events = s.events.filter(
      (e) =>
        !!e && (e.kind === 'heat' || e.kind === 'cold') && [e.tx, e.ty, e.size, e.degrees, e.startedAt, e.hold].every((v) => Number.isFinite(v)) &&
        Number.isInteger(e.tx) && Number.isInteger(e.ty) && Number.isInteger(e.size) && e.tx >= 0 && e.tx < MAP_W && e.ty >= 0 && e.ty < MAP_H && e.size > 0,
    );
  return weather;
}
