// Salvage drones, drawn where the game's rules have them (world.ts updateDrones; art fx.drone, fx.drone.defend):
// lifting off, flying a gently curved path (speeding up and slowing down), landing, cutting with
// showers of sparks that arc, bounce, dim and fade, then flying home. Defending ones hover near slime and fire at it. The sparks are only looks:
// nothing here changes the game. CONFIG.drones has the numbers.

import type { Assets } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_PX_W, deltaX } from './grid';
import { drawBeam } from './laserRender';
import type { Building, Drone, World } from './world';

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

/** Each cutting drone's next spark burst (game seconds), and the sparks flying, by Salvager. */
const fleets = new Map<Building, { nextBurst: number[]; sparks: Spark[] }>();
let lastTime = -1;
let shown = false;
/** Hot sparks drawn this frame (game pixels, with the map copy's offset; heat 1 = just thrown ... 0 = cold), for the night to light up. */
let glowing: { x: number; y: number; heat: number; color: string }[] = [];

/** Where drones were drawn this frame, and whether they're defending: their lights stay bright at night (lightRender.ts). */
let lights: { x: number; y: number; defends: boolean }[] = [];
export const droneLights = () => lights;

/** The hot sparks drawn this frame (see nightRender.ts). */
export function sparkGlow() {
  return glowing;
}

/** Changes while drones are on screen (so the frame is drawn again): for Game.ts's frameSignature. */
export function droneSignature(w: World): number {
  return shown ? Math.floor(w.time * 30) : 0;
}

const between = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0]);
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Where a drone is now, from its Salvager's middle (hx, hy; game pixels; z its height), or null while it's home. */
function where(d: Drone, t: number, hx: number, hy: number): { x: number; y: number; z: number } | null {
  if (d.phase === 'home') return null;
  // (On a defending sortie it doesn't land there: it hovers.)
  const hovers = d.shots !== undefined;
  if (d.phase === 'work') return { x: hx + d.toX, y: hy + d.toY, z: hovers ? CONFIG.drones.height : 0 };
  const u = Math.min(1, Math.max(0, (t - d.start) / d.dur));
  // Along the path: slow to start, quick in the middle, slow to land.
  const e = smooth(u);
  const out = d.phase === 'out';
  const [x0, y0, x1, y1] = out ? [0, 0, d.toX, d.toY] : [d.toX, d.toY, 0, 0];
  const dx = x1 - x0;
  const dy = y1 - y0;
  // A curve through a point beside the straight line.
  const cx = x0 + dx / 2 - dy * d.bend;
  const cy = y0 + dy / 2 + dx * d.bend;
  const a = (1 - e) * (1 - e);
  const b = 2 * (1 - e) * e;
  const c = e * e;
  // Lifts off over the first fifth, lands over the last.
  const rise = hovers && !out ? 1 : smooth(Math.min(1, u / 0.2));
  const land = hovers && out ? 1 : smooth(Math.min(1, (1 - u) / 0.2));
  const z = CONFIG.drones.height * rise * land;
  return { x: hx + a * x0 + b * cx + c * x1, y: hy + a * y0 + b * cy + c * y1, z };
}

/** Draws the drones and their sparks (each copy of the map). `on`: whether to draw at all (zoomed in enough). */
export function drawDrones(r: PixelRenderer, assets: Assets, w: World, copies: number[], on: boolean) {
  const cfg = CONFIG.drones;
  const sc = cfg.sparks;
  const ts = CONFIG.map.tileSize;
  const t = w.time;
  const dt = lastTime < 0 ? 0 : Math.max(0, t - lastTime);
  lastTime = t;
  shown = false;
  glowing = [];
  lights = [];
  // After a long gap (zoomed out, or time sped up a lot), the sparks start again.
  if (!on || dt > 5) {
    fleets.clear();
    if (!on) return;
  }
  const v = r.view;
  const margin = ts * 12;
  // (Its light shows what this trip is for, even if its Salvager has been switched since.)
  const salvaging = assets.get('fx.drone');
  const defending = assets.get('fx.drone.defend');

  const seen = new Set<Building>();
  for (const b of w.buildings) {
    if (!b.drones) continue;
    const hx = (b.tx + 0.5) * ts;
    const hy = (b.ty + 0.5) * ts;
    // (Drones reach far: Salvagers a little off screen still count.)
    const offs = copies.filter((off) => hx + off > v.x - margin && hx + off < v.x + v.w + margin && hy > v.y - margin && hy < v.y + v.h + margin);
    if (!offs.length) continue;
    seen.add(b);
    let fleet = fleets.get(b);
    if (!fleet) fleets.set(b, (fleet = { nextBurst: b.drones.map(() => -1), sparks: [] }));

    b.drones.forEach((d, i) => {
      // Sparks while it cuts: sporadic bursts, about perSecond a second.
      if (d.phase === 'work' && d.shots === undefined) {
        if (fleet.nextBurst[i] < 0 || fleet.nextBurst[i] < t - 1) fleet.nextBurst[i] = t + Math.random() * 0.4;
        while (fleet.nextBurst[i] <= t) {
          const count = Math.round(between(sc.count));
          for (let k = 0; k < count; k++) {
            const a = Math.random() * Math.PI * 2;
            const speed = between(sc.speed);
            fleet.sparks.push({ x: hx + d.toX, y: hy + d.toY, z: 2, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.7, vz: between(sc.rise), born: fleet.nextBurst[i], life: between(sc.life) });
          }
          fleet.nextBurst[i] += -Math.log(1 - Math.random() * 0.999) / Math.max(0.05, sc.perSecond);
        }
      } else fleet.nextBurst[i] = -1;
    });

    // Sparks first (on the ground and flying).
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
      const colour = sc.colors[Math.min(sc.colors.length - 1, Math.floor(Math.min(1, age / 0.7) * (sc.colors.length - 1)))];
      const alpha = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3;
      for (const off of offs) {
        r.fillRect(Math.round(s.x + off), Math.round(s.y - s.z), 1, 1, colour, alpha);
        if (age < 0.7) glowing.push({ x: Math.round(s.x + off) + 0.5, y: Math.round(s.y - s.z) + 0.5, heat: 1 - age / 0.7, color: colour });
      }
      shown = true;
    }
    // Then each drone's shadow and the drone.
    for (const d of b.drones) {
      const p = where(d, t, hx, hy);
      if (!p) continue;
      const { beamSeconds } = CONFIG.orbiter.laser;
      const fired = d.beam && t >= d.beam.at && t - d.beam.at < beamSeconds ? d.beam : null;
      for (const off of offs) {
        const x = p.x + off;
        if (x < v.x - 16 || x > v.x + v.w + 16 || p.y < v.y - 16 || p.y > v.y + v.h + 16) continue;
        // Its shadow on the ground, smaller and fainter the higher it flies.
        const k = 1 - Math.min(0.5, p.z / (cfg.height * 2));
        r.fillRect(Math.round(x - 3 * k), Math.round(p.y - 1), Math.max(2, Math.round(6 * k)), 2, '#000000', 0.35 * k);
        for (const s of fired?.spots ?? []) drawBeam(r, x, p.y - p.z, deltaX(p.x, (s.tx + 0.5) * ts, MAP_PX_W), (s.ty + 0.5) * ts - p.y + p.z, 1 - (t - fired!.at) / beamSeconds, fired!.at);
        r.drawSprite(d.shots === undefined ? salvaging : defending, Math.round(x), Math.round(p.y - p.z), 0, t);
        lights.push({ x: Math.round(x), y: Math.round(p.y - p.z), defends: d.shots !== undefined });
      }
      shown = true;
    }
  }
  for (const b of [...fleets.keys()]) if (!seen.has(b)) fleets.delete(b);
}
