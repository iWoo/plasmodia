// A spatial grid: finds things near a point quickly, without checking every thing on the map.
// For towers looking for enemies in range, enemies looking for buildings, splash damage...
//
// The map is split into square cells. Each thing is filed under the cell it's in; a search
// only looks in the cells the search circle touches. It knows the map wraps left-right
// (grid.ts), so a tower just left of the seam finds enemies just right of it.
//
// Positions are in tiles and can be fractions (a moving enemy at x = 12.4).

import { MAP_H, MAP_W, distance, wrapX } from './grid';

export class SpatialGrid<T> {
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: Set<T>[];
  private readonly where = new Map<T, { x: number; y: number; cell: number }>();

  private readonly cellSize: number;

  /** `cellSize`: tiles per cell. About the usual search radius works well. */
  constructor(cellSize = 8) {
    this.cellSize = cellSize;
    // A whole number of cells across, so the last column meets the first at the seam.
    this.cols = Math.max(1, Math.round(MAP_W / cellSize));
    this.rows = Math.max(1, Math.ceil(MAP_H / cellSize));
    this.cells = Array.from({ length: this.cols * this.rows }, () => new Set<T>());
  }

  get size() {
    return this.where.size;
  }

  private cellOf(x: number, y: number) {
    const cx = Math.floor((wrapX(x) / MAP_W) * this.cols) % this.cols;
    const cy = Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.cellSize)));
    return cy * this.cols + cx;
  }

  /** Adds a thing, or moves it if it's already in. Call whenever it moves. */
  set(thing: T, x: number, y: number) {
    const cell = this.cellOf(x, y);
    const old = this.where.get(thing);
    if (old && old.cell !== cell) this.cells[old.cell].delete(thing);
    if (!old || old.cell !== cell) this.cells[cell].add(thing);
    this.where.set(thing, { x: wrapX(x), y, cell });
  }

  remove(thing: T) {
    const old = this.where.get(thing);
    if (!old) return;
    this.cells[old.cell].delete(thing);
    this.where.delete(thing);
  }

  clear() {
    for (const c of this.cells) c.clear();
    this.where.clear();
  }

  /** Every thing within `radius` tiles of (x, y), measured the short way round. */
  near(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const span = Math.ceil(radius / (MAP_W / this.cols));
    const cx = Math.floor((wrapX(x) / MAP_W) * this.cols);
    const cy0 = Math.max(0, Math.floor((y - radius) / this.cellSize));
    const cy1 = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));
    // (A search wider than the map would visit columns twice: don't.)
    const reach = Math.min(span, Math.floor((this.cols - 1) / 2));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let d = -reach; d <= reach; d++) {
        for (const thing of this.cells[cy * this.cols + wrapX(cx + d, this.cols)]) {
          const at = this.where.get(thing)!;
          if (distance(x, y, at.x, at.y) <= radius) out.push(thing);
        }
      }
    return out;
  }

  /** The closest thing within `radius` (the short way round), or undefined. */
  nearest(x: number, y: number, radius: number): T | undefined {
    let best: T | undefined;
    let bestD = Infinity;
    for (const thing of this.near(x, y, radius)) {
      const at = this.where.get(thing)!;
      const d = distance(x, y, at.x, at.y);
      if (d < bestD) {
        bestD = d;
        best = thing;
      }
    }
    return best;
  }
}
