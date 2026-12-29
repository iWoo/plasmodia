// A stand-in planet: a map of land and water, what would grow at each spot, and when plants get there. Worked out once.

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

/** What grows at a spot (the order of a palette's colours). */
export const KINDS = ['Lake shore', 'Forest', 'Dry plains', 'Highland', 'Edge of the ice'];
export const ICE = 9;

/** How far each land spot is from the nearest of `from`, 0 to 1, over land only (and slower over rough ground). -1: out of reach. */
function reach(from, land, rough) {
  const far = new Float32Array(W * H).fill(-1);
  // (Steps go into buckets by distance, so the nearest are always done first.)
  const buckets = [[...from]];
  for (const i of from) far[i] = 0;
  for (let d = 0; d < buckets.length; d++)
    for (const i of buckets[d] ?? []) {
      if (Math.round(far[i]) !== d) continue;
      for (const j of around(i)) {
        if (!land[j]) continue;
        const to = d + 1 + Math.round(rough[j] * rough[j] * 9);
        if (far[j] >= 0 && far[j] <= to) continue;
        far[j] = to;
        (buckets[to] ??= []).push(j);
      }
    }
  // (By rank, so the same share of the land is reached in each step.)
  const all = far.filter((d) => d >= 0).sort();
  const rank = new Map();
  all.forEach((d, n) => rank.has(d) || rank.set(d, n / all.length));
  return far.map((d) => (d < 0 ? -1 : rank.get(d)));
}

export function makePlanet() {
  const high = noise(W, H, 6, 5, 23);
  const wobble = noise(W, H, 26, 3, 41);
  const grain = noise(W, H, 90, 2, 43);
  const sorted = Float32Array.from(high).sort();
  const sea = sorted[Math.floor(sorted.length * 0.54)];
  const top = sorted[Math.floor(sorted.length * 0.995)];
  const land = new Uint8Array(W * H); // 0: water, 1 to 5: land, higher and higher
  for (let i = 0; i < land.length; i++) land[i] = high[i] < sea ? 0 : 1 + Math.min(4, Math.floor(((high[i] - sea) / (top - sea)) * 5));

  // The continents: land that hangs together.
  const continent = new Int16Array(W * H).fill(-1);
  const continents = [];
  for (let s = 0; s < land.length; s++) {
    if (!land[s] || continent[s] >= 0) continue;
    const spots = [s];
    continent[s] = continents.length;
    for (const i of spots) for (const j of around(i)) if (land[j] && continent[j] < 0) spots.push(j), (continent[j] = continents.length);
    continents.push(spots);
  }

  // How far from water: shores are green first, and the middle of a continent is dry.
  const shore = [];
  for (let i = 0; i < land.length; i++) if (land[i] && around(i).some((j) => !land[j])) shore.push(i);
  const dry = reach(shore, land, new Float32Array(W * H));

  // What suits each spot: by its cold, its height and its water, with ragged borders.
  const kind = new Uint8Array(W * H);
  for (let i = 0; i < land.length; i++) {
    const lat = Math.abs(Math.floor(i / W) + 0.5 - H / 2) / (H / 2);
    const ragged = (wobble[i] - 0.5) * 0.5;
    const cold = lat + ragged * 0.35 + (land[i] - 1) * 0.03;
    if (cold > 0.8) kind[i] = ICE;
    else if (!land[i]) continue;
    else if (cold > 0.62) kind[i] = 4;
    else if (land[i] + ragged * 2.5 > 4.1) kind[i] = 3;
    else if (dry[i] + ragged * 1.1 < 0.16) kind[i] = 0;
    else if (dry[i] + ragged * 1.2 > 0.62) kind[i] = 2;
    else kind[i] = 1;
  }

  // When plants get to each spot, 0 to 1, in each way of spreading.
  const next = random(9);
  const seeders = [];
  for (const spots of continents) for (let n = 0; n < spots.length / 3500; n++) if (spots.length > 60) seeders.push(spots[Math.floor(next() * spots.length)]);
  const fromSeeders = reach(seeders, land, wobble);
  const fromShores = reach(shore, land, wobble);
  const evenly = noise(W, H, 34, 4, 47);
  const when = { seeders: fromSeeders, shores: fromShores, evenly: new Float32Array(W * H) };
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) continue;
    // (Islands nobody seeded: birds bring plants, late.)
    if (fromSeeders[i] < 0) fromSeeders[i] = 0.75 + wobble[i] * 0.25;
    when.evenly[i] = Math.min(1, Math.max(0, (evenly[i] - 0.25) * 2));
  }
  // The deeper, the darker.
  const deep = new Float32Array(W * H);
  for (let i = 0; i < deep.length; i++) if (!land[i]) deep[i] = Math.min(3, Math.floor(((sea - high[i]) / sea) * 9)) / 3;
  const slimy = noise(W, H, 22, 3, 31);
  const slime = new Uint8Array(W * H);
  for (let i = 0; i < slime.length; i++) slime[i] = land[i] && kind[i] !== ICE && slimy[i] > 0.66 ? 1 : 0;
  return { land, continent, kind, when, deep, grain, slime };
}
