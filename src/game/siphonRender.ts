// The Thermal Siphon's laser, each time it fires (world.ts updateShot): a steady beam from its opening straight up into space, further than
// can be seen, and its light on the ground around it. Then three jets of steam from the ports between its legs as it cools down. Higher tiers have a
// wider, brighter beam. The beam is a few plain rectangles, and the glow and steam are painted once and kept, so many can fire at once.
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

/** Their beams and the light on the ground, over the night. A beam goes on up past the top of the screen, also when its siphon is below the screen. */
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
    if (y < v.y - reach) continue;
    for (const off of copies) {
      const x = b.tx * ts + off + ox;
      if (x < v.x - reach || x > v.x + v.w + reach) continue;
      if (!shown.includes(b)) shown.push(b);
      const open = openness(w, b);
      if (open > 0) on.push({ b, x, y, open });
    }
  }
  if (!on.length) return;
  const lit = on.filter(({ y }) => y < v.y + v.h + reach).slice(0, cfg.glow.most);
  r.brightening(() => {
    for (const { b, x, y, open } of lit) r.drawSprite(glowPicture(), x, y, 0, 0, cfg.glow.alpha * brightness(b) * open, false, cfg.glow.grain);
  });
  for (const { b, x, y, open } of on) {
    const bottom = Math.min(y, v.y + v.h + 1);
    if (bottom <= v.y) continue;
    const wide = atTier(cfg.wide, b.tier) * open;
    for (const layer of cfg.layers) {
      const half = Math.max(0.5, Math.round((wide * layer.wide) / 2));
      const color = cfg.colors[layer.color];
      const alpha = layer.alpha * brightness(b);
      r.fillRect(x - half, v.y - 1, half * 2, bottom - v.y + 1, color, alpha);
      // (Round at the bottom, close up.)
      if (r.worldScale >= 1 && y < v.y + v.h) for (let k = 0; k < half; k++) r.fillRect(x - Math.round(Math.sqrt(half ** 2 - (k + 0.5) ** 2)), bottom + k, 2 * Math.round(Math.sqrt(half ** 2 - (k + 0.5) ** 2)), 1, color, alpha);
    }
  }
}

// ---------- From orbit ----------

/** The siphons whose beams show from orbit now. */
export const orbitShots = (w: World): Building[] => w.buildings.filter((b) => sinceShot(w, b, BEAM_LASTS) >= 0);

/**
 * Their beams, straight out from the planet, in perspective: one coming toward you widens until it's off the screen, one going away
 * narrows to a point. `at`: where a building is in the picture, and whether it's on the side
 * facing you (z above 0). `px`: the size of an art pixel. `planet`: hides what's behind it.
 */
export function drawOrbitShots(ctx: CanvasRenderingContext2D, w: World, shots: Building[], at: (b: Building) => { x: number; y: number; z: number }, px: number, planet: { x: number; y: number; r: number }) {
  const far = Math.hypot(ctx.canvas.width, ctx.canvas.height);
  const light = glowPicture().frames[0];
  // (How large the glow is on a planet this size: the map goes once round it.)
  const reach = ((cfg.glow.reach * cfg.orbit.glow) / CONFIG.map.width) * 2 * Math.PI * planet.r;
  for (const b of shots) {
    const open = openness(w, b);
    const ground = at(b);
    const dx = ground.x - planet.x;
    const dy = ground.y - planet.y;
    const front = ground.z > 0;
    const out = Math.hypot(dx, dy);
    ctx.save();
    // Turned so that the beam goes along x, from the planet's middle.
    ctx.translate(planet.x, planet.y);
    ctx.rotate(Math.atan2(dy, dx));
    if (front) {
      ctx.globalAlpha = cfg.glow.alpha * brightness(b) * open;
      // (Flatter toward the planet's edge, where you see the ground from the side.)
      const flat = reach * Math.max(0.15, ground.z);
      ctx.drawImage(light.image, light.sx, light.sy, light.w, light.h, out - flat, -reach, flat * 2, reach * 2);
    }
    // (Round the back: only what sticks out past the planet's edge.)
    const from = front ? out : planet.r;
    // In perspective a beam's width changes evenly along the picture, so it's a shape with four corners. `slope`: how much wider (times
    // its width at the ground) each pixel further out.
    const slope = ground.z / (Math.max(0.02, out / planet.r) * cfg.orbit.camera * planet.r);
    const scaleAt = (x: number) => 1 + (x - out) * slope;
    // (Going away: it ends where it has no width left.)
    const to = slope < 0 ? Math.min(far, out - 1 / slope) : far;
    const wide = atTier(cfg.orbit.wide, b.tier) * open * px;
    const near = wide * scaleAt(from);
    const end = wide * Math.min(cfg.orbit.widest, Math.max(0, scaleAt(to)));
    if (to <= from) {
      ctx.restore();
      continue;
    }
    for (const layer of cfg.layers) {
      ctx.globalAlpha = layer.alpha * brightness(b);
      ctx.fillStyle = cfg.colors[layer.color];
      const a = Math.max(1, near * layer.wide) / 2;
      const z = (end * layer.wide) / 2;
      ctx.beginPath();
      ctx.moveTo(from, -a);
      ctx.lineTo(to, -z);
      ctx.lineTo(to, z);
      ctx.lineTo(from, a);
      ctx.fill();
    }
    ctx.restore();
  }
}
