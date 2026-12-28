// Slime cut off from its vent withers. The slime is one network: a part of it lives as long as an unbroken path of
// slime (over the sides of tiles) leads back to any vent that isn't sealed. What's cut off stops growing and harms
// nothing any more, and dies from the cut outward. If living slime grows back into it first, it recovers.
// This file works out what's cut off; world.ts updateWither lets it die. Numbers: CONFIG.slime.wither.
//
// The slime reaching in from the cold poles never had a vent: it's dormant, not cut off, and stays.

import { coldSlimeAt } from './cold';
import { MAP_H, MAP_W, POLE_ROWS, wrapX } from './grid';
import type { World } from './world';

/** Whether the cold's own slime started here (see addColdSlime). Worked out once a tile: 0 not yet, 1 yes, 2 no. */
let polar: { seed: number; known: Uint8Array } | null = null;
function inTheCold(w: World, i: number) {
  if (polar?.seed !== w.coldSeed) polar = { seed: w.coldSeed, known: new Uint8Array(MAP_W * MAP_H) };
  return (polar.known[i] ||= coldSlimeAt(i % MAP_W, Math.floor(i / MAP_W) + POLE_ROWS, w.coldSeed) ? 1 : 2) === 1;
}

/** The tiles beside one (over its sides), as indexes: -1 off the map. Always the same array, so use it at once. */
const beside = [0, 0, 0, 0];
function sidesOf(i: number) {
  const x = i % MAP_W;
  beside[0] = x + 1 < MAP_W ? i + 1 : i + 1 - MAP_W;
  beside[1] = x > 0 ? i - 1 : i - 1 + MAP_W;
  beside[2] = i + MAP_W < MAP_W * MAP_H ? i + MAP_W : -1;
  beside[3] = i - MAP_W;
  return beside;
}

export const besideCut = (w: World, i: number) => sidesOf(i).some((n) => n >= 0 && w.cache.wither.cut.has(n));

/** The eight tiles round one, in order: every other one touches a side. */
const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/** Whether losing the slime on this tile may have split what's round it (if not, nothing needs working out). */
export function maySplit(w: World, i: number): boolean {
  const x = i % MAP_W;
  const y = Math.floor(i / MAP_W);
  const on = RING.map(([dx, dy]) => y + dy >= 0 && y + dy < MAP_H && !!w.slime[(y + dy) * MAP_W + wrapX(x + dx)]);
  // Separate stretches of slime round it that touch one of its sides.
  let parts = 0;
  const gap = on.indexOf(false);
  if (gap < 0) return false;
  for (let k = 1, side = false; k <= 8; k++) {
    const n = (gap + k) % 8;
    if (on[n]) side ||= n % 2 === 0;
    else {
      if (side) parts++;
      side = false;
    }
  }
  return parts > 1;
}

/** What's reached so far: tiles marked with the latest `stamp`. */
const reached = new Int32Array(MAP_W * MAP_H);
let stamp = 0;

/** Everything touching `from`, nearest first (over tiles `on` allows, each once). */
function spread(from: number[], on: (i: number) => boolean): number[] {
  const out: number[] = [];
  const add = (i: number) => {
    if (i < 0 || reached[i] === stamp || !on(i)) return;
    reached[i] = stamp;
    out.push(i);
  };
  from.forEach(add);
  for (let k = 0; k < out.length; k++) sidesOf(out[k]).forEach(add);
  return out;
}

/**
 * The slime no path leads to from a vent: each piece on its own, in the order it dies (from the cut outward).
 * `wounds`: where slime was burned or has withered.
 */
export function findCutOff(w: World, wounds: Set<number>): number[][] {
  stamp++;
  spread(w.vents.filter((v) => !v.sealed).map((v) => v.ty * MAP_W + v.tx), (i) => !!w.slime[i]);
  const loose = new Set<number>();
  // (Slime over a building always counts: it came from outside.)
  for (let i = 0; i < w.slime.length; i++) if (w.slime[i] && reached[i] !== stamp && (w.tiles[i] || !inTheCold(w, i))) loose.add(i);
  if (!loose.size) return [];
  const atCut = [...wounds].flatMap((i) => [...sidesOf(i)]).filter((i) => loose.has(i));
  const pieces: number[][] = [];
  const left = new Set(loose);
  while (left.size) {
    // One piece, from any of its tiles; then again in order, from where it was cut.
    const [first] = left;
    stamp++;
    const piece = new Set(spread([first], (i) => left.has(i)));
    for (const i of piece) left.delete(i);
    const starts = atCut.filter((i) => piece.has(i));
    stamp++;
    pieces.push(starts.length ? spread(starts, (i) => piece.has(i)) : [...piece]);
  }
  return pieces;
}
