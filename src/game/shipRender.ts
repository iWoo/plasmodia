// The ship in orbit, seen at the furthest zoom (far orbit): a rack of Command Centers waiting to be
// dropped, parked over the newest one. Missing ones are printed back, a pixel at a time. When a
// expedition ends, the ship moves over the new spot and drops the next (Game.ts times it;
// CONFIG.globe.far). Only drawing: how many are ready is a rule (world.ts: rack).

import type { Assets, Sprite } from '../engine/assets';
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
  /** How far below that it's drawn: a share of CONFIG.globe.far.ship.offset. */
  offset: number;
  /** How far each Command Center on it is printed (0 to 1 = ready). */
  rack: number[];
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

/** One pixel to print. */
interface Dot {
  x: number;
  y: number;
  color: string;
}

/** The Command Center as it's carried (cut out of its picture), its pixels, and the frame it was cut from. */
let pod: { from: Sprite['frames'][number]; canvas: HTMLCanvasElement; dots: Dot[] } | null = null;
/** Each slot's Command Center as printed so far: how many of its dots are down. */
const prints: { canvas: HTMLCanvasElement; dots: Dot[]; done: number }[] = [];

function podPicture(assets: Assets) {
  const f = assets.get(CONFIG.buildings[CONFIG.startBuilding].sprite).frames[0];
  if (!f) return null;
  if (pod?.from === f) return pod;
  const { size, radius } = CONFIG.globe.far.ship.pod;
  const canvas = blank(size);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(f.image, f.sx + (f.w - size) / 2, f.sy + (f.h - size) / 2, size, size, 0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const dots: Dot[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > radius) img.data[o + 3] = 0;
      if (img.data[o + 3] > 0) dots.push({ x, y, color: `rgb(${img.data[o]} ${img.data[o + 1]} ${img.data[o + 2]})` });
    }
  ctx.putImageData(img, 0, 0);
  prints.length = 0;
  pod = { from: f, canvas, dots };
  return pod;
}

function blank(size: number) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

/** Whether a pixel is one of the Command Center's (orange) lights. */
function isLight(d: Dot) {
  const [r, , b] = d.color.match(/\d+/g)!.map(Number);
  return r - b > 60;
}

/** The order a Command Center is printed in: each layer over the last, in random order (the same for a slot every time), then the lights clockwise from the top. */
function printOrder(all: Dot[], slot: number): Dot[] {
  const { pod: cut, printShades } = CONFIG.globe.far.ship;
  let seed = (slot + 1) * 7919;
  const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const shuffled = (list: Dot[]) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const mid = cut.size / 2;
  const out = (d: Dot) => Math.hypot(d.x + 0.5 - mid, d.y + 0.5 - mid);
  const [foundation, walls, infrastructure] = printShades;
  const tint = (list: Dot[], color: string) => shuffled(list).map((d) => ({ ...d, color }));
  const turn = (d: Dot) => (Math.atan2(d.x + 0.5 - mid, mid - d.y - 0.5) + Math.PI * 2) % (Math.PI * 2);
  return [
    ...tint(all, foundation),
    // The outer wall, an inner ring, and a cross between them.
    ...tint(all.filter((d) => out(d) > mid - 1.6 || Math.abs(out(d) - mid / 2) < 0.6 || Math.abs(d.x + 0.5 - mid) < 1 || Math.abs(d.y + 0.5 - mid) < 1), walls),
    // Pipes and machines: a grid in the rooms.
    ...tint(all.filter((d) => out(d) <= mid - 1.6 && (d.x % 3 === 1 || d.y % 3 === 1)), infrastructure),
    // The dome, its lights still dark.
    ...shuffled(all).map((d) => (isLight(d) ? { ...d, color: foundation } : d)),
    ...all.filter(isLight).sort((a, b) => turn(a) - turn(b)),
  ];
}

/** A slot's Command Center, as far as it's printed (only the new pixels are drawn each time). */
function printed(slot: number, share: number, all: Dot[]): HTMLCanvasElement {
  const p = (prints[slot] ??= { canvas: blank(CONFIG.globe.far.ship.pod.size), dots: printOrder(all, slot), done: 0 });
  const want = Math.floor(share * p.dots.length);
  const ctx = p.canvas.getContext('2d')!;
  if (want < p.done) {
    ctx.clearRect(0, 0, p.canvas.width, p.canvas.height);
    p.done = 0;
  }
  for (; p.done < want; p.done++) {
    const d = p.dots[p.done];
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x, d.y, 1, 1);
  }
  return p.canvas;
}

/** One art pixel of the ship, in canvas pixels: whole, so its pixels stay even. `unit`: canvas pixels per screen point. */
export function artPixel(unit: number) {
  return Math.max(1, Math.round(CONFIG.globe.far.ship.scale * unit));
}

export function drawShip(ctx: CanvasRenderingContext2D, assets: Assets, ship: ShipView, at: Point, unit: number) {
  const px = artPixel(unit);
  const rack = assets.get('ship.rack').frames[0];
  const art = podPicture(assets);
  if (!rack || !art) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = ship.alpha;
  // (Everything on it is placed from its corner, so nothing shifts by a pixel as it moves.)
  const left = Math.round(at.x - (rack.w * px) / 2);
  const top = Math.round(at.y - (rack.h * px) / 2);
  ctx.drawImage(rack.image, rack.sx, rack.sy, rack.w, rack.h, left, top, rack.w * px, rack.h * px);
  const size = art.canvas.width;
  CONFIG.globe.far.ship.slots.forEach(([x, y], i) => {
    const share = ship.rack[i] ?? 0;
    if (share <= 0) return;
    const picture = share >= 1 ? art.canvas : printed(i, share, art.dots);
    ctx.drawImage(picture, left + Math.round((rack.w - size) / 2 + x) * px, top + Math.round((rack.h - size) / 2 + y) * px, size * px, size * px);
  });
  ctx.restore();
}

/** The Command Center falling from the ship (`from`) to the ground (`to`) with a burning trail, then the flash as it lands. */
export function drawDrop(ctx: CanvasRenderingContext2D, assets: Assets, d: DropView, from: Point, to: Point, unit: number) {
  const px = artPixel(unit);
  const art = podPicture(assets);
  if (!art) return;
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
  ctx.imageSmoothingEnabled = false;
  if (d.fall < 1) {
    // The trail grows as it hits the air.
    const TRAIL = 7;
    for (let i = TRAIL; i >= 1; i--) {
      const p = along(Math.max(0, d.fall - i * 0.03));
      ctx.globalAlpha = d.fall * (1 - i / (TRAIL + 1));
      ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor((i / (TRAIL + 1)) * colors.length))];
      square(p.x, p.y, px * 4);
    }
    ctx.globalAlpha = 1;
    const p = along(d.fall);
    // (Smaller as it gets further from the camera.)
    const size = art.canvas.width * px * (1 - 0.6 * d.fall);
    ctx.drawImage(art.canvas, Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
  } else if (d.flash < 1) {
    // A burst of squares flying out, and a bright middle.
    ctx.globalAlpha = 1 - d.flash;
    ctx.fillStyle = colors[0];
    square(to.x, to.y, px * 8 * (1 - d.flash));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = px * (4 + 18 * d.flash);
      ctx.fillStyle = colors[i % colors.length];
      square(to.x + Math.cos(a) * r, to.y + Math.sin(a) * r, px * 2);
    }
  }
  ctx.restore();
}
