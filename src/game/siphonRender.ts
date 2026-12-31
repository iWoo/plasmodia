// The Thermal Siphon's laser, each time it fires (world.ts updateShot): a bolt of heat that leaves its opening and fades as it rises
// into space, then three jets of steam between its legs as it cools down. From orbit, the bolts shoot straight out from the planet.
// The close-up pictures are painted once and kept, so each is one copy a frame. Only looks. CONFIG.siphonBeam.

import type { Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { defOf, type Building, type World } from './world';

const cfg = CONFIG.siphonBeam;
/** The width of a bolt's picture: 2 pixels of bright middle, and 2 of glow on each side. */
const WIDE = 6;
const STEAM_STEPS = Math.ceil(cfg.steam.seconds * cfg.fps);
/** How long a shot shows, close up (seconds). */
const LASTS = Math.max(cfg.steps / cfg.fps, cfg.steam.after + cfg.steam.seconds);

/** The siphons on screen when the last frame was drawn. */
let shown: Building[] = [];

/** Seconds since a siphon's last shot (-1: longer ago than `lasts`). */
function sinceShot(w: World, b: Building, lasts: number): number {
  const age = b.firedAt === undefined ? -1 : w.time - b.firedAt;
  return age >= 0 && age < lasts ? age : -1;
}

/** Changes while a shot shows (so the frame is drawn again): for Game.ts's frameSignature. */
export function siphonSignature(w: World): string {
  return shown.map((b) => Math.floor(sinceShot(w, b, LASTS) * cfg.fps)).join();
}

/** Pictures side by side in one, painted by `paint`: a sprite whose time is the number of the picture. */
function strip(count: number, w: number, h: number, anchorX: number, anchorY: number, paint: (ctx: CanvasRenderingContext2D, i: number) => void): Sprite {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.canvas.width = w * count;
  ctx.canvas.height = h;
  for (let i = 0; i < count; i++) {
    ctx.setTransform(1, 0, 0, 1, i * w, 0);
    paint(ctx, i);
  }
  return { frames: Array.from({ length: count }, (_, i) => ({ image: ctx.canvas, sx: i * w, sy: 0, w, h })), fps: 1, loop: false, anchorX, anchorY };
}

/** The bolt: it leaves the opening (at the bottom), climbs, and fades with height. */
function paintBolt(ctx: CanvasRenderingContext2D, i: number) {
  const { steps, length, bolt, colors } = cfg;
  const head = ((i + 1) / steps) * (1 + bolt);
  for (let y = 0; y < length; y++) {
    const up = y / length;
    if (up > head || up < head - bolt) continue;
    const solid = (1 - up) ** 1.5;
    // (From the glow at the edges to the bright middle.)
    [colors[2], colors[1], colors[0]].forEach((color, k) => {
      ctx.globalAlpha = solid * [0.3, 0.7, 1][k];
      ctx.fillStyle = color;
      ctx.fillRect(k, length - 1 - y, WIDE - k * 2, 1);
    });
  }
}

/** The room round the opening that the steam needs. */
const STEAM_ROOM = cfg.steam.to + cfg.steam.size[1];
/** A number from 0 to 1 that's always the same for the same puff. */
const luck = (n: number) => (((Math.sin(n * 127.1) * 43758.5453) % 1) + 1) % 1;

/** The steam: three jets, up and to the two lower sides, between the legs. It bursts out, slows, spreads and fades. */
function paintSteam(ctx: CanvasRenderingContext2D, i: number) {
  const { from, to, blast, puffs, size, alpha, color } = cfg.steam;
  const t = (i + 0.5) / STEAM_STEPS;
  ctx.fillStyle = color;
  for (let n = 0; n < puffs; n++) {
    const born = (n / puffs) * blast;
    const age = (t - born) / (1 - blast);
    if (age <= 0 || age >= 1) continue;
    // (Fast at first, then slowing: high pressure.)
    const far = from + (to - from) * (1 - (1 - age) ** 3) * (0.75 + 0.25 * luck(n));
    const aside = (luck(n + 50) - 0.5) * (far - from) * 0.32;
    const px = Math.max(1, Math.round(size[0] + (size[1] - size[0]) * age));
    ctx.globalAlpha = alpha * (1 - age) ** 1.4;
    for (const side of [0, 1, -1]) {
      // (The right jet is the left one's mirror image.)
      const a = side ? Math.PI / 6 : -Math.PI / 2;
      const x = (Math.cos(a) * far - Math.sin(a) * aside) * (side || 1);
      const y = Math.sin(a) * far + Math.cos(a) * aside;
      const left = Math.round(STEAM_ROOM + x - px / 2);
      const top = Math.round(STEAM_ROOM + y - px / 2);
      // (A square without its corners.)
      if (px < 4) ctx.fillRect(left, top, px, px);
      else {
        ctx.fillRect(left + 1, top, px - 2, 1);
        ctx.fillRect(left, top + 1, px, px - 2);
        ctx.fillRect(left + 1, top + px - 1, px - 2, 1);
      }
    }
  }
}

let bolt: Sprite | null = null;
let steam: Sprite | null = null;

/** Draws one part of the shots of the siphons on screen. */
function drawPart(r: PixelRenderer, w: World, onScreen: { b: Building; off: number }[], after: number, count: number, picture: () => Sprite, below: number) {
  const ts = CONFIG.map.tileSize;
  const [ox, oy] = cfg.opening;
  for (const { b, off } of onScreen) {
    if (!defOf(b.type).shot) continue;
    const age = sinceShot(w, b, LASTS);
    const step = age < after ? -1 : Math.floor((age - after) * cfg.fps);
    if (step >= 0 && step < count) r.drawSprite(picture(), b.tx * ts + off + ox, b.ty * ts + oy + below, 0, step);
  }
}

/** The steam of the siphons on screen, with the rest of the steam (`small`: zoomed out too far to see any of this). */
export function drawSiphonSteam(r: PixelRenderer, w: World, onScreen: { b: Building; off: number }[], small: boolean) {
  shown = small ? [] : [...new Set(onScreen.map(({ b }) => b).filter((b) => defOf(b.type).shot))];
  if (small) return;
  const room = STEAM_ROOM * 2;
  drawPart(r, w, onScreen, cfg.steam.after, STEAM_STEPS, () => (steam ??= strip(STEAM_STEPS, room, room, STEAM_ROOM, STEAM_ROOM, paintSteam)), 0);
}

/** Their bolts, over the night. */
export function drawSiphonBolts(r: PixelRenderer, w: World, onScreen: { b: Building; off: number }[], small: boolean) {
  if (!small) drawPart(r, w, onScreen, 0, cfg.steps, () => (bolt ??= strip(cfg.steps, WIDE, cfg.length, WIDE / 2, cfg.length, paintBolt)), 2);
}

// ---------- From orbit ----------

/** The siphons whose bolts show from orbit now. */
export const orbitShots = (w: World): Building[] => w.buildings.filter((b) => sinceShot(w, b, cfg.orbit.seconds) >= 0);

/**
 * Their bolts, straight out from the planet. `at`: where a spot over a building is in the picture, so many planet radiuses from the
 * planet's middle, and whether it's on the side facing you. `px`: the size of an art pixel. `planet`: hides what's behind it.
 */
export function drawOrbitShots(ctx: CanvasRenderingContext2D, w: World, shots: Building[], at: (b: Building, out: number) => { x: number; y: number; z: number }, px: number, planet: { x: number; y: number; r: number }) {
  const { seconds, height, squares, size } = cfg.orbit;
  const wide = Math.max(1, Math.round(px * size));
  ctx.save();
  for (const b of shots) {
    const head = (sinceShot(w, b, seconds) / seconds) * (1 + cfg.bolt);
    const ground = at(b, 1);
    const top = at(b, 1 + height);
    for (let i = squares; i >= 0; i--) {
      const up = i / squares;
      if (up > head || up < head - cfg.bolt) continue;
      const x = ground.x + (top.x - ground.x) * up;
      const y = ground.y + (top.y - ground.y) * up;
      // (Round the back: only what sticks out past the planet's edge.)
      if (ground.z <= 0 && Math.hypot(x - planet.x, y - planet.y) < planet.r) continue;
      const solid = (1 - up) ** 1.2;
      for (const [color, k, alpha] of [[cfg.colors[2], 3, 0.3], [cfg.colors[0], 1, 1]] as const) {
        ctx.globalAlpha = solid * alpha;
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x - (wide * k) / 2), Math.round(y - (wide * k) / 2), wide * k, wide * k);
      }
    }
  }
  ctx.restore();
}
