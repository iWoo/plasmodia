// A stand-in planet, made like the game's: 15 heights a sector can have. 0-4 water (0 the deepest), 5-9 land, 10-14 mountain.

export const W = 200;
export const H = 130;
export const LAND = 5;
export const MOUNTAIN = 10;
export const TOP = 14;
/** Mountains from here up are too steep to build on. */
export const STEEP = 12;
/** Where the Command Center stands. */
export const HOME = { x: 100, y: 65 };

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft hills, about `size` sectors across. */
export function noise(size, next) {
  const out = new Float32Array(W * H);
  for (let k = 0, strength = 1; k < 4; k++, strength /= 2) {
    const s = size / 2 ** k;
    const cw = Math.ceil(W / s) + 2;
    const grid = Float32Array.from({ length: cw * (Math.ceil(H / s) + 2) }, next);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const gx = x / s;
        const gy = y / s;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const ease = (t) => t * t * (3 - 2 * t);
        const [fx, fy] = [ease(gx - x0), ease(gy - y0)];
        const at = (a, b) => grid[b * cw + a];
        out[y * W + x] += strength * ((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy);
      }
  }
  return out;
}
const cutoff = (list, share) => Float32Array.from(list).sort()[Math.floor(share * (list.length - 1))];

export function makeLand(seed) {
  const next = random(seed);
  const hills = noise(30, next);
  const bowls = noise(24, next);
  const low = cutoff(bowls, 0.75);
  const up = hills.map((h, i) => h - Math.max(0, bowls[i] - low) * 1.2);
  // (Open, middling land round the Command Center.)
  const middle = cutoff(up, 0.5);
  for (let i = 0; i < up.length; i++) {
    const d = Math.hypot((i % W) - HOME.x, Math.floor(i / W) - HOME.y);
    up[i] += (middle - up[i]) * Math.max(0, Math.min(1, (10 - d) / 5));
  }
  const water = cutoff(up, 0.38);
  const peak = cutoff(up, 0.72);
  const summit = cutoff(up, 0.997);
  const height = new Uint8Array(W * H);
  for (let i = 0; i < up.length; i++) {
    const e = up[i];
    height[i] = e < water ? 0 : e < peak ? LAND + Math.min(4, Math.floor(((e - water) / (peak - water)) * 5)) : MOUNTAIN + Math.min(4, Math.floor(((e - peak) / (summit - peak)) * 5));
  }
  // Water gets deeper a step per sector from the shore.
  for (let depth = 0; depth < 5; depth++) {
    const before = height.slice();
    for (let i = 0; i < height.length; i++) {
      if (before[i] !== 0) continue;
      const x = i % W;
      const beside = [x ? i - 1 : i, x < W - 1 ? i + 1 : i, i - W, i + W];
      if (beside.some((n) => (before[n] ?? 0) >= (depth ? LAND - depth : LAND))) height[i] = Math.max(0, LAND - 1 - depth);
    }
  }
  // Rivers run downhill from the foot of the mountains into a lake.
  const river = new Uint8Array(W * H);
  for (let n = 0; n < 160; n++) {
    let i = Math.floor(next() * W * H);
    if (height[i] !== 9) continue;
    const path = [];
    for (let k = 0; k < 120 && height[i] >= LAND; k++) {
      path.push(i);
      const x = i % W;
      const ways = [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W].filter((j) => j >= 0 && j < up.length && !path.includes(j));
      const down = ways.sort((a, b) => up[a] - up[b])[0];
      if (down === undefined || up[down] > up[i] + 0.02) break;
      i = down;
    }
    if (height[i] < LAND && path.length > 5) for (const j of path) if (Math.hypot((j % W) - HOME.x, Math.floor(j / W) - HOME.y) > 5) river[j] = 1;
  }
  // Warmer low down and toward the bottom of the map.
  const patch = noise(40, next);
  const heat = patch.map((p, i) => -8 + (Math.floor(i / W) / H) * 30 + p * 22 - Math.max(0, height[i] - LAND) * 2.5);
  const haze = noise(26, next);
  return { height, river, heat, haze };
}

export const isWater = (land, i) => land.height[i] < LAND || land.river[i] === 1;
