// A stand-in planet: a map of land and water, worked out once. Each body of water knows when it clears.

export const W = 512;
export const H = 256;

/** Always the same "random" numbers (so everyone sees the same planet). */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise, 0 to 1, that joins up left to right. cells: how many patches across. */
export function noise(w, h, cells, octaves, seed) {
  const out = new Float32Array(w * h);
  const next = random(seed);
  let size = 1;
  let all = 0;
  for (let o = 0; o < octaves; o++, size /= 2) {
    const cw = cells * 2 ** o;
    const ch = Math.ceil((cw * h) / w) + 1;
    const grid = Float32Array.from({ length: cw * (ch + 1) }, next);
    for (let y = 0; y < h; y++) {
      const gy = (y / w) * cw;
      const y0 = Math.floor(gy);
      const fy = (gy - y0) ** 2 * (3 - 2 * (gy - y0));
      for (let x = 0; x < w; x++) {
        const gx = (x / w) * cw;
        const x0 = Math.floor(gx);
        const fx = (gx - x0) ** 2 * (3 - 2 * (gx - x0));
        const x1 = (x0 + 1) % cw;
        const a = grid[y0 * cw + x0] * (1 - fx) + grid[y0 * cw + x1] * fx;
        const b = grid[(y0 + 1) * cw + x0] * (1 - fx) + grid[(y0 + 1) * cw + x1] * fx;
        out[y * w + x] += (a * (1 - fy) + b * fy) * size;
      }
    }
    all += size;
  }
  for (let i = 0; i < out.length; i++) out[i] /= all;
  return out;
}

const around = (i) => {
  const x = i % W;
  const y = (i - x) / W;
  return [y * W + ((x + 1) % W), y * W + ((x + W - 1) % W), ...(y ? [i - W] : []), ...(y < H - 1 ? [i + W] : [])];
};

export function makePlanet() {
  const high = noise(W, H, 7, 5, 11);
  const sorted = Float32Array.from(high).sort();
  const sea = sorted[Math.floor(sorted.length * 0.47)];
  const land = new Uint8Array(W * H); // 0: water, 1 to 5: land, higher and higher
  for (let i = 0; i < land.length; i++) land[i] = high[i] < sea ? 0 : 1 + Math.min(4, Math.floor(((high[i] - sea) / (1 - sea)) * 12));

  // The bodies of water, smallest first.
  const body = new Int16Array(W * H).fill(-1);
  const bodies = [];
  for (let s = 0; s < land.length; s++) {
    if (land[s] || body[s] >= 0) continue;
    const tiles = [s];
    body[s] = bodies.length;
    for (const i of tiles) for (const j of around(i)) if (!land[j] && body[j] < 0) tiles.push(j), (body[j] = bodies.length);
    bodies.push(tiles);
  }
  const order = [...bodies].sort((a, b) => a.length - b.length);

  // When each spot clears, 0 to 1. Lakes one by one, early on; large ones and the ocean outward from a few shores.
  const oneByOne = new Float32Array(W * H);
  const ocean = new Uint8Array(W * H);
  const next = random(5);
  order.forEach((tiles, n) => {
    const small = tiles.length < 900;
    const from = small ? (n / order.length) * 0.45 : 0.3;
    if (small) return tiles.forEach((i) => (oneByOne[i] = from));
    for (const i of tiles) ocean[i] = 1;
    const shore = tiles.filter((i) => around(i).some((j) => land[j]));
    const far = new Float32Array(W * H).fill(-1);
    const front = Array.from({ length: 5 }, () => shore[Math.floor(next() * shore.length)]);
    for (const i of front) far[i] = 0;
    for (const i of front) for (const j of around(i)) if (!land[j] && far[j] < 0) (far[j] = far[i] + 0.4 + high[j] * 1.6), front.push(j);
    const most = front.reduce((m, i) => Math.max(m, far[i]), 1);
    for (const i of tiles) oneByOne[i] = from + (1 - from) * (Math.max(0, far[i]) / most) ** 0.7;
  });
  // The deeper, the darker.
  const deep = new Float32Array(W * H);
  for (let i = 0; i < deep.length; i++) if (!land[i]) deep[i] = Math.min(3, Math.floor(((sea - high[i]) / sea) * 9)) / 3;
  // A few patches of slime, to compare colours with.
  const slimy = noise(W, H, 22, 3, 31);
  const slime = new Uint8Array(W * H);
  for (let i = 0; i < slime.length; i++) slime[i] = land[i] && slimy[i] > 0.66 ? 1 : 0;
  return { land, oneByOne, ocean, deep, slime, count: bodies.length };
}
