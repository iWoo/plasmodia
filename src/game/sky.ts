// The sky behind the planet: four balls of sky round it, one inside the next (CONFIG.sky).
// The furthest is black, with the nebula, faint galaxies and the faintest stars. The three
// nearer ones are see-through, with brighter stars (none bigger than a few pixels, so they
// still look far away). When the planet turns (dragging the globe round or tipping it up and
// down), the balls turn the same way, each a little slower than the one in front, which makes
// the sky look deep.
//
// How it's drawn: the screen is a window with a wide-angle lens (CONFIG.sky.fieldOfView).
// Stars and galaxies are points on their ball, turned and then projected onto the screen. The
// nebula is a picture wrapped round the furthest ball (made once, from smooth noise in 3D, so
// it has no seam); for each pixel of a small copy of the screen, the spot of that picture it
// shows is looked up, then the copy is smoothed up to full size. The nebula is only worked
// out again when the furthest ball has turned.

import { CONFIG } from './config';

/** How far the planet is turned: yaw round (radians, as the map scrolls), pitch tipped toward you (radians, north pole up). */
export interface SkyTurn {
  yaw: number;
  pitch: number;
}

/** The nebula picture: the whole ball, longitude across and latitude down. */
const NEB_W = 512;
const NEB_H = 256;
/** The nebula is worked out at 1 pixel in this many across (it's soft anyway). */
const NEB_STEP = 4;
const BACKGROUND: [number, number, number] = [4, 3, 10];
const TINTS = ['#ffffff', '#cfe0ff', '#ffe9c8'];

/** Each star: x, y, z (a point on its ball), brightness, size, twinkle speed, twinkle offset, tint. */
const STAR_FIELDS = 8;
let stars: { key: string; layers: Float32Array[] } | null = null;
/** Each galaxy: x, y, z, length, width share, angle, brightness, warm (1) or cool (0). */
const GALAXY_FIELDS = 8;
let galaxies: { key: string; data: Float32Array } | null = null;
/** The nebula picture (red, green, blue for each spot, 0 to 1, before brightness). */
let nebulaTex: Float32Array | null = null;
/** The small copy of the screen the nebula is worked out on, with each pixel's direction through the lens. */
let nebulaView: {
  key: string;
  turnKey: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
  dirs: Float32Array;
} | null = null;

/** Draws the whole sky over the frame. `alpha`: how solid (while fading in). */
export function drawSky(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, alpha = 1) {
  const sky = CONFIG.sky;
  const n = sky.layers.length;
  const f = focalLength(fw, fh);
  const cx = fw / 2;
  const cy = fh / 2;
  // How far each ball turns: the nearest by nearSpeed, each further one a share of that.
  const speed = (i: number) => sky.nearSpeed * sky.layerSlowdown ** (n - 1 - i);

  ctx.save();
  ctx.globalAlpha = alpha;
  drawNebula(ctx, fw, fh, f, turn.yaw * speed(0), turn.pitch * speed(0));
  drawGalaxies(ctx, cx, cy, f, turn.yaw * speed(0), turn.pitch * speed(0), alpha);

  makeStars();
  const now = performance.now() / 1000;
  for (let i = 0; i < n; i++) {
    const s = stars!.layers[i];
    const tw = sky.layers[i].twinkle;
    const yaw = turn.yaw * speed(i);
    const pitch = turn.pitch * speed(i);
    const cyw = Math.cos(yaw);
    const syw = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    for (let j = 0; j < s.length; j += STAR_FIELDS) {
      // Turned round (yaw), then tipped (pitch), then through the lens.
      const x0 = s[j];
      const y0 = s[j + 1];
      const z0 = s[j + 2];
      const x = x0 * cyw - z0 * syw;
      const z1 = x0 * syw + z0 * cyw;
      const y = y0 * cp - z1 * sp;
      const z = y0 * sp + z1 * cp;
      if (z <= 0.05) continue;
      const sx = cx + (f * x) / z;
      const sy = cy - (f * y) / z;
      if (sx < -3 || sy < -3 || sx > fw + 3 || sy > fh + 3) continue;
      const twinkle = 1 - tw + tw * (0.5 + 0.5 * Math.sin(now * s[j + 5] + s[j + 6]));
      ctx.globalAlpha = alpha * s[j + 3] * twinkle;
      ctx.fillStyle = TINTS[s[j + 7]];
      drawStar(ctx, Math.floor(sx), Math.floor(sy), s[j + 4]);
    }
  }
  ctx.restore();
}

/** Lens: frame pixels per unit of distance at depth 1, so the wider side shows fieldOfView degrees. */
function focalLength(fw: number, fh: number) {
  const half = (CONFIG.sky.fieldOfView * Math.PI) / 360;
  return Math.max(fw, fh) / 2 / Math.tan(half);
}

/** A star of 1 pixel, a 2 x 2 square, or a small plus for 3. */
function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  if (size <= 1) ctx.fillRect(x, y, 1, 1);
  else if (size === 2) ctx.fillRect(x, y, 2, 2);
  else {
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
  }
}

// ---------- The stars and galaxies (made once) ----------

/** A random number generator that gives the same numbers for the same seed. */
function randomFrom(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
}

/** A random point on a ball of radius 1. */
function pointOnBall(rand: () => number): [number, number, number] {
  const y = rand() * 2 - 1;
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(1 - y * y);
  return [r * Math.sin(a), y, r * Math.cos(a)];
}

function makeStars() {
  const key = JSON.stringify(CONFIG.sky.layers);
  if (stars && stars.key === key) return;
  const layers = CONFIG.sky.layers.map((l, i) => {
    const rand = randomFrom(12345 + i * 7919);
    const s = new Float32Array(l.stars * STAR_FIELDS);
    for (let j = 0; j < l.stars; j++) {
      const [x, y, z] = pointOnBall(rand);
      const o = j * STAR_FIELDS;
      s[o] = x;
      s[o + 1] = y;
      s[o + 2] = z;
      // Mostly faint ones, a few bright; mostly 1 pixel, a few bigger (and they're the brighter ones).
      const b = rand() ** 3;
      s[o + 3] = l.brightness[0] + (l.brightness[1] - l.brightness[0]) * b;
      s[o + 4] = Math.min(l.maxSize, 1 + Math.floor(b * b * l.maxSize * 1.3));
      s[o + 5] = 0.8 + rand() * 2.5;
      s[o + 6] = rand() * Math.PI * 2;
      s[o + 7] = Math.floor(rand() * TINTS.length);
    }
    return s;
  });
  stars = { key, layers };
}

function drawGalaxies(ctx: CanvasRenderingContext2D, cx: number, cy: number, f: number, yaw: number, pitch: number, alpha: number) {
  const sky = CONFIG.sky;
  const key = `${sky.galaxies}|${sky.galaxySize}`;
  if (!galaxies || galaxies.key !== key) {
    const rand = randomFrom(424242);
    const data = new Float32Array(sky.galaxies * GALAXY_FIELDS);
    for (let i = 0; i < sky.galaxies; i++) {
      const [x, y, z] = pointOnBall(rand);
      const o = i * GALAXY_FIELDS;
      data[o] = x;
      data[o + 1] = y;
      data[o + 2] = z;
      data[o + 3] = sky.galaxySize[0] + rand() * (sky.galaxySize[1] - sky.galaxySize[0]);
      data[o + 4] = 0.25 + rand() * 0.55;
      data[o + 5] = rand() * Math.PI;
      data[o + 6] = 0.5 + rand() * 0.5;
      data[o + 7] = rand() < 0.5 ? 1 : 0;
    }
    galaxies = { key, data };
  }
  const g = galaxies.data;
  const cyw = Math.cos(yaw);
  const syw = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  for (let o = 0; o < g.length; o += GALAXY_FIELDS) {
    const x = g[o] * cyw - g[o + 2] * syw;
    const z1 = g[o] * syw + g[o + 2] * cyw;
    const y = g[o + 1] * cp - z1 * sp;
    const z = g[o + 1] * sp + z1 * cp;
    if (z <= 0.05) continue;
    const sx = cx + (f * x) / z;
    const sy = cy - (f * y) / z;
    const len = g[o + 3];
    const b = g[o + 6] * sky.galaxyBrightness;
    const colour = g[o + 7] ? '255,226,196' : '200,214,255';
    // A soft oval with a brighter middle.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(g[o + 5]);
    ctx.scale(1, g[o + 4]);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, len / 2);
    glow.addColorStop(0, `rgba(${colour},${b})`);
    glow.addColorStop(0.35, `rgba(${colour},${b * 0.45})`);
    glow.addColorStop(1, `rgba(${colour},0)`);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = glow;
    ctx.fillRect(-len / 2, -len / 2, len, len);
    ctx.restore();
  }
}

// ---------- The nebula ----------

function drawNebula(ctx: CanvasRenderingContext2D, fw: number, fh: number, f: number, yaw: number, pitch: number) {
  const bw = Math.max(1, Math.ceil(fw / NEB_STEP));
  const bh = Math.max(1, Math.ceil(fh / NEB_STEP));
  const key = `${fw}x${fh}|${f}`;
  if (!nebulaView || nebulaView.key !== key) {
    // Each small pixel's direction through the lens (it only changes with the screen size).
    const canvas = nebulaView?.canvas ?? document.createElement('canvas');
    canvas.width = bw;
    canvas.height = bh;
    const c = canvas.getContext('2d')!;
    const dirs = new Float32Array(bw * bh * 3);
    for (let py = 0; py < bh; py++)
      for (let px = 0; px < bw; px++) {
        const x = ((px + 0.5) * NEB_STEP - fw / 2) / f;
        const y = -((py + 0.5) * NEB_STEP - fh / 2) / f;
        const len = Math.hypot(x, y, 1);
        const o = (py * bw + px) * 3;
        dirs[o] = x / len;
        dirs[o + 1] = y / len;
        dirs[o + 2] = 1 / len;
      }
    nebulaView = { key, turnKey: '', canvas, ctx: c, img: c.createImageData(bw, bh), dirs };
  }
  const v = nebulaView;
  const bright = CONFIG.sky.nebulaBrightness;
  const turnKey = `${yaw.toFixed(4)}|${pitch.toFixed(4)}|${bright}`;
  if (v.turnKey !== turnKey) {
    v.turnKey = turnKey;
    renderNebula(v.img, v.dirs, yaw, pitch, bright);
    v.ctx.putImageData(v.img, 0, 0);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(v.canvas, 0, 0, bw, bh, 0, 0, bw * NEB_STEP, bh * NEB_STEP);
}

/** For each small pixel: its direction, turned back to the ball's own (untipped, unturned), then that spot of the nebula. */
function renderNebula(img: ImageData, dirs: Float32Array, yaw: number, pitch: number, bright: number) {
  const tex = nebulaTexture();
  const out = img.data;
  const cyw = Math.cos(yaw);
  const syw = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const k = 255 * bright;
  for (let i = 0, o = 0; i < dirs.length; i += 3, o += 4) {
    const X = dirs[i];
    const Y = dirs[i + 1];
    const Z = dirs[i + 2];
    // Undo the tip, then the turn (the opposite of how stars are placed).
    const y = Y * cp + Z * sp;
    const z1 = -Y * sp + Z * cp;
    const x = X * cyw + z1 * syw;
    const z = -X * syw + z1 * cyw;
    const u = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * NEB_W - 0.5;
    const w = (0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * NEB_H - 0.5;
    // Blended from the 4 nearest spots (round the ball left-right; stopping at the poles).
    const u0 = Math.floor(u);
    const w0 = Math.floor(w);
    const fu = u - u0;
    const fw = w - w0;
    const ua = ((u0 % NEB_W) + NEB_W) % NEB_W;
    const ub = (ua + 1) % NEB_W;
    const wa = Math.max(0, Math.min(NEB_H - 1, w0));
    const wb = Math.max(0, Math.min(NEB_H - 1, w0 + 1));
    const a = (wa * NEB_W + ua) * 3;
    const b = (wa * NEB_W + ub) * 3;
    const c = (wb * NEB_W + ua) * 3;
    const d = (wb * NEB_W + ub) * 3;
    for (let ch = 0; ch < 3; ch++) {
      const top = tex[a + ch] + (tex[b + ch] - tex[a + ch]) * fu;
      const bottom = tex[c + ch] + (tex[d + ch] - tex[c + ch]) * fu;
      out[o + ch] = BACKGROUND[ch] + (top + (bottom - top) * fw) * k;
    }
    out[o + 3] = 255;
  }
}

/** The nebula round the whole ball: three clouds of colour (violet, teal and rose), each its own pattern. */
function nebulaTexture() {
  if (nebulaTex) return nebulaTex;
  const t = new Float32Array(NEB_W * NEB_H * 3);
  for (let row = 0; row < NEB_H; row++) {
    const lat = (0.5 - (row + 0.5) / NEB_H) * Math.PI;
    for (let col = 0; col < NEB_W; col++) {
      const lon = ((col + 0.5) / NEB_W - 0.5) * 2 * Math.PI;
      // The spot on the ball, so the pattern has no seam and isn't squeezed at the poles.
      const x = Math.cos(lat) * Math.sin(lon) * 2.5;
      const y = Math.sin(lat) * 2.5;
      const z = Math.cos(lat) * Math.cos(lon) * 2.5;
      const a = Math.max(0, fbm3(x, y, z, 4) - 0.42) * 2.2;
      const b = Math.max(0, fbm3(x + 31, y + 17, z + 5, 4) - 0.5) * 2.4;
      const c = Math.max(0, fbm3(x + 63, y + 47, z + 11, 4) - 0.52) * 2.6;
      const o = (row * NEB_W + col) * 3;
      t[o] = (110 * a + 30 * b + 170 * c) / 255;
      t[o + 1] = (40 * a + 120 * b + 50 * c) / 255;
      t[o + 2] = (170 * a + 140 * b + 120 * c) / 255;
    }
  }
  nebulaTex = t;
  return t;
}

/** Smooth random values in 3D, 0 to 1, in layers of finer detail. */
function fbm3(x: number, y: number, z: number, layers: number) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let f = 1;
  for (let i = 0; i < layers; i++) {
    sum += noise3(x * f, y * f, z * f) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / total;
}

function noise3(x: number, y: number, z: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fy = y - y0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const layer = (zz: number) =>
    lerp(lerp(hash3(x0, y0, zz), hash3(x0 + 1, y0, zz), sx), lerp(hash3(x0, y0 + 1, zz), hash3(x0 + 1, y0 + 1, zz), sx), sy);
  return lerp(layer(z0), layer(z0 + 1), sz);
}

function hash3(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
