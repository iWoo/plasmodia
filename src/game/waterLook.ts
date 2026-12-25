// The colour of all the water (lakes and rivers, at every zoom and on the globe), changed from the
// one it's drawn with by two settings: CONFIG.terrain.waterLook. (Melted ice has colours of its own: ice.look.pool.)

import { CONFIG } from './config';

/** Changes a water colour (red, green, blue: 0 to 255). */
export type Tint = (r: number, g: number, b: number) => [number, number, number];

const keep = (v: number) => Math.min(255, Math.max(0, v));

let made: { key: string; tint: Tint | null } | null = null;
/** What the settings do to a water colour now (null: nothing). The same function until they change. */
export function waterTint(): Tint | null {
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
export const waterLookKey = () => `${CONFIG.terrain.waterLook.hue}|${CONFIG.terrain.waterLook.light}`;
