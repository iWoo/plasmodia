// Ways to draw the land when zoomed out. Each `make`s a drawer for one size of tile:
//   draw(view)      draws what's on screen; false while some of it is still being made
//   changed(tiles)  the ice changed on these tiles
//   bytes(tw, th)   how much memory its pictures take for a screen that many tiles across and down

import { CONFIG, LAYERS, coldPass, compose, iceDifference, iceGrid, paintIce, paintIceArea, POLE_ROWS } from './today.js';
import { LEVEL, MAP_H, MAP_W, TERRAIN } from './land.js';
import { cardDrawer } from './shader.js';

const CHUNK = 16;
const COLS = MAP_W / CHUNK;
const ROWS = MAP_H / CHUNK;
const BAND = 50;

function sheet(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}
const put = (ctx, px, x = 0, y = 0) => ctx.putImageData(new ImageData(px.data, px.w, px.h), x, y);

/** Runs `job` with some of the land's settings changed. */
function having(settings, job) {
  const old = { ...CONFIG.terrain };
  Object.assign(CONFIG.terrain, settings);
  const out = job();
  for (const k of Object.keys(settings)) delete CONFIG.terrain[k];
  Object.assign(CONFIG.terrain, old);
  return out;
}

const ground = (land, p, x, y, w, h) => coldPass(compose(land.sizes, land.terrain, land.height, p, x, y, w, h), x, y + POLE_ROWS, p, land.seed);

/** Lays a picture of the whole width (rows from `y`, `rows` of them) on each copy of the map in view. */
function lay(v, image, y, rows, smooth) {
  v.ctx.imageSmoothingEnabled = smooth !== false;
  v.ctx.imageSmoothingQuality = smooth || 'low';
  const top = Math.round((y - v.top) * v.px);
  const h = Math.round((y + rows - v.top) * v.px) - top;
  if (top > v.h || top + h < 0) return;
  for (let k = Math.floor(v.left / MAP_W); k * MAP_W < v.left + v.w / v.px; k++) {
    const left = Math.round((k * MAP_W - v.left) * v.px);
    v.ctx.drawImage(image, left, top, Math.round(((k + 1) * MAP_W - v.left) * v.px) - left, h);
  }
}

/** The ice as its own picture, 2 pixels per tile (the game has this one already). */
function icePicture(land) {
  const { c, ctx } = sheet(MAP_W * 2, MAP_H * 2);
  const block = (b) => {
    const x = (b % COLS) * CHUNK;
    const y = Math.floor(b / COLS) * CHUNK;
    ctx.clearRect(x * 2, y * 2, CHUNK * 2, CHUNK * 2);
    paintIce(ctx, land, x, y, 2, x * 2, y * 2);
  };
  for (let b = 0; b < COLS * ROWS; b++) block(b);
  return { c, changed: (tiles) => blocksOf(tiles).forEach(block) };
}

/** The blocks of 16 x 16 tiles that these tiles, or their neighbours, are in. */
function blocksOf(tiles, reach = 1) {
  const out = new Set();
  for (const t of tiles)
    for (const dy of [-reach, 0, reach])
      for (const dx of [-reach, 0, reach]) {
        const y = Math.floor(t / MAP_W) + dy;
        if (y >= 0 && y < MAP_H) out.add(Math.floor(y / CHUNK) * COLS + Math.floor((((t % MAP_W) + dx + MAP_W) % MAP_W) / CHUNK));
      }
  return out;
}

/** Bands of land, 4 pixels per tile, made when first seen. */
function bands(land, settings) {
  const made = new Map();
  return (v, smooth) => {
    let all = true;
    let budget = 1;
    for (let k = Math.max(0, Math.floor(v.top / BAND)); k * BAND < Math.min(MAP_H, v.top + v.h / v.px); k++) {
      if (!made.has(k) && budget-- > 0) {
        const px = having(settings, () => ground(land, 4, 0, k * BAND, MAP_W, BAND));
        const s = sheet(px.w, px.h);
        put(s.ctx, px);
        made.set(k, s.c);
      }
      if (made.has(k)) lay(v, made.get(k), k * BAND, BAND, smooth);
      else all = false;
    }
    return all;
  };
}

const ICE_BYTES = MAP_W * MAP_H * 4 * 4;
/** Bands on screen (and one half on it), 4 pixels per tile. */
const bandBytes = (th) => Math.min(MAP_H / BAND, Math.ceil(th / BAND) + 1) * BAND * MAP_W * 16 * 4;

// ---------- Today ----------

/** As the game does it: bands and an ice picture up to 4 real pixels per tile; past that, a detailed picture for each 16 x 16 tiles, ice included. */
function today(land, px) {
  if (px <= 4) {
    const draw = bands(land, {});
    const ice = icePicture(land);
    return {
      draw(v) {
        const all = draw(v, 'high');
        lay(v, ice.c, 0, MAP_H, 'high');
        return all;
      },
      changed: ice.changed,
      bytes: (tw, th) => bandBytes(th) + ICE_BYTES,
    };
  }
  const p = px <= 8 ? 8 : px <= 16 ? 16 : 32;
  const PIECE = 32768;
  const chunks = new Map();
  const areasOf = (marked) => {
    const out = [];
    if (!marked || marked.reduce((n, m) => n + m, 0) > marked.length / 2) {
      const rows = Math.min(CHUNK, Math.max(1, Math.floor(PIECE / (CHUNK * p * p))));
      for (let y = 0; y < CHUNK; y += rows) out.push([0, y, CHUNK, Math.min(rows, CHUNK - y)]);
      return out;
    }
    for (let y = 0; y < CHUNK; y++)
      for (let x = 0; x < CHUNK; x++) {
        if (!marked[y * CHUNK + x]) continue;
        const from = x;
        while (x < CHUNK && marked[y * CHUNK + x]) x++;
        out.push([from, y, x - from, 1]);
      }
    return out;
  };
  const make = (x, y) => {
    const s = sheet(CHUNK * p, CHUNK * p);
    put(s.ctx, ground(land, p, x, y, CHUNK, CHUNK));
    paintIce(s.ctx, land, x, y, p);
    return { ...s, dirty: false };
  };
  /** One piece of making a chunk again after its ice changed. True when it's done. */
  const again = (c, x, y) => {
    if (!c.todo) {
      c.dirty = false;
      const ice = iceGrid(land, x, y);
      c.todo = areasOf(c.base ? iceDifference(c.base.ice, ice) : null);
      c.base ??= sheet(CHUNK * p, CHUNK * p);
      c.base.ice = ice;
    }
    const area = c.todo.pop();
    if (area) {
      const [ax, ay, aw, ah] = area;
      put(c.base.ctx, ground(land, p, x + ax, y + ay, aw, ah), ax * p, ay * p);
      paintIceArea(c.base.ctx, c.base.ice, x, y, p, 0, 0, ax, ay, aw, ah);
      return false;
    }
    c.ctx.drawImage(c.base.c, 0, 0);
    c.todo = undefined;
    return true;
  };
  return {
    draw(v) {
      const started = performance.now();
      let made = 0;
      let all = true;
      // (At most 5 ms a frame goes on making pictures, but always at least one.)
      const time = () => made === 0 || performance.now() - started < 5;
      v.ctx.imageSmoothingEnabled = px < 32;
      v.ctx.imageSmoothingQuality = 'high';
      const span = CHUNK * px;
      for (let cy = Math.max(0, Math.floor(v.top / CHUNK)); cy < ROWS && cy * CHUNK < v.top + v.h / px; cy++)
        for (let cx = Math.floor(v.left / CHUNK); cx * CHUNK < v.left + v.w / px; cx++) {
          const real = ((cx % COLS) + COLS) % COLS;
          const key = cy * COLS + real;
          let c = chunks.get(key);
          if (!c && time()) {
            chunks.set(key, (c = make(real * CHUNK, cy * CHUNK)));
            made++;
          }
          while (c && (c.dirty || c.todo) && time()) {
            made++;
            if (again(c, real * CHUNK, cy * CHUNK)) break;
          }
          if (c) v.ctx.drawImage(c.c, Math.round((cx * CHUNK - v.left) * px), Math.round((cy * CHUNK - v.top) * px), span + 1, span + 1);
          if (!c || c.dirty || c.todo) all = false;
        }
      return all;
    },
    changed(tiles) {
      for (const b of blocksOf(tiles, 2)) if (chunks.has(b)) chunks.get(b).dirty = true;
    },
    // (The blocks on screen, and those half on it. The game also keeps some it has just left.)
    bytes: (tw, th) => (Math.ceil(tw / CHUNK) + 1) * Math.min(ROWS, Math.ceil(th / CHUNK) + 1) * (CHUNK * p) ** 2 * 4,
  };
}

// ---------- A: a colour per tile ----------

const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const FROST = [122, 130, 146];

/** The usual colour of a piece of art (its solid pixels). */
export function usual(art) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < art.data.length; i += 4)
    if (art.data[i + 3] > 200) {
      n++;
      for (let k = 0; k < 3; k++) sum[k] += art.data[i + k];
    }
  return sum.map((s) => s / Math.max(1, n));
}

/** How much a tile's slope catches the light from the top left (-1 to 1). */
function slope(land, i) {
  const x = i % MAP_W;
  const up = i >= MAP_W ? i - MAP_W : i;
  const left = x ? i - 1 : i + MAP_W - 1;
  return Math.max(-1, Math.min(1, (land.height[i] * 2 - land.height[up] - land.height[left]) / 2));
}

function tileColours(land, ridges) {
  const cfg = CONFIG.terrain;
  const c = Object.fromEntries(Object.entries(cfg.colors).map(([k, v]) => [k, rgb(v)]));
  const look = Object.fromEntries(['snow', 'glacier', 'pool'].map((k) => [k, rgb(CONFIG.ice.look[k])]));
  const special = Object.fromEntries(LAYERS.map((l, k) => [l.on[0], usual(land.layers[k])]));
  return (i) => {
    const e = land.height[i];
    let colour;
    let light = 1;
    const icy = land.ice[i] || land.pools[i];
    if (land.ice[i]) colour = land.snowy[i] ? look.snow : look.glacier;
    else if (land.pools[i]) colour = look.pool;
    else if (special[land.terrain[i]]) colour = special[land.terrain[i]];
    else if (e < LEVEL.land) [colour, light] = [c.water, 1 + (e - 2) * cfg.stepShift.water];
    else if (e < LEVEL.mountain) [colour, light] = [c.land, 1 + (e - LEVEL.land - 2) * cfg.stepShift.land];
    else [colour, light] = [land.terrain[i] === TERRAIN.snow ? c.snow : c.mountain, 1 + (e - LEVEL.mountain - 2) * cfg.stepShift.mountain];
    const f = icy ? 0 : land.frost[i];
    const s = ridges ? slope(land, i) : 0;
    const shade = 1 + s * (s < 0 ? (icy ? 0.12 : cfg.edgeShadow) : icy ? 0.05 : cfg.edgeLight);
    return colour.map((v, k) => (v * light + (FROST[k] - v * light) * f) * shade);
  };
}

function perTile(land, px, ridges) {
  const { c, ctx } = sheet(MAP_W, MAP_H);
  const colour = tileColours(land, ridges);
  const img = ctx.createImageData(MAP_W, MAP_H);
  for (let i = 0; i < MAP_W * MAP_H; i++) img.data.set([...colour(i), 255], i * 4);
  ctx.putImageData(img, 0, 0);
  const one = ctx.createImageData(1, 1);
  return {
    draw(v) {
      lay(v, c, 0, MAP_H, false);
      return true;
    },
    changed(tiles) {
      for (const t of tiles) {
        one.data.set([...colour(t), 255]);
        ctx.putImageData(one, t % MAP_W, Math.floor(t / MAP_W));
      }
    },
    bytes: () => MAP_W * MAP_H * 4,
  };
}

// ---------- B: a small simple map ----------

function simpleMap(land, px, ridges) {
  // The game's own drawing with the texture, pebbles and craters left out.
  const draw = bands(land, { detail: 0, rockChance: 0, craterChance: 0, ridges });
  const ice = icePicture(land);
  const smooth = Number.isInteger(px / 4) ? false : 'low';
  return {
    draw(v) {
      const all = draw(v, smooth);
      lay(v, ice.c, 0, MAP_H, Number.isInteger(px / 2) ? false : 'low');
      return all;
    },
    changed: ice.changed,
    bytes: (tw, th) => bandBytes(th) + ICE_BYTES,
  };
}

export const STYLES = [
  { id: 'today', name: 'Today', about: "The game's detailed pictures, exactly as now: texture, pebbles and craters. (Its ridge shading only shows when a tile is wider than 4 real pixels.)", make: today, fixed: true },
  { id: 'tile', name: 'A. Colour per tile', about: 'One flat colour for each tile. The least memory, and blocky. Chosen, and in the game, with half this ridge shading and none under water.', make: perTile },
  { id: 'simple', name: 'B. Small simple map', about: 'Flat bands of colour with rounded coasts, and the ice as a layer on top.', make: simpleMap },
  { id: 'card', name: 'C. Graphics card', about: 'The graphics card works out every pixel from the tile data, so edges are sharp at any zoom.', make: cardDrawer },
];
