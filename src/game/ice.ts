// Ice and snow, coming and going with the temperature. Rules only, no drawing (iceRender.ts).
//
// Every tile has a coldness, in degrees: colder toward the poles (CONFIG.ice.poleCold) and
// higher up (peakCold), with a little random unevenness. Ice wants to be wherever that is more
// than `freezeAt` above the planet's temperature (World.temperature + ice.shift, plus any
// Climate Regulator or weather (weather.ts) there): that's snow. From its edges it flows the steepest way down the
// slopes as glaciers, onto ground a little too warm to freeze (glacier.reach), gathering in the
// valleys below the snowy peaks like water draining.
//
// The ice doesn't jump to where it wants to be: every few seconds (ice.seconds) its edges may
// move a tile, melting back from ground that has got too warm (sometimes leaving a meltwater
// pool in a hollow) or growing onto ground that has got cold enough. Just past freezing that's
// a slow creep; only well past it (ice.fastAt: inside a Climate Regulator's circle, or a big change in
// the planet's temperature) is it quick.

import { fbm } from './cold';
import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { LEVEL, isWater } from './terrain';
import { settleWeather, weatherDegrees, weatherKey } from './weather';
import type { World } from './world';

/** What the ice wants on each tile now: none, snow (forms there) or glacier (flowed there). */
export const ICE_WANT = { none: 0, snow: 1, glacier: 2 } as const;

/** A Climate Regulator at work: everything within `radius` tiles is `target` degrees, going back to normal over `edge` more. */
export interface ClimateSource {
  tx: number;
  ty: number;
  target: number;
  radius: number;
  edge: number;
}

/** Worked out from the planet (and the settings), kept between steps. */
interface Field {
  height: Uint8Array;
  seed: number;
  /** Settings the coldness was worked out with. */
  coldKey: string;
  /** Each tile's coldness (degrees). */
  cold: Float32Array;
  /** The height levels blurred into smooth slopes, for the way glaciers flow down into the valleys. */
  smooth: Float32Array;
  /** What the target was worked out for (temperature, settings, Climate Regulators). */
  wantKey: string;
  /** How far Climate Regulators have each tile in hold: 0 (not at all) to 1 (always at their target). */
  hold: Float32Array;
  /** How much colder than freezing each tile would be without any Climate Regulator, or weather. */
  wild: Float32Array;
  /** The degrees the weather adds to each tile outside their hold (null: not worked out yet). */
  weather: Float32Array | null;
  /** How much colder than freezing each tile is (below 0: warmer). */
  margin: Float32Array;
  want: Uint8Array;
  /** The same two for the climate alone, without the weather. */
  baseMargin: Float32Array;
  baseWant: Uint8Array;
  /** The planet's average temperature, with the weather and without; each row's share of it per tile, and their total. */
  average: number;
  baseAverage: number;
  area: Float32Array;
  weight: number;
  /** What the weather was worked out for, and the tiles under it. */
  weatherKey: string;
  weatherTiles: number[];
  /** Goes up whenever any temperature changes. */
  stamp: number;
}
let field: Field | null = null;

/**
 * For the zoomed-out land (landFar.ts): the 16 x 16 tile blocks where ice or pools changed since it
 * last asked, and a count that goes up when all of it changed at once (settleIce).
 */
const changedBlocks = new Set<number>();
let settled = 0;
export const ICE_BLOCK = 16;
export function takeIceChanges(): { blocks: number[]; settled: number } {
  const blocks = [...changedBlocks];
  changedBlocks.clear();
  return { blocks, settled };
}
/** For the land close up (terrainRender.ts): tiles on or beside a lake where ice changed since it last asked. */
let changedShores: number[] = [];
export function takeIceTiles(): number[] {
  const tiles = changedShores;
  changedShores = [];
  return tiles;
}
function noteChanged(w: World, i: number) {
  const blockOf = (j: number) => {
    const tx = j % MAP_W;
    return Math.floor((j - tx) / MAP_W / ICE_BLOCK) * (MAP_W / ICE_BLOCK) + Math.floor(tx / ICE_BLOCK);
  };
  changedBlocks.add(blockOf(i));
  const beside = around(i, []);
  if (![i, ...beside].some((j) => w.height[j] < LEVEL.land)) return;
  // (A lake's ice is paler beside snowy land: the tiles next to it change too.)
  changedShores.push(i);
  for (const j of beside) changedBlocks.add(blockOf(j));
}

/** How much colder than freezing a tile is (degrees; below 0: warmer), as last worked out. */
export function iceMargin(i: number): number {
  return field?.margin[i] ?? 0;
}

/** The planet's temperature now (degrees): its own, plus the live setting ice.shift, plus what recovering changes (in half degrees, as everything is worked out again for each). */
export function temperatureOf(w: World) {
  return w.temperature + CONFIG.ice.shift + Math.round(CONFIG.recovery.heat.shift * (1 - w.pollution.heat) * 2) / 2;
}

function coldOf(w: World, f: Field) {
  const c = CONFIG.ice;
  const key = [c.poleCold, c.polePower, c.peakCold, c.airMix, c.roughness].join();
  if (f.coldKey === key) return;
  f.coldKey = key;
  const span = LEVEL.top - LEVEL.land;
  for (let ty = 0; ty < MAP_H; ty++) {
    const lat = Math.abs(((ty + 0.5) / MAP_H) * 2 - 1);
    const pole = c.poleCold * Math.pow(lat, c.polePower);
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      // (The air mixes: partly the height of the land around it, not just its own.)
      const height = w.height[i] + (f.smooth[i] - w.height[i]) * c.airMix;
      const up = Math.max(0, height - LEVEL.land) / span;
      const rough = (fbm(tx / 7 + w.coldSeed, ty / 7, MAP_W / 7, 3) - 0.5) * 2 * c.roughness;
      f.cold[i] = pole + c.peakCold * up + rough;
    }
  }
  f.wantKey = '';
}

function fieldOf(w: World): Field {
  if (!field || field.height !== w.height || field.seed !== w.coldSeed) {
    const size = MAP_W * MAP_H;
    field = {
      height: w.height,
      seed: w.coldSeed,
      coldKey: '',
      cold: new Float32Array(size),
      smooth: smoothHeight(w.height),
      wantKey: '',
      hold: new Float32Array(size),
      wild: new Float32Array(size),
      weather: null,
      margin: new Float32Array(size),
      want: new Uint8Array(size),
      baseMargin: new Float32Array(size),
      baseWant: new Uint8Array(size),
      average: 0,
      baseAverage: 0,
      area: new Float32Array(MAP_H),
      weight: 1,
      weatherKey: '',
      weatherTiles: [],
      stamp: (field?.stamp ?? 0) + 1,
    };
  }
  coldOf(w, field);
  return field;
}

/** The height levels blurred (a box blur, 3 tiles each way, twice) into smooth slopes and valleys. */
function smoothHeight(height: Uint8Array): Float32Array {
  const R = 3;
  let a = Float32Array.from(height);
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(a.length);
    for (let ty = 0; ty < MAP_H; ty++)
      for (let tx = 0; tx < MAP_W; tx++) {
        let sum = 0;
        for (let d = -R; d <= R; d++) sum += a[ty * MAP_W + wrapX(tx + d)];
        b[ty * MAP_W + tx] = sum / (2 * R + 1);
      }
    const c = new Float32Array(a.length);
    for (let ty = 0; ty < MAP_H; ty++)
      for (let tx = 0; tx < MAP_W; tx++) {
        let sum = 0;
        let n = 0;
        for (let d = -R; d <= R; d++) {
          const y = ty + d;
          if (y < 0 || y >= MAP_H) continue;
          sum += b[y * MAP_W + tx];
          n++;
        }
        c[ty * MAP_W + tx] = sum / n;
      }
    a = c;
  }
  return a;
}

/** The eight tiles round tile i (fewer at the top and bottom rows). */
function around8(i: number, out: number[]) {
  out.length = 0;
  const tx = i % MAP_W;
  const ty = (i - tx) / MAP_W;
  for (let dy = -1; dy <= 1; dy++) {
    const y = ty + dy;
    if (y < 0 || y >= MAP_H) continue;
    for (let dx = -1; dx <= 1; dx++) if (dx || dy) out.push(y * MAP_W + wrapX(tx + dx));
  }
  return out;
}

/** The four tiles next to tile i (the map wraps left-right; none off the top or bottom). */
function around(i: number, out: number[]) {
  out.length = 0;
  const tx = i % MAP_W;
  const ty = (i - tx) / MAP_W;
  const row = ty * MAP_W;
  out.push(row + wrapX(tx - 1), row + wrapX(tx + 1));
  if (ty > 0) out.push(i - MAP_W);
  if (ty < MAP_H - 1) out.push(i + MAP_W);
  return out;
}

/**
 * Works out where the ice wants to be (Field.want), if anything it depends on has changed. In
 * two parts, as the first goes through the whole planet and the second only through the tiles
 * under the weather: the climate (the planet, Climate Regulators), then the weather on top.
 */
function wantOf(w: World, sources: ClimateSource[]): Field {
  const f = fieldOf(w);
  const c = CONFIG.ice;
  const key = [temperatureOf(w), c.freezeAt, c.glacier.length, c.glacier.reach, c.glacier.width, f.coldKey, ...sources.map((s) => Object.values(s).join())].join('|');
  if (f.wantKey !== key) {
    f.wantKey = key;
    climate(w, f, sources);
    f.margin.set(f.baseMargin);
    f.want.set(f.baseWant);
    f.average = f.baseAverage;
    f.weatherTiles = [];
    f.weatherKey = '';
    f.stamp++;
  }
  const weather = weatherKey(w);
  if (f.weatherKey !== weather) {
    f.weatherKey = weather;
    underWeather(w, f);
    f.stamp++;
  }
  return f;
}

/** The first part: the climate, without the weather (baseMargin, baseWant). */
function climate(w: World, f: Field, sources: ClimateSource[]) {
  const c = CONFIG.ice;
  const t = temperatureOf(w);
  const { hold, wild, baseMargin: margin, baseWant: want } = f;
  for (let i = 0; i < wild.length; i++) margin[i] = wild[i] = f.cold[i] - (c.freezeAt + t);
  // Climate Regulators: their target inside their circle, and back to normal just outside it.
  // (Where two reach, the one with the firmer hold counts.)
  hold.fill(0);
  for (const s of sources) {
    const r = Math.ceil(s.radius + s.edge);
    for (let dy = -r; dy <= r; dy++) {
      const ty = s.ty + dy;
      if (ty < 0 || ty >= MAP_H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        const k = d <= s.radius ? 1 : 1 - (d - s.radius) / Math.max(0.01, s.edge);
        const i = ty * MAP_W + wrapX(s.tx + dx);
        if (k <= hold[i]) continue;
        hold[i] = k;
        margin[i] = wild[i] * (1 - k) - s.target * k;
      }
    }
  }
  // Snow where it's cold enough. And the average temperature: each row counted by its real
  // area on the globe (rows near the poles are smaller).
  let sum = 0;
  f.weight = 0;
  for (let ty = 0; ty < MAP_H; ty++) {
    let row = 0;
    for (let i = ty * MAP_W; i < (ty + 1) * MAP_W; i++) {
      const m = margin[i];
      row += m;
      want[i] = m > 0 ? ICE_WANT.snow : ICE_WANT.none;
    }
    f.area[ty] = Math.cos((((ty + 0.5) / MAP_H) * 2 - 1) * (Math.PI / 2)) / MAP_W;
    sum -= row * f.area[ty];
    f.weight += f.area[ty] * MAP_W;
  }
  f.baseAverage = sum / f.weight;
  // Glaciers: from each tile along the snow's edge, ice flows the steepest way down the smooth
  // slopes (so the flows from a whole snowfield gather in the valleys, like water), as many
  // tiles as glacier.length for each degree the snow is colder than freezing, until the
  // ground levels out or gets too warm (glacier.reach). Wider near the snow, narrowing to its tip.
  const next: number[] = [];
  const side: number[] = [];
  for (let i = 0; i < want.length; i++) {
    if (want[i] !== ICE_WANT.snow || !besideOther(want, i, ICE_WANT.snow)) continue;
    const full = margin[i] * c.glacier.length;
    let left = full;
    let at = i;
    while (left > 0) {
      let low = at;
      for (const n of around8(at, next)) if (f.smooth[n] < f.smooth[low] - 1e-4) low = n;
      if (low === at || margin[low] <= -c.glacier.reach) break;
      at = low;
      left -= 1;
      if (want[at] !== ICE_WANT.snow) want[at] = ICE_WANT.glacier;
      // Its width: tiles either side, fewer toward its tip.
      if (Math.round(c.glacier.width * (left / full)) >= 1)
        for (const n of around(at, side)) if (want[n] === ICE_WANT.none && margin[n] > -c.glacier.reach) want[n] = ICE_WANT.glacier;
    }
  }
}

/**
 * The second part: only the tiles under the weather are put back to the climate and worked out
 * again. (A cold snap makes snow, but is over too soon for glaciers to flow from it.)
 */
function underWeather(w: World, f: Field) {
  const { reach } = CONFIG.ice.glacier;
  for (const i of f.weatherTiles) {
    f.margin[i] = f.baseMargin[i];
    f.want[i] = f.baseWant[i];
  }
  const { tiles, degrees } = weatherDegrees(w, f.smooth, f.wild);
  f.weather = degrees;
  let sum = 0;
  for (const i of tiles) {
    // (A Climate Regulator keeps the weather out, as far as its hold goes.)
    const felt = degrees[i] * (1 - f.hold[i]);
    const m = (f.margin[i] = f.baseMargin[i] - felt);
    sum += felt * f.area[Math.floor(i / MAP_W)];
    f.want[i] = m > 0 ? ICE_WANT.snow : f.baseWant[i] === ICE_WANT.glacier && m > -reach ? ICE_WANT.glacier : ICE_WANT.none;
  }
  f.average = f.baseAverage + sum / f.weight;
  f.weatherTiles = tiles;
}

/** Whether any of the four tiles next to tile i has something other than `value`. (Asked for most tiles, so no lists.) */
function besideOther(a: Uint8Array, i: number, value: number): boolean {
  const tx = i % MAP_W;
  return (
    a[tx ? i - 1 : i + MAP_W - 1] !== value ||
    a[tx < MAP_W - 1 ? i + 1 : i - MAP_W + 1] !== value ||
    (i >= MAP_W && a[i - MAP_W] !== value) ||
    (i < MAP_W * (MAP_H - 1) && a[i + MAP_W] !== value)
  );
}

/** Gets on with working out the shapes of the weather on its way, a little at a time (ready long before it arrives). */
export function readyWeather(w: World) {
  if (w.weather.events.length) settleWeather(w, fieldOf(w).smooth);
}

/** Works out where the ice wants to be now (for the drawing, before the first step: a loaded save). */
export function prepareIce(w: World, sources: ClimateSource[]) {
  wantOf(w, sources);
}

/** What the ice wants on a tile now (ICE_WANT), as last worked out. */
export function iceWant(i: number): number {
  return field?.want[i] ?? ICE_WANT.none;
}

/** Whether ice can't go on this tile: a building, slime, a wreck or a geothermal vent is there. */
function kept(w: World, i: number) {
  return !!w.tiles[i] || !!w.slime[i] || w.cache.salvageAt.has(i) || w.cache.heatAt.has(i);
}

/** Puts the ice where it wants to be straight away (a new planet, or a save from before ice). */
export function settleIce(w: World, sources: ClimateSource[]) {
  const f = wantOf(w, sources);
  for (let i = 0; i < w.ice.length; i++) w.ice[i] = f.want[i] && !kept(w, i) ? 1 : 0;
  w.pools.fill(0);
  changedBlocks.clear();
  settled++;
}

/**
 * One step of the ice (every CONFIG.ice.seconds): its edges melt back from ground too warm
 * for it, or grow onto ground cold enough. Returns the tiles that changed. The planet is done a
 * band at a time, `part` of `parts` on each call, so no single frame has it all to do.
 */
export function stepIce(w: World, sources: ClimateSource[], part = 0, parts = 1): number[] {
  const c = CONFIG.ice;
  const f = wantOf(w, sources);
  const freeze: number[] = [];
  const melt: number[] = [];
  const dry: number[] = [];
  const next: number[] = [];
  // How quickly a tile changes: a crawl just past freezing, full speed `fastAt` degrees past it
  // (inside a Climate Regulator's circle, or a big change in the planet's temperature).
  const speed = (degrees: number) => Math.max(c.slowest, Math.min(1, degrees / Math.max(0.01, c.fastAt)));
  // (Whole blocks, so a picture of a block isn't made again twice in one step.)
  const row = (p: number) => Math.floor((p * (MAP_H / ICE_BLOCK)) / parts) * ICE_BLOCK * MAP_W;
  for (let i = row(part); i < row(part + 1); i++) {
    const want = f.want[i];
    if (w.ice[i]) {
      if (want) continue;
      // Melting, from its edges only.
      if (besideOther(w.ice, i, 1) && Math.random() < c.meltChance * speed(-f.margin[i])) melt.push(i);
    } else {
      if (want) {
        if (kept(w, i)) continue;
        const touching = besideOther(w.ice, i, 0);
        // Growing onto the ground next to it (glaciers creep: only as fast as just past
        // freezing); new snow can also start on its own (a cold peak), less often.
        const rate = c.growChance * speed(want === ICE_WANT.snow ? f.margin[i] : 0);
        if (Math.random() < (touching ? rate : want === ICE_WANT.snow ? rate * 0.1 : 0)) freeze.push(i);
      } else if (w.pools[i] && f.margin[i] < -c.pools.dryAt && Math.random() < c.pools.dryChance) dry.push(i);
    }
  }
  const changed: number[] = [];
  for (const i of freeze) {
    w.ice[i] = 1;
    w.pools[i] = 0;
    changed.push(i);
  }
  for (const i of melt) {
    w.ice[i] = 0;
    // A meltwater pool, in a hollow (no lower ground next to it), on land.
    if (!isWater(w.terrain[i]) && !kept(w, i) && w.height[i] >= LEVEL.land && w.height[i] < LEVEL.mountain) {
      const h = w.height[i];
      if (!around(i, next).some((n) => w.height[n] < h) && Math.random() < c.pools.chance) w.pools[i] = 1;
    }
    changed.push(i);
  }
  for (const i of dry) {
    w.pools[i] = 0;
    changed.push(i);
  }
  for (const i of changed) noteChanged(w, i);
  return changed;
}

/**
 * A tile's temperature (degrees, freezing at 0), as last worked out: the planet's, plus any
 * Climate Regulator or weather there, less how cold its spot is (latitude, height). It's how far from
 * freezing the ice rules see it.
 */
export function tileTemperature(i: number): number {
  return -iceMargin(i);
}

/** The average temperature of the tiles within `around` tiles of a tile (a square; none past the poles). */
export function temperatureAround(tx: number, ty: number, around: number): number {
  let sum = 0;
  let n = 0;
  for (let dy = -around; dy <= around; dy++) {
    const y = ty + dy;
    if (y < 0 || y >= MAP_H) continue;
    for (let dx = -around; dx <= around; dx++) {
      sum += tileTemperature(y * MAP_W + wrapX(tx + dx));
      n++;
    }
  }
  return n ? sum / n : 0;
}

/** The whole planet's average temperature, as last worked out (each part counted by its real area on the globe). */
export function averageTemperature(): number {
  return field?.average ?? 0;
}

/** A tile's temperature if the weather added this many degrees (for what an event on its way will do). */
export function temperatureWith(i: number, degrees: number): number {
  return field ? degrees * (1 - field.hold[i]) - field.baseMargin[i] : 0;
}

/** A tile's temperature as it would be without any Climate Regulator, weather included: what one has to work against. */
export function outsideTemperature(i: number): number {
  return field ? (field.weather?.[i] ?? 0) - field.wild[i] : 0;
}

/** Changes whenever any temperature does. */
export function temperatureStamp(): number {
  return field?.stamp ?? 0;
}
