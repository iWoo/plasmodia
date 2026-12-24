// Enemy routes as a "flow field": one map of how far every tile is from the nearest target
// (e.g. the field station's buildings). Every enemy, however many, just steps to its lowest
// neighbour, so routes are worked out once for all of them, not once per enemy.
// Work it out again only when something that blocks movement changes (a building, a wall).
//
// It knows the map wraps left-right (grid.ts): across the seam is next door, so enemies
// take the short way round. Big maps take a few milliseconds, so jobs.ts can do this in
// the background (jobs.flowField).
//
// Rules only, no drawing: safe to run in a worker.

import { MAP_H, MAP_W, wrapX } from './grid';

/** A tile that can't be reached. */
export const UNREACHABLE = Infinity;

/**
 * Distance (in steps; diagonal steps cost about 1.41) from every tile to the nearest target.
 * `cost`: what entering each tile costs (index ty * MAP_W + tx): 1 = normal, higher = slow
 * (rubble, slime), 0 = can't enter (mountains, lakes, walls).
 */
export function computeFlowField(cost: Uint8Array, targets: number[]): Float32Array {
  const n = MAP_W * MAP_H;
  const dist = new Float32Array(n).fill(UNREACHABLE);
  const heap = new MinHeap(n);
  for (const t of targets) {
    if (t < 0 || t >= n) continue;
    dist[t] = 0;
    heap.push(t, 0);
  }
  const DIAG = Math.SQRT2;
  while (heap.size) {
    const i = heap.pop();
    const d = dist[i];
    const tx = i % MAP_W;
    const ty = (i - tx) / MAP_W;
    for (let dy = -1; dy <= 1; dy++) {
      const y = ty + dy;
      if (y < 0 || y >= MAP_H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const x = wrapX(tx + dx);
        const j = y * MAP_W + x;
        const c = cost[j];
        if (!c) continue;
        // No cutting corners past a blocked tile.
        if (dx && dy && (!cost[ty * MAP_W + x] || !cost[y * MAP_W + tx])) continue;
        const nd = d + c * (dx && dy ? DIAG : 1);
        if (nd < dist[j]) {
          dist[j] = nd;
          heap.push(j, nd);
        }
      }
    }
  }
  return dist;
}

/**
 * Which way an enemy on a tile should step: the neighbouring tile closest to a target (dx, dy
 * each -1, 0 or 1), or null if it's at a target or can't reach one.
 */
export function stepToward(dist: Float32Array, tx: number, ty: number): { dx: number; dy: number } | null {
  let best = dist[ty * MAP_W + wrapX(tx)];
  let step: { dx: number; dy: number } | null = null;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const y = ty + dy;
      if ((!dx && !dy) || y < 0 || y >= MAP_H) continue;
      const d = dist[y * MAP_W + wrapX(tx + dx)];
      if (d < best) {
        best = d;
        step = { dx, dy };
      }
    }
  return step;
}

/** A priority queue of tiles, smallest distance first (for computeFlowField). */
class MinHeap {
  private items: Int32Array;
  private keys: Float32Array;
  size = 0;
  constructor(capacity: number) {
    this.items = new Int32Array(capacity);
    this.keys = new Float32Array(capacity);
  }
  push(item: number, key: number) {
    if (this.size === this.items.length) this.grow();
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= key) break;
      this.items[i] = this.items[parent];
      this.keys[i] = this.keys[parent];
      i = parent;
    }
    this.items[i] = item;
    this.keys[i] = key;
  }
  pop(): number {
    const top = this.items[0];
    const lastItem = this.items[--this.size];
    const lastKey = this.keys[this.size];
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= this.size) break;
      if (child + 1 < this.size && this.keys[child + 1] < this.keys[child]) child++;
      if (this.keys[child] >= lastKey) break;
      this.items[i] = this.items[child];
      this.keys[i] = this.keys[child];
      i = child;
    }
    this.items[i] = lastItem;
    this.keys[i] = lastKey;
    return top;
  }
  private grow() {
    const items = new Int32Array(this.items.length * 2);
    const keys = new Float32Array(this.keys.length * 2);
    items.set(this.items);
    keys.set(this.keys);
    this.items = items;
    this.keys = keys;
  }
}
