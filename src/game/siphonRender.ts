// The Thermal Siphon's laser: a bolt of heat that leaves its opening and fades as it rises into space.
// Its pictures are painted once and kept, so each bolt is one copy a frame. Only looks. CONFIG.siphonBeam.

import type { Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { resting } from './recovery';
import { defOf, working, type Building, type World } from './world';

/** The width of the picture: 2 pixels of bright middle, and 2 of glow on each side. */
const WIDE = 6;

/** The siphons on screen when the last frame was drawn. */
let shown: Building[] = [];

/** Which picture of its bolt a siphon shows now (-1: none). They don't all fire at once. */
function boltStep(w: World, b: Building): number {
  const { every, steps, fps } = CONFIG.siphonBeam;
  if (!working(b) || resting(w, b)) return -1;
  const step = Math.floor(((w.time + ((b.tx * 7 + b.ty * 13) % 10) * (every / 10)) % every) * fps);
  return step < steps ? step : -1;
}

/** Changes while a bolt shows (so the frame is drawn again): for Game.ts's frameSignature. */
export function siphonSignature(w: World): string {
  return shown.map((b) => boltStep(w, b)).join();
}

let bolt: Sprite | null = null;
/** The bolt's pictures, side by side: it leaves the opening (at the bottom), climbs, and fades with height. */
function boltPictures(): Sprite {
  if (bolt) return bolt;
  const { steps, length, bolt: long, colors } = CONFIG.siphonBeam;
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.canvas.width = WIDE * steps;
  ctx.canvas.height = length;
  for (let i = 0; i < steps; i++) {
    const head = ((i + 1) / steps) * (1 + long);
    for (let y = 0; y < length; y++) {
      const up = y / length;
      if (up > head || up < head - long) continue;
      const solid = (1 - up) ** 1.5;
      // (From the glow at the edges to the bright middle.)
      [colors[2], colors[1], colors[0]].forEach((color, k) => {
        ctx.globalAlpha = solid * [0.3, 0.7, 1][k];
        ctx.fillStyle = color;
        ctx.fillRect(i * WIDE + k, length - 1 - y, WIDE - k * 2, 1);
      });
    }
  }
  const frames = Array.from({ length: steps }, (_, i) => ({ image: ctx.canvas, sx: i * WIDE, sy: 0, w: WIDE, h: length }));
  bolt = { frames, fps: 1, loop: false, anchorX: WIDE / 2, anchorY: length };
  return bolt;
}

/** Draws the bolts of the siphons on screen (`small`: zoomed out too far to see them). */
export function drawSiphonBeams(r: PixelRenderer, w: World, onScreen: { b: Building; off: number }[], small: boolean) {
  shown = [];
  if (small) return;
  const ts = CONFIG.map.tileSize;
  const [ox, oy] = CONFIG.siphonBeam.opening;
  for (const { b, off } of onScreen) {
    if (!defOf(b.type).draws) continue;
    shown.push(b);
    const step = boltStep(w, b);
    if (step >= 0) r.drawSprite(boltPictures(), b.tx * ts + off + ox, b.ty * ts + oy + 2, 0, step);
  }
}
