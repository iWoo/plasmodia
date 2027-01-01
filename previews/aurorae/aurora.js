// The aurorae. Worked out as dots of light: for each place round a pole, a few dots, one above the other. They're added up in a small
// picture, in a few flat strengths, which is then added to the planet as light.

import { daylight } from './space.js';

export const LOOKS = {
  curtains: { name: 'Curtains', about: 'Folded curtains of rays, standing up from a ring round each pole.' },
  ring: { name: 'Glowing ring', about: 'A soft ring round each pole, flat on the planet. The simplest.' },
  patches: { name: 'Scattered patches', about: 'Anywhere on the night side: how it looks without a magnetic field, as on Mars.' },
};

/** Colours from the ground up. */
export const AIR = {
  oxygen: { name: 'Green, red above (oxygen)', colours: [[70, 255, 140], [90, 235, 130], [235, 60, 90]] },
  nitrogen: { name: 'Blue and violet (nitrogen)', colours: [[215, 80, 220], [85, 110, 255], [130, 70, 255]] },
  both: { name: 'Green, violet above (both)', colours: [[70, 255, 150], [70, 205, 220], [165, 80, 255]] },
};

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth random values, 0 to 1. The first number goes round every `across`. */
function noise(u, v, across, seed) {
  const x = Math.floor(u);
  const y = Math.floor(v);
  const a = smooth(u - x);
  const b = smooth(v - y);
  const at = (i, j) => hash((((x + i) % across) + across) % across, y + j, seed);
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
}

const LEVELS = 7;
let sum = new Float32Array(0);

/**
 * Paints them into `image` (the size of the view's picture, see-through).
 * look, air: see above. strength: 0 to 1, how far the event is. turn: how far the planet has turned. time: seconds.
 * set: { bright, height (share of the planet's radius), ring (degrees from the pole), day (how much still shows by day), speed }
 */
export function paintAurorae(image, view, look, air, strength, turn, time, set) {
  const { w, h, cx, cy, r, c, s } = view;
  image.data.fill(0);
  if (strength <= 0) return;
  if (sum.length !== w * h * 3) sum = new Float32Array(w * h * 3);
  else sum.fill(0);
  const colours = AIR[air].colours;
  const t = time * set.speed;

  /** One ray: from the ground at a place of the planet (latitude from the north pole, longitude) up. */
  const ray = (down, lon, light, height) => {
    const [sd, cd] = [Math.sin(down), Math.cos(down)];
    const x = sd * Math.sin(lon);
    const near = sd * Math.cos(lon);
    const y = cd * c - near * s;
    const z = cd * s + near * c;
    light *= 1 - daylight(view, x, y, z) * (1 - set.day);
    if (light < 0.01) return;
    const steps = Math.max(1, Math.ceil(height * r));
    // (Seen from straight above, a ray is only a dot: no brighter for being tall.)
    for (let n = 0; n <= steps; n++) {
      const up = n / (steps + 1);
      const out = 1.012 + up * height;
      const px = x * out;
      const py = y * out;
      if (z < 0 && px * px + py * py < 1) continue;
      const i = Math.round(cx + px * r - 0.5);
      const j = Math.round(cy - py * r - 0.5);
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const k = (j * w + i) * 3;
      const part = Math.min(1.999, up * 2);
      const from = colours[Math.floor(part)];
      const to = colours[Math.floor(part) + 1];
      const mix = part % 1;
      const amount = light * (1 - up) ** 0.9;
      for (let q = 0; q < 3; q++) sum[k + q] += (from[q] + (to[q] - from[q]) * mix) * amount;
    }
  };

  if (look === 'patches') {
    const ACROSS = 300;
    for (let b = 8; b < 142; b++) {
      const down = (b / 150) * Math.PI;
      const wide = Math.sin(down);
      for (let a = 0; a < ACROSS * wide; a++) {
        const share = a / (ACROSS * wide);
        const cloud = noise(share * 9, b / 15 + t * 0.03, 9, 3) * 0.7 + noise(share * 30, b / 5 - t * 0.05, 30, 4) * 0.3;
        const light = smooth((cloud - 0.68 + strength * 0.08) / 0.14);
        // (Each a little out of line, so they don't show as rows.)
        if (light > 0) ray(down + (hash(a, b, 6) - 0.5) * 0.03, (share + (hash(a, b, 7) - 0.5) / ACROSS - turn) * 2 * Math.PI, light * strength * 0.2 * set.bright * (0.4 + 1.2 * noise(share * 90, t * 0.6, 90, 5)), set.height * 0.6);
      }
    }
  } else {
    const ACROSS = Math.max(240, Math.ceil(r * 3.4));
    for (const south of [0, 1])
      for (let a = 0; a < ACROSS; a++) {
        const share = a / ACROSS;
        const lon = (share - turn) * 2 * Math.PI;
        // Folds: slow waves round the ring. (Stronger storms reach further from the pole.)
        const wave = (noise(share * 7, t * 0.08, 7, 11 + south) - 0.5) * 2 + (noise(share * 19, t * 0.16, 19, 13 + south) - 0.5);
        const ring = (set.ring * (0.8 + 0.2 * strength) + wave * 4) * (Math.PI / 180);
        const patch = smooth(noise(share * 5, t * 0.05 + 7, 5, 15 + south) * 1.7 - 0.25);
        if (look === 'ring') {
          const light = (0.35 + 0.65 * patch) * (0.8 + 0.4 * noise(share * 40, t * 0.5, 40, 17 + south)) * strength * set.bright;
          const WIDE = 5;
          for (let n = -WIDE; n <= WIDE; n++) {
            const down = ring + (n / WIDE) * 0.1;
            ray(south ? Math.PI - down : down, lon, light * (1 - Math.abs(n / (WIDE + 1))) ** 1.5 * 0.55, 0.02);
          }
        } else {
          const rays = noise(share * 110, t * 0.35, 110, 19 + south);
          const quick = noise(share * 46, t * 1.1, 46, 21 + south);
          const light = (0.15 + 0.85 * patch) * (0.25 + 1.1 * rays * rays + 0.35 * quick) * strength * set.bright * 0.6;
          ray(south ? Math.PI - ring : ring, lon, light, set.height * (0.45 + 0.75 * rays) * (0.5 + 0.5 * strength));
          // (A second, fainter curtain behind it, so it has folds.)
          const behind = ring - 0.05 - 0.05 * noise(share * 11, t * 0.1, 11, 23 + south);
          ray(south ? Math.PI - behind : behind, lon, light * 0.45, set.height * (0.3 + 0.5 * quick));
        }
      }
  }

  const out = image.data;
  for (let i = 0, k = 0; i < w * h; i++, k += 3) {
    const most = Math.max(sum[k], sum[k + 1], sum[k + 2]);
    if (most < 12) continue;
    // (A few flat strengths, like pixel art.)
    const level = Math.ceil(Math.min(1, most / 255) * LEVELS) / LEVELS;
    out[i * 4] = (sum[k] / most) * 255;
    out[i * 4 + 1] = (sum[k + 1] / most) * 255;
    out[i * 4 + 2] = (sum[k + 2] / most) * 255;
    out[i * 4 + 3] = level * 255;
  }
}
