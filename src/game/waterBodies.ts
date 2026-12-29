// The separate bodies of water on the planet: ponds, lakes and oceans. Two water tiles belong together when they touch
// side by side (the map wraps left-right). Rivers aren't bodies of their own: each is shown like the water nearest along it.
// Worked out from the land alone, always in the same order, so saves only need one number for each body.

import { MAP_H, MAP_W, wrapX } from './grid';
import { TERRAIN, isWater } from './terrain';

export interface WaterBodies {
  /** Which body each tile's water belongs to (NO_WATER: none). Rivers too. */
  of: Uint16Array;
  /** How many tiles of open water each body has (rivers not counted). */
  sizes: number[];
}
export const NO_WATER = 0xffff;

/** (Kept for as long as the land they were found on.) */
const known = new WeakMap<Uint8Array, WaterBodies>();

export function waterBodies(terrain: Uint8Array): WaterBodies {
  let found = known.get(terrain);
  if (!found) known.set(terrain, (found = findBodies(terrain)));
  return found;
}

function findBodies(terrain: Uint8Array): WaterBodies {
  const of = new Uint16Array(terrain.length).fill(NO_WATER);
  const sizes: number[] = [];
  const queue: number[] = [];
  /** Spreads from the tiles in the queue to every tile beside them that `joins`. */
  const spread = (joins: (i: number) => boolean) => {
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n];
      const x = i % MAP_W;
      const y = (i - x) / MAP_W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (y + dy < 0 || y + dy >= MAP_H) continue;
        const j = (y + dy) * MAP_W + wrapX(x + dx);
        if (of[j] !== NO_WATER || !joins(j)) continue;
        of[j] = of[i];
        queue.push(j);
      }
    }
  };
  const all: number[] = [];
  for (let start = 0; start < terrain.length; start++) {
    if (terrain[start] !== TERRAIN.lake || of[start] !== NO_WATER) continue;
    of[start] = sizes.length;
    queue.length = 0;
    queue.push(start);
    spread((j) => terrain[j] === TERRAIN.lake);
    sizes.push(queue.length);
    for (const i of queue) all.push(i);
  }
  // Then up the rivers, from every shore at once.
  queue.length = 0;
  for (const i of all) queue.push(i);
  spread((j) => isWater(terrain[j]));
  return { of, sizes };
}
