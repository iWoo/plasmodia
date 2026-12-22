// Putting terrain pictures together, pixel by pixel. No drawing on the page here, so the
// background worker (jobs.worker.ts) can use it as well as terrainRender.ts.
//
// Joined-up masses: each terrain kind has a sheet of art (see "Terrain sheets" in
// docs/design.md), 4 tiles wide and 3 tall:
//   columns 0-2: a 3x3 mass (corners, sides and middle)
//   column 3:    row 0 = inner corners (a middle tile with a notch in each corner),
//                rows 1-2 = two more middle tiles, for variety.
// Every map tile is drawn as four quarters. Each quarter picks its piece from the
// neighbours on its side, so any shape of mass gets proper edges and corners.

import { CONFIG } from './config';
import { GLOBE_H, MAP_H, MAP_W, wrapX } from './grid';
import { TERRAIN, isObstacle, planetRows } from './terrain';

/**
 * The joined-up kinds, in the order they're drawn (later ones on top): `on` = the tiles each
 * is drawn on, `joins` = the kinds it joins up with.
 */
export const LAYERS: { on: number[]; sprite: string; joins: number[] }[] = [
  { on: [TERRAIN.dust], sprite: 'terrain.dust', joins: [TERRAIN.dust] },
  // Icy ground (where the polar cold reaches).
  { on: [TERRAIN.ice], sprite: 'terrain.ice', joins: [TERRAIN.ice] },
  // Riverbeds run into lakes (the lake is drawn over the end).
  { on: [TERRAIN.riverbed], sprite: 'terrain.riverbed', joins: [TERRAIN.riverbed, TERRAIN.lake] },
  { on: [TERRAIN.lake], sprite: 'terrain.lake', joins: [TERRAIN.lake] },
  // Snowy peaks are mountains too: the rock goes under them, and the snow on top.
  { on: [TERRAIN.mountain, TERRAIN.snow], sprite: 'terrain.mountain', joins: [TERRAIN.mountain, TERRAIN.snow] },
  { on: [TERRAIN.snow], sprite: 'terrain.snow', joins: [TERRAIN.snow] },
];

/** Pixels (red, green, blue, alpha), w x h. */
export interface Pixels {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}
/** One piece of art at every size: pixels per tile -> pixels. */
export type Sizes = Map<number, Pixels>;

/** The terrain art at full size: plain ground variations side by side, and one sheet per layer. */
export interface TerrainArt {
  ground: Pixels;
  groundCount: number;
  layers: Pixels[];
  /** Craters, smallest first, each in a square slot (the strip's height) side by side. */
  craters: Pixels;
}
/** The same art at every size. */
export interface ArtSizes {
  ground: Sizes;
  groundCount: number;
  layers: Sizes[];
  craters: Sizes;
}

export function artSizes(full: TerrainArt, tileSize: number): ArtSizes {
  return {
    ground: allSizes(full.ground, tileSize),
    groundCount: full.groundCount,
    layers: full.layers.map((l) => allSizes(l, tileSize)),
    craters: allSizes(full.craters, tileSize),
  };
}

/** The art at full size, then halved again and again down to 2 pixels per tile. */
function allSizes(full: Pixels, tileSize: number): Sizes {
  const sizes: Sizes = new Map();
  let p = tileSize;
  let px = full;
  sizes.set(p, px);
  while (p > 2) {
    px = halve(px);
    p /= 2;
    sizes.set(p, px);
  }
  return sizes;
}

/** Half the size: each new pixel is the average of 4 (weighted by how solid each is, so edges don't go dark). */
export function halve(src: Pixels): Pixels {
  const w = src.w >> 1;
  const h = src.h >> 1;
  const out = new Uint8ClampedArray(w * h * 4);
  const s = src.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let q = 0; q < 4; q++) {
        const i = ((y * 2 + (q >> 1)) * src.w + x * 2 + (q & 1)) * 4;
        const al = s[i + 3];
        r += s[i] * al;
        g += s[i + 1] * al;
        b += s[i + 2] * al;
        a += al;
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = r / a;
        out[o + 1] = g / a;
        out[o + 2] = b / a;
      }
      out[o + 3] = a / 4;
    }
  return { data: out, w, h };
}

/**
 * The pictures of the whole map used when zoomed out (4, 2 and 1 pixels per tile), and the
 * whole planet's surface for the globe (1 pixel per tile, polar regions included, GLOBE_H rows).
 */
export function wholeMapPictures(art: ArtSizes, terrain: Uint8Array, poles: Uint8Array) {
  const four = compose(art, terrain, 4, 0, 0, MAP_W, MAP_H);
  const two = compose(art, terrain, 2, 0, 0, MAP_W, MAP_H);
  // 1 pixel per tile: quarters can't be half a pixel, so it's the 2-pixel picture halved.
  const planet = planetRows(terrain, poles);
  const globe = halve(compose(art, planet, 2, 0, 0, MAP_W, GLOBE_H, GLOBE_H));
  return { four, two, one: halve(two), globe };
}

/** A picture of `tw` x `th` tiles from (tx0, ty0), at `p` pixels per tile. `rows`: how many rows `terrain` has (the map's, or the whole planet's). */
export function compose(art: ArtSizes, terrain: Uint8Array, p: number, tx0: number, ty0: number, tw: number, th: number, rows = MAP_H): Pixels {
  const half = p / 2;
  const tx1 = Math.min(MAP_W, tx0 + tw);
  const ty1 = Math.min(rows, ty0 + th);
  const out: Pixels = { data: new Uint8ClampedArray(tw * p * th * p * 4), w: tw * p, h: th * p };
  const kindAt = (x: number, y: number) =>
    // Left-right the map wraps. Above and below it counts as more of the same, so masses run off the edge instead of stopping short.
    y < 0 || y >= rows ? -1 : terrain[y * MAP_W + wrapX(x)];

  // Plain ground everywhere first: one of its variations per tile, picked at random (but always the same for a tile).
  const ground = art.ground.get(p)!;
  for (let ty = ty0; ty < ty1; ty++)
    for (let tx = tx0; tx < tx1; tx++)
      copy(ground, (hash(tx, ty) % art.groundCount) * p, 0, out, (tx - tx0) * p, (ty - ty0) * p, p, false);

  LAYERS.forEach((layer, li) => {
    const sheet = art.layers[li].get(p)!;
    const joined = (x: number, y: number) => {
      const k = kindAt(x, y);
      return k === -1 || layer.joins.includes(k);
    };
    for (let ty = ty0; ty < ty1; ty++)
      for (let tx = tx0; tx < tx1; tx++) {
        if (!layer.on.includes(terrain[ty * MAP_W + tx])) continue;
        // A tile surrounded on all 8 sides uses one of the middle tiles whole, for variety.
        let full = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) full &&= joined(tx + dx, ty + dy);
        for (const sy of [-1, 1])
          for (const sx of [-1, 1]) {
            const side = joined(tx + sx, ty);
            const upDown = joined(tx, ty + sy);
            const corner = joined(tx + sx, ty + sy);
            let col: number;
            let row: number;
            if (!side && !upDown) [col, row] = [sx < 0 ? 0 : 2, sy < 0 ? 0 : 2]; // outer corner
            else if (side && !upDown) [col, row] = [1, sy < 0 ? 0 : 2]; // top or bottom edge
            else if (!side && upDown) [col, row] = [sx < 0 ? 0 : 2, 1]; // left or right edge
            else if (!corner) [col, row] = [3, 0]; // inner corner
            else if (full) [col, row] = [[3, 3, 1, 1, 1, 1][hash(tx, ty) % 6], [1, 2, 1, 1, 1, 1][hash(tx, ty) % 6]]; // a middle tile (1 in 3 one of the extra ones)
            else [col, row] = [1, 1];
            const qx = sx < 0 ? 0 : half;
            const qy = sy < 0 ? 0 : half;
            copy(sheet, col * p + qx, row * p + qy, out, (tx - tx0) * p + qx, (ty - ty0) * p + qy, half, true);
          }
      }
  });
  shadeLakes(out, terrain, p, tx0, ty0, tx1, ty1, rows);
  // (Not on the globe: too small to see there.)
  if (rows === MAP_H) drawCraters(art, out, terrain, p, tx0, ty0, tw, th);
  return out;
}

// ---------- Lakes: deeper and darker toward the middle ----------

/** For each lake tile, how many tiles it is from the shore (1 = next to land); 0 for land. Worked out once per map. */
const shoreDistances = new WeakMap<Uint8Array, Float32Array>();
function shoreDistance(terrain: Uint8Array, rows: number): Float32Array {
  let dist = shoreDistances.get(terrain);
  if (dist) return dist;
  dist = new Float32Array(MAP_W * rows);
  // Spreads out from the land one step at a time (the map wraps left-right).
  let edge: number[] = [];
  for (let i = 0; i < MAP_W * rows; i++) if (terrain[i] !== TERRAIN.lake) edge.push(i);
  else dist[i] = -1;
  for (let step = 1; edge.length; step++) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % MAP_W;
      const y = (i - x) / MAP_W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = y + dy;
        if (ny < 0 || ny >= rows) continue;
        const j = ny * MAP_W + wrapX(x + dx);
        if (dist[j] === -1) {
          dist[j] = step;
          next.push(j);
        }
      }
    }
    edge = next;
  }
  for (let i = 0; i < dist.length; i++) if (dist[i] < 0) dist[i] = CONFIG.terrain.lakeDepthTiles + 1; // lakes running off the map
  shoreDistances.set(terrain, dist);
  return dist;
}

/** Darkens lake water by how deep it is: smooth between tile middles, made uneven by noise, then cut into a few flat steps. */
function shadeLakes(out: Pixels, terrain: Uint8Array, p: number, tx0: number, ty0: number, tx1: number, ty1: number, rows: number) {
  const cfg = CONFIG.terrain;
  const dist = shoreDistance(terrain, rows);
  const deep = [1, 3, 5].map((k) => parseInt(cfg.lakeDeepColor.slice(k, k + 2), 16));
  const at = (x: number, y: number) => (y < 0 || y >= rows ? cfg.lakeDepthTiles + 1 : dist[y * MAP_W + wrapX(x)]);
  for (let ty = ty0; ty < ty1; ty++)
    for (let tx = tx0; tx < tx1; tx++) {
      if (terrain[ty * MAP_W + tx] !== TERRAIN.lake) continue;
      for (let y = 0; y < p; y++)
        for (let x = 0; x < p; x++) {
          // Position in tiles, measured from tile middles.
          const u = tx + (x + 0.5) / p - 0.5;
          const v = ty + (y + 0.5) / p - 0.5;
          const ux = Math.floor(u);
          const vy = Math.floor(v);
          const fx = u - ux;
          const fy = v - vy;
          const d =
            (at(ux, vy) * (1 - fx) + at(ux + 1, vy) * fx) * (1 - fy) + (at(ux, vy + 1) * (1 - fx) + at(ux + 1, vy + 1) * fx) * fy;
          // (The unevenness fades in from the shore, so shallow water starts smoothly at no change.)
          const past = d - 1.5;
          if (past <= 0) continue;
          const bumpy = past + (smoothNoise(u / 4, v / 4) - 0.5) * 2 * cfg.lakeDepthWobble * Math.min(1, past);
          const depth = Math.min(1, Math.max(0, bumpy / cfg.lakeDepthTiles));
          const step = Math.round(depth * cfg.lakeDepthSteps) / cfg.lakeDepthSteps;
          if (step <= 0) continue;
          const k = step * cfg.lakeDeepest;
          const o = (((ty - ty0) * p + y) * out.w + (tx - tx0) * p + x) * 4;
          for (let c = 0; c < 3; c++) out.data[o + c] += (deep[c] - out.data[o + c]) * k;
        }
    }
}

/** Smooth random values 0-1, one per whole number, blended between (wraps left-right with the map at 4 tiles a step). */
function smoothNoise(x: number, y: number): number {
  const n = MAP_W / 4;
  const g = (i: number, j: number) => hash(((i % n) + n) % n, j + 7919) / 4294967296;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const sx = x - i;
  const sy = y - j;
  const a = sx * sx * (3 - 2 * sx);
  const b = sy * sy * (3 - 2 * sy);
  const top = g(i, j) + (g(i + 1, j) - g(i, j)) * a;
  const bot = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * a;
  return top + (bot - top) * b;
}

// ---------- Craters: just looks, scattered off the grid ----------

/** The map is split into areas this many tiles across; each may have a crater or two, anywhere inside it. */
const CRATER_AREA = 4;

/**
 * Draws the craters that overlap this picture. Where they go is worked out from the map
 * position alone, so neighbouring pictures agree and craters run across their edges.
 */
function drawCraters(art: ArtSizes, out: Pixels, terrain: Uint8Array, p: number, tx0: number, ty0: number, tw: number, th: number) {
  const strip = art.craters.get(p);
  if (!strip) return;
  const slot = strip.h;
  const count = Math.floor(strip.w / slot);
  const reach = slot / p / 2 + CRATER_AREA; // tiles
  const areasAcross = MAP_W / CRATER_AREA;
  const kind = (x: number, y: number) => {
    const ty = Math.floor(y);
    return ty < 0 || ty >= MAP_H ? TERRAIN.mountain : terrain[ty * MAP_W + wrapX(Math.floor(x))];
  };
  const blocked = (k: number) => isObstacle(k) || k === TERRAIN.riverbed;
  for (let ay = Math.floor((ty0 - reach) / CRATER_AREA); ay <= Math.floor((ty0 + th + reach) / CRATER_AREA); ay++)
    for (let ax = Math.floor((tx0 - reach) / CRATER_AREA); ax <= Math.floor((tx0 + tw + reach) / CRATER_AREA); ax++) {
      const wx = ((ax % areasAcross) + areasAcross) % areasAcross;
      for (let k = 0; k < 2; k++) {
        const h1 = hash(wx * 2 + k, ay + 100003);
        if (h1 / 4294967296 > CONFIG.terrain.craterChance / 2) continue;
        const h2 = hash(wx + 31 * k, ay * 3 + 7);
        const h3 = hash(ay + 17 * k, wx * 5 + 11);
        const u = ax * CRATER_AREA + ((h2 & 0xffff) / 65536) * CRATER_AREA;
        const v = ay * CRATER_AREA + ((h2 >>> 16) / 65536) * CRATER_AREA;
        // Small ones are common, big ones rare.
        const r = (h3 & 0xffff) / 65536;
        const frame = Math.min(count - 1, Math.floor(count * r * r * r));
        // Only on open ground: not on (or half on) mountains, lakes or riverbeds.
        const rad = ((frame + 1) / count) * (slot / p / 2) * 0.9;
        if ([[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]].some(([dx, dy]) => blocked(kind(u + dx, v + dy)))) continue;
        blend(strip, frame * slot, slot, out, Math.round((u - tx0) * p - slot / 2), Math.round((v - ty0) * p - slot / 2));
      }
    }
}

/** Mixes an n x n square of see-through art into a picture, at (dx, dy), clipped to the picture. */
function blend(src: Pixels, sx: number, n: number, dst: Pixels, dx: number, dy: number) {
  const s = src.data;
  const d = dst.data;
  for (let y = Math.max(0, -dy); y < n && dy + y < dst.h; y++)
    for (let x = Math.max(0, -dx); x < n && dx + x < dst.w; x++) {
      const si = (y * src.w + sx + x) * 4;
      const al = s[si + 3];
      if (!al) continue;
      const di = ((dy + y) * dst.w + dx + x) * 4;
      const k = al / 255;
      d[di] += (s[si] - d[di]) * k;
      d[di + 1] += (s[si + 1] - d[di + 1]) * k;
      d[di + 2] += (s[si + 2] - d[di + 2]) * k;
    }
}

/** Copies an n x n square of pixels; `blend`: see-through pixels mix with what's already there. */
function copy(src: Pixels, sx: number, sy: number, dst: Pixels, dx: number, dy: number, n: number, blend: boolean) {
  const s = src.data;
  const d = dst.data;
  for (let y = 0; y < n; y++) {
    let si = ((sy + y) * src.w + sx) * 4;
    let di = ((dy + y) * dst.w + dx) * 4;
    for (let x = 0; x < n; x++, si += 4, di += 4) {
      const al = s[si + 3];
      if (!blend || al === 255) {
        d[di] = s[si];
        d[di + 1] = s[si + 1];
        d[di + 2] = s[si + 2];
        d[di + 3] = 255;
      } else if (al > 0) {
        const k = al / 255;
        d[di] += (s[si] - d[di]) * k;
        d[di + 1] += (s[si + 1] - d[di + 1]) * k;
        d[di + 2] += (s[si + 2] - d[di + 2]) * k;
      }
    }
  }
}

/** A tile's own fixed random number. */
function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
