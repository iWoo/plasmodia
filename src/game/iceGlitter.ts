// Glitter on frozen lakes: as noon passes over, single pixels on the ice's lit edge flash and fade. (Not the water's sparkles:
// waterRender.ts, nor the frost on the lens.) Which pixels are on the edge is kept from when the ice was painted, so there's nothing to
// search for. Only looks. CONFIG.ice.glitter.

import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_W, deltaX, wrapX } from './grid';
import { noonX } from './sun';
import { CHUNK, edgesShown } from './terrainRender';
import type { World } from './world';

/** Some glittered in the last picture (or could have: the noon line is near some ice's edge). */
let on = false;
/** For Game.ts's frameSignature: changes as often as the glitter does. */
export const glitterSignature = (w: World) => (on ? Math.floor((w.time * CONFIG.ice.glitter.steps) / CONFIG.ice.glitter.fade) : 0);

/** A steady "random" number, 0 to 1. */
function random(a: number, b: number): number {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawGlitter(r: PixelRenderer, w: World) {
  on = false;
  const cfg = CONFIG.ice.glitter;
  const ts = CONFIG.map.tileSize;
  if (!edgesShown.length || cfg.share <= 0 || r.worldScale * ts < CONFIG.water.minTilePx) return;
  const noon = noonX(w.dayPhase);
  const across = CHUNK * ts;
  const { x: vx, y: vy, w: vw, h: vh } = r.view;
  for (const { edges, cx, cy } of edgesShown) {
    // (Most of the day the noon line is nowhere near.)
    if (Math.abs(deltaX(noon, wrapX((cx + 0.5) * CHUNK))) > cfg.tiles + CHUNK / 2) continue;
    for (const [tile, pixels] of edges) {
      const tx = wrapX(cx * CHUNK + (tile % CHUNK));
      const ty = cy * CHUNK + Math.floor(tile / CHUNK);
      const near = 1 - Math.abs(deltaX(noon, tx)) / cfg.tiles;
      const i = ty * MAP_W + tx;
      if (near <= 0 || w.slime[i]) continue;
      on = true;
      // Each tile has a few glints. Each has its turn every so often, out of step with the others, and each time on another pixel.
      for (let n = 0; n < cfg.perTile; n++) {
        const seed = i + n * MAP_W * MAP_H;
        const turns = w.time / cfg.every + random(seed, 1);
        const turn = Math.floor(turns);
        const age = ((turns - turn) * cfg.every) / cfg.fade;
        // (Few at first, most as noon passes over.)
        if (age >= 1 || random(seed, turn * 2 + 2) >= cfg.share * near) continue;
        const at = pixels[Math.floor(random(seed, turn * 2 + 3) * pixels.length)];
        const x = cx * across + (at % across);
        const y = cy * across + Math.floor(at / across);
        if (x < vx || y < vy || x > vx + vw || y > vy + vh) continue;
        r.fillRect(x, y, 1, 1, cfg.colour, cfg.strength * (1 - Math.floor(age * cfg.steps) / cfg.steps));
      }
    }
  }
}
