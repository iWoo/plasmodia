// The Thermal Siphon's laser, each time it fires (world.ts updateShot): a steady beam from its opening out into space, in true
// perspective (away from the middle of the view, widening toward you), and its light on the ground around it. Then three jets of steam from the ports between its legs as it cools down. Higher tiers have a
// wider, brighter beam. A beam is four plain shapes, and the glow and steam are painted once and kept, so many can fire at once.
// Only looks. CONFIG.siphonBeam.

import type { Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { defOf, type Building, type World } from './world';

const cfg = CONFIG.siphonBeam;
const STEAM_STEPS = Math.ceil(cfg.steam.seconds * cfg.steam.fps);
/** How long the beam shows (seconds), and all of a shot. */
const BEAM_LASTS = cfg.seconds.open + cfg.seconds.on + cfg.seconds.close;
const LASTS = Math.max(BEAM_LASTS, cfg.steam.after + cfg.steam.seconds);

/** The siphons that could show something when the last frame was drawn. */
let shown: Building[] = [];

/** Seconds since a siphon's last shot (-1: longer ago than `lasts`). */
function sinceShot(w: World, b: Building, lasts: number): number {
  const age = b.firedAt === undefined ? -1 : w.time - b.firedAt;
  return age >= 0 && age < lasts ? age : -1;
}

/** How far open a siphon's beam is: 0 (off) to 1, in steps. */
function openness(w: World, b: Building): number {
  const age = sinceShot(w, b, BEAM_LASTS);
  if (age < 0) return 0;
  const { open, close } = cfg.seconds;
  return Math.ceil(Math.min(1, age / open, (BEAM_LASTS - age) / close) * cfg.steps) / cfg.steps;
}

/** Which picture of the steam shows (-1: none). */
function steamStep(w: World, b: Building): number {
  const age = sinceShot(w, b, LASTS);
  const step = age < cfg.steam.after ? -1 : Math.floor((age - cfg.steam.after) * cfg.steam.fps);
  return step < STEAM_STEPS ? step : -1;
}

/** Changes while a shot changes (so the frame is drawn again): for Game.ts's frameSignature. */
export function siphonSignature(w: World): string {
  return shown.map((b) => `${openness(w, b)}/${steamStep(w, b)}`).join();
}

/** A pair from the config: at tier 1, and how much each tier adds. */
const atTier = ([first, more]: readonly [number, number], tier: number) => first + more * (tier - 1);
const brightness = (b: Building) => Math.min(1, atTier(cfg.bright, b.tier));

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

/** The light on the ground: strongest in the middle, gone at `reach` sectors. */
function paintGlow(ctx: CanvasRenderingContext2D) {
  const r = ctx.canvas.width / 2;
  const light = ctx.createRadialGradient(r, r, 0, r, r, r);
  // (Falls off quickly, then slowly, as light does.)
  for (let i = 0; i <= 10; i++) {
    const far = i / 10;
    light.addColorStop(far, `${cfg.colors[2]}${Math.round(255 * (1 - far) ** 2).toString(16).padStart(2, '0')}`);
  }
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, r * 2, r * 2);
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

let steam: Sprite | null = null;
let glow: Sprite | null = null;
const steamPicture = () => (steam ??= strip(STEAM_STEPS, STEAM_ROOM * 2, STEAM_ROOM * 2, STEAM_ROOM, STEAM_ROOM, paintSteam));
function glowPicture(): Sprite {
  const half = Math.round((cfg.glow.reach * CONFIG.map.tileSize) / cfg.glow.grain);
  return (glow ??= strip(1, half * 2, half * 2, half, half, paintGlow));
}

/** The steam of the siphons on screen, with the rest of the steam (`small`: zoomed out too far to see any of this). */
export function drawSiphonSteam(r: PixelRenderer, w: World, onScreen: { b: Building; off: number }[], small: boolean) {
  if (small) return;
  const ts = CONFIG.map.tileSize;
  const [ox, oy] = cfg.opening;
  for (const { b, off } of onScreen) {
    const step = steamStep(w, b);
    if (step >= 0) r.drawSprite(steamPicture(), b.tx * ts + off + ox, b.ty * ts + oy, 0, step);
  }
}

/** Where a beam leaves the ground in the picture. z: how much that spot faces you (1: straight at you, below 0: round the back). */
export interface BeamSpot {
  x: number;
  y: number;
  z: number;
}

/** What the beams are seen in: the middle of the view, how far the map is curled up (0: flat, 1: a globe), the globe's radius, and the ball's now. */
export interface BeamView {
  x: number;
  y: number;
  g: number;
  globe: number;
  ball: number;
}

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/**
 * One beam, in perspective. On the map you look straight down, so each goes away from the middle of the view and widens toward you.
 * On the globe, one coming toward you widens until it's off the screen, and one going away narrows to a point. `wide`: at the ground (pixels).
 */
function drawBeam(ctx: CanvasRenderingContext2D, view: BeamView, p: BeamSpot, wide: number, open: number, bright: number) {
  const { widest, camera } = cfg.orbit;
  let dx = p.x - view.x;
  let dy = p.y - view.y;
  const out = Math.hypot(dx, dy);
  if (out < 0.01) [dx, dy] = [0, -1];
  // How much wider it gets (times its width at the ground) for each pixel further along. In perspective that's even along the picture.
  const flat = 1 / Math.max(1, out);
  const round = p.z / (Math.max(0.02, out / view.globe) * camera * view.globe);
  const slope = flat + (round - flat) * view.g;
  // (Round the back: only what sticks out past the planet's edge.)
  const from = p.z < 0 ? Math.max(0, view.ball - out) : 0;
  const far = Math.hypot(ctx.canvas.width, ctx.canvas.height) * 1.5;
  // (Going away: it ends where it has no width left.)
  const to = slope < 0 ? Math.min(far, -1 / slope) : far;
  if (to <= from) return;
  const width = wide * open;
  const at = (d: number) => width * Math.min(widest, Math.max(0, 1 + d * slope));
  // (From here on it widens no more.)
  const full = slope > 0 ? Math.min(to, (widest - 1) / slope) : to;
  // Almost straight at you, there's no direction left to see: a round light instead.
  const head = slope > 0 && p.z > 0 ? smooth((width * widest * slope - 1) / 3) : 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(dy, dx));
  for (const layer of cfg.layers) {
    ctx.fillStyle = cfg.colors[layer.color];
    const half = (d: number) => Math.max(1, at(d) * layer.wide) / 2;
    if (head < 1) {
      ctx.globalAlpha = layer.alpha * bright * (1 - head);
      const end = slope < 0 ? 0 : half(to);
      ctx.beginPath();
      ctx.moveTo(from, -half(from));
      ctx.lineTo(full, -half(full));
      ctx.lineTo(to, -end);
      ctx.lineTo(to, end);
      ctx.lineTo(full, half(full));
      ctx.lineTo(from, half(from));
      // (Round at the bottom.)
      if (!from) ctx.arc(0, 0, half(0), Math.PI / 2, (Math.PI * 3) / 2);
      ctx.fill();
    }
    if (head > 0) {
      ctx.globalAlpha = layer.alpha * bright * head;
      ctx.beginPath();
      ctx.arc(0, 0, (width * widest * layer.wide) / 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The beams on the map and the light on the ground, over the night. (A beam goes away from the middle of the view, so one from outside it never shows.) */
export function drawSiphonBeams(r: PixelRenderer, w: World, copies: number[]) {
  const ts = CONFIG.map.tileSize;
  const [ox, oy] = cfg.opening;
  const v = r.view;
  const reach = cfg.glow.reach * ts;
  const on: { b: Building; x: number; y: number; open: number }[] = [];
  shown = [];
  for (const b of w.buildings) {
    if (!defOf(b.type).shot) continue;
    const y = b.ty * ts + oy;
    if (y < v.y - reach || y > v.y + v.h + reach) continue;
    for (const off of copies) {
      const x = b.tx * ts + off + ox;
      if (x < v.x - reach || x > v.x + v.w + reach) continue;
      if (!shown.includes(b)) shown.push(b);
      const open = openness(w, b);
      if (open > 0) on.push({ b, x, y, open });
    }
  }
  if (!on.length) return;
  r.brightening(() => {
    for (const { b, x, y, open } of on.slice(0, cfg.glow.most)) r.drawSprite(glowPicture(), x, y, 0, 0, cfg.glow.alpha * brightness(b) * open, false, cfg.glow.grain);
  });
  r.drawRaw((ctx, fw, fh) => {
    for (const { b, x, y, open } of on) drawBeam(ctx, { x: fw / 2, y: fh / 2, g: 0, globe: 1, ball: 1 }, { ...r.toFrame(x, y), z: 1 }, atTier(cfg.wide, b.tier) * r.worldScale, open, brightness(b));
  });
}

// ---------- While the map curls up, and from orbit ----------

/** The siphons whose beams show from orbit now. (All of them can be seen there, so they all count for the signature.) */
export function orbitShots(w: World): Building[] {
  shown = w.buildings.filter((b) => defOf(b.type).shot);
  return shown.filter((b) => sinceShot(w, b, BEAM_LASTS) >= 0);
}

/**
 * Their beams, straight out from the planet, and the light on the ground. `at`: where a building is in the picture. `px`: the size of an art
 * pixel. `tilePx`: a sector's size on the map it curls up from (only while it does).
 */
export function drawOrbitShots(ctx: CanvasRenderingContext2D, w: World, shots: Building[], at: (b: Building) => BeamSpot, px: number, view: BeamView, tilePx = 0) {
  const light = glowPicture().frames[0];
  // (How large the glow is on a planet this size: the map goes once round it.)
  const curl = 1 + (cfg.orbit.glow - 1) * view.g;
  const all = shots.map((b) => ({ b, p: at(b), open: openness(w, b) })).sort((a, b) => a.p.z - b.p.z);
  for (const { b, p, open } of all) {
    if (p.z <= 0) continue;
    const round = (2 * Math.PI * (view.globe * view.g)) / CONFIG.map.width;
    const reach = cfg.glow.reach * curl * (round + tilePx * (1 - view.g));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.y - view.y, p.x - view.x));
    ctx.globalAlpha = cfg.glow.alpha * brightness(b) * open;
    // (Flatter toward the planet's edge, where you see the ground from the side.)
    const flat = reach * Math.max(0.15, p.z);
    ctx.drawImage(light.image, light.sx, light.sy, light.w, light.h, -flat, -reach, flat * 2, reach * 2);
    ctx.restore();
  }
  // (Those going away first, so the ones coming toward you are over them.)
  for (const { b, p, open } of all) {
    const flat = (atTier(cfg.wide, b.tier) * tilePx) / CONFIG.map.tileSize;
    drawBeam(ctx, view, p, flat * (1 - view.g) + atTier(cfg.orbit.wide, b.tier) * px * view.g, open, brightness(b));
  }
}
