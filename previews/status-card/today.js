// A frozen copy of the game's own land and ice drawing (December 2026), so this page shows and times
// the real thing without needing the game. Put together by a tool from src/game: don't edit it here.
// One change: CONFIG.terrain.ridges can switch the terraces' shadows, lit rims and shores on or off.
// src/game/config.ts
var CONFIG = {
  "map": {
    "width": 800,
    "height": 400,
    "tileSize": 32
  },
  "terrain": {
    "mountainShare": 0.3,
    "buildableMountain": 2,
    "lakeShare": 0.5,
    "basinDepth": 1.2,
    "rivers": 280,
    "riverLength": 160,
    "riverbedMin": 10,
    "riverWander": 0.02,
    "dryLakeSize": [
      4,
      14
    ],
    "warmRows": 128,
    "featureSize": 36,
    "clearRadius": 7,
    "craterChance": 0.45,
    "rockChance": 0.35,
    "colors": {
      "land": "#33262c",
      "mountain": "#4e3c44",
      "water": "#2a4452",
      "snow": "#bfc5d1",
      "shore": "#4b3c39"
    },
    "stepShift": {
      "land": 0.15,
      "mountain": 0.15,
      "water": 0.14
    },
    "detail": 1,
    "cornerRound": 0.4,
    "edgeShadow": 0.3,
    "edgeLight": 0.12
  },
  "ice": {
    "look": {
      "snow": "#e9eff5",
      "glacier": "#b3c6d4",
      "poolEdge": "#5fa8c4",
      "pool": "#2f7aa0",
      "shade": 0.16,
      "mottle": 0.06,
      "rim": 0.18,
      "roughness": 0.6,
      "tones": 0.05
    }
  }
};

// src/game/grid.ts
var MAP_W = CONFIG.map.width;
var MAP_H = CONFIG.map.height;
var MAP_PX_W = MAP_W * CONFIG.map.tileSize;
var MAP_PX_H = MAP_H * CONFIG.map.tileSize;
var GLOBE_H = Math.round(MAP_W / 2);
var POLE_ROWS = Math.floor((GLOBE_H - MAP_H) / 2);
var START_TILE = { tx: MAP_W / 2, ty: MAP_H / 2 };
function wrapX(x, width = MAP_W) {
  return (x % width + width) % width;
}

// src/game/cold.ts
var BAND_DEG = CONFIG.terrain.warmRows / GLOBE_H * 90;
function toPoleAt(col, row, seed) {
  const lat = 90 - (row + 0.5) / GLOBE_H * 180;
  const plain = (Math.abs(lat) - BAND_DEG) / (90 - BAND_DEG);
  const side = lat > 0 ? 0 : 1;
  const wobble = (fbm(col / 70 + seed, side * 13 + seed * 0.37, MAP_W / 70, 3) - 0.5) * 0.22;
  return plain + wobble;
}
function coldAt(col, row, seed) {
  const toPole = toPoleAt(col, row, seed);
  const s = seed * 0.61;
  const ragged = (fbm(col / 18 + 7 + s, row / 18, MAP_W / 18, 3) - 0.5) * 0.25;
  const frost = smooth(-0.04, 0.75, toPole + ragged * 0.5) * 0.6;
  const vein = 1 - Math.abs(2 * fbm(col / 22 + 40 + s, row / 22, MAP_W / 22, 4) - 1);
  const vein2 = 1 - Math.abs(2 * fbm(col / 9 + 90 + s, row / 9, MAP_W / 9, 3) - 1);
  const more = smooth(-0.1, 0.5, toPole);
  const lines = Math.max(smooth(0.965 - more * 0.17, 0.99 - more * 0.12, vein), 0.6 * smooth(0.975 - more * 0.12, 0.995, vein2));
  const slime = lines * smooth(-0.1, 0.15, toPole);
  return { toPole, frost, slime };
}
function fbm(x, y, period, layers) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let f = 1;
  for (let i = 0; i < layers; i++) {
    sum += noise(x * f, y * f, period * f) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / total;
}
function noise(x, y, period) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = Math.round(period);
  const h = (ix, iy) => hash01(p > 0 ? (ix % p + p) % p : ix, iy);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}
function hash01(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function smooth(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// src/game/terrain.ts
var TERRAIN = {
  ground: 0,
  dust: 1,
  riverbed: 2,
  mountain: 3,
  lake: 4,
  /** Frozen ground (no longer made: older saves' is turned into ground; ice is ice.ts now). */
  ice: 5,
  /** Snow on the highest mountain tops (no longer made: older saves' is turned into mountain; snow is ice.ts now). */
  snow: 6,
  /** Running water, from the high ground down into a lake (can't be built on or crossed). */
  river: 7,
  /** A dried-up lake at the end of a dry riverbed: a pale salt flat (just looks; can be built on). */
  dryLake: 8,
  /** The lowest mountain steps (terrain.buildableMountain): can be built on, and slime can climb them. */
  highland: 9
};
var LEVEL = { land: 5, mountain: 10, top: 14, steps: 5 };
function isObstacle(t) {
  return t === TERRAIN.mountain || t === TERRAIN.lake || t === TERRAIN.snow || t === TERRAIN.river;
}

// src/game/terrainPixels.ts
var LAYERS = [
  // Icy ground (where the polar cold reaches).
  { on: [TERRAIN.ice], sprite: "terrain.ice", joins: [TERRAIN.ice] },
  // Dry riverbeds end in a dry lake (drawn over the end).
  { on: [TERRAIN.riverbed], sprite: "terrain.riverbed", joins: [TERRAIN.riverbed, TERRAIN.dryLake] },
  { on: [TERRAIN.dryLake], sprite: "terrain.dryLake", joins: [TERRAIN.dryLake] },
  // Rivers run into lakes.
  { on: [TERRAIN.river], sprite: "terrain.river", joins: [TERRAIN.river, TERRAIN.lake] }
];
function artSizes(full, tileSize) {
  return {
    soil: allSizes(full.soil, tileSize),
    rocks: allSizes(full.rocks, tileSize),
    mountain: allSizes(middles(full.mountain, tileSize), tileSize),
    snow: allSizes(middles(full.snow, tileSize), tileSize),
    layers: full.layers.map((l) => allSizes(l, tileSize)),
    craters: allSizes(full.craters, tileSize)
  };
}
function middles(sheet, p) {
  const out = { data: new Uint8ClampedArray(p * 3 * p * 4), w: p * 3, h: p };
  [[1, 1], [3, 1], [3, 2]].forEach(([col, row], k) => copy(sheet, col * p, row * p, out, k * p, 0, p, false));
  return out;
}
var brightnessCache = /* @__PURE__ */ new WeakMap();
function brightness(px) {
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
function allSizes(full, tileSize) {
  const sizes = /* @__PURE__ */ new Map();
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
function halve(src) {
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
var FAR_SLIME = [154, 184, 50];
function coolColour(r, g, b, frost, slime) {
  r += (122 - r) * frost;
  g += (130 - g) * frost;
  b += (146 - b) * frost;
  r += (FAR_SLIME[0] * 0.75 - r) * slime;
  g += (FAR_SLIME[1] * 0.75 - g) * slime;
  b += (FAR_SLIME[2] * 0.75 - b) * slime;
  return [r, g, b];
}
function coldPass(px, tx0, row0, p, seed) {
  const cols = Math.ceil(px.w / p);
  const rows = Math.ceil(px.h / p);
  const cw = cols + 2;
  const ch = rows + 2;
  const cold = new Float32Array(cw * ch);
  let any = false;
  for (let y = 0; y < ch; y++) {
    const row = Math.min(GLOBE_H - 1, Math.max(0, row0 + y - 1));
    for (let x = 0; x < cw; x++) {
      const col = wrapX(tx0 + x - 1);
      if (toPoleAt(col, row, seed) < -0.15) continue;
      const c = coldAt(col, row, seed);
      cold[y * cw + x] = c.frost;
      any ||= c.frost > 0;
    }
  }
  if (!any) return px;
  const at = (x, y) => cold[(y + 1) * cw + x + 1];
  const d = px.data;
  for (let y = 0; y < px.h; y++) {
    const v = (y + 0.5) / p - 0.5;
    const ty = Math.floor(v);
    const fy = v - ty;
    for (let x = 0; x < px.w; x++) {
      const u = (x + 0.5) / p - 0.5;
      const tx = Math.floor(u);
      const fx = u - tx;
      const frost = (at(tx, ty) * (1 - fx) + at(tx + 1, ty) * fx) * (1 - fy) + (at(tx, ty + 1) * (1 - fx) + at(tx + 1, ty + 1) * fx) * fy;
      if (frost <= 0) continue;
      const o = (y * px.w + x) * 4;
      const c = coolColour(d[o], d[o + 1], d[o + 2], frost, 0);
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
    }
  }
  return px;
}
var rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
function compose(art, terrain, height, p, tx0, ty0, tw, th, rows = MAP_H) {
  const cfg = CONFIG.terrain;
  const half = p / 2;
  const tx1 = Math.min(MAP_W, tx0 + tw);
  const ty1 = Math.min(rows, ty0 + th);
  const W = tw * p;
  const H = th * p;
  const out = { data: new Uint8ClampedArray(W * H * 4), w: W, h: H };
  const kindAt = (x, y) => (
    // Left-right the map wraps. Above and below it counts as more of the same, so masses run off the edge instead of stopping short.
    y < 0 || y >= rows ? -1 : terrain[y * MAP_W + wrapX(x)]
  );
  const tileAt = (x, y) => Math.min(rows - 1, Math.max(0, y)) * MAP_W + wrapX(x);
  const PAD = 2;
  const EW = W + PAD * 2;
  const EH = H + PAD * 2;
  const level = new Uint8Array(EW * EH);
  const from = new Int32Array(EW * EH);
  const r = p * cfg.cornerRound;
  for (let y = 0; y < EH; y++) {
    const gy = ty0 * p + y - PAD;
    const ty = Math.floor(gy / p);
    const b = gy - ty * p + 0.5;
    const sy = b < half ? -1 : 1;
    const cb = sy < 0 ? b : p - b;
    for (let x = 0; x < EW; x++) {
      const gx = tx0 * p + x - PAD;
      const tx = Math.floor(gx / p);
      const a = gx - tx * p + 0.5;
      const sx = a < half ? -1 : 1;
      const ca = sx < 0 ? a : p - a;
      let t = tileAt(tx, ty);
      const L = height[t];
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
  const master = { water: rgb(cfg.colors.water), land: rgb(cfg.colors.land), mountain: rgb(cfg.colors.mountain), snow: rgb(cfg.colors.snow) };
  const shore = rgb(cfg.colors.shore);
  const soilArt = art.soil.get(p);
  const soil = brightness(soilArt);
  const sw = soilArt.w;
  const sh = soilArt.h;
  const mountain = brightness(art.mountain.get(p));
  const snow = brightness(art.snow.get(p));
  const edges = CONFIG.terrain.ridges ?? p >= 8;
  const shadowWide = p >= 16;
  const shoreWide = p >= 32 ? 2 : 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = (y + PAD) * EW + x + PAD;
      const e = level[k];
      const t = from[k];
      const lx = (tx0 * p + x) % p;
      const ly = (ty0 * p + y) % p;
      const tTx = t % MAP_W;
      const h = hash(tTx, (t - tTx) / MAP_W);
      let c;
      let shift;
      let detail = 1;
      if (e < LEVEL.land) {
        c = master.water;
        shift = (e - 2) * cfg.stepShift.water;
        if (edges) {
          for (let d = 1; d <= shoreWide; d++)
            if (level[k - d] >= LEVEL.land || level[k + d] >= LEVEL.land || level[k - d * EW] >= LEVEL.land || level[k + d * EW] >= LEVEL.land) {
              c = shore;
              shift = 0;
            }
        }
      } else if (e < LEVEL.mountain) {
        c = master.land;
        shift = (e - LEVEL.land - 2) * cfg.stepShift.land;
        const gx = ((tx0 * p + x) % sw + sw) % sw;
        const gy = ty0 * p + y;
        const a = soil[gy % sh * sw + gx];
        const b = soil[((tx0 * p + x) % sh + sh) % sh * sw + gy % sw];
        detail = (a + b) / 2;
      } else {
        const snowy2 = terrain[t] === TERRAIN.snow;
        c = snowy2 ? master.snow : master.mountain;
        shift = (e - LEVEL.mountain - 2) * cfg.stepShift.mountain;
        detail = (snowy2 ? snow : mountain)[ly * p * 3 + h % 3 * p + lx];
      }
      let f = (1 + shift) * (1 + (detail - 1) * cfg.detail);
      if (edges) {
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
    const sheet = art.layers[li].get(p);
    const joined = (x, y) => {
      const k = kindAt(x, y);
      return k === -1 || layer.joins.includes(k);
    };
    for (let ty = ty0; ty < ty1; ty++)
      for (let tx = tx0; tx < tx1; tx++) {
        if (!layer.on.includes(terrain[ty * MAP_W + tx])) continue;
        let full = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) full &&= joined(tx + dx, ty + dy);
        for (const sy of [-1, 1])
          for (const sx of [-1, 1]) {
            const side = joined(tx + sx, ty);
            const upDown = joined(tx, ty + sy);
            const corner = joined(tx + sx, ty + sy);
            let col;
            let row;
            if (!side && !upDown) [col, row] = [sx < 0 ? 0 : 2, sy < 0 ? 0 : 2];
            else if (side && !upDown) [col, row] = [1, sy < 0 ? 0 : 2];
            else if (!side && upDown) [col, row] = [sx < 0 ? 0 : 2, 1];
            else if (!corner) [col, row] = [3, 0];
            else if (full) [col, row] = [[3, 3, 1, 1, 1, 1][hash(tx, ty) % 6], [1, 2, 1, 1, 1, 1][hash(tx, ty) % 6]];
            else [col, row] = [1, 1];
            const qx = sx < 0 ? 0 : half;
            const qy = sy < 0 ? 0 : half;
            copy(sheet, col * p + qx, row * p + qy, out, (tx - tx0) * p + qx, (ty - ty0) * p + qy, half, true);
          }
      }
  });
  if (rows === MAP_H) {
    if (p >= 8) scatter(art.rocks, out, terrain, height, p, tx0, ty0, tw, th, ROCKS);
    scatter(art.craters, out, terrain, height, p, tx0, ty0, tw, th, CRATERS);
  }
  return out;
}
var CRATERS = {
  area: 4,
  tries: 2,
  chance: () => CONFIG.terrain.craterChance / 2,
  pick: (r, count) => Math.min(count - 1, Math.floor(count * r * r * r)),
  size: (frame, count) => (frame + 1) / count * 0.9,
  salt: 0
};
var ROCKS = {
  area: 2,
  tries: 3,
  chance: () => CONFIG.terrain.rockChance,
  pick: (r, count) => Math.min(count - 1, Math.floor(r * count)),
  size: () => 0.6,
  salt: 7777
};
function scatter(sizes, out, terrain, height, p, tx0, ty0, tw, th, how) {
  const strip = sizes.get(p);
  if (!strip) return;
  const slot = strip.h;
  const count = Math.floor(strip.w / slot);
  const A = how.area;
  const reach = slot / p / 2 + A;
  const areasAcross = MAP_W / A;
  const kind = (x, y) => {
    const ty = Math.floor(y);
    return ty < 0 || ty >= MAP_H ? TERRAIN.mountain : terrain[ty * MAP_W + wrapX(Math.floor(x))];
  };
  const levelAt = (x, y) => height[Math.min(MAP_H - 1, Math.max(0, Math.floor(y))) * MAP_W + wrapX(Math.floor(x))];
  const blocked = (k) => isObstacle(k) || k === TERRAIN.riverbed || k === TERRAIN.dryLake;
  const chance = how.chance();
  const salt = how.salt;
  for (let ay = Math.floor((ty0 - reach) / A); ay <= Math.floor((ty0 + th + reach) / A); ay++)
    for (let ax = Math.floor((tx0 - reach) / A); ax <= Math.floor((tx0 + tw + reach) / A); ax++) {
      const wx = (ax % areasAcross + areasAcross) % areasAcross;
      for (let k = 0; k < how.tries; k++) {
        const h1 = hash(wx * 2 + k + salt, ay + 100003);
        if (h1 / 4294967296 > chance) continue;
        const h2 = hash(wx + 31 * k + salt, ay * 3 + 7);
        const h3 = hash(ay + 17 * k, wx * 5 + 11 + salt);
        const u = ax * A + (h2 & 65535) / 65536 * A;
        const v = ay * A + (h2 >>> 16) / 65536 * A;
        const frame = how.pick((h3 & 65535) / 65536, count);
        const rad = how.size(frame, count) * (slot / p / 2);
        const flat = levelAt(u, v);
        const around = [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]];
        if (around.some(([dx, dy]) => blocked(kind(u + dx, v + dy)) || levelAt(u + dx, v + dy) !== flat)) continue;
        blend(strip, frame * slot, slot, out, Math.round((u - tx0) * p - slot / 2), Math.round((v - ty0) * p - slot / 2));
      }
    }
}
function blend(src, sx, n, dst, dx, dy) {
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
function copy(src, sx, sy, dst, dx, dy, n, blend2) {
  const s = src.data;
  const d = dst.data;
  for (let y = 0; y < n; y++) {
    let si = ((sy + y) * src.w + sx) * 4;
    let di = ((dy + y) * dst.w + dx) * 4;
    for (let x = 0; x < n; x++, si += 4, di += 4) {
      const al = s[si + 3];
      if (!blend2 || al === 255) {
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
function hash(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return (h ^ h >>> 16) >>> 0;
}

// src/game/ice.ts
var ICE_BLOCK = 16;
var ICE_WANT = { none: 0, snow: 1, glacier: 2 };
var snowy = new Uint8Array(0);
var setSnowy = (a) => {
  snowy = a;
};
var iceWant = (i) => snowy[i] ? 1 : 0;
var iceMargin = () => 0;

// src/game/iceRender.ts
var BLOCKS_X = MAP_W / ICE_BLOCK;
function rgbOf(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function noise2(x, y, cell, seed) {
  const u = x / cell;
  const v = y / cell;
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const fx = u - x0;
  const fy = v - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const period = Math.round(MAP_W / cell);
  const h = (ix, iy) => hash2((ix % period + period) % period, iy, seed);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}
var scratch = document.createElement("canvas");
var scratchCtx = scratch.getContext("2d");
var B = ICE_BLOCK;
var G = B + 2;
var lookNo = 0;
function iceGrid(w, tx0, ty0) {
  const ice = new Float32Array(G * G);
  const pool = new Float32Array(G * G);
  const snowy2 = new Float32Array(G * G);
  const high = new Float32Array(G * G);
  let any = false;
  for (let j = 0; j < G; j++) {
    const ty = Math.min(MAP_H - 1, Math.max(0, ty0 + j - 1));
    for (let i = 0; i < G; i++) {
      const t = ty * MAP_W + wrapX(tx0 + i - 1);
      const k = j * G + i;
      ice[k] = w.ice[t];
      pool[k] = w.pools[t];
      snowy2[k] = iceWant(t) === ICE_WANT.snow || iceMargin(t) > 0 ? 1 : 0;
      high[k] = w.height[t];
      if (i > 0 && j > 0 && i <= B && j <= B && (w.ice[t] || w.pools[t])) any = true;
    }
  }
  return { ice, pool, snowy: snowy2, high, any, look: lookNo };
}
function iceDifference(from, to) {
  const out = new Uint8Array(B * B);
  if (from.look !== to.look) return out.fill(1);
  for (let j = 1; j <= B; j++)
    for (let i = 1; i <= B; i++) {
      let changed = false;
      let icy = false;
      let snow = false;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const k = (j + dj) * G + i + di;
          changed ||= from.ice[k] !== to.ice[k] || from.pool[k] !== to.pool[k];
          icy ||= to.ice[k] > 0;
          snow ||= from.snowy[k] !== to.snowy[k];
        }
      if (changed || icy && snow) out[(j - 1) * B + i - 1] = 1;
    }
  return out;
}
function paintIce(ctx, w, tx0, ty0, p, ox = 0, oy = 0) {
  paintIceArea(ctx, iceGrid(w, tx0, ty0), tx0, ty0, p, ox, oy, 0, 0, B, B);
}
function paintIceArea(ctx, grid, tx0, ty0, p, ox, oy, ax, ay, tw, th) {
  if (!grid.any) return;
  const look = CONFIG.ice.look;
  const { ice, pool, snowy: snowy2, high } = grid;
  const W = tw * p;
  const H = th * p;
  if (scratch.width < W || scratch.height < H) {
    scratch.width = Math.max(scratch.width, W);
    scratch.height = Math.max(scratch.height, H);
  }
  const img = scratchCtx.createImageData(W, H);
  const out = new Uint32Array(img.data.buffer);
  const snow = rgbOf(look.snow);
  const glacier = rgbOf(look.glacier);
  const poolEdge = rgbOf(look.poolEdge);
  const poolDeep = rgbOf(look.pool);
  const rimBand = Math.min(0.3, 1.2 / p);
  const slope = new Float32Array(G * G);
  for (let j = 1; j < G - 1; j++)
    for (let i = 1; i < G - 1; i++) {
      const k = j * G + i;
      slope[k] = (high[k - 1] - high[k + 1] + high[k - G] - high[k + G]) / 4;
    }
  const pack = (r, g, b) => (255 << 24 | Math.max(0, Math.min(255, Math.round(b))) << 16 | Math.max(0, Math.min(255, Math.round(g))) << 8 | Math.max(0, Math.min(255, Math.round(r)))) >>> 0;
  for (let y = 0; y < H; y++) {
    const v = ay + (y + 0.5) / p;
    const fy = v - 0.5;
    const j0 = Math.floor(fy);
    const wy = fy - j0;
    for (let x = 0; x < W; x++) {
      const u = ax + (x + 0.5) / p;
      const fx = u - 0.5;
      const i0 = Math.floor(fx);
      const wx = fx - i0;
      const a = (j0 + 1) * G + i0 + 1;
      const mix = (f) => {
        const top = f[a] + (f[a + 1] - f[a]) * wx;
        const bot = f[a + G] + (f[a + G + 1] - f[a + G]) * wx;
        return top + (bot - top) * wy;
      };
      const gx = tx0 + u;
      const gy = ty0 + v;
      let c = mix(ice);
      if (c > 0 && c < 1) c += (noise2(gx, gy, 0.6, 5) - 0.5) * look.roughness + (noise2(gx, gy, 0.2, 9) - 0.5) * look.roughness * 0.4;
      const k = y * W + x;
      if (c >= 0.5) {
        const s = Math.round(mix(snowy2) * 2) / 2;
        let r = glacier[0] + (snow[0] - glacier[0]) * s;
        let g = glacier[1] + (snow[1] - glacier[1]) * s;
        let b = glacier[2] + (snow[2] - glacier[2]) * s;
        let l = Math.max(-1, Math.min(1, mix(slope))) * look.shade + (noise2(gx, gy, 1.5, 3) - 0.5) * 2 * look.mottle;
        if (look.tones > 0) l = Math.round(l / look.tones) * look.tones;
        l += 1;
        if (c < 0.5 + rimBand) l -= look.rim;
        r *= l;
        g *= l;
        b *= l;
        out[k] = pack(r, g, b);
        continue;
      }
      let q = mix(pool);
      if (q <= 0) continue;
      if (q < 1) q += (noise2(gx, gy, 0.5, 21) - 0.5) * look.roughness;
      if (q < 0.5) continue;
      const deep = q > 0.8 ? poolDeep : poolEdge;
      out[k] = pack(deep[0], deep[1], deep[2]);
    }
  }
  scratchCtx.putImageData(img, 0, 0);
  ctx.drawImage(scratch, 0, 0, W, H, ox + ax * p, oy + ay * p, W, H);
}
export {
  CONFIG,
  GLOBE_H,
  LAYERS,
  LEVEL,
  MAP_H,
  MAP_W,
  POLE_ROWS,
  TERRAIN,
  artSizes,
  coldAt,
  coldPass,
  compose,
  iceDifference,
  iceGrid,
  paintIce,
  paintIceArea,
  setSnowy
};
