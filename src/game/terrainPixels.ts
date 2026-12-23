// Putting terrain pictures together, pixel by pixel. No drawing on the page here, so the
// background worker (jobs.worker.ts) can use it as well as terrainRender.ts.
//
// The ground is like a paper contour model seen from above: every tile has a height level
// (see LEVEL in terrain.ts). Each pixel takes its tile's level, except in the corners, which
// are rounded off. Its colour is the master colour of its band (water, land, mountain, snow:
// see CONFIG.terrain.colors), a little lighter for each step up; the texture art (ground
// variations, the middles of the mountain and snow sheets) only adds light and dark detail.
// Each terrace casts a soft shadow to its bottom-right and has a faint lit rim on its top-left.
//
// On top go the joined-up layers (ice, riverbeds, dry lakes, rivers): each has a sheet of art
// (see "Terrain sheets" in docs/design.md), 4 tiles wide and 3 tall:
//   columns 0-2: a 3x3 mass (corners, sides and middle)
//   column 3:    row 0 = inner corners (a middle tile with a notch in each corner),
//                rows 1-2 = two more middle tiles, for variety.
// Every map tile is drawn as four quarters. Each quarter picks its piece from the
// neighbours on its side, so any shape of mass gets proper edges and corners.

import { CONFIG } from './config';
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS, wrapX } from './grid';
import { coldAt, toPoleAt } from './cold';
import { LEVEL, TERRAIN, isObstacle, planetRows } from './terrain';

/**
 * The joined-up kinds, in the order they're drawn (later ones on top): `on` = the tiles each
 * is drawn on, `joins` = the kinds it joins up with.
 */
export const LAYERS: { on: number[]; sprite: string; joins: number[] }[] = [
  // Icy ground (where the polar cold reaches).
  { on: [TERRAIN.ice], sprite: 'terrain.ice', joins: [TERRAIN.ice] },
  // Dry riverbeds end in a dry lake (drawn over the end).
  { on: [TERRAIN.riverbed], sprite: 'terrain.riverbed', joins: [TERRAIN.riverbed, TERRAIN.dryLake] },
  { on: [TERRAIN.dryLake], sprite: 'terrain.dryLake', joins: [TERRAIN.dryLake] },
  // Rivers run into lakes.
  { on: [TERRAIN.river], sprite: 'terrain.river', joins: [TERRAIN.river, TERRAIN.lake] },
];

/** Pixels (red, green, blue, alpha), w x h. */
export interface Pixels {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}
/** One piece of art at every size: pixels per tile -> pixels. */
export type Sizes = Map<number, Pixels>;

/** The terrain art at full size: the soil, and one sheet per layer. */
export interface TerrainArt {
  /** One big seamless picture of plain soil (any size that's whole tiles; it repeats). */
  soil: Pixels;
  /** Small details scattered over the ground (pebbles, rocks, cracks...), each in a square slot (the strip's height) side by side. */
  rocks: Pixels;
  /** Sheets (as for layers) whose middle tiles give mountain and snow their texture. */
  mountain: Pixels;
  snow: Pixels;
  layers: Pixels[];
  /** Craters, smallest first, each in a square slot (the strip's height) side by side. */
  craters: Pixels;
}
/** The same art at every size. */
export interface ArtSizes {
  soil: Sizes;
  rocks: Sizes;
  /** The 3 middle tiles of each sheet, side by side. */
  mountain: Sizes;
  snow: Sizes;
  layers: Sizes[];
  craters: Sizes;
}

export function artSizes(full: TerrainArt, tileSize: number): ArtSizes {
  return {
    soil: allSizes(full.soil, tileSize),
    rocks: allSizes(full.rocks, tileSize),
    mountain: allSizes(middles(full.mountain, tileSize), tileSize),
    snow: allSizes(middles(full.snow, tileSize), tileSize),
    layers: full.layers.map((l) => allSizes(l, tileSize)),
    craters: allSizes(full.craters, tileSize),
  };
}

/** A sheet's 3 middle tiles (column 1 row 1, column 3 rows 1 and 2), side by side. */
function middles(sheet: Pixels, p: number): Pixels {
  const out: Pixels = { data: new Uint8ClampedArray(p * 3 * p * 4), w: p * 3, h: p };
  [[1, 1], [3, 1], [3, 2]].forEach(([col, row], k) => copy(sheet, col * p, row * p, out, k * p, 0, p, false));
  return out;
}

/**
 * How much lighter or darker than average each pixel of some art is (1 = average), so it can
 * add its detail to any colour. Worked out once per picture.
 */
const brightnessCache = new WeakMap<Pixels, Float32Array>();
function brightness(px: Pixels): Float32Array {
  let out = brightnessCache.get(px);
  if (out) return out;
  out = new Float32Array(px.w * px.h);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < out.length; i++) {
    const d = px.data;
    out[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    if (d[i * 4 + 3]) {
      sum += out[i];
      n++;
    }
  }
  const mean = n && sum ? sum / n : 1;
  for (let i = 0; i < out.length; i++) out[i] = px.data[i * 4 + 3] ? out[i] / mean : 1;
  brightnessCache.set(px, out);
  return out;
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
 * The pictures of the whole map used when zoomed out (2 and 1 pixels per tile), and the
 * whole planet's surface for the globe (1 pixel per tile), all with the cold on them
 * (frost and ice toward the poles). `planetHeight`: every tile's height level.
 * (At 4 pixels per tile it's made in bands instead, as needed: mapStrip.)
 */
export function wholeMapPictures(art: ArtSizes, terrain: Uint8Array, poles: Uint8Array, planetHeight: Uint8Array, coldSeed: number) {
  const height = planetHeight.subarray(POLE_ROWS * MAP_W, (POLE_ROWS + MAP_H) * MAP_W);
  const two = coldPass(compose(art, terrain, height, 2, 0, 0, MAP_W, MAP_H), 0, POLE_ROWS, 2, coldSeed);
  // 1 pixel per tile: quarters can't be half a pixel, so it's the 2-pixel picture halved.
  const planet = planetRows(terrain, poles);
  const globe = halve(coldPass(compose(art, planet, planetHeight, 2, 0, 0, MAP_W, GLOBE_H, GLOBE_H), 0, 0, 2, coldSeed));
  return { two, one: halve(two), globe };
}

/**
 * One band of the zoomed-out map picture at 4 pixels per tile: the full width, `rows` tiles
 * from row `row0`, with the cold on it. `height`: the map's height levels (MAP_H rows).
 */
export function mapStrip(art: ArtSizes, terrain: Uint8Array, height: Uint8Array, coldSeed: number, row0: number, rows: number): Pixels {
  return coldPass(compose(art, terrain, height, 4, 0, row0, MAP_W, rows), 0, row0 + POLE_ROWS, 4, coldSeed);
}

/** artSizes, kept for the last art seen (`id` changes when the art does), so each band doesn't resize it again. */
let sizesFor: { id: number; sizes: ArtSizes } | null = null;
export function cachedArtSizes(id: number, art: TerrainArt): ArtSizes {
  if (!sizesFor || sizesFor.id !== id) sizesFor = { id, sizes: artSizes(art, CONFIG.map.tileSize) };
  return sizesFor.sizes;
}

/** The slime's colour on the planet seen from far away (the globe, the polar regions). */
export const FAR_SLIME = [154, 184, 50];

/**
 * One spot of the polar regions: its surface colour (r, g, b), frosted, with slime tendrils
 * and ice on top (amounts 0-1, from coldAt). `n`: a fixed random number for the spot, 0-1 (the ice's unevenness).
 */
export function coolColour(r: number, g: number, b: number, frost: number, slime: number, ice: number, n: number): [number, number, number] {
  r += (122 - r) * frost;
  g += (130 - g) * frost;
  b += (146 - b) * frost;
  r += (FAR_SLIME[0] * 0.75 - r) * slime;
  g += (FAR_SLIME[1] * 0.75 - g) * slime;
  b += (FAR_SLIME[2] * 0.75 - b) * slime;
  const shade = 0.88 + n / 8;
  r += (190 * shade - r) * ice;
  g += (208 * shade - g) * ice;
  b += (228 * shade - b) * ice;
  return [r, g, b];
}

/**
 * The cold on a picture of tiles from (tx0, row0) (planet rows), `p` pixels per tile: frost
 * paling the ground and ice caps toward the poles, blended smoothly between tile middles.
 * (The slime tendrils of the cold are real slime on the map, drawn with the rest.)
 * Pictures that are nowhere near the cold are left as they are.
 */
export function coldPass(px: Pixels, tx0: number, row0: number, p: number, seed: number): Pixels {
  const cols = Math.ceil(px.w / p);
  const rows = Math.ceil(px.h / p);
  // The cold at every tile (one extra all round, for blending).
  const cw = cols + 2;
  const ch = rows + 2;
  const cold = new Float32Array(cw * ch * 2);
  let any = false;
  for (let y = 0; y < ch; y++) {
    const row = Math.min(GLOBE_H - 1, Math.max(0, row0 + y - 1));
    for (let x = 0; x < cw; x++) {
      const col = wrapX(tx0 + x - 1);
      // (Cheap check first: most of the planet is nowhere near the cold.)
      if (toPoleAt(col, row, seed) < -0.15) continue;
      const c = coldAt(col, row, seed);
      const i = (y * cw + x) * 2;
      cold[i] = c.frost;
      cold[i + 1] = c.ice;
      any ||= c.frost > 0 || c.ice > 0;
    }
  }
  if (!any) return px;
  const at = (x: number, y: number, k: number) => cold[((y + 1) * cw + x + 1) * 2 + k];
  const d = px.data;
  for (let y = 0; y < px.h; y++) {
    const v = (y + 0.5) / p - 0.5;
    const ty = Math.floor(v);
    const fy = v - ty;
    for (let x = 0; x < px.w; x++) {
      const u = (x + 0.5) / p - 0.5;
      const tx = Math.floor(u);
      const fx = u - tx;
      const mix = (k: number) =>
        (at(tx, ty, k) * (1 - fx) + at(tx + 1, ty, k) * fx) * (1 - fy) + (at(tx, ty + 1, k) * (1 - fx) + at(tx + 1, ty + 1, k) * fx) * fy;
      const frost = mix(0);
      const ice = mix(1);
      if (frost <= 0 && ice <= 0) continue;
      const o = (y * px.w + x) * 4;
      const tile = tx0 + Math.floor(x / p);
      const c = coolColour(d[o], d[o + 1], d[o + 2], frost, 0, ice, (hash(wrapX(tile), row0 + Math.floor(y / p)) >>> 28) / 16);
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
    }
  }
  return px;
}

/** "#rrggbb" -> [r, g, b]. */
const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

/**
 * A picture of `tw` x `th` tiles from (tx0, ty0), at `p` pixels per tile. `height`: each tile's
 * height level (same layout as `terrain`). `rows`: how many rows `terrain` has (the map's, or the whole planet's).
 */
export function compose(
  art: ArtSizes,
  terrain: Uint8Array,
  height: Uint8Array,
  p: number,
  tx0: number,
  ty0: number,
  tw: number,
  th: number,
  rows = MAP_H,
): Pixels {
  const cfg = CONFIG.terrain;
  const half = p / 2;
  const tx1 = Math.min(MAP_W, tx0 + tw);
  const ty1 = Math.min(rows, ty0 + th);
  const W = tw * p;
  const H = th * p;
  const out: Pixels = { data: new Uint8ClampedArray(W * H * 4), w: W, h: H };
  const kindAt = (x: number, y: number) =>
    // Left-right the map wraps. Above and below it counts as more of the same, so masses run off the edge instead of stopping short.
    y < 0 || y >= rows ? -1 : terrain[y * MAP_W + wrapX(x)];
  /** A tile's index (above and below the edge: the edge row's tile, so terraces run off the edge). */
  const tileAt = (x: number, y: number) => Math.min(rows - 1, Math.max(0, y)) * MAP_W + wrapX(x);

  // Each pixel's level, and which tile it takes its looks from (its own, or in a rounded
  // corner a neighbour's), for the picture and a border of PAD pixels around it (for shadows and shores).
  const PAD = 2;
  const EW = W + PAD * 2;
  const EH = H + PAD * 2;
  const level = new Uint8Array(EW * EH);
  const from = new Int32Array(EW * EH);
  const r = p * cfg.cornerRound;
  for (let y = 0; y < EH; y++) {
    const gy = ty0 * p + y - PAD; // pixel row on the whole map
    const ty = Math.floor(gy / p);
    const b = gy - ty * p + 0.5;
    const sy = b < half ? -1 : 1;
    const cb = sy < 0 ? b : p - b; // how far from the tile's top or bottom edge
    for (let x = 0; x < EW; x++) {
      const gx = tx0 * p + x - PAD;
      const tx = Math.floor(gx / p);
      const a = gx - tx * p + 0.5;
      const sx = a < half ? -1 : 1;
      const ca = sx < 0 ? a : p - a;
      let t = tileAt(tx, ty);
      const L = height[t];
      // In a corner, outside its rounding: cut off if this tile stands above both neighbours
      // there, or filled in if it's below both (so the inside corner is rounded too).
      if (ca < r && cb < r && Math.hypot(r - ca, r - cb) > r) {
        const side = tileAt(tx + sx, ty);
        const upDown = tileAt(tx, ty + sy);
        const hs = height[side];
        const hu = height[upDown];
        if (L > hs && L > hu) t = hs >= hu ? side : upDown;
        else if (L < hs && L < hu) t = hs <= hu ? side : upDown;
      }
      const k = y * EW + x;
      from[k] = t;
      level[k] = height[t];
    }
  }

  // Colour each pixel from its level.
  const master = { water: rgb(cfg.colors.water), land: rgb(cfg.colors.land), mountain: rgb(cfg.colors.mountain), snow: rgb(cfg.colors.snow) };
  const shore = rgb(cfg.colors.shore);
  const soilArt = art.soil.get(p)!;
  const soil = brightness(soilArt);
  const sw = soilArt.w;
  const sh = soilArt.h;
  const mountain = brightness(art.mountain.get(p)!);
  const snow = brightness(art.snow.get(p)!);
  // Terrace edges and shores only show close up.
  const edges = p >= 8;
  const shadowWide = p >= 16;
  const shoreWide = p >= 32 ? 2 : 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = (y + PAD) * EW + x + PAD;
      const e = level[k];
      const t = from[k];
      // Where in its tile this pixel is, and that tile's own random number (picks its texture).
      const lx = (tx0 * p + x) % p;
      const ly = (ty0 * p + y) % p;
      const tTx = t % MAP_W;
      const h = hash(tTx, (t - tTx) / MAP_W);
      let c: number[];
      let shift: number;
      let detail = 1;
      if (e < LEVEL.land) {
        c = master.water;
        shift = (e - 2) * cfg.stepShift.water;
        // A pale rim of shore where the water meets land.
        if (edges)
          for (let d = 1; d <= shoreWide; d++)
            if (level[k - d] >= LEVEL.land || level[k + d] >= LEVEL.land || level[k - d * EW] >= LEVEL.land || level[k + d * EW] >= LEVEL.land) {
              c = shore;
              shift = 0;
            }
      } else if (e < LEVEL.mountain) {
        c = master.land;
        shift = (e - LEVEL.land - 2) * cfg.stepShift.land;
        // The soil, read twice at the pixel's place on the map: as it is, and turned sideways.
        // The picture repeats, but the two readings repeat at different distances (unless it's square), so together they hardly do.
        const gx = (((tx0 * p + x) % sw) + sw) % sw;
        const gy = ty0 * p + y;
        const a = soil[(gy % sh) * sw + gx];
        const b = soil[(((tx0 * p + x) % sh) + sh) % sh * sw + (gy % sw)];
        detail = (a + b) / 2;
      } else {
        const snowy = terrain[t] === TERRAIN.snow;
        c = snowy ? master.snow : master.mountain;
        shift = (e - LEVEL.mountain - 2) * cfg.stepShift.mountain;
        detail = (snowy ? snow : mountain)[ly * p * 3 + (h % 3) * p + lx];
      }
      let f = (1 + shift) * (1 + (detail - 1) * cfg.detail);
      if (edges) {
        // The shadow of the step above, cast toward the bottom-right; or a lit rim on the step's own top-left edge.
        if (level[k - EW - 1] > e) f *= 1 - cfg.edgeShadow;
        else if (shadowWide && level[k - EW * 2 - 2] > e) f *= 1 - cfg.edgeShadow / 2;
        else if (level[k - 1] < e || level[k - EW] < e) f *= 1 + cfg.edgeLight;
      }
      const o = (y * W + x) * 4;
      out.data[o] = c[0] * f;
      out.data[o + 1] = c[1] * f;
      out.data[o + 2] = c[2] * f;
      out.data[o + 3] = 255;
    }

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
  // (Not on the globe: too small to see there.)
  if (rows === MAP_H) {
    // Small details first, then craters (which can land on them).
    if (p >= 8) scatter(art.rocks, out, terrain, height, p, tx0, ty0, tw, th, ROCKS);
    scatter(art.craters, out, terrain, height, p, tx0, ty0, tw, th, CRATERS);
  }
  return out;
}

// ---------- Craters: just looks, scattered off the grid ----------

/**
 * How a kind of scattered thing is spread: the map is split into areas `area` tiles across,
 * and each area gets `tries` chances (each `chance`) of one, anywhere inside it. `pick`: which
 * picture of the strip (from a random 0-1), `size`: how much of its slot it fills (for keeping
 * it on open ground). `salt`: makes its pattern its own.
 */
interface Scatter {
  area: number;
  tries: number;
  chance: () => number;
  pick: (r: number, count: number) => number;
  size: (frame: number, count: number) => number;
  salt: number;
}
/** Craters: small ones common, big ones rare. */
const CRATERS: Scatter = {
  area: 4,
  tries: 2,
  chance: () => CONFIG.terrain.craterChance / 2,
  pick: (r, count) => Math.min(count - 1, Math.floor(count * r * r * r)),
  size: (frame, count) => ((frame + 1) / count) * 0.9,
  salt: 0,
};
/** Pebbles, rocks, cracks and specks: any of them, often. */
const ROCKS: Scatter = {
  area: 2,
  tries: 3,
  chance: () => CONFIG.terrain.rockChance,
  pick: (r, count) => Math.min(count - 1, Math.floor(r * count)),
  size: () => 0.6,
  salt: 7777,
};

/**
 * Draws the scattered things (from a strip of pictures) that overlap this picture. Where
 * they go is worked out from the map position alone, so neighbouring pictures agree and
 * they run across their edges. Only on open, flat ground: not on (or half on) mountains,
 * water, riverbeds or dry lakes, or across a terrace edge.
 */
function scatter(sizes: Sizes, out: Pixels, terrain: Uint8Array, height: Uint8Array, p: number, tx0: number, ty0: number, tw: number, th: number, how: Scatter) {
  const strip = sizes.get(p);
  if (!strip) return;
  const slot = strip.h;
  const count = Math.floor(strip.w / slot);
  const A = how.area;
  const reach = slot / p / 2 + A; // tiles
  const areasAcross = MAP_W / A;
  const kind = (x: number, y: number) => {
    const ty = Math.floor(y);
    return ty < 0 || ty >= MAP_H ? TERRAIN.mountain : terrain[ty * MAP_W + wrapX(Math.floor(x))];
  };
  const levelAt = (x: number, y: number) => height[Math.min(MAP_H - 1, Math.max(0, Math.floor(y))) * MAP_W + wrapX(Math.floor(x))];
  const blocked = (k: number) => isObstacle(k) || k === TERRAIN.riverbed || k === TERRAIN.dryLake;
  const chance = how.chance();
  const salt = how.salt;
  for (let ay = Math.floor((ty0 - reach) / A); ay <= Math.floor((ty0 + th + reach) / A); ay++)
    for (let ax = Math.floor((tx0 - reach) / A); ax <= Math.floor((tx0 + tw + reach) / A); ax++) {
      const wx = ((ax % areasAcross) + areasAcross) % areasAcross;
      for (let k = 0; k < how.tries; k++) {
        const h1 = hash(wx * 2 + k + salt, ay + 100003);
        if (h1 / 4294967296 > chance) continue;
        const h2 = hash(wx + 31 * k + salt, ay * 3 + 7);
        const h3 = hash(ay + 17 * k, wx * 5 + 11 + salt);
        const u = ax * A + ((h2 & 0xffff) / 65536) * A;
        const v = ay * A + ((h2 >>> 16) / 65536) * A;
        const frame = how.pick((h3 & 0xffff) / 65536, count);
        const rad = how.size(frame, count) * (slot / p / 2);
        const flat = levelAt(u, v);
        const around = [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]];
        if (around.some(([dx, dy]) => blocked(kind(u + dx, v + dy)) || levelAt(u + dx, v + dy) !== flat)) continue;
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
