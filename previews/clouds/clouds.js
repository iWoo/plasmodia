// The clouds: five patterns made on a ball (so nothing is squeezed at the poles), and how they're drawn from orbit and close up.

import { GLOBE_H, MAP_W, POLE_ROWS } from './today.js';
import { HAZE, clamp, smooth } from './planet.js';
import { random } from './noise.js';
import { cutAt, scarsIn } from './scars.js';

/** A pattern's size: once round the planet by pole to pole. */
export const W = 512;
export const H = 256;
/** How far the haze reaches past the planet's edge. */
export const REACH = 1.08;
/** Seconds the haze takes to drift once round the planet. */
const HAZE_SECONDS = 120;
/** The glow at the edge of a fresh scar. */
const BURNT = [255, 128, 84];
const STORM = [104, 114, 130];
const SHADOW = [12, 26, 48];

// ---------- The patterns ----------

const box = (() => {
  const next = random(41);
  return Float32Array.from({ length: 64 ** 3 }, next);
})();
/** Soft noise at a place in space, 0 to 1. */
function soft(x, y, z) {
  const [x0, y0, z0] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [a, b, c] = [smooth(x - x0), smooth(y - y0), smooth(z - z0)];
  const at = (i, j, k) => box[(((y0 + j) & 63) * 64 + ((z0 + k) & 63)) * 64 + ((x0 + i) & 63)];
  const flat = (j) => (at(0, j, 0) * (1 - a) + at(1, j, 0) * a) * (1 - c) + (at(0, j, 1) * (1 - a) + at(1, j, 1) * a) * c;
  return flat(0) * (1 - b) + flat(1) * b;
}
/** The same in several sizes, each half as large and half as strong as the one before. */
function rough(x, y, z, sizes) {
  let sum = 0;
  let all = 0;
  for (let n = 0, size = 1; n < sizes; n++, size /= 2) {
    sum += soft(x / size + n * 7.3, y / size + n * 3.1, z / size + n * 5.7) * size;
    all += size;
  }
  return sum / all;
}
/** Where the swirls' middles are, which way they turn (the other way south of the equator, as on Earth) and how wide they are. */
const SWIRLS = [[0.4, 0.75, 1], [1.7, -0.7, 0.8], [2.9, 0.5, 0.7], [3.8, -0.55, 1], [4.9, 0.85, 0.9], [5.6, -0.95, 0.8], [0.95, -0.35, 0.6], [3.3, 1.15, 0.7]].map(([lon, lat, wide]) => ({
  at: [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)], turn: Math.sign(lat), wide: wide * 0.42,
}));

/**
 * Blown by the wind, as the snow on the frozen lakes is (src/game/lakeIce.ts): soft noise averaged along the way the wind blows, so it's
 * drawn out into long drifts that bend with it. The same idea at a planet's scale: there the wind turns every few dozen sectors, here it
 * winds round whole weather systems. wind: how much it swirls (0: straight round the planet; the snow: 0.7).
 */
function blown(f, wind) {
  const [w, h] = [W / 2, H / 2];
  const place = (x, y, cols, rows) => {
    const lat = (0.5 - (y + 0.5) / rows) * Math.PI;
    const lon = (x / cols) * Math.PI * 2;
    return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
  };
  // Which way it blows: round the highs and lows of a slow noise, as real wind does, so it closes into whirls.
  const press = (x, y, z) => soft(x * f * 0.9 + 17, y * f * 0.9 + 17, z * f * 0.9 + 17) + soft(x * f * 2.4 + 27, y * f * 2.4 + 27, z * f * 2.4 + 27) * 0.2;
  const ways = new Float32Array(w * h * 3);
  const e = 0.02;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [a, b, c] = place(x, y, w, h);
      const here = press(a, b, c);
      const [da, db, dc] = [(press(a + e, b, c) - here) / e, (press(a, b + e, c) - here) / e, (press(a, b, c + e) - here) / e];
      const swirl = [b * dc - c * db, c * da - a * dc, a * db - b * da].map((v) => v * wind * 1.6);
      const way = [swirl[0] - c * (1 - wind), swirl[1], swirl[2] + a * (1 - wind)];
      const long = Math.hypot(...way) || 1;
      ways.set(way.map((v) => v / long), (y * w + x) * 3);
    }
  const grain = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [a, b, c] = place(x, y, W, H);
      grain[y * W + x] = rough(a * f * 2.2 + 9, b * f * 2.2 + 9, c * f * 2.2 + 9, 5);
    }
  const out = new Float32Array(W * H);
  const step = 0.07 / f;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const start = place(x, y, W, H);
      let sum = grain[y * W + x];
      for (const back of [step, -step]) {
        let [a, b, c] = start;
        for (let n = 0; n < 9; n++) {
          const u = Math.atan2(c, a) / (Math.PI * 2) + 1;
          const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, b))) / Math.PI;
          if (n) sum += between(grain, u * W, v * H - 0.5);
          const k = (Math.min(h - 1, (v * h) | 0) * w + (((u * w) | 0) % w)) * 3;
          [a, b, c] = [a + ways[k] * back, b + ways[k + 1] * back, c + ways[k + 2] * back];
          const long = Math.hypot(a, b, c);
          [a, b, c] = [a / long, b / long, c / long];
        }
      }
      out[y * W + x] = sum / 17;
    }
  return out;
}

export const STYLES = {
  wind: { name: 'Wind-blown', about: 'Drawn out along a swirling wind, made the way the snow on the frozen lakes is.', whole: blown },
  swirls: {
    name: 'Swirls', about: 'Wound round a few slow whirls, like weather on Earth.',
    at(x, y, z, f) {
      for (const s of SWIRLS) {
        const [a, b, c] = s.at;
        const near = x * a + y * b + z * c;
        const far = Math.acos(Math.min(1, near));
        if (far > s.wide * 2) continue;
        // (Turned round the middle, the more the nearer.)
        const angle = s.turn * 4.5 * Math.exp(-((far / s.wide) ** 2) * 1.6);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const k = near * (1 - cos);
        [x, y, z] = [x * cos + (b * z - c * y) * sin + a * k, y * cos + (c * x - a * z) * sin + b * k, z * cos + (a * y - b * x) * sin + c * k];
      }
      return rough(x * f + 9, y * f * 1.9 + 9, z * f + 9, 5);
    },
  },
  patches: { name: 'Patches', about: 'Loose, puffy clouds of all sizes, the same everywhere.', at: (x, y, z, f) => rough(x * f * 1.5 + 21, y * f * 1.5 + 21, z * f * 1.5 + 21, 5) },
  bands: { name: 'Bands', about: 'Long streaks round the planet, as if the wind never turns.', at: (x, y, z, f) => rough(x * f * 0.8 + 33, y * f * 4 + 33 + soft(x * 3 + 5, y * 3 + 5, z * 3 + 5) * 1.5, z * f * 0.8 + 33, 5) },
  wisps: {
    name: 'Wisps', about: 'Thin threads high up. They hide the least.',
    at: (x, y, z, f) => {
      const bend = rough(x * f + 50, y * f + 50, z * f + 50, 3) * 3;
      return 1 - Math.abs(rough(x * f * 1.3 + bend + 13, y * f * 2.4 + 13, z * f * 1.3 - bend + 23, 4) * 2 - 1) ** 0.7;
    },
  },
};

const fields = new Map();
/**
 * A pattern over the whole planet, W x H: each place's rank, 0 to 1, so "a third covered" is simply everything above 2/3.
 * size: how large its clouds are (1 = as suggested).
 */
export function fieldOf(style, size, wind = 0.7) {
  const key = `${style}|${size}|${STYLES[style].whole ? wind : ''}`;
  if (fields.has(key)) return fields.get(key);
  const { at, whole } = STYLES[style];
  const f = 2.2 / size;
  const raw = whole ? whole(f, wind) : new Float32Array(W * H);
  for (let y = 0; at && y < H; y++) {
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2;
      raw[y * W + x] = at(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon), f);
    }
  }
  // (Ranked by how much of the ball lies below each value: a row near a pole counts for less.)
  let [low, high] = [Infinity, -Infinity];
  for (const v of raw) (low = Math.min(low, v)), (high = Math.max(high, v));
  const steps = 2048;
  const count = new Float64Array(steps + 1);
  const step = (v) => Math.floor(((v - low) / (high - low)) * (steps - 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) count[step(raw[y * W + x]) + 1] += Math.cos((0.5 - (y + 0.5) / H) * Math.PI);
  for (let n = 1; n <= steps; n++) count[n] += count[n - 1];
  const out = raw.map((v) => count[step(v) + 1] / count[steps]);
  if (fields.size > 12) fields.delete(fields.keys().next().value);
  fields.set(key, out);
  return out;
}
/** The haze's own pattern. */
const hazeField = (() => {
  let made = null;
  return () => (made ??= fieldOf('patches', 1.3).slice());
})();

/** How much of the sky is clouded: recovery is that of the Atmosphere, Water and Temperature together (0 to 1). */
export const amountAt = (look) => look.start + (look.full - look.start) * smooth(look.recovery);

/** How thick the cloud is, 0 to 1, where the pattern has this rank. */
function thickness(rank, amount, edge) {
  return amount <= 0 ? 0 : smooth((rank - (1 - amount)) / edge);
}
/** The rank between four places of a pattern. */
function between(field, u, v) {
  const x0 = Math.floor(u);
  const y0 = Math.max(0, Math.min(H - 2, Math.floor(v)));
  const fx = u - x0;
  const fy = Math.min(1, Math.max(0, v - y0));
  const a = ((x0 % W) + W) % W;
  const b = (a + 1) % W;
  const r = y0 * W;
  return (field[r + a] * (1 - fx) + field[r + b] * fx) * (1 - fy) + (field[r + W + a] * (1 - fx) + field[r + W + b] * fx) * fy;
}
/** The haze clears with the Atmosphere alone, as in the game. */
const hazeThick = (rank, air) => smooth((rank - 0.05 + 0.65 - air * 1.35) / 0.5) * smooth((1 - air) * 6);
/** Daylight from the sun's height (1 overhead, 0 on the horizon). */
const daylight = (up) => smooth((up + 0.25) / 0.5);

/** The rainstorm of this preview: its middle (sectors) and how far it reaches. It drifts past the station and comes again. */
export const stormAt = (look) => ({ x: look.at.x - 22 + ((look.stormFor * 0.35) % 56), y: look.at.y - 4, r: 15 });
/** wild: a place's own number, -0.5 to 0.5, for a ragged edge. */
function stormThick(storm, x, y, wild) {
  const dx = ((((x - storm.x) % MAP_W) + MAP_W * 1.5) % MAP_W) - MAP_W / 2;
  const d = Math.hypot(dx, (y - storm.y) * 1.25) / storm.r + wild * 0.9;
  return d >= 1 ? 0 : smooth((1 - d) * 2.2);
}

// ---------- From orbit ----------

/** Somewhere a flash can be: inside a thick cloud on the side of the planet facing you, or in the rainstorm. Null: none found. */
export function flashPlace(look, view, t) {
  if (look.storm && (look.lightning === 'rain' || Math.random() < 0.3)) {
    const s = stormAt(look);
    return { lon: (s.x + (Math.random() - 0.5) * s.r) / MAP_W, row: (s.y + (Math.random() - 0.5) * s.r + POLE_ROWS) / GLOBE_H };
  }
  if (look.lightning === 'rain') return null;
  const field = fieldOf(look.style, look.size, look.wind);
  for (let n = 0; n < 40; n++) {
    const lon = view / MAP_W + (Math.random() - 0.5) * 0.34;
    const row = 0.5 - Math.asin(Math.random() * 1.9 - 0.95) / Math.PI;
    if (thickness(between(field, (lon + t / look.seconds + 4) * W, row * H - 0.5), amountAt(look), look.edge) > 0.75) return { lon, row };
  }
  return null;
}

/** Where each pixel of the globe's picture looks at a ball `out` times the planet's size: longitude (0 to 1, from the middle) and row (0 to 1). */
const places = new Map();
function placesOf(size, r, tilt, out) {
  const key = `${size}|${r}|${out}`;
  const have = places.get(key);
  if (have?.tilt === tilt) return have;
  const lon = new Float32Array(size * size).fill(-9);
  const row = new Float32Array(size * size);
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - size / 2) / r / out;
      const y = (size / 2 - py - 0.5) / r / out;
      const d = x * x + y * y;
      if (d >= 1) continue;
      const z = Math.sqrt(1 - d);
      lon[py * size + px] = Math.atan2(x, -y * s + z * c) / (Math.PI * 2);
      row[py * size + px] = 0.5 - Math.asin(Math.max(-1, Math.min(1, y * c + z * s))) / Math.PI;
    }
  const made = { tilt, lon, row };
  if (places.size > 16) places.clear();
  places.set(key, made);
  return made;
}

/**
 * The planet with its clouds, on a canvas that's `size` pixels square. ground: surface() of planet.js. view: the sector facing you.
 * t: seconds the clouds have drifted. look.style null: without them (to see what they cost).
 */
export function drawGlobe(ctx, size, ground, look, view, tilt, t) {
  const r = Math.floor((size / 2 - 1) / REACH);
  const image = ctx.createImageData(size, size);
  const out = image.data;
  const above = 1 + look.height;
  const land = placesOf(size, r, tilt, 1);
  const sky = placesOf(size, r, tilt, above);
  const air = placesOf(size, r, tilt, REACH);
  const field = look.style && fieldOf(look.style, look.size, look.wind);
  const amount = amountAt(look);
  const noon = view / MAP_W + look.sun;
  const drift = t / look.seconds;
  const storm = field && look.storm ? stormAt(look) : null;
  const mid = view / MAP_W + 4;
  const cosines = COS;
  const steps = look.shades;
  const [scars, hazeScars] = [scarsIn(look.shots, look.seconds, look.scar, true), scarsIn(look.shots, HAZE_SECONDS, look.scar, true)];
  const lightAt = (lon, row) => 0.08 + 0.92 * daylight(Math.sin(row * Math.PI) * cosines[Math.floor((lon - noon + 9) * 1024) & 1023]);
  const cover = (lon, row) => {
    const rank = between(field, (lon + drift) * W, row * H - 0.5);
    const c = thickness(rank, amount, look.edge);
    return c > 0 && scars.length ? c * (1 - cutAt(scars, lon, row, rank - 0.5).hole) : c;
  };
  for (let k = 0; k < size * size; k++) {
    if (air.lon[k] < -1) continue;
    let [red, green, blue, solid] = [0, 0, 0, 0];
    if (land.lon[k] > -1) {
      const lon = mid + land.lon[k];
      const row = land.row[k];
      const i = (Math.min(GLOBE_H - 1, (row * GLOBE_H) | 0) * MAP_W + (((lon * MAP_W) | 0) % MAP_W)) * 3;
      let lit = lightAt(lon, row);
      // (The shadow falls away from the sun: the cloud that casts it is a little nearer to noon.)
      if (field && look.shadow > 0) {
        const away = Math.sin((lon - noon) * Math.PI * 2);
        lit *= 1 - look.shadow * cover(lon - away * (0.004 + look.height * 0.25), row);
      }
      [red, green, blue, solid] = [ground[i] * lit, ground[i + 1] * lit, ground[i + 2] * lit, 1];
    }
    const over = (r1, g1, b1, a) => {
      if (a <= 0) return;
      const all = a + solid * (1 - a);
      red = (r1 * a + red * solid * (1 - a)) / all;
      green = (g1 * a + green * solid * (1 - a)) / all;
      blue = (b1 * a + blue * solid * (1 - a)) / all;
      solid = all;
    };
    if (field && sky.lon[k] > -1) {
      const lon = mid + sky.lon[k];
      const row = sky.row[k];
      const rank = between(field, (lon + drift) * W, row * H - 0.5);
      let c = thickness(rank, amount, look.edge);
      const wet = storm ? stormThick(storm, ((lon * MAP_W) % MAP_W) , row * GLOBE_H - POLE_ROWS, rank - 0.5) : 0;
      if (c > 0 || wet > 0) {
        // Lit on the side toward the sun, where the cloud rises.
        const side = Math.sin((lon - noon) * Math.PI * 2) > 0 ? -2 : 2;
        const rise = (rank - between(field, (lon + drift) * W + side, row * H - 0.5)) * 5;
        const shade = 1 + look.relief * Math.max(-0.45, Math.min(0.15, rise - 0.1 + c * 0.1));
        c = Math.max(c, wet);
        const { hole, warm } = cutAt(scars, lon, row, rank - 0.5);
        c *= 1 - hole;
        const lit = lightAt(lon, row) * shade;
        const q = (Math.ceil(c * steps) / steps) * look.solid;
        // A flash lights the cloud up from inside, most where it's thickest.
        let flash = 0;
        for (const f of look.flashes) {
          const dx = (((lon - f.lon + 8.5) % 1) - 0.5) * Math.sin(row * Math.PI) * 2;
          const far = (dx * dx + (row - f.row) ** 2) / f.wide ** 2;
          if (far < 4) flash += f.bright * Math.exp(-far * 2);
        }
        over(Math.min(255, (look.color[0] + (STORM[0] - look.color[0]) * wet) * lit + look.flashColor[0] * flash + BURNT[0] * warm), Math.min(255, (look.color[1] + (STORM[1] - look.color[1]) * wet) * lit + look.flashColor[1] * flash + BURNT[1] * warm), Math.min(255, (look.color[2] + (STORM[2] - look.color[2]) * wet) * lit + look.flashColor[2] * flash + BURNT[2] * warm), q);
      }
    }
    if (look.haze) {
      const lon = mid + air.lon[k];
      const row = air.row[k];
      const e = land.lon[k] > -1 ? 0.75 : 0.45;
      const rank = between(hazeField(), (lon + t / HAZE_SECONDS) * W, row * H - 0.5);
      const { hole, warm } = cutAt(hazeScars, lon, row, rank - 0.5);
      const h = Math.round(hazeThick(rank, look.air) * (1 - hole) * e * 16) / 32;
      const lit = lightAt(lon, row);
      over(...HAZE.map((v, n) => Math.min(255, v * lit + BURNT[n] * warm)), h);
    }
    out[k * 4] = red;
    out[k * 4 + 1] = green;
    out[k * 4 + 2] = blue;
    out[k * 4 + 3] = solid * 255;
  }
  ctx.putImageData(image, 0, 0);
}
const COS = Float32Array.from({ length: 1024 }, (_, n) => Math.cos((n / 1024) * Math.PI * 2));

// ---------- Close up ----------

export const CLOSE = {
  none: { name: 'Clear', about: 'Clouds only show from orbit, at the zoom levels furthest out. The station is never covered.' },
  shadows: { name: 'Shadows only', about: 'Soft shadows drift over the ground. Nothing is hidden.' },
  fade: { name: 'Clouds far, shadows near', about: 'Clouds while zoomed out. They clear as you zoom in, like the game’s rainstorms.' },
  clouds: { name: 'Clouds and shadows', about: 'Clouds at every zoom. They hide buildings and slime.' },
};
/** The pattern's rank over sector (x, y) after the clouds have drifted t seconds. */
const rankAt = (field, look, x, y, t) => between(field, (x / MAP_W + t / look.seconds) * W, ((y + POLE_ROWS) / GLOBE_H) * H - 0.5);

/** From when on (seconds of drifting, t or later) there's the edge of a cloud over the station, so there's something to see. */
export function whenOverhead(look, t) {
  const field = fieldOf(look.style, look.size, look.wind);
  const amount = amountAt(look);
  for (let n = 0; n < 400; n++) {
    const later = t + (n / 400) * look.seconds;
    let [thick, clear] = [0, 0];
    for (let y = -9; y <= 9; y += 3)
      for (let x = -12; x <= 12; x += 3) {
        const c = thickness(rankAt(field, look, look.at.x + x, look.at.y + y, later), amount, look.edge);
        if (c > 0.6) thick++;
        else if (c < 0.1) clear++;
      }
    if (thick >= 20 && clear >= 20) return later;
  }
  return t;
}

/** Small ragged edges for close up, where one place of the pattern is more than a sector wide. */
const RAGGED = 128;
const ragged = (() => {
  // (Joins up with itself on all sides.)
  const next = random(77);
  const out = new Float32Array(RAGGED * RAGGED);
  for (const [cells, strong] of [[6, 0.5], [13, 0.3], [29, 0.2]]) {
    const grid = Float32Array.from({ length: cells * cells }, next);
    for (let i = 0; i < out.length; i++) {
      const [x, y] = [((i % RAGGED) / RAGGED) * cells, (Math.floor(i / RAGGED) / RAGGED) * cells];
      const [x0, y0] = [Math.floor(x), Math.floor(y)];
      const [a, b] = [smooth(x - x0), smooth(y - y0)];
      const at = (c, d) => grid[((y0 + d) % cells) * cells + ((x0 + c) % cells)];
      out[i] += ((at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b - 0.5) * strong;
    }
  }
  return out;
})();

const NONE = { hole: 0, warm: 0 };
const layer = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
/** Places worked out for each sector: fewer further out, where they'd be smaller than a pixel. */
const perSector = (px) => (px <= 8 ? 2 : 4);

/**
 * Clouds, their shadows and the haze over the close-up, all mixed into one small picture that's then stretched over the screen: that is
 * what keeps it light. left, top: the sector at the corner (can be between two). px: a sector's size on the canvas.
 */
export function drawClose(ctx, w, h, look, left, top, px, t) {
  const n = perSector(px);
  const [x0, y0] = [Math.floor(left * n), Math.floor(top * n)];
  const [cw, ch] = [Math.ceil((w / px) * n) + 2, Math.ceil((h / px) * n) + 2];
  const close = look.style ? look.close : 'none';
  const cloudy = close === 'clouds' ? 1 : close === 'fade' ? clamp((24 - px) / 16) : 0;
  const shade = close === 'none' ? 0 : close === 'fade' ? 1 - cloudy * 0.5 : 1;
  const field = close !== 'none' && fieldOf(look.style, look.size, look.wind);
  const amount = amountAt(look);
  const drift = t / look.seconds;
  const storm = close !== 'none' && look.storm ? stormAt(look) : null;
  const image = layer.createImageData(cw, ch);
  const out = image.data;
  const [scars, hazeScars] = [scarsIn(look.shots, look.seconds, look.scar, false), scarsIn(look.shots, HAZE_SECONDS, look.scar, false)];
  const gone = (list, x, y) => (list.length ? cutAt(list, x / MAP_W, (y + POLE_ROWS) / GLOBE_H, raggedAt(x, y)) : NONE);
  const away = Math.sin(-look.sun * Math.PI * 2);
  const day = 0.08 + 0.92 * daylight(Math.cos(look.sun * Math.PI * 2));
  const moved = drift * MAP_W;
  /** How thick the cloud over sector (x, y) is, and its rank. */
  const raggedAt = (x, y) => ragged[(((Math.floor(y * 4) % RAGGED) + RAGGED) % RAGGED) * RAGGED + (((Math.floor((x + moved) * 4) % RAGGED) + RAGGED) % RAGGED)];
  const coverAt = (x, y) => thickness(rankAt(field, look, x, y, t) + raggedAt(x, y) * 0.5, amount, look.edge) * (1 - gone(scars, x, y).hole);
  const wildAt = (x, y) => raggedAt(x, y) * 1.3 + (rankAt(field, look, x, y, t) - 0.5) * 0.4;
  const steps = look.shades;
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const [sx, sy] = [(x0 + x + 0.5) / n, (y0 + y + 0.5) / n];
      let [red, green, blue, solid] = [0, 0, 0, 0];
      const over = (c, lit, a) => {
        if (a <= 0) return;
        const all = a + solid * (1 - a);
        red = (c[0] * lit * a + red * solid * (1 - a)) / all;
        green = (c[1] * lit * a + green * solid * (1 - a)) / all;
        blue = (c[2] * lit * a + blue * solid * (1 - a)) / all;
        solid = all;
      };
      if (field) {
        const wet = storm ? stormThick(storm, sx, sy, wildAt(sx, sy)) : 0;
        if (shade && day > 0.1) over(SHADOW, 1, (Math.ceil(Math.max(coverAt(sx, sy), wet) * steps) / steps) * look.shadow * shade * day);
        if (cloudy) {
          // (It floats above its shadow: higher on the screen, and toward the sun.)
          const c = Math.max(coverAt(sx + away * 1.5, sy + 1.5), storm ? stormThick(storm, sx + away * 1.5, sy + 1.5, wildAt(sx + away * 1.5, sy + 1.5)) : 0);
          const lower = look.relief ? coverAt(sx + away * 1.5 + 0.7, sy + 0.5) : c;
          const pale = [0, 1, 2].map((m) => look.color[m] + (STORM[m] - look.color[m]) * wet);
          if (c > 0) over(pale, 1 + look.relief * Math.max(-0.3, Math.min(0.1, (c - lower) * 1.2)), (Math.ceil(c * steps) / steps) * look.solid * cloudy);
        }
      }
      if (look.haze) {
        const { hole, warm } = gone(hazeScars, sx, sy);
        const h = hazeThick(between(hazeField(), (sx / MAP_W + t / HAZE_SECONDS) * W, ((sy + POLE_ROWS) / GLOBE_H) * H - 0.5), look.air) * 0.45 * (1 - hole);
        over(warm > 0 ? HAZE.map((v, n) => Math.min(255, v + BURNT[n] * warm)) : HAZE, 1, h);
      }
      const k = (y * cw + x) * 4;
      out[k] = red;
      out[k + 1] = green;
      out[k + 2] = blue;
      out[k + 3] = solid * 255;
    }
  if (layer.canvas.width !== cw || layer.canvas.height !== ch) Object.assign(layer.canvas, { width: cw, height: ch });
  layer.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = look.close !== 'clouds' && look.soft;
  ctx.imageSmoothingQuality = 'low';
  ctx.drawImage(layer.canvas, 0, 0, cw, ch, (x0 / n - left) * px, (y0 / n - top) * px, (cw / n) * px, (ch / n) * px);
  // Night over all of it.
  if (day < 1) {
    ctx.fillStyle = `rgb(5 9 26 / ${0.72 * (1 - day)})`;
    ctx.fillRect(0, 0, w, h);
  }
}
