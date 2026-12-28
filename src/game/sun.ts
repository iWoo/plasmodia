// The sun: where it's day and where it's night. Rules only, no drawing.
//
// The planet turns once per day (CONFIG.day.length seconds). Half of it is lit, half is in
// darkness, with a soft dusk band between. Because the map wraps left-right like a band
// round the planet, day and night simply slide along it (westward, toward lower x).
// `dayPhase` (in World, saved) goes 0 -> 1 over each day.

import { CONFIG } from './config';
import { MAP_W, START_TILE, deltaX, wrapX } from './grid';

/** The dayPhase a new planet starts at: the end of the night at the first Command Center's spot, day.lightAfter seconds before the sky starts to lighten. */
export const START_PHASE = phaseForNoonAt(
  // (Sunrise is a quarter of the map east of midnight; the light starts half a dusk band before it.)
  START_TILE.tx + MAP_W * (0.25 + CONFIG.day.lightAfter / CONFIG.day.length) + CONFIG.day.duskTiles / 2,
);

function phaseForNoonAt(x: number) {
  return wrapX(1 - x / MAP_W, 1);
}

/** The tile column (can be fractional) where the sun is highest right now. */
export function noonX(dayPhase: number): number {
  return wrapX((1 - dayPhase) * MAP_W);
}

/** The time of day at tile column x: 0 noon, 0.25 sunset, 0.5 midnight, 0.75 sunrise. (Noon moves west, so east of it is the afternoon.) */
export function timeAt(dayPhase: number, x: number): number {
  return wrapX(x - noonX(dayPhase)) / MAP_W;
}

/**
 * Which day (spin) of an expedition it is at tile column x: 0 = the day it landed, and one more at each midnight there.
 * `seconds`: how long ago it landed.
 */
export function spinAt(dayPhase: number, x: number, seconds: number): number {
  const sinceMidnight = wrapX(timeAt(dayPhase, x) + 0.5, 1);
  const days = seconds / CONFIG.day.length;
  // (The time of day it landed at, plus the days since, less the time of day now: whole days. The tiny bit extra: landing exactly at midnight is the start of a day, whatever the rounding.)
  return Math.max(0, Math.round(wrapX(sinceMidnight - days + 1e-6, 1) + days - sinceMidnight));
}

/**
 * Daylight on a tile column, from the sun's height: 1 = full day, 0 = full night, in
 * between across the dusk band.
 */
export function daylight(dayPhase: number, x: number): number {
  const angle = (2 * Math.PI * deltaX(noonX(dayPhase), x)) / MAP_W;
  return lightFromHeight(Math.cos(angle));
}

/** Daylight from the sun's height above the horizon (cos of the angle from noon: 1 overhead, 0 on the horizon, -1 midnight). */
export function lightFromHeight(height: number): number {
  // The dusk band, as a height: its width in tiles turned into an angle.
  const half = Math.sin((Math.PI * CONFIG.day.duskTiles) / MAP_W);
  const t = Math.min(1, Math.max(0, (height + half) / (2 * half)));
  return t * t * (3 - 2 * t);
}

/** Daylight on every tile column at once (for rules that look at many tiles). */
export function daylightColumns(dayPhase: number, out = new Float32Array(MAP_W)): Float32Array {
  for (let x = 0; x < MAP_W; x++) out[x] = daylight(dayPhase, x);
  return out;
}

/**
 * Noon for shadows and highlights: like noonX, but moving in CONFIG.sunlight.steps steps a day,
 * so they shift now and then instead of every frame (the screen is redrawn less often).
 */
export function steppedNoon(dayPhase: number): number {
  const q = MAP_W / CONFIG.sunlight.steps;
  return wrapX(Math.round(noonX(dayPhase) / q) * q);
}

/**
 * The sun as seen from tile column x (`noon`: the noon column, e.g. steppedNoon).
 * dx, dy: where a shadow falls, in pixels per pixel of height (dx east, dy south). Before noon
 * the sun is to the east, so shadows point west; after noon, east. The sun sits a little north,
 * so shadows always point a little south. Longer as the sun gets lower (up to maxLength).
 * up: the sun's height (1 overhead, 0 on the horizon). strength: daylight, 0 at night.
 */
export function sunAt(noon: number, x: number) {
  const cfg = CONFIG.sunlight;
  const angle = (2 * Math.PI * deltaX(noon, x)) / MAP_W;
  const up = Math.cos(angle);
  const lift = Math.max(0.05, up);
  let dx = Math.sin(angle) / lift;
  let dy = cfg.northSun / lift;
  const length = Math.hypot(dx, dy);
  if (length > cfg.maxLength) {
    dx *= cfg.maxLength / length;
    dy *= cfg.maxLength / length;
  }
  return { dx, dy, up, strength: lightFromHeight(up) };
}
