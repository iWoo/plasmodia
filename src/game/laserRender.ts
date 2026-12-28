// The Command Center's laser (the orbiter's upgrade), drawn where the rules say it last shot
// (world.ts updateLaser): a flickering beam, and a burst where it lands. CONFIG.orbiter.laser.

import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_PX_W, deltaX } from './grid';
import type { World } from './world';
import { commandOf } from './world';

/** Seconds since the last shot, while its beam still shows (-1: it doesn't). */
function beamAge(w: World): number {
  const { shot } = w.cache.laser;
  const age = shot ? w.time - shot.at : -1;
  return age >= 0 && age < CONFIG.orbiter.laser.beamSeconds ? age : -1;
}

/** Changes while the beam shows (so the frame is drawn again): for Game.ts's frameSignature. */
export function laserSignature(w: World): number {
  const age = beamAge(w);
  return age < 0 ? 0 : 1 + Math.floor(age * 30);
}

export function drawLaser(r: PixelRenderer, w: World, copies: number[]) {
  const age = beamAge(w);
  const command = commandOf(w);
  if (age < 0 || !command) return;
  const { beamSeconds, colors } = CONFIG.orbiter.laser;
  const shot = w.cache.laser.shot!;
  const ts = CONFIG.map.tileSize;
  const x0 = (command.tx + 0.5) * ts;
  const y0 = (command.ty + 0.5) * ts;
  const left = 1 - age / beamSeconds;
  const beams = shot.spots.map(({ tx, ty }) => {
    const dx = deltaX(x0, (tx + 0.5) * ts, MAP_PX_W);
    const dy = (ty + 0.5) * ts - y0;
    return { dx, dy, steps: Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)))) };
  });
  for (const off of copies) for (const { dx, dy, steps } of beams) {
    // A soft edge three pixels wide, then the bright middle.
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + off + (dx * i) / steps);
      const y = Math.round(y0 + (dy * i) / steps);
      r.fillRect(x - 1, y - 1, 3, 3, colors[1], 0.25 * left);
      r.fillRect(x, y, 1, 1, colors[0], left);
    }
    // Where it lands: sparks flying out.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + shot.at;
      const d = 3 + (1 - left) * ts * 0.45;
      r.fillRect(Math.round(x0 + off + dx + Math.cos(a) * d), Math.round(y0 + dy + Math.sin(a) * d), 2, 2, colors[1 + (i % (colors.length - 1))], left);
    }
  }
}
