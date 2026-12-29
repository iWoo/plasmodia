// The colour of all the water (lakes and rivers, at every zoom and on the globe), changed from the
// one it's drawn with by two settings: CONFIG.terrain.waterLook. (Melted ice has colours of its own: ice.look.pool.)
// On top of that, each body of water is tinted by how polluted it still is (recovery.ts), in a few steps
// (CONFIG.terrain.pollutedWater), so the land's pictures are only painted again now and then.

import { CONFIG } from './config';
import { NO_WATER, waterBodies } from './waterBodies';
import type { World } from './world';

/** Changes a water colour (red, green, blue: 0 to 255). */
export type Tint = (r: number, g: number, b: number) => [number, number, number];

const keep = (v: number) => Math.min(255, Math.max(0, v));

let made: { key: string; tint: Tint | null } | null = null;
/** What the settings do to a water colour now (null: nothing). The same function until they change. */
function waterTint(): Tint | null {
  const key = waterLookKey();
  if (made?.key !== key) made = { key, tint: makeTint() };
  return made.tint;
}

/** (Turning the hue keeps the colour as light as it looked.) */
function makeTint(): Tint | null {
  const { hue, light } = CONFIG.terrain.waterLook;
  if (hue % 360 === 0 && light === 1) return null;
  const c = Math.cos((hue * Math.PI) / 180);
  const s = Math.sin((hue * Math.PI) / 180);
  // (The usual sum for turning a hue, the same as CSS's hue-rotate.)
  const R = 0.213;
  const G = 0.715;
  const B = 0.072;
  return (r, g, b) => [
    keep(light * (r * (R + c * (1 - R) - s * R) + g * (G - c * G - s * G) + b * (B - c * B + s * (1 - B)))),
    keep(light * (r * (R - c * R + s * 0.143) + g * (G + c * (1 - G) + s * 0.14) + b * (B - c * B - s * 0.283))),
    keep(light * (r * (R - c * R - s * (1 - R)) + g * (G - c * G + s * G) + b * (B + c * (1 - B) + s * B))),
  ];
}

/** The settings, as a text that changes when they do. */
const waterLookKey = () => `${CONFIG.terrain.waterLook.hue}|${CONFIG.terrain.waterLook.light}`;

/** How the water looks now, for drawing it. */
export interface WetLook {
  /** Which of `tints` the water on a tile has (an index into the map). */
  shade: (i: number) => number;
  /** From clean to as dirty as it gets. */
  tints: Tint[];
  /** A text that changes whenever any of it does. */
  key: string;
}

let shades: { key: string; tints: Tint[] } | null = null;
function shadeTints(): Tint[] {
  const { color, steps } = CONFIG.terrain.pollutedWater;
  const key = `${waterLookKey()}|${color}|${steps}|${CONFIG.terrain.colors.water}`;
  if (shades?.key === key) return shades.tints;
  const base = waterTint();
  const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const clean = rgb(CONFIG.terrain.colors.water);
  const most = rgb(color).map((v, k) => v / Math.max(1, clean[k]));
  const tints = Array.from({ length: steps + 1 }, (_, s): Tint => {
    const [kr, kg, kb] = most.map((m) => 1 + (m - 1) * (s / steps));
    return (r, g, b) => {
      const c = base ? base(r, g, b) : [r, g, b];
      return [keep(c[0] * kr), keep(c[1] * kg), keep(c[2] * kb)];
    };
  });
  shades = { key, tints };
  return tints;
}

let look: (WetLook & { terrain: Uint8Array; steps: Uint8Array }) | null = null;
/** The water's look now (the same object until something about it changes). */
export function wetLook(w: World): WetLook {
  const tints = shadeTints();
  const { water } = w.pollution;
  const most = tints.length - 1;
  // (Rounded up: it only looks clean once it is.)
  const step = (k: number) => Math.min(most, Math.ceil(water[k] * most));
  if (look && look.terrain === w.terrain && look.tints === tints && look.steps.every((s, k) => s === step(k))) return look;
  const steps = Uint8Array.from(water, (_, k) => step(k));
  const { of } = waterBodies(w.terrain);
  look = { terrain: w.terrain, steps, tints, key: `${shades!.key}|${steps.join('')}`, shade: (i) => (of[i] === NO_WATER ? 0 : steps[of[i]]) };
  return look;
}

let seen: { terrain: Uint8Array; steps: Uint8Array } | null = null;
/** The bodies of water whose colour has stepped since the last time (null: none, or it's another map). */
export function steppedWater(w: World): Set<number> | null {
  wetLook(w);
  const before = seen;
  const { terrain, steps } = look!;
  if (before?.steps === steps) return null;
  seen = { terrain, steps };
  if (before?.terrain !== terrain) return null;
  const out = new Set<number>();
  steps.forEach((s, k) => s !== before.steps[k] && out.add(k));
  return out.size ? out : null;
}
