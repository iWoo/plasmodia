// How the ice on lakes looks, so it can be told from ice on land: clear, the lake's own colour showing through it, with a few pale cracks,
// and snow blown onto it from the snowy land it's frozen to. It lies still, and is only painted into the kept pictures of the ground
// (iceRender.ts), so it costs nothing each frame. CONFIG.ice.look.lake; chosen in previews/frozen-lakes/.

import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { LEVEL } from './terrain';
import type { World } from './world';

type Colour = [number, number, number];

/** Snow never reaches further than this over the ice (tiles). */
export const LAKE_REACH = 6;
/** No snowy land within reach. */
const FAR = LAKE_REACH + 3;
const TURN = 0.6;
/** Places a tile where the slow changes are worked out, each way (between them they're blended). */
const FINE = 4;
/** The same for the snow drifts, which change quicker. */
const DRIFT = 8;

const isLake = (w: World, i: number) => w.height[i] < LEVEL.land;

// ---------- Randomness ----------

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** How many cells this size (about: a whole number of them goes round the planet) the map is across. */
const cellsAcross = (size: number) => Math.max(1, Math.round(MAP_W / size));

/** Smooth random values, 0 to 1, in `across` cells round the planet. */
function noise(x: number, y: number, across: number, seed: number) {
  const u = (x * across) / MAP_W;
  const v = (y * across) / MAP_W;
  const ix = Math.floor(u);
  const iy = Math.floor(v);
  const fx = u - ix;
  const fy = v - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % across) + across) % across;
  const x1 = (x0 + 1) % across;
  const a = hash(x0, iy, seed);
  const c = hash(x0, iy + 1, seed);
  const top = a + (hash(x1, iy, seed) - a) * sx;
  return top + (c + (hash(x1, iy + 1, seed) - c) * sx - top) * sy;
}

/**
 * Cracks: the edges between plates round random points `size` tiles apart. Gives how far the nearest edge is from a place, in tiles.
 * (The points round the last place are kept: the next pixel nearly always needs the same ones.)
 */
function cracks(size: number, seed: number) {
  const across = cellsAcross(size);
  const real = MAP_W / across;
  const px = new Float64Array(9);
  const py = new Float64Array(9);
  let atX = NaN;
  let atY = NaN;
  return (x: number, y: number) => {
    const u = x / real;
    const v = y / real;
    const ix = Math.floor(u);
    const iy = Math.floor(v);
    if (ix !== atX || iy !== atY) {
      atX = ix;
      atY = iy;
      for (let n = 0; n < 9; n++) {
        const cx = ix + (n % 3) - 1;
        const cy = iy + Math.floor(n / 3) - 1;
        const hx = ((cx % across) + across) % across;
        px[n] = cx + 0.12 + 0.76 * hash(hx, cy, seed);
        py[n] = cy + 0.12 + 0.76 * hash(hx, cy, seed + 1);
      }
    }
    let best = 0;
    let near = Infinity;
    for (let n = 0; n < 9; n++) {
      const d = (px[n] - u) ** 2 + (py[n] - v) ** 2;
      if (d < near) {
        near = d;
        best = n;
      }
    }
    let edge = Infinity;
    for (let n = 0; n < 9; n++) {
      if (n === best) continue;
      // (Half the difference of the squared distances, over the distance between the points: how far the line between them is.)
      const d = ((px[n] - u) ** 2 + (py[n] - v) ** 2 - near) / (2 * Math.hypot(px[n] - px[best], py[n] - py[best]));
      if (d < edge) edge = d;
    }
    return edge * real;
  };
}

// ---------- Which tiles ----------

/** The lake ice on a block of tiles and one tile more each side (`side` tiles across, like IceGrid). */
export interface LakeGrid {
  /** 1: water, frozen or not. */
  lake: Float32Array;
  /** 1: open water. */
  open: Float32Array;
  /** How far it is over the ice to snowy land the ice is frozen to (FAR: too far). */
  shore: Float32Array;
  /** Which way that is, from it. */
  dx: Float32Array;
  dy: Float32Array;
}

const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;

/** The lake ice on `side` x `side` tiles from (tx0, ty0). null: none there. */
export function lakeGrid(w: World, tx0: number, ty0: number, side: number): LakeGrid | null {
  const at = (x: number, y: number) => Math.min(MAP_H - 1, Math.max(0, ty0 + y)) * MAP_W + wrapX(tx0 + x);
  let some = false;
  for (let y = 0; y < side && !some; y++)
    for (let x = 0; x < side && !some; x++) {
      const i = at(x, y);
      some = !!w.ice[i] && isLake(w, i);
    }
  if (!some) return null;

  // Worked out with room round it, as far as snow reaches: so blocks side by side agree.
  const S = side + LAKE_REACH * 2;
  const far = new Float32Array(S * S).fill(FAR);
  const from = new Int32Array(S * S).fill(-1);
  const frozen = new Uint8Array(S * S);
  let front: number[] = [];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = at(x - LAKE_REACH, y - LAKE_REACH);
      if (!w.ice[i]) continue;
      const k = y * S + x;
      if (isLake(w, i)) frozen[k] = 1;
      else {
        // (Its edge, half a tile from its middle, is where the ice begins.)
        far[k] = -0.5;
        from[k] = k;
        front.push(k);
      }
    }
  while (front.length) {
    const next: number[] = [];
    for (const k of front) {
      const x = k % S;
      const y = (k - x) / S;
      for (const [sx, sy, d] of STEPS) {
        if (x + sx < 0 || y + sy < 0 || x + sx >= S || y + sy >= S) continue;
        const to = k + sy * S + sx;
        if (!frozen[to] || far[k] + d >= far[to] || far[k] + d > LAKE_REACH) continue;
        far[to] = far[k] + d;
        from[to] = from[k];
        next.push(to);
      }
    }
    front = next;
  }

  const n = side * side;
  const out: LakeGrid = { lake: new Float32Array(n), open: new Float32Array(n), shore: new Float32Array(n).fill(FAR), dx: new Float32Array(n), dy: new Float32Array(n) };
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const i = at(x, y);
      const o = y * side + x;
      const k = (y + LAKE_REACH) * S + x + LAKE_REACH;
      if (isLake(w, i)) {
        out.lake[o] = 1;
        if (!w.ice[i]) out.open[o] = 1;
      }
      // (Where there's no ice, the nearest ice's: its edge reaches a little way onto the tile.)
      let best = far[k] < FAR ? k : -1;
      if (best < 0) for (const [sx, sy] of STEPS) if (far[k + sy * S + sx] < (best < 0 ? FAR : far[best])) best = k + sy * S + sx;
      if (best < 0) continue;
      out.shore[o] = far[best];
      const f = from[best];
      const vx = (best % S) - (f % S);
      const vy = Math.floor(best / S) - Math.floor(f / S);
      const long = Math.hypot(vx, vy);
      if (long) {
        out.dx[o] = vx / long;
        out.dy[o] = vy / long;
      }
    }
  return out;
}

/** Whether tile k looks different from one to the other. */
export function lakeDiffers(a: LakeGrid | null, b: LakeGrid | null, k: number): boolean {
  if (!a || !b) return !!(a ?? b)?.lake[k];
  return a.open[k] !== b.open[k] || a.shore[k] !== b.shore[k] || a.dx[k] !== b.dx[k] || a.dy[k] !== b.dy[k];
}

// ---------- The poles ----------

/**
 * How much snow lies on lake ice because it's near a pole: 1 and more all of it, 0 and less none. y: map rows from the top.
 * (Its uneven edge is worked out as if looking straight down on the pole: along the map's rows, it would be squeezed into spokes.)
 */
function polarSnow(x: number, y: number): number {
  const { full, gone } = CONFIG.ice.look.lake.polar;
  const south = y > MAP_H / 2;
  const away = ((south ? MAP_H - y : y) / MAP_H) * 180;
  const wide = Math.max(1, gone - full);
  if (away >= full + wide) return 0;
  if (away <= full) return 1;
  const round = (x / MAP_W) * 2 * Math.PI;
  const [px, py] = [Math.cos(round) * away, Math.sin(round) * away];
  const seed = south ? 72 : 71;
  const uneven = (noise(px / 6, py / 6, MAP_W, seed) - 0.5) * 1.1 + (noise(px / 2, py / 2, MAP_W, seed + 2) - 0.5) * 0.6;
  const t = 1 - (away - full) / wide;
  // (None of the unevenness at either end: there it's wholly covered, and wholly clear.)
  return t + uneven * Math.min(1, t * 4, (1 - t) * 4);
}
/** In a few flat tones, like the rest of the snow. */
const flat = (t: number) => Math.round(Math.min(1, Math.max(0, t)) * 4) / 4;

// ---------- Painting ----------

const rgbOf = (hex: string): Colour => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)) as Colour;

/** Water as it looks through ice: paler, but a little stronger in colour, so polluted and clean lakes can be told apart. */
function through(c: number, grey: number) {
  return Math.max(0, Math.min(255, (grey + (c - grey) * 2) * 0.62 + 78));
}

/** The clear ice over water of this colour. */
function clearIce(r: number, g: number, b: number, own: Colour, seen: number): Colour {
  const grey = (r + g + b) / 3;
  return [own[0] + (through(r, grey) - own[0]) * seen, own[1] + (through(g, grey) - own[1]) * seen, own[2] + (through(b, grey) - own[2]) * seen];
}

/** The slow changes over an area: what each holds, in this order. */
const Slow = { mainX: 0, mainY: 1, fineX: 2, fineY: 3, tone: 4, some: 5, windX: 6, windY: 7, polar: 8 } as const;
const SLOW = 9;

/** Paints the lake ice of an area of a block: call `at` for each of its pixels, row by row. It gives the colour there, in `colour`, and whether it's on the lit edge beside open water, in `edge`. */
export function lakePainter(grid: LakeGrid, side: number, tx0: number, ty0: number, p: number, ax: number, ay: number, tw: number, th: number) {
  const cfg = CONFIG.ice.look.lake;
  const own = rgbOf(cfg.colour);
  const snow = rgbOf(CONFIG.ice.look.snow);
  const main = cracks(5 * cfg.size, 31);
  const fine = cracks(2.2 * cfg.size, 35);
  const pixel = 1 / p;
  const thin = Math.max(0.025, pixel * 0.5);
  const soft = Math.max(0.1, pixel);
  const line = Math.max(0.035, pixel * 0.5);
  const grain = cellsAcross(0.44);
  const rough = cellsAcross(0.4);

  // The slow changes, at a few places on each tile.
  const cols = tw * FINE + 1;
  const slow = new Float32Array(cols * (th * FINE + 1) * SLOW);
  const bends = cellsAcross(1.1);
  const [tones, patches, winds, gusts] = [4, 2.5, 38, 13].map(cellsAcross);
  for (let j = 0; j <= th * FINE; j++)
    for (let i = 0; i < cols; i++) {
      const x = tx0 + ax + i / FINE;
      const y = ty0 + ay + j / FINE;
      const o = (j * cols + i) * SLOW;
      slow[o + Slow.mainX] = (noise(x, y, bends, 21) - 0.5) * 0.7;
      slow[o + Slow.mainY] = (noise(x, y, bends, 22) - 0.5) * 0.7;
      slow[o + Slow.fineX] = (noise(x, y, bends, 23) - 0.5) * 0.7;
      slow[o + Slow.fineY] = (noise(x, y, bends, 24) - 0.5) * 0.7;
      slow[o + Slow.tone] = noise(x, y, tones, 11);
      slow[o + Slow.some] = noise(x, y, patches, 41);
      const wind = 0.35 + ((noise(x, y, winds, 91) - 0.5) * 2 + (noise(x, y, gusts, 92) - 0.5) * 0.7) * Math.PI * cfg.wind;
      slow[o + Slow.windX] = Math.cos(wind);
      slow[o + Slow.windY] = Math.sin(wind);
      slow[o + Slow.polar] = polarSnow(x, y);
    }

  // The snow drifts, each place only once it's needed.
  const across = tw * DRIFT + 1;
  const drifts = new Float32Array(across * (th * DRIFT + 1)).fill(-1);
  const driftAt = (i: number, j: number) => {
    const k = j * across + i;
    if (drifts[k] >= 0) return drifts[k];
    const x = tx0 + ax + i / DRIFT;
    const y = ty0 + ay + j / DRIFT;
    // (Long the way the wind blows: many places in a row, averaged. The wind hardly changes from one place to the next.)
    const o = (Math.min(th * FINE, Math.round((j * FINE) / DRIFT)) * cols + Math.min(cols - 1, Math.round((i * FINE) / DRIFT))) * SLOW;
    const wx = slow[o + Slow.windX] * 0.29;
    const wy = slow[o + Slow.windY] * 0.29;
    let sum = 0;
    for (let n = -4; n <= 4; n++) sum += noise(x + wx * n, y + wy * n, grain, 61);
    return (drifts[k] = sum / 9);
  };

  const colour: Colour = [0, 0, 0];
  const edge = { lit: false };
  const s = new Float64Array(SLOW);
  /**
   * The pixel at (u, v), in tiles from the block's corner. a, wx, wy: the tile of the grid up and left of it, and how far it is from there
   * to the next (0 to 1). r, g, b: the ground under it. facing: it's at the ice's edge, toward the light (1) or away from it (-1). False: it isn't on a lake.
   */
  const at = (u: number, v: number, a: number, wx: number, wy: number, r: number, g: number, b: number, facing: number): boolean => {
    const blend = (f: Float32Array) => {
      const top = f[a] + (f[a + 1] - f[a]) * wx;
      return top + (f[a + side] + (f[a + side + 1] - f[a + side]) * wx - top) * wy;
    };
    const x = tx0 + u;
    const y = ty0 + v;
    let wet = blend(grid.lake);
    if (wet > 0.35 && wet < 0.65) wet += (noise(x, y, rough, 81) - 0.5) * 0.3;
    if (wet < 0.5) return false;

    const fu = (u - ax) * FINE;
    const fv = (v - ay) * FINE;
    const iu = Math.floor(fu);
    const iv = Math.floor(fv);
    const tu = fu - iu;
    const tv = fv - iv;
    const o = (iv * cols + iu) * SLOW;
    const down = cols * SLOW;
    for (let n = 0; n < SLOW; n++) {
      const top = slow[o + n] + (slow[o + SLOW + n] - slow[o + n]) * tu;
      s[n] = top + (slow[o + down + n] + (slow[o + down + SLOW + n] - slow[o + down + n]) * tu - top) * tv;
    }

    // How white it is: a little paler in patches, the cracks, then the snow.
    let white = 0.08 * (Math.round(s[Slow.tone] * 2) / 2);
    const whiter = (t: number) => (white += (1 - white) * t);
    const big = main(x + s[Slow.mainX], y + s[Slow.mainY]);
    if (s[Slow.some] > 0.55 && fine(x + s[Slow.fineX], y + s[Slow.fineY]) < thin) whiter(0.35 * cfg.cracks);
    else if (big < soft) whiter(0.18 * cfg.cracks);
    if (big < line) whiter(0.8 * cfg.cracks);

    // Blown out from the land: far where the wind blows off it, hardly at all where it blows onto it.
    const shore = blend(grid.shore);
    const reach = Math.min(cfg.reach * (1 + TURN * (s[Slow.windX] * blend(grid.dx) + s[Slow.windY] * blend(grid.dy))), LAKE_REACH / 1.5);
    if (reach > 0 && shore < reach * 1.5) {
      // (Ragged, along the drifts.)
      const du = (u - ax) * DRIFT;
      const dv = (v - ay) * DRIFT;
      const i = Math.floor(du);
      const j = Math.floor(dv);
      const top = driftAt(i, j) + (driftAt(i + 1, j) - driftAt(i, j)) * (du - i);
      const low = driftAt(i, j + 1) + (driftAt(i + 1, j + 1) - driftAt(i, j + 1)) * (du - i);
      const drift = 0.5 + (top + (low - top) * (dv - j) - 0.5) * 2;
      // (None at the thin edge beside open water.)
      const edge = Math.min(1, Math.max(0, 1 - blend(grid.open) * 2) / 0.7);
      const t = (1 - Math.max(0, shore) / reach + (drift - 0.45) * 1.1) * edge * 1.4;
      whiter((Math.round(Math.min(1, Math.max(0, t)) * 4) / 4) * cfg.snow);
    }

    // Round the poles, covered whatever the wind does.
    const polar = s[Slow.polar];
    if (polar > 0) whiter(flat(polar >= 1 ? 1 : polar + (noise(x, y, rough, 82) - 0.5) * 0.15));

    // (Only beside open water, not where it meets bare land.)
    const lit = facing && blend(grid.open) > 0.2 ? facing : 0;
    edge.lit = lit > 0;
    const f = lit > 0 ? 1 + cfg.edgeLight : lit < 0 ? 1 - cfg.edgeShade : 1;
    const grey = (r + g + b) / 3;
    for (let n = 0; n < 3; n++) {
      const under = through(n === 0 ? r : n === 1 ? g : b, grey);
      const c = own[n] + (under - own[n]) * cfg.seen;
      colour[n] = Math.min(255, Math.round((c + (snow[n] - c) * white) * f));
    }
    return true;
  };
  return { at, colour, edge };
}

/** The colour of a whole tile of it, zoomed out and on the globe. r, g, b: the water's. null: no lake there. */
export function lakeIceColour(w: World, i: number, r: number, g: number, b: number): Colour | null {
  if (!isLake(w, i)) return null;
  const cfg = CONFIG.ice.look.lake;
  const c = clearIce(r, g, b, rgbOf(cfg.colour), cfg.seen);
  const x = i % MAP_W;
  const snow = rgbOf(CONFIG.ice.look.snow);
  const white = (by: number) => c.map((v, n) => v + (snow[n] - v) * by) as Colour;
  const polar = flat(polarSnow(x + 0.5, (i - x) / MAP_W + 0.5));
  if (polar >= 1) return snow;
  const snowy = (j: number) => j >= 0 && j < w.ice.length && !!w.ice[j] && !isLake(w, j);
  const beside = snowy(i - MAP_W) || snowy(i + MAP_W) || snowy(i - x + wrapX(x - 1)) || snowy(i - x + wrapX(x + 1));
  return white(Math.max(polar, beside && cfg.reach >= 0.5 ? 0.5 * cfg.snow : 0));
}
