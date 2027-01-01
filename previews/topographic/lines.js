// Contour lines: the edge round all the sectors at a height or above, as closed loops, with corners as round as you like.

import { H, W } from './land.js';

/** Goes round every patch of sectors where `inside` is true. Each loop: its corners, [x, y, x, y...] in sectors. */
function outline(inside) {
  const V = W + 1;
  // For each corner of the grid, the edges that leave it (a bit each: 1 right, 2 down, 4 left, 8 up), with the patch on their right.
  const out = new Uint8Array(V * (H + 1));
  const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && inside[y * W + x];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) out[y * V + x] |= 1;
      if (!at(x + 1, y)) out[y * V + x + 1] |= 2;
      if (!at(x, y + 1)) out[(y + 1) * V + x + 1] |= 4;
      if (!at(x - 1, y)) out[(y + 1) * V + x] |= 8;
    }
  const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const loops = [];
  for (let start = 0; start < out.length; start++)
    while (out[start]) {
      let v = start;
      let way = [0, 1, 2, 3].find((d) => out[v] & (1 << d));
      const loop = [];
      const first = way;
      let before = -1;
      do {
        if (way !== before) loop.push(v % V, Math.floor(v / V));
        out[v] &= ~(1 << way);
        before = way;
        v += STEP[way][0] + STEP[way][1] * V;
        // (Right first: two patches that only touch at a corner stay two.)
        way = [1, 0, 3].map((turn) => (before + turn) % 4).find((d) => out[v] & (1 << d));
      } while (v !== start && way !== undefined);
      if (before === first) loop.splice(0, 2);
      loops.push(loop);
    }
  return loops;
}

/** Cuts each corner off with a quarter circle. round: 0 (square) to 1 (half the shorter side: a square patch becomes a circle). */
function rounded(loop, round, fine) {
  const n = loop.length / 2;
  const out = [];
  for (let k = 0; k < n; k++) {
    const [x, y] = [loop[k * 2], loop[k * 2 + 1]];
    const p = ((k + n - 1) % n) * 2;
    const q = ((k + 1) % n) * 2;
    const a = Math.abs(x - loop[p]) + Math.abs(y - loop[p + 1]);
    const b = Math.abs(loop[q] - x) + Math.abs(loop[q + 1] - y);
    const r = (round * Math.min(a, b)) / 2;
    if (!r) out.push(x, y);
    else {
      const [ix, iy] = [Math.sign(loop[p] - x), Math.sign(loop[p + 1] - y)];
      const [ox, oy] = [Math.sign(loop[q] - x), Math.sign(loop[q + 1] - y)];
      const parts = Math.ceil(3 + r * 4);
      for (let i = 0; i <= parts; i++) {
        const t = (i / parts) * (Math.PI / 2);
        const [u, v] = [r * (1 - Math.sin(t)), r * (1 - Math.cos(t))];
        out.push(x + ix * u + ox * v, y + iy * u + oy * v);
      }
    }
  }
  if (!fine) return out;
  // (Evened out: a point at least every third of a sector.)
  const even = [];
  for (let k = 0; k < out.length; k += 2) {
    const [x, y] = [out[k], out[k + 1]];
    const [u, v] = [out[(k + 2) % out.length], out[(k + 3) % out.length]];
    const far = Math.hypot(u - x, v - y);
    if (far < 0.02) continue;
    const parts = Math.ceil(far * 3);
    for (let i = 0; i < parts; i++) even.push(x + ((u - x) * i) / parts, y + ((v - y) * i) / parts);
  }
  return even;
}

/** Irons out the steps of a slanting edge. Each pass pulls points toward their neighbours, then pushes back a little, so small loops don't shrink away. */
function ironed(loop, passes) {
  let now = Float32Array.from(loop);
  const n = now.length;
  if (n < 12) return now;
  for (let pass = 0; pass < passes * 2; pass++) {
    const k = pass % 2 ? -0.53 : 0.5;
    const next = new Float32Array(n);
    for (let i = 0; i < n; i++) next[i] = now[i] + k * ((now[(i + n - 2) % n] + now[(i + 2) % n]) / 2 - now[i]);
    now = next;
  }
  return now;
}

/** The smooth loops round the sectors where `inside` is true, each with the box it lies in. */
export function contours(inside, round, iron) {
  return outline(inside).map((loop) => {
    const points = ironed(rounded(loop, round, iron > 0), iron * 3);
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < points.length; i += 2) {
      box[0] = Math.min(box[0], points[i]);
      box[1] = Math.min(box[1], points[i + 1]);
      box[2] = Math.max(box[2], points[i]);
      box[3] = Math.max(box[3], points[i + 1]);
    }
    return { points, box };
  });
}
