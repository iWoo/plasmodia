// Draws night on the flat map: the dark side of the planet covered in the night colour,
// fading through the dusk band, and the field station's lights:
//   - Bioreactors: a bright round light in the middle that lights up the tiles around
//     it. Each comes on at its own moment as it gets dark, so they don't all switch on at once.
//   - Solar Panels: one small red light that slowly pulses, once the dusk band reaches them.
//   - The Command Center: lights up the ground around it (a circle, lights.command.glowTiles), all night.
//   - Hot sparks from salvage drones: each lights a tiny patch for a moment (drones.sparks.light).
// Where day and night are comes from sun.ts (rules); this only draws.
//
// Speed: the night is one ready-made strip (one pixel per map column) stretched over the
// view, so it costs about the same however much of the map is on screen. Lamps cut holes
// in it. Nothing is drawn at all when the whole view is in full daylight.

import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { fitted } from './orbiter';
import { MAP_PX_H, MAP_PX_W, MAP_W, POLE_ROWS, copiesInView, wrapX } from './grid';
import { daylight, lightFromHeight, noonX } from './sun';
import { defOf, working, type Building, type World } from './world';
import { freeWhenIdle } from '../engine/idle';
import { sparkGlow } from './droneRender';

/** The night strip: column x = how dark it is x columns east of noon. Made again when the day settings change. */
let strip: { canvas: HTMLCanvasElement; key: string } | null = null;
/** The night layer for this frame, the size of the frame. */
const dark = document.createElement('canvas');
const darkCtx = dark.getContext('2d')!;
const usedDark = freeWhenIdle(() => {
  dark.width = 0;
  dark.height = 0;
});

/** Whether the view is all in full daylight (then nothing needs drawing). */
function allDay(r: PixelRenderer, w: World): boolean {
  const ts = CONFIG.map.tileSize;
  const v = r.view;
  if (v.w >= MAP_PX_W) return false;
  const x0 = Math.floor(v.x / ts);
  const x1 = Math.ceil((v.x + v.w) / ts);
  for (let x = x0; x <= x1; x++) if (daylight(w.dayPhase, wrapX(x)) < 0.999) return false;
  return true;
}

/**
 * What the night layer on screen depends on, as a string (for skipping frames that wouldn't
 * change). Full daylight: nothing. Otherwise where the dusk band is (in frame pixels) and a
 * clock ticking 12 times a second, for the pulsing lights.
 */
export function nightSignature(r: PixelRenderer, w: World): string {
  if (allDay(r, w)) return 'day';
  const ts = CONFIG.map.tileSize;
  return `${Math.round(noonX(w.dayPhase) * ts * r.worldScale)}|${Math.floor(w.time * 12)}`;
}

/** Night and the field station's lights, over everything drawn so far. `lights`: false when zoomed too far out to see them. */
export function drawNight(r: PixelRenderer, w: World, lights: boolean) {
  if (allDay(r, w)) return;
  const ts = CONFIG.map.tileSize;
  const ws = r.worldScale;
  const v = r.view;
  const night = nightStrip();
  /** Lights that light up the ground around them (a hole in the night). `tiles`: how far past the building. */
  const lamps: { x: number; y: number; on: number; b: Building; tiles: number }[] = [];
  const beacons: { x: number; y: number; on: number; b: Building }[] = [];

  // Which lights are on, and where (only those on screen).
  if (lights) {
    const cfg = CONFIG.lights;
    for (const b of w.buildings) {
      if (b.type !== 'bio' && b.type !== 'solar' && b.type !== 'command') continue;
      if (!working(b)) continue;
      const def = defOf(b.type);
      const light = daylight(w.dayPhase, b.tx + def.tilesWide / 2);
      let on: number;
      if (b.type === 'command') {
        // On as soon as the dusk band reaches it.
        on = clamp01((0.98 - light) / 0.1);
      } else if (b.type === 'bio') {
        // Each one has its own switch-on level, between onFrom and onTo.
        const level = cfg.bio.onFrom + (cfg.bio.onTo - cfg.bio.onFrom) * random01(b);
        on = clamp01((level - light) / 0.08);
      } else {
        on = clamp01((cfg.solar.onBelow - light) / 0.02);
      }
      if (on <= 0) continue;
      const tiles = b.type === 'command' ? cfg.command.glowTiles + fitted(w, 'reach') : lampTiles();
      const reach = (Math.max(def.tilesWide, def.tilesHigh) / 2 + tiles + 1) * ts;
      for (const off of copiesInView(v.x, v.w, reach)) {
        const cx = (b.tx + def.tilesWide / 2) * ts + off;
        const cy = (b.ty + def.tilesHigh / 2) * ts;
        if (cx + reach < v.x || cx - reach > v.x + v.w || cy + reach < v.y || cy - reach > v.y + v.h) continue;
        if (b.type === 'solar') beacons.push({ x: cx + cfg.solar.offsetX, y: cy + cfg.solar.offsetY, on, b });
        else lamps.push({ x: cx, y: cy, on, b, tiles });
      }
    }
  }

  const sparks = lights ? sparkGlow().filter((s) => s.x > v.x - 8 && s.x < v.x + v.w + 8 && s.y > v.y - 8 && s.y < v.y + v.h + 8) : [];

  r.drawRaw((ctx, fw, fh) => {
    usedDark();
    if (dark.width !== fw || dark.height !== fh) {
      dark.width = fw;
      dark.height = fh;
    }
    const d = darkCtx;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, fw, fh);
    // The night strip, stretched over the view, starting at noon (once for each copy of the map on screen).
    d.imageSmoothingEnabled = true;
    const noon = noonX(w.dayPhase) * ts;
    const first = Math.floor((v.x - noon) / MAP_PX_W);
    const last = Math.floor((v.x + v.w - noon) / MAP_PX_W);
    // (Over the map and the polar regions beyond its edges: past them is empty space.)
    const top = Math.max(0, r.toFrame(0, -POLE_ROWS * ts).y);
    const bottom = Math.min(fh, r.toFrame(0, MAP_PX_H + POLE_ROWS * ts).y);
    for (let k = first; k <= last; k++) {
      const at = r.toFrame(noon + k * MAP_PX_W, 0);
      d.drawImage(night, 1, 0, MAP_W, 1, at.x, top, MAP_PX_W * ws, bottom - top);
    }

    // Lamps (Bioreactors, the Command Center) light up the tiles around them: holes in the night.
    d.globalCompositeOperation = 'destination-out';
    for (const l of lamps) {
      const def = defOf(l.b.type);
      const radius = (Math.max(def.tilesWide, def.tilesHigh) / 2 + l.tiles) * ts * ws;
      const at = r.toFrame(l.x, l.y);
      const g = d.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
      g.addColorStop(0, `rgba(0,0,0,${l.on})`);
      g.addColorStop(0.65, `rgba(0,0,0,${0.85 * l.on})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.fillRect(at.x - radius, at.y - radius, radius * 2, radius * 2);
    }
    // Hot sparks: a tiny, brief patch of light each.
    const sl = CONFIG.drones.sparks.light;
    const sparkR = Math.max(1, sl.radius * ws);
    for (const s of sparks) {
      const at = r.toFrame(s.x, s.y);
      const g = d.createRadialGradient(at.x, at.y, 0, at.x, at.y, sparkR);
      g.addColorStop(0, `rgba(0,0,0,${sl.strength * s.heat})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.fillRect(at.x - sparkR, at.y - sparkR, sparkR * 2, sparkR * 2);
    }
    d.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);

    // The lights themselves, added on top so they glow.
    ctx.globalCompositeOperation = 'lighter';
    const cfg = CONFIG.lights;
    for (const l of lamps) {
      // (Only Bioreactors have a bulb to show.)
      if (l.b.type !== 'bio') continue;
      const at = r.toFrame(l.x, l.y);
      const radius = Math.max(1, (cfg.bio.size / 2) * ws);
      const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius * 1.6);
      g.addColorStop(0, cfg.bio.color);
      g.addColorStop(0.6, cfg.bio.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = l.on;
      ctx.fillStyle = g;
      ctx.fillRect(at.x - radius * 1.6, at.y - radius * 1.6, radius * 3.2, radius * 3.2);
    }
    // The hot sparks themselves stay bright, with a faint warm glow round each.
    for (const s of sparks) {
      const at = r.toFrame(s.x, s.y);
      const glow = Math.max(1.5, sparkR * 0.6);
      const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, glow);
      g.addColorStop(0, s.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.5 * s.heat * sl.strength;
      ctx.fillStyle = g;
      ctx.fillRect(at.x - glow, at.y - glow, glow * 2, glow * 2);
      const px = Math.max(1, ws);
      ctx.globalAlpha = s.heat;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(at.x - px / 2), Math.round(at.y - px / 2), Math.ceil(px), Math.ceil(px));
    }
    for (const s of beacons) {
      // A slow pulse, each panel a little out of step with the others.
      const pulse = 0.5 + 0.5 * Math.sin((2 * Math.PI * w.time) / cfg.solar.pulseSeconds + random01(s.b) * 6.28);
      const a = s.on * (0.25 + 0.75 * pulse);
      const at = r.toFrame(s.x, s.y);
      const glow = Math.max(1.5, (cfg.solar.glowSize / 2) * ws);
      const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, glow);
      g.addColorStop(0, cfg.solar.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = g;
      ctx.fillRect(at.x - glow, at.y - glow, glow * 2, glow * 2);
      // The light itself: one art pixel (at least one screen pixel).
      const px = Math.max(1, ws);
      ctx.globalAlpha = a;
      ctx.fillStyle = cfg.solar.color;
      ctx.fillRect(Math.round(at.x - px / 2), Math.round(at.y - px / 2), Math.ceil(px), Math.ceil(px));
    }
  });
}

/** How many tiles around a Bioreactor its lamp lights up. The tech tree will raise this (it will need the world and building then). */
export function lampTiles(): number {
  return CONFIG.lights.bio.glowTiles;
}

/** The night strip, one pixel per map column, starting at noon (pixel 1 = noon's column). */
function nightStrip(): HTMLCanvasElement {
  const d = CONFIG.day;
  const key = `${d.duskTiles}|${d.nightStrength}|${d.nightColor}`;
  if (strip?.key === key) return strip.canvas;
  const canvas = strip?.canvas ?? document.createElement('canvas');
  // (One extra column at each end, copied from the other end: when it's stretched and
  // smoothed, the copies side by side then meet without a seam.)
  canvas.width = MAP_W + 2;
  canvas.height = 1;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = d.nightColor;
  ctx.fillRect(0, 0, MAP_W + 2, 1);
  const img = ctx.getImageData(0, 0, MAP_W + 2, 1);
  for (let px = 0; px < MAP_W + 2; px++) {
    const x = wrapX(px - 1);
    const light = lightFromHeight(Math.cos((2 * Math.PI * (x + 0.5)) / MAP_W));
    img.data[px * 4 + 3] = Math.round(255 * d.nightStrength * (1 - light));
  }
  ctx.putImageData(img, 0, 0);
  strip = { canvas, key };
  return canvas;
}

/** A building's own fixed random number, 0 to 1 (from where it stands). */
function random01(b: Building): number {
  let h = Math.imul(b.tx + 1, 2654435761) ^ Math.imul(b.ty + 7, 1597334677);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
