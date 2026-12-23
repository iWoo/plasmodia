// Ice and snow, coming and going with the temperature. Rules only, no drawing (iceRender.ts).
//
// Every tile has a coldness, in degrees: colder toward the poles (CONFIG.ice.poleCold) and
// higher up (peakCold), with a little random unevenness. Ice wants to be wherever that is more
// than `freezeAt` above the planet's temperature (World.temperature + ice.shift, plus any
// Heater or Cooler close by): that's snow. From there it flows downhill as glaciers, onto ground
// a little too warm to freeze (glacier.reach), further down slopes than along flat ground, so
// glaciers fill the valleys below the snowy peaks.
//
// The ice doesn't jump to where it wants to be: every few seconds (ice.seconds) its edges move
// a tile at most, melting back from ground that has got too warm (sometimes leaving a meltwater
// pool in a hollow) or growing onto ground that has got cold enough. So warming the planet, or
// putting up a Heater, makes the ice retreat bit by bit, and a Cooler makes it creep back.

import { fbm } from './cold';
import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { LEVEL, isWater } from './terrain';
import type { World } from './world';

/** What the ice wants on each tile now: none, snow (forms there) or glacier (flowed there). */
export const ICE_WANT = { none: 0, snow: 1, glacier: 2 } as const;

/** A Heater or Cooler at work: where, and how many degrees it adds at its middle (fading to 0 at `radius` tiles). */
export interface ClimateSource {
  tx: number;
  ty: number;
  degrees: number;
  radius: number;
}

/** Worked out from the planet (and the settings), kept between steps. */
interface Field {
  height: Uint8Array;
  seed: number;
  /** Settings the coldness was worked out with. */
  coldKey: string;
  /** Each tile's coldness (degrees). */
  cold: Float32Array;
  /** What the target was worked out for (temperature, settings, Heaters and Coolers). */
  wantKey: string;
  /** Degrees each tile is warmed (or cooled, below 0) by Heaters and Coolers. */
  warmth: Float32Array;
  /** How much colder than freezing each tile is (below 0: warmer). */
  margin: Float32Array;
  want: Uint8Array;
}
let field: Field | null = null;

/**
 * For the drawing (iceRender.ts): the 16 x 16 tile blocks where ice or pools changed since it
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
function noteChanged(i: number) {
  const tx = i % MAP_W;
  changedBlocks.add(Math.floor((i - tx) / MAP_W / ICE_BLOCK) * (MAP_W / ICE_BLOCK) + Math.floor(tx / ICE_BLOCK));
}

/** How much colder than freezing a tile is (degrees; below 0: warmer), as last worked out. */
export function iceMargin(i: number): number {
  return field?.margin[i] ?? 0;
}

/** The planet's temperature now (degrees): its own, plus the live setting ice.shift. */
export function temperatureOf(w: World) {
  return w.temperature + CONFIG.ice.shift;
}

function coldOf(w: World, f: Field) {
  const c = CONFIG.ice;
  const key = [c.poleCold, c.polePower, c.peakCold, c.roughness].join();
  if (f.coldKey === key) return;
  f.coldKey = key;
  const span = LEVEL.top - LEVEL.land;
  for (let ty = 0; ty < MAP_H; ty++) {
    const lat = Math.abs(((ty + 0.5) / MAP_H) * 2 - 1);
    const pole = c.poleCold * Math.pow(lat, c.polePower);
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      const up = Math.max(0, w.height[i] - LEVEL.land) / span;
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
      wantKey: '',
      warmth: new Float32Array(size),
      margin: new Float32Array(size),
      want: new Uint8Array(size),
    };
  }
  coldOf(w, field);
  return field;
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

/** Works out where the ice wants to be (Field.want), if anything it depends on has changed. */
function wantOf(w: World, sources: ClimateSource[]): Field {
  const f = fieldOf(w);
  const c = CONFIG.ice;
  const t = temperatureOf(w);
  const key = [t, c.freezeAt, c.glacier.reach, c.glacier.flat, f.coldKey, ...sources.map((s) => `${s.tx},${s.ty},${s.degrees},${s.radius}`)].join('|');
  if (f.wantKey === key) return f;
  f.wantKey = key;
  // Heaters and Coolers: their warmth (or cold) fading out to their edge.
  f.warmth.fill(0);
  for (const s of sources) {
    const r = Math.ceil(s.radius);
    for (let dy = -r; dy <= r; dy++) {
      const ty = s.ty + dy;
      if (ty < 0 || ty >= MAP_H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        if (d >= s.radius) continue;
        f.warmth[ty * MAP_W + wrapX(s.tx + dx)] += s.degrees * (1 - d / s.radius);
      }
    }
  }
  // Snow where it's cold enough; glaciers flowing down from it (each step down uses up a
  // degree of how much colder than freezing the snow it came from was, each step along flat
  // ground `flat` degrees: it stops where that runs out, or where it gets too warm).
  const size = MAP_W * MAP_H;
  const supply = new Float32Array(size).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < size; i++) {
    const m = f.cold[i] - (c.freezeAt + t + f.warmth[i]);
    f.margin[i] = m;
    if (m > 0) {
      f.want[i] = ICE_WANT.snow;
      supply[i] = m;
      queue.push(i);
    } else f.want[i] = ICE_WANT.none;
  }
  const next: number[] = [];
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const h = w.height[i];
    for (const n of around(i, next)) {
      if (f.want[n] === ICE_WANT.snow || f.margin[n] <= -c.glacier.reach) continue;
      const hn = w.height[n];
      if (hn > h) continue;
      const s = supply[i] - (hn < h ? 1 : c.glacier.flat);
      if (s <= supply[n] || s <= 0) continue;
      supply[n] = s;
      f.want[n] = ICE_WANT.glacier;
      queue.push(n);
    }
  }
  return f;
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
 * for it, or grow onto ground cold enough. Returns the tiles that changed.
 */
export function stepIce(w: World, sources: ClimateSource[]): number[] {
  const c = CONFIG.ice;
  const f = wantOf(w, sources);
  const freeze: number[] = [];
  const melt: number[] = [];
  const dry: number[] = [];
  const next: number[] = [];
  for (let i = 0; i < w.ice.length; i++) {
    const want = f.want[i];
    if (w.ice[i]) {
      if (want) continue;
      // Melting, from its edges only.
      if (around(i, next).some((n) => !w.ice[n]) && Math.random() < c.meltChance) melt.push(i);
    } else {
      if (want) {
        if (kept(w, i)) continue;
        const touching = around(i, next).some((n) => w.ice[n]);
        // Growing onto the ground next to it; new snow can also start on its own (a cold peak), less often.
        if (Math.random() < (touching ? c.growChance : want === ICE_WANT.snow ? c.growChance * 0.1 : 0)) freeze.push(i);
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
  for (const i of changed) noteChanged(i);
  return changed;
}

/** The Heaters and Coolers at work, from a list of buildings that work (and their climate). */
export function climateSources(list: { tx: number; ty: number; tier: number; climate: { degrees: number; radius: number; perTier: number } }[]): ClimateSource[] {
  return list.map((b) => ({ tx: b.tx, ty: b.ty, degrees: b.climate.degrees * (1 + b.climate.perTier * (b.tier - 1)), radius: b.climate.radius }));
}

/** How much warmer (or colder, below 0) than the planet a tile is because of Heaters and Coolers, as last worked out. */
export function warmthAt(i: number): number {
  return field?.warmth[i] ?? 0;
}
