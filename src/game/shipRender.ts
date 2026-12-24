// The ship in orbit, seen at the furthest zoom (far orbit): a rack of Command Centers waiting to be
// dropped, parked over the newest one. When a Command Center is lost, the ship moves over the
// new spot and drops the next (Game.ts times it; CONFIG.globe.far). Only for show: no rules here.

import type { Assets } from '../engine/assets';
import { CONFIG } from './config';

/** A Command Center on its way down. */
export interface DropView {
  /** The tile it lands on. */
  tx: number;
  ty: number;
  /** Which slot of the rack it left. */
  slot: number;
  /** How far down it is (0 to 1), then how far through its landing flash (0 to 1). */
  fall: number;
  flash: number;
}

export interface ShipView {
  /** The tile it's over (can be between tiles while it moves). */
  tx: number;
  ty: number;
  /** How many Command Centers it still carries. */
  pods: number;
  /** How solid it is (it fades in as you zoom out). */
  alpha: number;
  /** The canvas's width in screen points, to size the ship by. */
  screenWidth: number;
  drop: DropView | null;
}

interface Point {
  x: number;
  y: number;
}

/**
 * How many Command Centers are left on the rack after this many were sent down on this planet.
 * The rack is refilled once it's empty (there's always another one).
 */
export function podsLeft(sent: number) {
  const n = CONFIG.globe.far.ship.slots.length;
  return n - (sent % n);
}

/** One art pixel of the ship, in frame pixels: whole, so its pixels stay even. `unit`: frame pixels per screen point. */
function artPixel(unit: number) {
  return Math.max(1, Math.round(CONFIG.globe.far.ship.scale * unit));
}

/** Draws a picture centred on a spot, `size` frame pixels per art pixel, kept crisp. */
function stamp(ctx: CanvasRenderingContext2D, assets: Assets, name: string, x: number, y: number, size: number) {
  const f = assets.get(name).frames[0];
  if (!f) return;
  const w = f.w * size;
  const h = f.h * size;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
}

export function drawShip(ctx: CanvasRenderingContext2D, assets: Assets, ship: ShipView, at: Point, unit: number) {
  const px = artPixel(unit);
  ctx.save();
  ctx.globalAlpha = ship.alpha;
  stamp(ctx, assets, 'ship.rack', at.x, at.y, px);
  for (const [x, y] of CONFIG.globe.far.ship.slots.slice(0, ship.pods)) stamp(ctx, assets, 'ship.pod', at.x + x * px, at.y + y * px, px);
  ctx.restore();
}

/** The Command Center falling from the ship (`from`) to the ground (`to`) with a burning trail, then the flash as it lands. */
export function drawDrop(ctx: CanvasRenderingContext2D, assets: Assets, d: DropView, from: Point, to: Point, unit: number) {
  const px = artPixel(unit);
  const [sx, sy] = CONFIG.globe.far.ship.slots[d.slot] ?? [0, 0];
  const colors = CONFIG.globe.far.drop.colors;
  const square = (x: number, y: number, size: number) => ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  /** Where it is, `t` of the way down (picking up speed). */
  const along = (t: number) => {
    const e = t * t;
    const x0 = from.x + sx * px;
    const y0 = from.y + sy * px;
    return { x: x0 + (to.x - x0) * e, y: y0 + (to.y - y0) * e };
  };
  ctx.save();
  if (d.fall < 1) {
    // The trail grows as it hits the air.
    const TRAIL = 7;
    for (let i = TRAIL; i >= 1; i--) {
      const p = along(Math.max(0, d.fall - i * 0.03));
      ctx.globalAlpha = d.fall * (1 - i / (TRAIL + 1));
      ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor((i / (TRAIL + 1)) * colors.length))];
      square(p.x, p.y, px * 2);
    }
    ctx.globalAlpha = 1;
    const p = along(d.fall);
    // (Smaller as it gets further from the camera.)
    stamp(ctx, assets, 'ship.pod', p.x, p.y, px * (1 - 0.6 * d.fall));
  } else if (d.flash < 1) {
    // A burst of squares flying out, and a bright middle.
    ctx.globalAlpha = 1 - d.flash;
    ctx.fillStyle = colors[0];
    square(to.x, to.y, px * 4 * (1 - d.flash));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = px * (2 + 9 * d.flash);
      ctx.fillStyle = colors[i % colors.length];
      square(to.x + Math.cos(a) * r, to.y + Math.sin(a) * r, px);
    }
  }
  ctx.restore();
}
