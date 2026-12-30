// The game's nebula: its shapes (art/nebula.png: red is glowing gas, green dust, blue heat) painted in any colours.

const NEB_W = 1024;
const NEB_H = 512;
const GAS_SHADES = 6;
const DUST_SHADES = 4;
let fields = null;

/** Reads the shapes. */
export async function loadNebula() {
  const img = new Image();
  img.src = './art/nebula.png';
  await img.decode();
  const c = document.createElement('canvas');
  c.width = NEB_W;
  c.height = NEB_H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  fields = ctx.getImageData(0, 0, NEB_W, NEB_H).data;
}

/** A colour in several shades, from faint to itself. */
function shades([r, g, b], n, darkest) {
  return Array.from({ length: n }, (_, k) => {
    const f = darkest + (1 - darkest) * (k / (n - 1)) ** 1.5;
    return [r * f, g * f, b * f];
  });
}

const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));

/** All the colours of a sky, in the order `look` numbers them. */
export function palette({ gas, dust, glow, gold, brightness }) {
  const all = [[5, 3, 12], ...shades(rgb(gas), GAS_SHADES, 0.13), ...shades(rgb(dust), DUST_SHADES, 0.09), rgb(glow), rgb(gold)];
  return Uint32Array.from(all, ([r, g, b]) => {
    const [R, G, B] = [r, g, b].map((v) => Math.min(255, Math.round((v * brightness) / 100)));
    return ((255 << 24) | (B << 16) | (G << 8) | R) >>> 0;
  });
}

/** Which colour each pixel of a view gets (the same for every palette). shift: how far the sky is turned, 0 to 1. */
export function look(w, h, shift) {
  const out = new Uint8Array(w * h);
  // (90 degrees of sky across the wider side, as in the game.)
  const f = Math.max(w, h) / 2;
  const at = (u, v, c) => fields[(Math.min(NEB_H - 1, Math.max(0, v)) * NEB_W + (((u % NEB_W) + NEB_W) % NEB_W)) * 4 + c];
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const X = (x + 0.5 - w / 2) / f;
      const Y = -(y + 0.5 - h / 2) / f;
      const u = (Math.atan2(X, 1) / (2 * Math.PI) + 0.5 + shift) * NEB_W - 0.5;
      const v = (0.5 - Math.asin(Y / Math.hypot(X, Y, 1)) / Math.PI) * NEB_H - 0.5;
      const u0 = Math.floor(u);
      const v0 = Math.floor(v);
      const a = u - u0;
      const b = v - v0;
      // (Blended from the 4 nearest spots, so its edges are smooth curves.)
      const mix = (c) => (at(u0, v0, c) * (1 - a) + at(u0 + 1, v0, c) * a) * (1 - b) + (at(u0, v0 + 1, c) * (1 - a) + at(u0 + 1, v0 + 1, c) * a) * b;
      const gas = mix(0) / 255;
      const dust = mix(1) / 255;
      const hot = mix(2) / 255;
      const g = (gas - 0.42) / (0.68 - 0.42);
      const lit = g >= 0;
      const DUST = 1 + GAS_SHADES;
      if (dust > 0.85) out[i] = DUST;
      else if (lit && dust > 0.25 && hot >= 0.64) out[i] = DUST + DUST_SHADES + (hot >= 0.71 ? 1 : 0);
      else if (dust > 0.6) out[i] = DUST + 1;
      else if (dust > 0.4) out[i] = DUST + (lit ? 2 : 1);
      else if (dust > 0.25 && lit) out[i] = DUST + 3;
      else if (lit) out[i] = 1 + Math.min(GAS_SHADES - 1, Math.floor(g * GAS_SHADES));
    }
  return out;
}
