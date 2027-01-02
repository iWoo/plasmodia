// Aurorae (CONFIG.aurora): now and then the sun bursts, and minutes later curtains of light stand round the planet's poles, seen from space.
// Only looks. When it happens follows from the time played on this planet, so nothing is saved. The burst itself is drawn by skySun.ts.
//
// The curtains are worked out as dots of light: for each place round a pole a ray, a few dots one above the other. They're added up in a
// small picture, in a few flat strengths, which is then laid over the planet as light. Nothing is done while there are none.

import { freeWhenIdle } from '../engine/idle';
import { CONFIG } from './config';
import { MAP_W } from './grid';
import { skyPixel } from './sky';
import { lightFromHeight, noonX } from './sun';
import type { World } from './world';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- When ----------

/** Seconds from the burst to the first light: the smaller the sun looks, the further away it is, and the longer it takes. */
const waitSeconds = () => (CONFIG.aurora.wait * 60) / Math.max(0.1, CONFIG.sun.size);
/** Seconds from the burst until the last light has faded. */
const wholeEvent = () => waitSeconds() + CONFIG.aurora.rise + CONFIG.aurora.stay * 60 + CONFIG.aurora.fade;

/** The burst in this stretch of `every` spins: each has one, at another moment. n: which one; since: seconds since it (below 0: still to come). */
export function burstNow(w: World): { n: number; since: number } {
  const played = w.history.before + w.time;
  const stretch = Math.max(CONFIG.aurora.every * CONFIG.day.length, wholeEvent());
  const n = Math.floor(played / stretch);
  return { n, since: played - n * stretch - warnFirst(stretch, n, w) };
}
/** When in its stretch the burst is: never so early that there's no time for the notice. */
function warnFirst(stretch: number, n: number, w: World) {
  const spare = stretch - wholeEvent();
  const first = Math.min(spare, CONFIG.aurora.warn);
  return first + hash(n, 1, w.home.tx) * (spare - first);
}
export const sinceBurst = (w: World) => burstNow(w).since;

/** How active the sun is: 0 as always, 1 at the height of a burst. */
export function sunActivity(w: World): number {
  const t = sinceBurst(w);
  const now = t < 0 ? 0 : t < 3 ? t / 3 : Math.exp((-(t - 3) / CONFIG.aurora.burst.calm) * 2.5);
  return now < 0.01 ? 0 : now;
}

/** How strong the aurorae are (0: none, 1: at their height). */
export function auroraStrength(w: World): number {
  const cfg = CONFIG.aurora;
  const since = sinceBurst(w) - waitSeconds();
  const event = since < 0 ? 0 : smooth(since / cfg.rise) * (1 - smooth((since - cfg.rise - cfg.stay * 60) / cfg.fade));
  // (While it lasts it swells and sinks a little.)
  return Math.max(cfg.hold, event * (0.85 + 0.15 * Math.sin(since / 17) * Math.sin(since / 7.3 + 1)));
}

// ---------- The picture ----------

const canvas = document.createElement('canvas');
let sum = new Float32Array(0);
let image: ImageData | null = null;
let painted = '';
const used = freeWhenIdle(() => {
  canvas.width = canvas.height = 0;
  sum = new Float32Array(0);
  image = null;
  painted = '';
});

/** Smooth random values, 0 to 1. The first number goes round every `across`. */
function noise(u: number, v: number, across: number, seed: number) {
  const x = Math.floor(u);
  const y = Math.floor(v);
  const a = smooth(u - x);
  const b = smooth(v - y);
  const x0 = ((x % across) + across) % across;
  const x1 = (x0 + 1) % across;
  return (hash(x0, y, seed) * (1 - a) + hash(x1, y, seed) * a) * (1 - b) + (hash(x0, y + 1, seed) * (1 - a) + hash(x1, y + 1, seed) * a) * b;
}

const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** How far above the ground the rays begin, in planet radiuses: never less than the planet's sunlit edge is wide. full: the planet's radius in frame pixels. */
const gapOver = (full: number) => Math.max(CONFIG.aurora.gap, (CONFIG.sun.rim.width * skyPixel()) / full);
/** How far the picture reaches past the planet (the tallest ray, above the gap), in planet radiuses. */
const reach = (gap: number) => 1.01 + gap + CONFIG.aurora.height * 1.2;

/** r: the planet's radius in the picture's pixels. gap: see gapOver. view: the map column facing you. */
function paint(size: number, r: number, gap: number, strength: number, view: number, tilt: number, noon: number, t: number) {
  const cfg = CONFIG.aurora;
  if (canvas.width !== size || !image) {
    canvas.width = canvas.height = size;
    image = canvas.getContext('2d')!.createImageData(size, size);
    sum = new Float32Array(size * size * 3);
  } else sum.fill(0);
  const colours = cfg.colors.map(rgbOf);
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const middle = size / 2;
  const facing = view / MAP_W;
  const sunny = noon / MAP_W;

  /** One ray, above a place on the planet: from the north pole down, and round (0 to 1, as on the map). */
  const ray = (down: number, share: number, light: number, height: number) => {
    const sd = Math.sin(down);
    const lon = (share - facing) * 2 * Math.PI;
    const near = sd * Math.cos(lon);
    const north = Math.cos(down);
    const x = sd * Math.sin(lon);
    const y = north * c - near * s;
    const z = north * s + near * c;
    // (Hidden behind the planet, even at its top.)
    const top = 1 + gap + height;
    if (z < 0 && (x * x + y * y) * top * top < 1) return;
    light *= 1 - lightFromHeight(sd * Math.cos((share - sunny) * 2 * Math.PI)) * (1 - cfg.day);
    if (light < 0.01) return;
    const steps = Math.max(1, Math.ceil(height * r));
    for (let n = 0; n <= steps; n++) {
      const up = n / (steps + 1);
      const out = 1 + gap + up * height;
      const px = x * out;
      const py = y * out;
      if (z < 0 && px * px + py * py < 1) continue;
      const i = Math.round(middle + px * r - 0.5);
      const j = Math.round(middle - py * r - 0.5);
      if (i < 0 || j < 0 || i >= size || j >= size) continue;
      const k = (j * size + i) * 3;
      const part = Math.min(1.999, up * 2);
      const from = colours[Math.floor(part)];
      const to = colours[Math.floor(part) + 1];
      const mix = part % 1;
      const amount = light * (1 - up) ** 0.9 * (up < cfg.soft ? smooth((up + 0.5 / steps) / cfg.soft) : 1);
      for (let q = 0; q < 3; q++) sum[k + q] += (from[q] + (to[q] - from[q]) * mix) * amount;
    }
  };

  const across = Math.max(240, Math.ceil(r * 3.4));
  for (const south of [0, 1])
    for (let a = 0; a < across; a++) {
      const share = a / across;
      // Folds: slow waves round the ring. (It lies further from the pole as it gets stronger.)
      const wave = (noise(share * 7, t * 0.08, 7, 11 + south) - 0.5) * 2 + (noise(share * 19, t * 0.16, 19, 13 + south) - 0.5);
      const ring = (cfg.ring * (0.8 + 0.2 * strength) + wave * 4) * (Math.PI / 180);
      const patch = smooth(noise(share * 5, t * 0.05 + 7, 5, 15 + south) * 1.7 - 0.25);
      const rays = noise(share * 110, t * 0.35, 110, 19 + south);
      const quick = noise(share * 46, t * 1.1, 46, 21 + south);
      const light = (0.15 + 0.85 * patch) * (0.25 + 1.1 * rays * rays + 0.35 * quick) * strength * cfg.bright * 0.6;
      ray(south ? Math.PI - ring : ring, share, light, cfg.height * (0.45 + 0.75 * rays) * (0.5 + 0.5 * strength));
      // (A second, fainter curtain behind it, so it has folds.)
      const behind = ring - 0.05 - 0.05 * noise(share * 11, t * 0.1, 11, 23 + south);
      ray(south ? Math.PI - behind : behind, share, light * 0.45, cfg.height * (0.3 + 0.5 * quick));
    }

  const out = image.data;
  out.fill(0);
  const shades = Math.max(1, Math.round(cfg.shades));
  for (let i = 0, k = 0; i < size * size; i++, k += 3) {
    const most = Math.max(sum[k], sum[k + 1], sum[k + 2]);
    if (most < 12) continue;
    // (A few flat strengths, like pixel art.)
    out[i * 4] = (sum[k] / most) * 255;
    out[i * 4 + 1] = (sum[k + 1] / most) * 255;
    out[i * 4 + 2] = (sum[k + 2] / most) * 255;
    out[i * 4 + 3] = (Math.ceil(Math.min(1, most / 255) * shades) / shades) * 255;
  }
  canvas.getContext('2d')!.putImageData(image, 0, 0);
}

/**
 * The aurorae over the globe. g: where the globe is in the frame; full: its radius at its usual size, while it's changing size
 * (the picture is stretched meanwhile). view: the map column facing you. pixel: frame pixels to one of the picture's. alpha: how solid.
 */
export function drawAurora(ctx: CanvasRenderingContext2D, w: World, g: { cx: number; cy: number; r: number }, full: number, view: number, tilt: number, pixel: number, alpha: number) {
  const strength = auroraStrength(w);
  if (strength <= 0 || alpha < 0.02) return;
  used();
  const cfg = CONFIG.aurora;
  const r = Math.min(160, full / pixel);
  const gap = gapOver(full);
  const size = Math.ceil(r * reach(gap) * 2);
  // (In quarter tiles, like the globe under it.)
  const turned = Math.round(view * 4) / 4;
  const noon = Math.round(noonX(w.dayPhase) * 4) / 4;
  const moment = Math.floor((performance.now() / 1000) * cfg.fps) / cfg.fps;
  const key = [size, r, gap, turned, tilt, noon, moment, JSON.stringify(cfg)].join('|');
  if (key !== painted) {
    painted = key;
    paint(size, r, gap, strength, turned, tilt, noon, moment * cfg.speed);
  }
  const wide = (size / r) * g.r;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, g.cx - wide / 2, g.cy - wide / 2, wide, wide);
  ctx.restore();
}
