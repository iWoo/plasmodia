// The planet from orbit, polluted or restored, as a picture that's see-through round it.

import { H, W, makePlanet, noise } from './planet.js';

const LAND = [[51, 38, 43], [61, 46, 52], [72, 55, 61], [84, 65, 71], [96, 76, 82]];
const SLIME = [201, 220, 72];
// As chosen on the page Haze and water.
const THICK = 0.5;
const REACH = 1.08;
const SHADES = 16;

const planet = makePlanet();
const wide = noise(W, H, 6, 4, 71);
const fine = noise(W, H, 13, 4, 72);
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const wrap = (x) => (((x | 0) % W) + W) % W;

/** r: its radius in pixels. healthy: 0 polluted, 1 restored. turn: 0 to 1, once round. */
export function globe(r, healthy, turn, { dirty, clean, haze }) {
  const size = Math.ceil(r * REACH) * 2 + 2;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d');
  const picture = ctx.createImageData(size, size);
  const p = picture.data;
  const water = healthy ? clean : dirty;
  const round = turn * W;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - size / 2) / r;
      const dy = (y + 0.5 - size / 2) / r;
      const d = Math.hypot(dx, dy);
      if (d >= REACH) continue;
      let c = [0, 0, 0];
      let a = 0;
      if (d <= 1) {
        const z = Math.sqrt(1 - d * d);
        const u = wrap((Math.atan2(dx, z) / (2 * Math.PI)) * W + round);
        const i = ((Math.asin(dy) / Math.PI + 0.5) * H | 0) * W + u;
        const lit = 0.12 + 0.88 * smooth((-dx * 0.75 - dy * 0.2 + z * 0.6 + 0.25) / 0.6);
        const base = planet.slime[i] ? SLIME : planet.land[i] ? LAND[planet.land[i] - 1] : water.map((v) => v * (1 - planet.deep[i] * 0.4));
        c = base.map((v) => v * lit);
        a = 1;
      }
      if (healthy) {
        // Clean air: only the game's thin blue glow round the edge.
        const k = 0.18 * clamp((REACH - d) / (REACH - 0.96)) * (d > 0.96 ? 1 : 0);
        if (d > 1) [c, a] = [[120, 150, 255], k];
        else c = c.map((v, n) => v + ([120, 150, 255][n] - v) * k);
      } else {
        // (In pixels of 2, like the game's sky.)
        const hx = ((Math.floor(x / 2) + 0.5) * 2 - size / 2) / (r * REACH);
        const hy = ((Math.floor(y / 2) + 0.5) * 2 - size / 2) / (r * REACH);
        const e = Math.hypot(hx, hy);
        if (e < 1) {
          const z = Math.sqrt(1 - e * e);
          const u = (Math.atan2(hx, z) / (2 * Math.PI)) * W + round;
          const v = ((Math.asin(hy) / Math.PI + 0.5) * H | 0) * W;
          const n = wide[v + wrap(u)] * 0.6 + fine[v + wrap(u + 90)] * 0.4;
          const past = e * REACH;
          const edge = past > 1 ? 0.75 * (1 - (past - 1) / (REACH - 1)) : 0.55 + 0.45 * (1 - Math.sqrt(Math.max(0, 1 - past * past)));
          const k = Math.round(smooth(((n - 0.3) / 0.4 + 0.25) / 0.5) * THICK * edge * SHADES) / SHADES;
          const lit = 0.08 + 0.92 * smooth((-hx * 0.75 - hy * 0.2 + z * 0.6 + 0.35) / 0.7);
          const h = haze.map((q) => q * lit);
          [c, a] = a ? [c.map((q, m) => q + (h[m] - q) * k), 1] : [h, k];
        }
      }
      const o = (y * size + x) * 4;
      p[o] = c[0];
      p[o + 1] = c[1];
      p[o + 2] = c[2];
      p[o + 3] = a * 255;
    }
  ctx.putImageData(picture, 0, 0);
  return canvas;
}
