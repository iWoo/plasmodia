// The sky behind the planet: four balls of sky round it, one inside the next (CONFIG.sky).
// The furthest is black, with the nebula, faint galaxies and the faintest stars. The three
// nearer ones are see-through, with brighter stars (none bigger than a few pixels, so they
// still look far away). When the planet turns (dragging the globe round or tipping it up and
// down), the balls turn too, each a little slower than the one in front, which makes the sky
// look deep. That slowing is only for the player's own dragging: when the planet's day turns
// the sky, or the game moves the camera, every ball turns together, as the real sky would.
//
// Which way: the camera circles the planet, so the sky behind it moves the opposite way to the
// planet's near side (drag the planet right, the stars go left), like any view orbiting a
// thing in front of a far background. The sun (skySun.ts) is part of the same sky.
//
// It's pixel art: everything is drawn in chunky "sky pixels" (CONFIG.sky.pixel screen pixels
// each), in a few flat colours. The sky turns slowly, only a few sky pixels a second, so things
// aren't held to a grid (they'd visibly jump from one pixel to the next): they glide between.
//
// How it's drawn: the screen is a window with a wide-angle lens (CONFIG.sky.fieldOfView).
// Stars and galaxies are points on their ball, turned and then projected onto the screen. The
// nebula's shapes (nebula.ts, made once in the background) are wrapped round the furthest ball;
// for each sky pixel, the spot of the ball it shows is looked up, and its amounts of gas, dust
// and glow pick one colour from the palette. Which spot each sky pixel shows only needs working
// out again when the ball tips; turning it round just slides along.
//
// The camera's angle (yaw) is a running total, not where it is on the map: the map wraps, but
// the balls turn slower than the camera when dragging, so they'd jump at the wrap.

import { CONFIG } from './config';
import { nebulaJob, nebulaPaintJob } from './jobs';
import { NEB_W } from './nebula';
import { freeWhenIdle } from '../engine/idle';

/**
 * Where the camera is, round the planet, in space. yaw: its angle round from the sun
 * (radians, a running total; 0 = the sun right behind the camera), pitch: how far it's tipped
 * north (radians). dragYaw, dragPitch: how much of that the player dragged by hand (running
 * totals): only that part is slowed for the further balls.
 */
export interface SkyTurn {
  yaw: number;
  pitch: number;
  dragYaw: number;
  dragPitch: number;
}

/** How far ball i (0 = furthest) turns when the player drags: the nearest by nearSpeed, each further one a share of that. */
function dragSpeed(i: number) {
  const sky = CONFIG.sky;
  return sky.nearSpeed * sky.layerSlowdown ** (sky.layers.length - 1 - i);
}

/** How a sky ball is turned (as yaw, pitch for turning its points; see project). `speed`: its drag speed (1 = the sun, which can't lag). */
export function ballTurn(turn: SkyTurn, speed: number) {
  // The opposite way to the camera's own turn (see the top of this file).
  return { yaw: -(turn.yaw - (1 - speed) * turn.dragYaw), pitch: -(turn.pitch - (1 - speed) * turn.dragPitch) };
}

const TINTS = ['#ffffff', '#cfe0ff', '#ffe9c8'];

/** Each star: x, y, z (a point on its ball), brightness, size, twinkle speed, twinkle offset, tint. */
const STAR_FIELDS = 8;
let stars: { key: string; layers: Float32Array[] } | null = null;
/** Each galaxy: x, y, z, length, width share, angle, brightness, warm (1) or cool (0). */
const GALAXY_FIELDS = 8;
let galaxies: { key: string; data: Float32Array } | null = null;
/** The nebula's shapes: gas, dust, hot for each spot of the ball, once they've arrived from the background. */
let fields: Uint8Array | null = null;
let fieldsAsked = false;
/**
 * The sky-pixel copy of the screen the nebula is drawn on. It's painted in the background (its
 * own worker: jobs.ts); the last one painted shows until the next arrives.
 */
let nebulaView: {
  key: string;
  /** What the picture now shows ('' = nothing yet), and what's being painted (null = nothing). */
  drawnKey: string;
  painting: string | null;
  /** How the sky was turned in the picture it now shows (radians). */
  yaw: number;
  pitch: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
} | null = null;
/**
 * For the globe's redraws: changes when the first nebula picture arrives (shown at once). Later
 * ones are shown at the next redraw anyway (a tenth of a second at most when still): redrawing
 * for each would double the redraws.
 */
export function skySignature() {
  return nebulaView?.drawnKey ? 1 : 0;
}
const usedNebula = freeWhenIdle(() => {
  if (nebulaView) nebulaView.canvas.width = 0;
  nebulaView = null;
});

/** Starts making the nebula in the background (call early, so it's ready by the first zoom out). */
export function prepareSky() {
  if (fieldsAsked) return;
  fieldsAsked = true;
  askNebula();
}

/** The shape settings the nebula now showing (or being made) was made from, and whether another is wanted after it. */
let shapeKey = '';
let making = false;
let fieldsVersion = 0;
function askNebula() {
  const shape = CONFIG.sky.nebula.shape;
  shapeKey = JSON.stringify(shape);
  making = true;
  void nebulaJob(shape).then((f) => {
    fields = f;
    fieldsVersion++;
    making = false;
    // The settings changed again while it was being made: make it once more.
    if (JSON.stringify(CONFIG.sky.nebula.shape) !== shapeKey) askNebula();
  });
}

/**
 * The nebula's shape settings were changed (the Look window): makes it again in the background
 * (the old one shows until the new one is ready). Returns whether it's being made now.
 */
export function remakeNebula(): boolean {
  if (JSON.stringify(CONFIG.sky.nebula.shape) === shapeKey && !making) return false;
  if (!making) askNebula();
  return true;
}

/** Draws the whole sky over the frame. `alpha`: how solid (while fading in). */
export function drawSky(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, alpha = 1) {
  prepareSky();
  const sky = CONFIG.sky;
  const n = sky.layers.length;
  const P = skyPixel();
  const f = focalLength(fw, fh);
  const cx = fw / 2;
  const cy = fh / 2;
  const far = ballTurn(turn, dragSpeed(0));

  ctx.save();
  ctx.globalAlpha = alpha;
  drawNebula(ctx, fw, fh, f, P, far.yaw, far.pitch);
  drawGalaxies(ctx, cx, cy, f, P, far.yaw, far.pitch, alpha);

  const now = performance.now() / 1000;
  for (let i = 0; i < n; i++) drawStars(ctx, fw, fh, f, P, i, ballTurn(turn, dragSpeed(i)), alpha, now);
  ctx.restore();
}

/**
 * Only the stars of the nearest `balls` balls, see-through, for the welcome screen: they stay in place
 * and twinkle `twinkle` times as much as in orbit (0 = still). Clears `ctx` first; one pixel of it is
 * one sky pixel. No star touches the circle of
 * radius `clear` in the middle (the planet's place). It looks toward the sky's pole, so it's another
 * region of space than the one behind the planet.
 */
export function drawFixedStars(ctx: CanvasRenderingContext2D, fw: number, fh: number, balls: number, clear: number, twinkle: number) {
  const now = performance.now() / 1000;
  const n = CONFIG.sky.layers.length;
  ctx.clearRect(0, 0, fw, fh);
  ctx.save();
  for (let i = Math.max(0, n - balls); i < n; i++) drawStars(ctx, fw, fh, focalLength(fw, fh), 1, i, { yaw: 0, pitch: Math.PI / 2 }, 1, now, { clear, twinkle });
  ctx.restore();
}

/** The stars of ball i. `now`: seconds, for the twinkling. `fixed`: they don't move, so each is held to the picture's pixels; `clear`: no stars this near the middle; `twinkle`: times the usual. */
function drawStars(ctx: CanvasRenderingContext2D, fw: number, fh: number, f: number, P: number, i: number, { yaw, pitch }: { yaw: number; pitch: number }, alpha: number, now: number, fixed: { clear: number; twinkle: number } | null = null) {
  makeStars();
  const s = stars!.layers[i];
  const tw = Math.min(1, CONFIG.sky.layers[i].twinkle * (fixed ? fixed.twinkle : 1));
  const cx = fw / 2;
  const cy = fh / 2;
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
    if (sx < -3 * P || sy < -3 * P || sx > fw + 3 * P || sy > fh + 3 * P) continue;
    // (3 more: the biggest star reaches that far from its middle.)
    if (fixed && Math.hypot(sx - cx, sy - cy) < fixed.clear + 3 * P) continue;
    const twinkle = 1 - tw + tw * (0.5 + 0.5 * Math.sin(now * s[j + 5] + s[j + 6]));
    ctx.globalAlpha = alpha * s[j + 3] * twinkle;
    ctx.fillStyle = TINTS[s[j + 7]];
    const left = sx - P / 2;
    const top = sy - P / 2;
    drawStar(ctx, fixed ? Math.round(left) : left, fixed ? Math.round(top) : top, s[j + 4], P);
  }
}

/** Screen pixels per sky pixel. */
export function skyPixel() {
  return Math.max(1, Math.round(CONFIG.sky.pixel));
}

/**
 * Gets ready to draw a picture made of sky pixels (P screen pixels each) at a spot between two
 * pixels: blended when each is one pixel of the frame or less, so it glides; left sharp when
 * they're bigger (blending would blur them).
 */
export function glideSkyPixels(ctx: CanvasRenderingContext2D, P: number) {
  ctx.imageSmoothingEnabled = ctx.getTransform().a * P <= 1.01;
}

/** Lens: frame pixels per unit of distance at depth 1, so the wider side shows fieldOfView degrees. */
export function focalLength(fw: number, fh: number) {
  const half = (CONFIG.sky.fieldOfView * Math.PI) / 360;
  return Math.max(fw, fh) / 2 / Math.tan(half);
}

/** A star of 1 sky pixel, a 2 x 2 square, or a small cross for 3 (P: screen pixels per sky pixel). */
function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, P: number) {
  if (size <= 1) ctx.fillRect(x, y, P, P);
  else if (size === 2) ctx.fillRect(x, y, 2 * P, 2 * P);
  else {
    ctx.fillRect(x - P, y, 3 * P, P);
    ctx.fillRect(x, y - P, P, 3 * P);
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

/** The galaxies: small pixel ovals in three shades (bright middle, then fainter outward). */
function drawGalaxies(ctx: CanvasRenderingContext2D, cx: number, cy: number, f: number, P: number, yaw: number, pitch: number, alpha: number) {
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
      data[o + 4] = 0.3 + rand() * 0.5;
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
    // (In sky pixels, between two of them as well: see the top of this file.)
    const gx = (cx + (f * x) / z) / P - 0.5;
    const gy = (cy - (f * y) / z) / P - 0.5;
    const half = g[o + 3] / 2;
    const width = g[o + 4];
    const ca = Math.cos(g[o + 5]);
    const sa = Math.sin(g[o + 5]);
    const b = g[o + 6] * sky.galaxyBrightness;
    ctx.fillStyle = g[o + 7] ? '#ffe2c4' : '#c8d6ff';
    const reach = Math.ceil(half);
    for (let j = -reach; j <= reach; j++)
      for (let i = -reach; i <= reach; i++) {
        // How far out this pixel is in the galaxy's own oval (1 = its edge).
        const a = (i * ca + j * sa) / half;
        const c = (-i * sa + j * ca) / (half * width);
        const d = Math.sqrt(a * a + c * c);
        if (d > 1) continue;
        ctx.globalAlpha = alpha * b * (d < 0.35 ? 1 : d < 0.7 ? 0.5 : 0.22);
        ctx.fillRect((gx + i) * P, (gy + j) * P, P, P);
      }
  }
}

// ---------- The nebula ----------

/** Sky pixels the nebula's picture reaches past each edge of the screen, so it can slide without a gap (further than this, its edge is stretched). */
const MARGIN = 24;
/** Slid further than this (sky pixels), it's bent as the lens bends the sky, in this many pieces across and down. */
const BEND_FROM = 1.5;
const PIECES = [24, 14] as const;
/** How fast the sky is turning, and how long a painting takes to come back (milliseconds): to paint it where the sky will be by then. */
const motion = { at: 0, yaw: 0, pitch: 0, yawSpeed: 0, pitchSpeed: 0, took: 30 };

function drawNebula(ctx: CanvasRenderingContext2D, fw: number, fh: number, f: number, P: number, yaw: number, pitch: number) {
  const neb = CONFIG.sky.nebula;
  if (!fields) {
    // (Still being made: plain space until it arrives.)
    ctx.fillStyle = neb.space;
    ctx.fillRect(0, 0, fw, fh);
    return;
  }
  const bw = Math.max(1, Math.ceil(fw / P)) + 2 * MARGIN;
  const bh = Math.max(1, Math.ceil(fh / P)) + 2 * MARGIN;
  const key = `${bw}x${bh}|${f}|${P}`;
  usedNebula();
  if (!nebulaView || nebulaView.key !== key) {
    const canvas = nebulaView?.canvas ?? document.createElement('canvas');
    canvas.width = bw;
    canvas.height = bh;
    const c = canvas.getContext('2d')!;
    nebulaView = { key, drawnKey: '', painting: null, yaw: 0, pitch: 0, canvas, ctx: c, img: c.createImageData(bw, bh) };
  }
  const v = nebulaView;
  const now = performance.now();
  const since = now - motion.at;
  // (Only a quick turn is worth looking ahead for: more than a sky pixel since the last frame.)
  const quick = since > 0 && since < 120 && Math.max(Math.abs(yaw - motion.yaw), Math.abs(pitch - motion.pitch)) * f > P;
  if (since > 0) Object.assign(motion, { at: now, yaw, pitch, yawSpeed: quick ? (yaw - motion.yaw) / since : 0, pitchSpeed: quick ? (pitch - motion.pitch) / since : 0 });
  // (Right halfway through the time it will be shown.)
  const ahead = motion.took * 1.5;
  const yawThen = yaw + motion.yawSpeed * ahead;
  const pitchThen = pitch + motion.pitchSpeed * ahead;
  // Tipped in whole steps of about a sky pixel (so it isn't worked out again for tiny changes).
  const step = P / f;
  const pitchQ = Math.round(pitchThen / step) * step;
  // Turned in whole steps of a sky pixel, so it's worked out again less often (slid in between, below).
  const texelsPerPixel = (step / (2 * Math.PI)) * NEB_W;
  const shift = Math.round((yawThen / (2 * Math.PI)) * NEB_W / texelsPerPixel) * texelsPerPixel;
  const palette = nebulaPalette();
  const want = `${key}|${pitchQ.toFixed(5)}|${shift.toFixed(2)}|${palette.key}|${fieldsVersion}`;
  // Painted in the background, one at a time; the newest view is asked for when the last arrives.
  if (v.drawnKey !== want && v.painting === null) {
    v.painting = want;
    const look = { gasRange: [neb.gasRange[0], neb.gasRange[1]] as [number, number], gasShades: neb.gas.shades, dustShades: neb.dust.shades, hotFrom: [neb.hotFrom[0], neb.hotFrom[1]] as [number, number] };
    void nebulaPaintJob({ bw, bh, fw: fw + 2 * MARGIN * P, fh: fh + 2 * MARGIN * P, f, P, pitch: pitchQ, shift, colours: palette.colours, look }, fields, fieldsVersion).then((px) => {
      v.painting = null;
      motion.took += (Math.min(200, performance.now() - now) - motion.took) * 0.3;
      // (Thrown away if the screen changed size meanwhile.)
      if (nebulaView !== v || px.length !== bw * bh) return;
      new Uint32Array(v.img.data.buffer).set(px);
      v.ctx.putImageData(v.img, 0, 0);
      v.drawnKey = want;
      v.yaw = (shift / NEB_W) * 2 * Math.PI;
      v.pitch = pitchQ;
    });
  }
  if (!v.drawnKey) {
    // (The first one isn't ready yet: plain space for a moment.)
    ctx.fillStyle = neb.space;
    ctx.fillRect(0, 0, fw, fh);
    return;
  }
  // Slid by how far the sky has turned since that picture, so it moves smoothly between them.
  const dx = -(yaw - v.yaw) * Math.cos(pitch) * f;
  const dy = (pitch - v.pitch) * f;
  if (Math.hypot(dx, dy) > BEND_FROM * P) return bendNebula(ctx, v, fw, fh, f, P, yaw, pitch);
  glideSkyPixels(ctx, P);
  ctx.drawImage(v.canvas, 0, 0, bw, bh, dx - MARGIN * P, dy - MARGIN * P, bw * P, bh * P);
}

/**
 * The nebula's picture, moved to how the sky is turned now. Toward the screen's edges the lens makes the sky move faster (up to
 * twice as fast), so it's drawn in pieces, each where its own bit of sky is: the next picture then fits without a jump.
 */
function bendNebula(ctx: CanvasRenderingContext2D, v: NonNullable<typeof nebulaView>, fw: number, fh: number, f: number, P: number, yaw: number, pitch: number) {
  const [nx, ny] = PIECES;
  const { width: bw, height: bh } = v.canvas;
  const [cy, sy] = [Math.cos(yaw - v.yaw), Math.sin(yaw - v.yaw)];
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const [cv, sv] = [Math.cos(v.pitch), Math.sin(v.pitch)];
  const edge = (n: number, of: number, size: number) => Math.round((n / of) * size);
  // Where each corner of the pieces is now, in frame pixels.
  const at: { x: number; y: number }[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      // Its direction when the picture was painted, turned back to the sky, then to now.
      const X = ((edge(i, nx, bw) - MARGIN) * P - fw / 2) / f;
      const Y = -((edge(j, ny, bh) - MARGIN) * P - fh / 2) / f;
      const y0 = Y * cv + sv;
      const z0 = cv - Y * sv;
      const x = X * cy - z0 * sy;
      const z1 = X * sy + z0 * cy;
      const z = Math.max(0.1, y0 * sp + z1 * cp);
      at.push({ x: fw / 2 + (f * x) / z, y: fh / 2 - (f * (y0 * cp - z1 * sp)) / z });
    }
  // (On whole sky pixels, so no seams show between them.)
  const whole = (a: number) => Math.round(a / P) * P;
  ctx.imageSmoothingEnabled = false;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      const [a, b, c, d] = [at[k], at[k + 1], at[k + nx + 1], at[k + nx + 2]];
      // (The outermost pieces reach the screen's edge, however far it has turned.)
      const x0 = i === 0 ? Math.min(0, whole((a.x + c.x) / 2)) : whole((a.x + c.x) / 2);
      const x1 = i === nx - 1 ? Math.max(fw, whole((b.x + d.x) / 2)) : whole((b.x + d.x) / 2);
      const y0 = j === 0 ? Math.min(0, whole((a.y + b.y) / 2)) : whole((a.y + b.y) / 2);
      const y1 = j === ny - 1 ? Math.max(fh, whole((c.y + d.y) / 2)) : whole((c.y + d.y) / 2);
      if (x1 <= 0 || y1 <= 0 || x0 >= fw || y0 >= fh || x1 <= x0 || y1 <= y0) continue;
      const [sx, sy0] = [edge(i, nx, bw), edge(j, ny, bh)];
      ctx.drawImage(v.canvas, sx, sy0, edge(i + 1, nx, bw) - sx, edge(j + 1, ny, bh) - sy0, x0, y0, x1 - x0, y1 - y0);
    }
}

/**
 * A colour's shades, darkest first and the colour itself last: `darkest` is how bright the
 * first is (a share of the colour), and they brighten slowly at first, then faster (like the
 * hand-picked shades they replaced).
 */
function shadesOf(hex: string, shades: number, darkest: number): string[] {
  const n = Math.max(1, Math.round(shades));
  const c = parseInt(hex.replace('#', ''), 16);
  const rgb = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 1 : k / (n - 1);
    const f = darkest + (1 - darkest) * t ** 1.5;
    out.push('#' + rgb.map((v) => Math.round(v * f).toString(16).padStart(2, '0')).join(''));
  }
  return out;
}

let paletteCache: { key: string; colours: Uint32Array } | null = null;
/** The nebula's colours, ready to write as pixels: space, the gas, the dust, the glow (at CONFIG.sky.nebula.brightness). */
function nebulaPalette() {
  const neb = CONFIG.sky.nebula;
  const gas = shadesOf(neb.gas.color, neb.gas.shades, neb.gas.darkest);
  const dust = shadesOf(neb.dust.color, neb.dust.shades, neb.dust.darkest);
  const list = [neb.space, ...gas, ...dust, ...neb.hot];
  // (The two glow colours must be there for the lookup in paintNebula.)
  while (list.length < 1 + gas.length + dust.length + 2) list.push(neb.space);
  const key = `${list.join(',')}|${neb.brightness}`;
  if (paletteCache?.key === key) return paletteCache;
  const colours = new Uint32Array(list.length);
  list.forEach((hex, i) => {
    const n = parseInt(hex.replace('#', ''), 16);
    const k = Math.max(0, neb.brightness);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
    const b = Math.min(255, Math.round((n & 255) * k));
    colours[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  });
  paletteCache = { key, colours };
  return paletteCache;
}
