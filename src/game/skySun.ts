// The sun, seen from space (the globe and the zoom to it). It's part of the sky (sky.ts), but
// it always turns at the camera's full speed (never slowed for depth), so it always agrees with
// the lit side of the planet. It sits over the equator, in line with the day and night rules
// (sun.ts): the camera's angle round from it is the same angle as from the noon column.
//
// Drawn in pixel art, in sky pixels: a strong glow in bands of light behind the disc (the art
// sky.sun), and small flares rising off its edge and curling as they fade. With the planet in
// front, the planet hides them, and its edge lights up instead: a lit rim on the sun's side,
// all the way round when the sun is right behind it (an eclipse). When the sun is just out of
// view, a soft light comes in from that edge of the screen.

import type { Frame } from '../engine/assets';
import { CONFIG } from './config';
import { ballTurn, focalLength, glideSkyPixels, skyPixel, type SkyTurn } from './sky';

/** The sun's direction from the camera, 1 long: X right, Y up, Z ahead (into the screen; below 0 = behind the camera). */
export function sunInCamera(turn: SkyTurn) {
  // The sun is the sky's point (0, 0, -1), turned like a sky ball at full speed (see sky.ts).
  const { yaw, pitch } = ballTurn(turn, 1);
  const c = Math.cos(yaw);
  return { X: Math.sin(yaw), Y: c * Math.sin(pitch), Z: -c * Math.cos(pitch) };
}

/** Where the sun's middle is on screen (frame pixels; can be past the edges), or null when it's behind the camera. */
export function sunOnScreen(turn: SkyTurn, fw: number, fh: number) {
  const s = sunInCamera(turn);
  if (s.Z <= 0.05) return null;
  const f = focalLength(fw, fh);
  return { x: fw / 2 + (f * s.X) / s.Z, y: fh / 2 - (f * s.Y) / s.Z };
}

/** Small flares: when each started (seconds), how long it lasts, where on the edge (angle), how fast it rises, how it curls. */
interface Flare {
  born: number;
  life: number;
  angle: number;
  speed: number;
  curl: number;
}
const flares: Flare[] = [];
let lastFlareTime = 0;
let flareDue = 0;

/** The glow, made once (per setting) in sky pixels: one colour, in bands of strength. */
let glowPic: { key: string; canvas: HTMLCanvasElement } | null = null;

/** The sun with its glow and flares (drawn after the sky, before the planet, which hides it). `frame`: the sun's art. `activity`: 0 calm ... 1 the height of a burst (CONFIG.aurora.burst). */
export function drawSun(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, alpha: number, frame: Frame | null, activity = 0, disc = 1) {
  const s = sunInCamera(turn);
  const now = performance.now() / 1000;
  updateFlares(now, activity * CONFIG.aurora.burst.particles);
  if (s.Z <= 0.05) return;
  const P = skyPixel();
  const f = focalLength(fw, fh);
  // Where it is, in sky pixels (between two of them as well, so it glides: see sky.ts).
  const gx = (fw / 2 + (f * s.X) / s.Z) / P - 0.5;
  const gy = (fh / 2 - (f * s.Y) / s.Z) / P - 0.5;
  const size = Math.max(0.1, CONFIG.sun.size);
  const glow = glowPicture();
  const reach = glow.width / 2;
  const bw = fw / P;
  const bh = fh / P;
  if (gx < -reach || gy < -reach || gx > bw + reach || gy > bh + reach) return;

  ctx.save();
  glideSkyPixels(ctx, P);
  // The glow, added as light.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const half = Math.floor(glow.width / 2);
  // (Swelling in a burst, by whole sky pixels, and a little brighter.)
  const burst = activity * CONFIG.aurora.burst.glow;
  const more = Math.round(half * 0.35 * burst);
  const wide = (glow.width + more * 2) * P;
  ctx.drawImage(glow, (gx - half - more) * P, (gy - half - more) * P, wide, wide);
  if (burst > 0.02) {
    ctx.globalAlpha = alpha * Math.min(1, burst * 0.5);
    ctx.drawImage(glow, (gx - half - more) * P, (gy - half - more) * P, wide, wide);
  }
  ctx.globalAlpha = alpha * disc;
  // The disc (its pixels enlarged, `size` sky pixels each), colour-shifted.
  ctx.globalCompositeOperation = 'source-over';
  const radius = (frame ? frame.w / 2 : 8) * size;
  if (frame) {
    const w = Math.round(frame.w * size);
    const h = Math.round(frame.h * size);
    const fx = gx - Math.floor(w / 2);
    const fy = gy - Math.floor(h / 2);
    ctx.drawImage(tintedSun(frame, w, h), fx * P, fy * P, w * P, h * P);
  }
  // The flares: rising off the edge, curling, cooling from pale yellow to red as they fade.
  const cfg = CONFIG.sun.flares;
  const colours = cfg.colors.map((c) => shiftHex(c, CONFIG.sun.hue));
  for (const fl of flares) {
    const age = now - fl.born;
    const k = age / fl.life;
    if (k < 0 || k >= 1) continue;
    const dist = radius + fl.speed * age;
    const a = fl.angle + fl.curl * age;
    const x = gx + Math.round(Math.cos(a) * dist);
    const y = gy + Math.round(Math.sin(a) * dist);
    ctx.globalAlpha = alpha * (1 - k) * (k < 0.15 ? k / 0.15 : 1);
    ctx.fillStyle = colours[Math.min(colours.length - 1, Math.floor(k * colours.length))];
    ctx.fillRect(x * P, y * P, P, P);
  }
  ctx.restore();
}

/**
 * How much of the sun's disc is drawn sharp (drawSunDisc) instead of with the sky: all of it in open space, none where the air round the
 * planet lies over it, out to `air` times its radius. Frame pixels.
 */
export function sunSharpness(turn: SkyTurn, fw: number, fh: number, globe: { cx: number; cy: number; r: number }, air: number, frame: Frame | null) {
  const at = sunOnScreen(turn, fw, fh);
  if (!at || !frame) return 0;
  const clear = Math.hypot(at.x - globe.cx, at.y - globe.cy) - (frame.w / 2) * Math.max(0.1, CONFIG.sun.size) * skyPixel() - globe.r * air;
  return Math.min(1, Math.max(0, clear / (globe.r * 0.06)));
}

/**
 * The sun's disc at the screen's full sharpness, on whole screen pixels. With the sky it would lie between two of its larger pixels most of
 * the time, which blurs it. sw, sh: the canvas; fw: how wide the sky's frame is.
 */
export function drawSunDisc(ctx: CanvasRenderingContext2D, sw: number, sh: number, fw: number, turn: SkyTurn, alpha: number, frame: Frame) {
  const at = sunOnScreen(turn, sw, sh);
  if (!at) return;
  const size = Math.max(0.1, CONFIG.sun.size);
  const [w, h] = [Math.round(frame.w * size), Math.round(frame.h * size)];
  const p = Math.max(1, Math.round((skyPixel() * sw) / fw));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tintedSun(frame, w, h), Math.round(at.x - (w * p) / 2), Math.round(at.y - (h * p) / 2), w * p, h * p);
  ctx.restore();
}

/** Starts new flares, many more and faster ones in a burst (wild: 0 none), and forgets finished ones (they keep going even while the sun is out of view). */
function updateFlares(now: number, wild: number) {
  const cfg = CONFIG.sun.flares;
  // (After a long pause, don't start a burst of them at once.)
  const dt = Math.min(0.25, Math.max(0, now - lastFlareTime));
  lastFlareTime = now;
  flareDue += dt * (cfg.perSecond + wild * 90);
  while (flareDue >= 1) {
    flareDue -= 1;
    if (flares.length >= cfg.most + wild * 400) continue;
    const r = Math.random;
    flares.push({
      born: now,
      life: cfg.life[0] + r() * (cfg.life[1] - cfg.life[0]) + wild,
      angle: r() * Math.PI * 2,
      speed: (cfg.speed[0] + r() * (cfg.speed[1] - cfg.speed[0])) * (1 + wild * 2.5 * r()),
      curl: (r() * 2 - 1) * cfg.curl,
    });
  }
  for (let i = flares.length - 1; i >= 0; i--) if (now - flares[i].born >= flares[i].life) flares.splice(i, 1);
}

/** Makes the sun's glow beforehand, so its first frame doesn't have to. */
export const getSunReady = () => void glowPicture();

/** The glow picture: one pixel per sky pixel, its strength in `bands` steps (pixel art, no smooth fade). */
function glowPicture() {
  const g = CONFIG.sun.glow;
  const key = `${g.radius}|${g.strength}|${g.falloff}|${g.bands}|${g.color}|${CONFIG.sun.size}|${CONFIG.sun.hue}`;
  if (glowPic && glowPic.key === key) return glowPic.canvas;
  // (Bigger with the sun.)
  const R = Math.max(1, Math.round(g.radius * Math.max(0.1, CONFIG.sun.size)));
  const size = R * 2 + 1;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d')!;
  const img = c.createImageData(size, size);
  const n = parseInt(shiftHex(g.color, CONFIG.sun.hue).replace('#', ''), 16);
  const bands = Math.max(1, Math.round(g.bands));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - R, y - R) / R;
      if (d >= 1) continue;
      const level = Math.ceil((1 - d) ** g.falloff * bands) / bands;
      const o = (y * size + x) * 4;
      img.data[o] = (n >> 16) & 255;
      img.data[o + 1] = (n >> 8) & 255;
      img.data[o + 2] = n & 255;
      img.data[o + 3] = Math.round(255 * Math.min(1, g.strength * level));
    }
  c.putImageData(img, 0, 0);
  glowPic = { key, canvas };
  return canvas;
}

/**
 * Sunlight over the picture (drawn after the planet): its edge lit on the sun's side (`rim`:
 * how much, 0 to 1, e.g. while the planet is still forming in the zoom), the sun's glow over the
 * planet once the sun's middle is clear of its edge (glowOverFade), and light coming in from the
 * edge of the screen when the sun is just out of view.
 */
export function drawSunlight(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, globe: { cx: number; cy: number; r: number }, rim: number, alpha: number) {
  const s = sunInCamera(turn);
  const sun = CONFIG.sun;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // The lit edge. Toward the sun's side on screen, stronger the further behind the planet it
  // is; with the sun right behind, a ring all the way round.
  const side = Math.hypot(s.X, s.Y);
  const behind = Math.max(0, s.Z);
  const width = Math.max(1, sun.rim.width) * skyPixel();
  const r = globe.r + width / 2;
  // (The sun's light: shifted with it, sun.hue.)
  const colour = rgbOf(shiftHex(sun.rim.color, sun.hue));
  const lit = sun.rim.strength * rim * alpha;
  if (lit > 0.005) {
    ctx.lineWidth = width;
    if (side > 0.001) {
      const dx = s.X / side;
      const dy = -s.Y / side;
      const grad = ctx.createLinearGradient(globe.cx - dx * r, globe.cy - dy * r, globe.cx + dx * r, globe.cy + dy * r);
      const a = lit * (0.3 + 0.7 * behind) * Math.min(1, side * 2);
      grad.addColorStop(0, `rgba(${colour},0)`);
      grad.addColorStop(0.45, `rgba(${colour},0)`);
      grad.addColorStop(1, `rgba(${colour},${a})`);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.arc(globe.cx, globe.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const ring = lit * behind ** 8;
    if (ring > 0.005) {
      ctx.strokeStyle = `rgba(${colour},${ring})`;
      ctx.beginPath();
      ctx.arc(globe.cx, globe.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // The sun's glow over the planet, once its middle is clear of the edge (only over the planet:
  // past the edge, the glow drawn behind it already shows).
  if (s.Z > 0.05) {
    const P = skyPixel();
    const f0 = focalLength(fw, fh);
    const gx = (fw / 2 + (f0 * s.X) / s.Z) / P - 0.5;
    const gy = (fh / 2 - (f0 * s.Y) / s.Z) / P - 0.5;
    const past = (Math.hypot(gx * P - globe.cx, gy * P - globe.cy) - globe.r) / (fh / 1080);
    const t = Math.min(1, Math.max(0, past / Math.max(1, sun.glowOverFade)));
    const k = t * t * (3 - 2 * t) * alpha;
    if (k > 0.005) {
      const glow = glowPicture();
      const half = Math.floor(glow.width / 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(globe.cx, globe.cy, globe.r, 0, Math.PI * 2);
      ctx.clip();
      glideSkyPixels(ctx, P);
      ctx.globalAlpha = k;
      ctx.drawImage(glow, (gx - half) * P, (gy - half) * P, glow.width * P, glow.height * P);
      ctx.restore();
    }
  }

  // Light from the screen's edge, when the sun is just past it.
  const edge = sun.edgeGlow;
  const f = focalLength(fw, fh);
  if (side > 0.001 && edge.strength > 0) {
    const dx = s.X / side;
    const dy = -s.Y / side;
    // How far it is from the middle of the view, and how far the screen's edge is that way (both as angles).
    const toEdge = Math.min(fw / 2 / Math.max(1e-6, Math.abs(dx)), fh / 2 / Math.max(1e-6, Math.abs(dy)));
    const edgeAngle = Math.atan(toEdge / f);
    const angle = Math.acos(Math.max(-1, Math.min(1, s.Z)));
    const past = ((angle - edgeAngle) * 180) / Math.PI;
    const k = past <= 0 ? 0 : edge.strength * Math.max(0, 1 - past / edge.reach) * alpha;
    if (k > 0.005) {
      const ex = fw / 2 + dx * toEdge;
      const ey = fh / 2 + dy * toEdge;
      const radius = 0.7 * Math.max(fw, fh);
      const glow = ctx.createRadialGradient(ex, ey, 0, ex, ey, radius);
      const ec = rgbOf(shiftHex(edge.color, sun.hue));
      // In bands, like the sun's own glow (two stops at each step make a sharp edge).
      const bands = Math.max(1, Math.round(sun.glow.bands));
      for (let i = 0; i < bands; i++) {
        const a = k * (1 - i / bands) ** 2;
        glow.addColorStop(i / bands, `rgba(${ec},${a})`);
        glow.addColorStop(Math.min(1, (i + 1) / bands - 0.0001), `rgba(${ec},${a})`);
      }
      glow.addColorStop(1, `rgba(${ec},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, fw, fh);
    }
  }
  ctx.restore();
}

/** The sun's picture enlarged to w x h sky pixels, with its colours shifted by CONFIG.sun.hue (made again when any of them changes). */
let tinted: { frame: Frame; hue: number; canvas: HTMLCanvasElement } | null = null;
function tintedSun(frame: Frame, w: number, h: number): HTMLCanvasElement {
  const hue = CONFIG.sun.hue;
  if (tinted && tinted.frame === frame && tinted.hue === hue && tinted.canvas.width === w && tinted.canvas.height === h) return tinted.canvas;
  const canvas = tinted?.canvas ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(frame.image, frame.sx, frame.sy, frame.w, frame.h, 0, 0, w, h);
  if (hue % 360 !== 0) {
    const img = c.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) [d[i], d[i + 1], d[i + 2]] = shiftRgb(d[i], d[i + 1], d[i + 2], hue);
    c.putImageData(img, 0, 0);
  }
  tinted = { frame, hue, canvas };
  return canvas;
}

/** A colour turned `deg` degrees round the colour wheel (its hue), as light or dark and as strong as before. */
export function shiftRgb(r: number, g: number, b: number, deg: number): [number, number, number] {
  if (deg % 360 === 0) return [r, g, b];
  // To hue, saturation and lightness, turn the hue, and back.
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [r, g, b];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = (((h * 60 + deg) % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const part = (t: number) => {
    t = ((t % 1) + 1) % 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255);
  };
  return [part(h + 1 / 3), part(h), part(h - 1 / 3)];
}

/** A #rrggbb colour turned `deg` degrees round the colour wheel. */
function shiftHex(hex: string, deg: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = shiftRgb((n >> 16) & 255, (n >> 8) & 255, n & 255, deg);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function rgbOf(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
