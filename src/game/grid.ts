// The map's grid. The map WRAPS left-right: walking off the right edge brings you back
// on the left (like going round a planet). The top and bottom are real edges.
//
// ALWAYS use these helpers for map positions, neighbours, distances and directions, never
// plain subtraction. Near the seam, two tiles can be side by side on screen while their
// x numbers are almost a whole map apart. This matters for:
//   - anything that checks neighbours or ranges (slime, tower ranges, building effects)
//   - projectiles: aim with deltaX/deltaY (the short way round), and wrap their x as they fly
//   - enemy pathing: neighbours from neighbours(); for A*, use distance() as the estimate,
//     so routes across the seam are found when they're shorter
// Positions can be in tiles or in game pixels: pass the matching map width.

import { CONFIG } from './config';

/** Map size in tiles. */
export const MAP_W = CONFIG.map.width;
export const MAP_H = CONFIG.map.height;
/** Map size in game pixels. */
export const MAP_PX_W = MAP_W * CONFIG.map.tileSize;
export const MAP_PX_H = MAP_H * CONFIG.map.tileSize;

/**
 * The whole planet, as seen on the globe: the map is a band round its middle, and beyond the
 * top and bottom edges are the polar regions (looks only, nothing happens there). The planet
 * is MAP_W tiles round, so pole to pole is half that: GLOBE_H rows, POLE_ROWS of them on each side.
 */
export const GLOBE_H = Math.round(MAP_W / 2);
export const POLE_ROWS = Math.floor((GLOBE_H - MAP_H) / 2);

/** The tile the Command Center starts on: the middle of the map. */
export const START_TILE = { tx: MAP_W / 2, ty: MAP_H / 2 };

/** An x position brought back onto the map (0 up to, not including, `width`). */
export function wrapX(x: number, width = MAP_W): number {
  return ((x % width) + width) % width;
}

/** The index of a tile in the map arrays (ty * MAP_W + tx), with x wrapped; -1 above or below the map. */
export function tileIndex(tx: number, ty: number): number {
  if (ty < 0 || ty >= MAP_H) return -1;
  return ty * MAP_W + wrapX(tx);
}

/** From an index back to its tile. */
export function tileOf(i: number): { tx: number; ty: number } {
  return { tx: i % MAP_W, ty: Math.floor(i / MAP_W) };
}

/** How far to go in x to get from `ax` to `bx` the short way round: between -width/2 and width/2. */
export function deltaX(ax: number, bx: number, width = MAP_W): number {
  const d = wrapX(bx - ax, width);
  return d > width / 2 ? d - width : d;
}

/** How far to go in y (no wrapping). */
export function deltaY(ay: number, by: number): number {
  return by - ay;
}

/** Straight-line distance the short way round. */
export function distance(ax: number, ay: number, bx: number, by: number, width = MAP_W): number {
  return Math.hypot(deltaX(ax, bx, width), by - ay);
}

/** The 4 tiles touching a tile's sides that are on the map (x wraps; nothing above the top or below the bottom). */
export function neighbours(tx: number, ty: number): { tx: number; ty: number }[] {
  const out: { tx: number; ty: number }[] = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const y = ty + dy;
    if (y >= 0 && y < MAP_H) out.push({ tx: wrapX(tx + dx), ty: y });
  }
  return out;
}

/**
 * The copies of the map (as x offsets in game pixels: ..., -MAP_PX_W, 0, MAP_PX_W, ...) that
 * overlap a view from `viewX` to `viewX + viewW`. Drawing something at x + each offset
 * shows it wherever it appears on screen, including across the seam.
 */
export function copiesInView(viewX: number, viewW: number, margin = 0): number[] {
  const first = Math.floor((viewX - margin) / MAP_PX_W);
  const last = Math.floor((viewX + viewW + margin) / MAP_PX_W);
  const out: number[] = [];
  for (let k = first; k <= last; k++) out.push(k * MAP_PX_W);
  return out;
}
