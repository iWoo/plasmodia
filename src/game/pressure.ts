// Early pressure: for a planet's first few Command Centers, one extra slime vent starts close by,
// so early runs end soon and each lasts a little longer than the one before (CONFIG.pressure).
// It's a stand-in until enemy waves and other hazards do that job.
//
// To switch it off: CONFIG.pressure.enabled = false. To remove it: delete this file,
// CONFIG.pressure, and addPressureVent (and its two calls) in world.ts. Nothing about it is
// saved: once placed, it's a slime vent like any other.

import { CONFIG } from './config';

/** How far from the Command Center this run's extra vent goes, in tiles the slime must cross (null: none). `run`: 1 = the planet's first. */
export function pressureDistance(run: number): number | null {
  const p = CONFIG.pressure;
  return p.enabled ? (p.distances[run - 1] ?? null) : null;
}

/** How many times faster than usual slime destroys this run's Command Center once it gets there (1: as usual). */
export function pressureHaste(run: number): number {
  return pressureDistance(run) === null ? 1 : Math.max(1, CONFIG.pressure.haste);
}

/**
 * A random free tile that far from the Command Center (-1: none). `route`: each tile's distance
 * from it, going round mountains and lakes; `free`: whether a vent may start on a tile. If none
 * is free at just that distance, the nearest distance that has one.
 */
export function pressureSpot(distance: number, route: Float32Array, free: (i: number) => boolean): number {
  let best: number[] = [];
  let bestOff = Infinity;
  for (let i = 0; i < route.length; i++) {
    const off = Math.abs(route[i] - distance);
    if (off > bestOff || off === Infinity || !free(i)) continue;
    if (off < bestOff) best = [];
    bestOff = off;
    best.push(i);
  }
  return best.length ? best[Math.floor(Math.random() * best.length)] : -1;
}
