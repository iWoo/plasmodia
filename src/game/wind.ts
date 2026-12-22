// The wind across the map (only for looks: the steam drifts with it). Three bands from top to
// bottom: the top and bottom thirds blow east to west, the middle third west to east. In each
// band the direction drifts gradually around its own, and now and then swings suddenly, then
// settles back. Worked out from the time alone (the same at the same moment), so nothing needs
// saving. CONFIG.wind has the numbers.

import { CONFIG } from './config';
import { MAP_H } from './grid';

/** Each band's own direction (radians: 0 = toward the east, PI = toward the west). */
const BANDS = [Math.PI, 0, Math.PI];

function hash(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth random values (-1 to 1) along the time line, one every `period` seconds. */
function smooth(t: number, period: number, seed: number) {
  const x = t / period;
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  const a = hash(i, seed) * 2 - 1;
  const b = hash(i + 1, seed) * 2 - 1;
  return a + (b - a) * s;
}

/** One band's wind now: direction (radians) and speed (game pixels a second). */
function band(b: number, t: number) {
  const c = CONFIG.wind;
  let angle = BANDS[b] + c.wander * smooth(t, c.wanderSeconds, b * 101 + 1);
  // Sudden swings: each shiftEvery seconds may start one, which settles back over settleSeconds.
  const every = Math.max(1, c.shiftEvery);
  const now = Math.floor(t / every);
  const back = Math.ceil((c.settleSeconds * 4) / every);
  for (let k = now - back; k <= now; k++) {
    if (hash(k, b * 37 + 5) >= c.shiftChance) continue;
    const age = t - k * every;
    if (age < 0) continue;
    angle += (hash(k, b * 37 + 6) * 2 - 1) * c.shiftSize * Math.exp(-age / Math.max(0.1, c.settleSeconds));
  }
  const speed = c.speed * (1 + c.gusts * smooth(t, 6, b * 101 + 2));
  return { angle, speed };
}

/** The wind at map row `ty` (tiles, may be a fraction) at time `t` (World.time): game pixels a second, x (east) and y (south). */
export function windAt(ty: number, t: number): { x: number; y: number } {
  const third = MAP_H / 3;
  const blend = Math.max(0.01, CONFIG.wind.blend);
  let x = 0;
  let y = 0;
  let total = 0;
  for (let b = 0; b < 3; b++) {
    // How much of this band is felt here: all of it inside, fading over `blend` tiles at its edges.
    const top = b * third;
    const bottom = top + third;
    const inTop = b === 0 ? 1 : Math.min(1, Math.max(0, (ty - top) / blend + 0.5));
    const inBottom = b === 2 ? 1 : Math.min(1, Math.max(0, (bottom - ty) / blend + 0.5));
    const k = Math.min(inTop, inBottom);
    if (k <= 0) continue;
    const w = band(b, t);
    x += Math.cos(w.angle) * w.speed * k;
    y += Math.sin(w.angle) * w.speed * k;
    total += k;
  }
  return total ? { x: x / total, y: y / total } : { x: 0, y: 0 };
}
