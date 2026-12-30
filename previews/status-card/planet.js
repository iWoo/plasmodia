// The planet: a real map from the game (land.bin), how far each part of it has recovered, and how it looks from orbit.

import { GLOBE_H, LEVEL, MAP_H, MAP_W, POLE_ROWS, TERRAIN, artSizes, coldAt, setSnowy } from './today.js';
import { noise } from './noise.js';

export const N = MAP_W * MAP_H;
/** Where the Command Center stands: on a continent, with a coast and mountains close by. */
export const START = { x: 396, y: 258 };
/** Colours chosen on the pages Haze and water, and Plant colours. */
export const HAZE = [176, 113, 74];
export const DIRTY = '#5a2b22';
export const CLEAN = '#22404e';
export const GREENS = [[108, 143, 92], [31, 95, 60], [63, 143, 90]];
export const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
export const clamp = (x) => Math.min(1, Math.max(0, x));
export const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

const LAND = [[51, 38, 43], [61, 46, 52], [72, 55, 61], [84, 65, 71], [96, 76, 82]];
const SLIME = [201, 220, 72];
const ICE = [176, 190, 206];
const REACH = 1.08;

export async function picture(src) {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}
async function pixels(name) {
  const i = await picture(`./art/${name}.png`);
  const ctx = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
  ctx.drawImage(i, 0, 0);
  return { data: ctx.getImageData(0, 0, i.width, i.height).data, w: i.width, h: i.height };
}

export async function loadPlanet() {
  const names = ['soil', 'rocks', 'mountain', 'snow', 'craters', 'ice', 'riverbed', 'dry-lake', 'river'];
  const [packed, ...art] = await Promise.all([fetch('./land.bin'), ...names.map(pixels)]);
  const view = new DataView(await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const seed = view.getUint32(4, true);
  const [terrain, height, ice, pools, snowy] = Array.from({ length: 5 }, () => new Uint8Array(N));
  const frost = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = view.getUint8(8 + i * 2);
    const b = view.getUint8(9 + i * 2);
    terrain[i] = a & 15;
    height[i] = a >> 4;
    ice[i] = b & 1;
    pools[i] = (b >> 1) & 1;
    snowy[i] = b >> 2;
    frost[i] = coldAt(i % MAP_W, Math.floor(i / MAP_W) + POLE_ROWS, seed).frost;
  }
  setSnowy(snowy);
  const [soil, rocks, mountain, snow, craters, ...layers] = art;
  const isWater = (i) => height[i] < LEVEL.land;
  return {
    seed, terrain, height, ice, pools, snowy, frost, isWater,
    sizes: artSizes({ soil, rocks, mountain, snow, craters, layers }, 32),
    clears: whenClear(isWater),
    // (Where plants come back first, and where slime grows.)
    plants: noise(MAP_W, MAP_H, 22, 4, 31),
    slime: noise(MAP_W, MAP_H, 40, 3, 90),
    wide: noise(MAP_W, GLOBE_H, 6, 4, 71),
    fine: noise(MAP_W, GLOBE_H, 13, 4, 72),
  };
}

/** When each water sector clears, from 0 to 1: lakes one by one, the smallest first, then the ocean outward from a few shores. */
function whenClear(isWater) {
  const out = new Float32Array(N);
  const seen = new Uint8Array(N);
  const around = (i) => {
    const x = i % MAP_W;
    return [i - x + ((x + 1) % MAP_W), i - x + ((x + MAP_W - 1) % MAP_W), ...(i >= MAP_W ? [i - MAP_W] : []), ...(i < N - MAP_W ? [i + MAP_W] : [])];
  };
  const bodies = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || !isWater(s)) continue;
    const tiles = [s];
    seen[s] = 1;
    for (const i of tiles) for (const j of around(i)) if (!seen[j] && isWater(j)) tiles.push(j), (seen[j] = 1);
    bodies.push(tiles);
  }
  bodies.sort((a, b) => a.length - b.length);
  bodies.forEach((tiles, n) => {
    if (tiles.length < 1500) return tiles.forEach((i) => (out[i] = 0.05 + (n / bodies.length) * 0.5));
    const far = new Map();
    const shore = tiles.filter((i) => around(i).some((j) => !isWater(j)));
    const front = Array.from({ length: 6 }, (_, k) => shore[Math.floor(((k + 0.5) / 6) * shore.length)]);
    for (const i of front) far.set(i, 0);
    for (const i of front) for (const j of around(i)) if (isWater(j) && !far.has(j)) far.set(j, far.get(i) + 1), front.push(j);
    const most = Math.max(1, far.get(front.at(-1)));
    for (const i of tiles) out[i] = 0.4 + 0.58 * (far.get(i) / most) ** 0.7;
  });
  return out;
}

export const hasPlants = (planet, i, biomass) => !planet.isWater(i) && !planet.ice[i] && planet.height[i] < LEVEL.mountain + 1 && planet.plants[i] < 0.22 + biomass * 0.62 && biomass > 0.01;
export const greenAt = (planet, i) => GREENS[Math.min(2, Math.floor(planet.slime[i] * 4.5) % 3)];

/** The planet from orbit, with the station in the middle: a picture that's see-through round it. r: its radius in pixels. parts: how recovered each part is. */
export function globe(planet, r, parts) {
  const size = Math.ceil(r * REACH) * 2 + 2;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const [dirty, clean] = [rgb(DIRTY), rgb(CLEAN)];
  const wrap = (x) => (((x | 0) % MAP_W) + MAP_W) % MAP_W;
  const colourAt = (u, row) => {
    const y = row - POLE_ROWS;
    if (y < 0 || y >= MAP_H) return ICE;
    const i = y * MAP_W + u;
    if (planet.ice[i]) return ICE;
    let c;
    if (planet.isWater(i)) c = (planet.clears[i] < parts.water ? clean : dirty).map((v) => v * (0.7 + planet.height[i] * 0.075));
    else {
      c = planet.terrain[i] === TERRAIN.snow ? ICE : LAND[Math.min(4, Math.floor((planet.height[i] - LEVEL.land) / 2))];
      if (hasPlants(planet, i, parts.biomass)) c = c.map((v, k) => v + (greenAt(planet, i)[k] - v) * 0.75);
      else if (planet.slime[i] > 0.69 && planet.frost[i] < 0.2) c = SLIME;
    }
    return c.map((v, k) => v + (ICE[k] - v) * planet.frost[i] * 0.6);
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - size / 2) / r;
      const dy = (y + 0.5 - size / 2) / r;
      const d = Math.hypot(dx, dy);
      if (d >= REACH) continue;
      let c = [120, 150, 255];
      let a = 0;
      if (d <= 1) {
        const z = Math.sqrt(1 - d * d);
        const lit = 0.12 + 0.88 * smooth((-dx * 0.75 - dy * 0.2 + z * 0.6 + 0.25) / 0.6);
        c = colourAt(wrap((Math.atan2(dx, z) / (2 * Math.PI)) * MAP_W + START.x), Math.min(GLOBE_H - 1, ((Math.asin(dy) / Math.PI + 0.5) * GLOBE_H) | 0)).map((v) => v * lit);
        a = 1;
      }
      // Clean air: a thin blue glow round the edge.
      const blue = d > 0.96 ? 0.25 * parts.air * clamp((REACH - d) / (REACH - 0.96)) : 0;
      if (d > 1) a = blue;
      else c = c.map((v, k) => v + ([120, 150, 255][k] - v) * blue);
      // Haze: thinner and in patches as the air recovers.
      const e = d / REACH;
      const z = Math.sqrt(1 - e * e);
      const u = (Math.atan2(dx / REACH, z) / (2 * Math.PI)) * MAP_W + START.x;
      const v = Math.min(GLOBE_H - 1, ((Math.asin(dy / REACH) / Math.PI + 0.5) * GLOBE_H) | 0) * MAP_W;
      const n = planet.wide[v + wrap(u)] * 0.6 + planet.fine[v + wrap(u + 90)] * 0.4;
      const edge = d > 1 ? 0.75 * (1 - (d - 1) / (REACH - 1)) : 0.55 + 0.45 * (1 - Math.sqrt(1 - d * d));
      const k = Math.round(smooth(((n - 0.3) / 0.4 + 0.25 - parts.air * 1.1) / 0.5) * 0.5 * (1 - parts.air ** 3) * edge * 16) / 16;
      if (k > 0) {
        const lit = 0.08 + 0.92 * smooth((-dx * 0.7 - dy * 0.19 + z * 0.6 + 0.35) / 0.7);
        const all = k + a * (1 - k);
        c = c.map((q, m) => (HAZE[m] * lit * k + q * a * (1 - k)) / all);
        a = all;
      }
      image.data.set([c[0], c[1], c[2], a * 255], (y * size + x) * 4);
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
