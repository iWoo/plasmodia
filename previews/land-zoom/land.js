// The captured planet: what each tile is, how high, and its ice, with the busiest minute of ice
// changes out of two hours of play, to replay.

import { LEVEL, MAP_H, MAP_W, POLE_ROWS, TERRAIN, artSizes, coldAt, setSnowy } from './today.js';

export { LEVEL, MAP_H, MAP_W, TERRAIN };
const N = MAP_W * MAP_H;
export const ART = ['soil', 'rocks', 'mountain', 'snow', 'craters', 'ice', 'riverbed', 'dry-lake', 'river'];

async function pixels(name) {
  const i = new Image();
  i.src = `./art/${name}.png`;
  await i.decode();
  const c = document.createElement('canvas');
  c.width = i.width;
  c.height = i.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(i, 0, 0);
  return { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}

export async function load() {
  const [packed, ...art] = await Promise.all([fetch('./land.bin'), ...ART.map(pixels)]);
  const bytes = await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(bytes);
  const seed = view.getUint32(4, true);
  const terrain = new Uint8Array(N);
  const height = new Uint8Array(N);
  const ice = new Uint8Array(N);
  const pools = new Uint8Array(N);
  const snowy = new Uint8Array(N);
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
  const changes = [];
  for (let o = 8 + N * 2; o < view.byteLength; o += 6) changes.push({ step: view.getUint16(o, true), tile: view.getUint16(o + 2, true) | (view.getUint8(o + 4) << 16), now: view.getUint8(o + 5) });
  // The part of the map where the ice changes most.
  const count = new Map();
  for (const c of changes) {
    const spot = Math.floor(Math.floor(c.tile / MAP_W) / 40) * 1000 + Math.floor((c.tile % MAP_W) / 40);
    count.set(spot, (count.get(spot) ?? 0) + 1);
  }
  const [spot] = [...count].sort((a, b) => b[1] - a[1])[0];
  const busy = { x: (spot % 1000) * 40 + 20, y: Math.floor(spot / 1000) * 40 + 20 };
  const [soil, rocks, mountain, snow, craters, ...layers] = art;
  return { busy, terrain, height, ice, pools, snowy, frost, seed, sizes: artSizes({ soil, rocks, mountain, snow, craters, layers }, 32), layers, ...replay(ice, pools, changes) };
}

/** Plays the ice changes at the speed they happened, then backwards, over and over. `advance` gives the tiles that changed. */
function replay(ice, pools, changes) {
  const STEPS = 3600;
  // (Backwards: what each tile was before.)
  const was = changes.map((c) => {
    const old = ice[c.tile] | (pools[c.tile] << 1);
    ice[c.tile] = c.now & 1;
    pools[c.tile] = c.now >> 1;
    return old;
  });
  const put = (tile, v) => {
    ice[tile] = v & 1;
    pools[tile] = v >> 1;
  };
  for (let k = changes.length - 1; k >= 0; k--) put(changes[k].tile, was[k]);
  let at = 0;
  let next = 0;
  let way = 1;
  return {
    advance(steps = 1) {
      const out = [];
      at += steps * way;
      if (way > 0) while (next < changes.length && changes[next].step <= at) put(changes[next].tile, changes[next].now), out.push(changes[next++].tile);
      else while (next > 0 && changes[next - 1].step > at) put(changes[--next].tile, was[next]), out.push(changes[next].tile);
      if (at >= STEPS) way = -1;
      if (at <= 0) way = 1;
      return out;
    },
  };
}
