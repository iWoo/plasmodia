/** Always the same "random" numbers (so everyone sees the same card). */
export function random(seed) {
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
