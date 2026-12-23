// Salvage drones: each working Salvager sends little quadcopters (art fx.drone) on round trips
// to the wreck or ruin it's stripping. They lift off, fly a gently curved path (speeding up and
// slowing down), land, linger throwing showers of sparks that arc, bounce, dim and fade, then
// fly home. Only looks: nothing here changes the game. CONFIG.drones has the numbers.

import type { Assets } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_PX_W, deltaX } from './grid';
import { salvageSize, type Building, type World } from './world';

/** A drone: what it's doing, since when (game seconds), for how long, where it's going and from where (game pixels), and which way its path bows. */
interface Drone {
  phase: 'rest' | 'out' | 'linger' | 'back';
  start: number;
  dur: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  bend: number;
  /** Its next spark burst (game seconds). */
  nextBurst: number;
}

/** A spark: where it is (z: height above the ground), how it moves, when it started and how long it lasts. */
interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
}

const fleets = new Map<Building, { drones: Drone[]; sparks: Spark[] }>();
/** Hot sparks drawn this frame (game pixels, with the map copy's offset; heat 1 = just thrown ... 0 = cold), for the night to light up. */
let glowing: { x: number; y: number; heat: number; color: string }[] = [];

/** The hot sparks drawn this frame (see nightRender.ts). */
export function sparkGlow() {
  return glowing;
}
let lastTime = -1;
let shown = false;

/** Changes while drones are on screen (so the frame is drawn again): for Game.ts's frameSignature. */
export function droneSignature(w: World): number {
  return shown ? Math.floor(w.time * 30) : 0;
}

const between = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0]);
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Where a drone is now (game pixels; z its height), and whether it shows. */
function where(d: Drone, t: number): { x: number; y: number; z: number } | null {
  if (d.phase === 'rest') return null;
  if (d.phase === 'linger') return { x: d.toX, y: d.toY, z: 0 };
  const u = Math.min(1, Math.max(0, (t - d.start) / d.dur));
  // Along the path: slow to start, quick in the middle, slow to land.
  const e = smooth(u);
  const dx = d.toX - d.fromX;
  const dy = d.toY - d.fromY;
  // A curve through a point beside the straight line.
  const cx = d.fromX + dx / 2 - dy * d.bend;
  const cy = d.fromY + dy / 2 + dx * d.bend;
  const a = (1 - e) * (1 - e);
  const b = 2 * (1 - e) * e;
  const c = e * e;
  // Lifts off over the first fifth, lands over the last.
  const z = CONFIG.drones.height * smooth(Math.min(1, u / 0.2)) * smooth(Math.min(1, (1 - u) / 0.2));
  return { x: a * d.fromX + b * cx + c * d.toX, y: a * d.fromY + b * cy + c * d.toY, z };
}

/** Starts a flight from (x, y) to (toX, toY) at time t. */
function fly(d: Drone, phase: 'out' | 'back', t: number, x: number, y: number, toX: number, toY: number) {
  const cfg = CONFIG.drones;
  const dist = Math.hypot(toX - x, toY - y);
  d.phase = phase;
  d.start = t;
  // (Eased, so its average speed is lower than its top speed; plus time to lift and land.)
  d.dur = (dist / Math.max(1, cfg.speed)) * 1.5 + 0.6;
  d.fromX = x;
  d.fromY = y;
  d.toX = toX;
  d.toY = toY;
  d.bend = cfg.curve * (0.4 + Math.random() * 0.6) * (Math.random() < 0.5 ? -1 : 1);
}

/** Moves the drones on and draws them (each copy of the map). `on`: whether to draw at all (zoomed in enough). */
export function drawDrones(r: PixelRenderer, assets: Assets, w: World, copies: number[], on: boolean) {
  const cfg = CONFIG.drones;
  const ts = CONFIG.map.tileSize;
  const t = w.time;
  const dt = lastTime < 0 ? 0 : t - lastTime;
  lastTime = t;
  shown = false;
  glowing = [];
  // After a long gap (zoomed out, or time sped up a lot), start again from home.
  if (!on || dt > 5) {
    fleets.clear();
    if (!on) return;
  }
  const v = r.view;
  const margin = ts * 6;

  // Salvagers on screen (with drones out or work to do).
  const seen = new Set<Building>();
  for (const b of w.buildings) {
    const target = w.cache.salvaging.get(b);
    let fleet = fleets.get(b);
    if (!target && !fleet) continue;
    const hx = (b.tx + 0.5) * ts;
    const hy = (b.ty + 0.5) * ts;
    if (!copies.some((off) => hx + off > v.x - margin && hx + off < v.x + v.w + margin && hy > v.y - margin && hy < v.y + v.h + margin)) continue;
    seen.add(b);
    if (!fleet) {
      fleet = { drones: [], sparks: [] };
      for (let i = 0; i < cfg.perSalvager; i++)
        fleet.drones.push({ phase: 'rest', start: t, dur: between(cfg.rest) * (i + 1), fromX: hx, fromY: hy, toX: hx, toY: hy, bend: 0, nextBurst: 0 });
      fleets.set(b, fleet);
    }
    for (const d of fleet.drones) {
      // Moves on to its next step (perhaps several, after a short gap).
      for (let n = 0; n < 4 && t >= d.start + d.dur; n++) {
        const end = d.start + d.dur;
        if (d.phase === 'rest') {
          if (!target) {
            d.start = t;
            d.dur = 0.5;
            continue;
          }
          // A random spot on what it's stripping (not right at its edge), taking the nearer copy round the map.
          const size = salvageSize(target);
          const sx = (target.tx + 0.15 + Math.random() * (size.w - 0.3)) * ts;
          const sy = (target.ty + 0.15 + Math.random() * (size.h - 0.3)) * ts;
          fly(d, 'out', end, hx, hy, hx + deltaX(hx, sx, MAP_PX_W), sy);
        } else if (d.phase === 'out') {
          d.phase = 'linger';
          d.start = end;
          d.dur = target ? between(cfg.linger) : 0;
          d.nextBurst = end + Math.random() * 0.4;
        } else if (d.phase === 'linger') {
          fly(d, 'back', end, d.toX, d.toY, hx, hy);
        } else {
          d.phase = 'rest';
          d.start = end;
          d.dur = between(cfg.rest);
        }
      }
      // Nothing to strip any more (metal full, or it's gone): stop lingering and come home.
      if (!target && d.phase === 'linger') fly(d, 'back', t, d.toX, d.toY, hx, hy);
      // Sparks while it works.
      if (d.phase === 'linger') {
        const sc = cfg.sparks;
        while (d.nextBurst <= t) {
          const count = Math.round(between(sc.count));
          for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const speed = between(sc.speed);
            fleet.sparks.push({ x: d.toX, y: d.toY, z: 2, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.7, vz: between(sc.rise), born: d.nextBurst, life: between(sc.life) });
          }
          // Sporadic: random gaps, about perSecond bursts a second on average.
          d.nextBurst += (-Math.log(1 - Math.random() * 0.999) / Math.max(0.05, sc.perSecond));
        }
      }
    }
  }
  for (const b of [...fleets.keys()]) if (!seen.has(b)) fleets.delete(b);

  // Draw: sparks first (on the ground and flying), then each drone's shadow and the drone.
  const sc = cfg.sparks;
  const drone = assets.get('fx.drone');
  for (const fleet of fleets.values()) {
    fleet.sparks = fleet.sparks.filter((s) => t - s.born < s.life);
    for (const s of fleet.sparks) {
      // Arc up and fall; bounce off the ground, losing speed.
      s.vz -= sc.gravity * dt;
      s.z += s.vz * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.z < 0) {
        s.z = 0;
        s.vz = -s.vz * sc.bounce;
        s.vx *= 0.6;
        s.vy *= 0.6;
      }
      // Hot to cold through the colours over the first 70% of its life, then fading out.
      const age = (t - s.born) / s.life;
      const colour = sc.colors[Math.min(sc.colors.length - 1, Math.floor((Math.min(1, age / 0.7)) * (sc.colors.length - 1)))];
      const alpha = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3;
      for (const off of copies) {
        r.fillRect(Math.round(s.x + off), Math.round(s.y - s.z), 1, 1, colour, alpha);
        if (age < 0.7) glowing.push({ x: Math.round(s.x + off) + 0.5, y: Math.round(s.y - s.z) + 0.5, heat: 1 - age / 0.7, color: colour });
      }
      shown = true;
    }
    for (const d of fleet.drones) {
      const p = where(d, t);
      if (!p) continue;
      for (const off of copies) {
        const x = p.x + off;
        if (x < v.x - 16 || x > v.x + v.w + 16 || p.y < v.y - 16 || p.y > v.y + v.h + 16) continue;
        // Its shadow on the ground, smaller and fainter the higher it flies.
        const k = 1 - Math.min(0.5, p.z / (cfg.height * 2));
        r.fillRect(Math.round(x - 3 * k), Math.round(p.y - 1), Math.max(2, Math.round(6 * k)), 2, '#000000', 0.35 * k);
        r.drawSprite(drone, Math.round(x), Math.round(p.y - p.z), 0, t);
      }
      shown = true;
    }
  }
}
