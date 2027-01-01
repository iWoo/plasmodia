// The planet: a real map from the game (land.bin), with the ice on it.

import { LEVEL, MAP_H, MAP_W, artSizes, setSnowy } from './today.js';

export const N = MAP_W * MAP_H;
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
  for (let i = 0; i < N; i++) {
    const a = view.getUint8(8 + i * 2);
    const b = view.getUint8(9 + i * 2);
    terrain[i] = a & 15;
    height[i] = a >> 4;
    ice[i] = b & 1;
    pools[i] = (b >> 1) & 1;
    snowy[i] = b >> 2;
  }
  setSnowy(snowy);
  const [soil, rocks, mountain, snow, craters, ...layers] = art;
  const isWater = (i) => height[i] < LEVEL.land;
  return {
    seed, terrain, height, ice, pools, snowy, isWater,
    sizes: artSizes({ soil, rocks, mountain, snow, craters, layers }, 32),
  };
}
