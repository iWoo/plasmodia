// The ice on lakes, in four ways. Each gives the colour of one pixel of it: u, v is the place on the map in sectors.

const hash = (x, y, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth random values, 0 to 1, `cell` sectors across. */
export function noise(x, y, cell, seed) {
  const [u, v] = [x / cell, y / cell];
  const [ix, iy] = [Math.floor(u), Math.floor(v)];
  const s = (t) => t * t * (3 - 2 * t);
  const [sx, sy] = [s(u - ix), s(v - iy)];
  const a = hash(ix, iy, seed) + (hash(ix + 1, iy, seed) - hash(ix, iy, seed)) * sx;
  const b = hash(ix, iy + 1, seed) + (hash(ix + 1, iy + 1, seed) - hash(ix, iy + 1, seed)) * sx;
  return a + (b - a) * sy;
}
/** Plates: the nearest of the random points `size` sectors apart. How far it is, how far the edge with the next plate is, and the plate's own number. */
function plate(x, y, size, seed) {
  const [u, v] = [x / size, y / size];
  const [ix, iy] = [Math.floor(u), Math.floor(v)];
  let best = { d: 9 };
  const all = [];
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const p = { x: ix + i + 0.12 + 0.76 * hash(ix + i, iy + j, seed), y: iy + j + 0.12 + 0.76 * hash(ix + i, iy + j, seed + 1), id: hash(ix + i, iy + j, seed + 2) };
      p.d = Math.hypot(p.x - u, p.y - v);
      all.push(p);
      if (p.d < best.d) best = p;
    }
  let edge = 9;
  for (const p of all) {
    if (p === best) continue;
    const [dx, dy] = [p.x - best.x, p.y - best.y];
    edge = Math.min(edge, ((best.x + p.x) / 2 - u) * (dx / Math.hypot(dx, dy)) + ((best.y + p.y) / 2 - v) * (dy / Math.hypot(dx, dy)));
  }
  return { d: best.d * size, edge: edge * size, id: best.id };
}
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
/** In flat steps, like pixel art. */
const steps = (t, n) => Math.round(Math.min(1, Math.max(0, t)) * n) / n;

const WHITE = [233, 239, 245];
const GREY = [179, 198, 212];
const BLUE = [104, 158, 190];
const DEEP = [38, 74, 98];

/** The water's own colour as it looks through ice: paler, but a little stronger in colour, so polluted, clean and other water can be told apart. */
function through(water) {
  const grey = (water[0] + water[1] + water[2]) / 3;
  return water.map((v) => Math.max(0, Math.min(255, (grey + (v - grey) * 2) * 0.62 + 78)));
}
/** What's seen in the cracks: the water itself, darker. */
const crack = (water, seen) => mix(DEEP, water.map((v) => v * 0.6), seen);

/** Which way the wind blows at a place (radians). It turns from one region to the next, as on a real planet; turns: how much, 0 (the same everywhere) to 1. */
export const windAt = (u, v, turns) => 0.35 + ((noise(u, v, 38, 91) - 0.5) * 2 + (noise(u, v, 13, 92) - 0.5) * 0.7) * Math.PI * turns;

/** Drifts of snow, long the way the wind blows: 0 (bare) to 1. */
function drifts(u, v, size, turns) {
  const wind = windAt(u, v, turns);
  const [x, y] = [Math.cos(wind) * 0.36 * size, Math.sin(wind) * 0.36 * size];
  let sum = 0;
  for (let k = -4; k <= 4; k++) sum += noise(u + x * k, v + y * k, 0.55 * size, 61);
  return 0.5 + (sum / 9 - 0.5) * 2;
}

/**
 * c: { u, v, water: the water's own colour there, px: one pixel in sectors, size: times the usual, blue, detail: 0 to 1,
 * seen: how much the water shows through, 0 to 1; turns: see windAt; shore: how far it is over the ice to the land the snow blows from, in
 * sectors (from: which way that is, in radians); open: how far open water is; reach, thick: the snow beside land }
 */
export const ICE = {
  today: { name: 'As it is now', about: 'The same as ice on land.', at: null },
  clear: {
    name: 'Clear ice',
    about: 'Dark and see-through, with a few long white cracks. Real lakes freeze like this in calm cold: "black ice".',
    at({ u, v, water, px, size, blue, detail, seen }) {
      // (The ice takes its colour from the water under it, as far as that shows through.)
      const own = mix([126, 140, 150], BLUE, blue);
      let c = mix(mix(own, through(water), seen), WHITE, 0.08 * steps(noise(u, v, 4, 11), 2));
      const bend = (k) => (noise(u, v, 1.1, k) - 0.5) * 0.7;
      const main = plate(u + bend(21), v + bend(22), 5 * size, 31);
      const fine = plate(u + bend(23), v + bend(24), 2.2 * size, 35);
      if (fine.edge < Math.max(0.025, px * 0.5) && noise(u, v, 2.5, 41) > 0.55) c = mix(c, WHITE, 0.35 * detail);
      else if (main.edge < Math.max(0.1, px)) c = mix(c, WHITE, 0.18 * detail);
      if (main.edge < Math.max(0.035, px * 0.5)) c = mix(c, WHITE, 0.8 * detail);
      return c;
    },
  },
  shores: {
    name: 'Clear ice with snowy shores',
    about: 'The same clear ice, with snow blown onto it from the land it is frozen to: further on the side the wind comes from.',
    at(c) {
      const clear = ICE.clear.at(c);
      // (The wind carries it out from the land: far where it blows off the land, hardly at all where it blows onto it.)
      const reach = c.reach * (1 + 0.6 * Math.cos(windAt(c.u, c.v, c.turns) - c.from));
      if (reach <= 0 || c.shore > reach * 1.5) return clear;
      // (Ragged, along the drifts. None at the thin edge beside open water.)
      const snow = (1 - c.shore / reach + (drifts(c.u, c.v, 0.8, c.turns) - 0.45) * 1.1) * Math.min(1, c.open / 0.7);
      return mix(clear, WHITE, steps(snow * 1.4, 4) * c.thick);
    },
  },
  plates: {
    name: 'Broken plates',
    about: 'Large flat plates with dark water in the cracks between them, like sea ice in spring.',
    at({ u, v, water, px, size, blue, detail, seen }) {
      const bend = (k) => (noise(u, v, 0.8, k) - 0.5) * 0.35;
      const p = plate(u + bend(51), v + bend(52), 2.1 * size, 55);
      const lit = plate(u - px * 1.5 + bend(51), v - px * 1.5 + bend(52), 2.1 * size, 55);
      const base = mix(mix(mix(WHITE, GREY, 0.7), BLUE, blue * 0.55), through(water), seen * 0.35);
      if (p.edge < Math.max(0.055, px * 0.55)) return mix(base, crack(water, seen), 0.35 + 0.5 * detail);
      const c = mix(base, p.id > 0.5 ? WHITE : BLUE, steps(Math.abs(p.id - 0.5) * 2, 3) * 0.4 * detail);
      // (The upper left edge of each catches the light.)
      return lit.id !== p.id ? mix(c, WHITE, 0.6 * detail) : c;
    },
  },
  snow: {
    name: 'Wind-blown snow',
    about: 'Blue ice swept bare in places, with long drifts of snow lying the way the wind blows there.',
    at({ u, v, water, size, blue, detail, seen, turns }) {
      const drift = drifts(u, v, size, turns);
      const bare = mix(mix(GREY, BLUE, blue), through(water), seen * 0.6);
      const t = (drift - 0.5) * (2 + 5 * detail) + 0.5;
      return mix(bare, WHITE, steps(t, 3) * (0.35 + 0.6 * detail));
    },
  },
  pancake: {
    name: 'Pancake ice',
    about: 'Round plates with raised rims, packed side by side: what moving water freezes into.',
    at({ u, v, water, px, size, blue, detail, seen }) {
      const p = plate(u, v, 0.85 * size, 71);
      const base = mix(mix(GREY, BLUE, blue * 0.7), through(water), seen * 0.35);
      // (Round where there's room, flattened where two press together. Slush in between.)
      const inside = Math.min(p.edge, (0.56 + 0.1 * p.id) * 0.85 * size - p.d);
      if (inside < Math.max(0.03, px * 0.5)) return mix(base, crack(water, seen), 0.3 + 0.5 * detail);
      if (inside < Math.max(0.03, px * 0.5) + Math.max(0.07, px)) return mix(base, WHITE, 0.3 + 0.6 * detail);
      return mix(base, WHITE, steps(p.id, 2) * 0.25);
    },
  },
};
