// Thermal View: every tile tinted by its temperature (CONFIG.thermal). A picture of the whole
// map, one pixel per tile, made again once a second while it's on; the map draws it stretched
// over the tiles (render.ts) and the globe mixes it into its surface (globeRender.ts).
// No rules here: it only reads the temperatures (ice.ts).

import type { Sprite } from '../engine/assets';
import { CONFIG } from './config';
import { MAP_H, MAP_W } from './grid';
import { temperatureStamp, tileTemperature } from './ice';

/** Half degrees either side of 0 that get their own colour (more than enough). */
const LUT = 1200;

let on = false;
/** Goes up each time the picture is made again (0: Thermal View is off). */
let stamp = 0;
let picture: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; image: ImageData; sprite: Sprite } | null = null;
/** What the picture was made from. */
let madeFrom = '';
/** Each tile's colour, packed like the globe's surface (alpha, blue, green, red). */
let packed: Uint32Array | null = null;

export function thermalOn() {
  return on;
}

export function setThermal(value: boolean) {
  on = value;
  madeFrom = '';
  if (!on) stamp = 0;
}

/** Changes whenever what Thermal View shows changes (0: it's off). */
export function thermalStamp() {
  return on ? stamp : 0;
}

/** The colour for a temperature (degrees), from CONFIG.thermal: [red, green, blue], 0 to 255. */
export function thermalColour(degrees: number): [number, number, number] {
  const { anchors, colours } = CONFIG.thermal;
  const list = Object.values(anchors).sort((a, b) => a.degrees - b.degrees);
  // Which colour (counting from 1, can be between two) this temperature lands on.
  let at = list[0].colour;
  if (degrees >= list[list.length - 1].degrees) at = list[list.length - 1].colour;
  else
    for (let k = 1; k < list.length; k++) {
      const a = list[k - 1];
      const b = list[k];
      if (degrees < b.degrees) {
        at = degrees <= a.degrees ? a.colour : a.colour + ((degrees - a.degrees) / (b.degrees - a.degrees)) * (b.colour - a.colour);
        break;
      }
    }
  const x = Math.min(colours.length - 1, Math.max(0, at - 1));
  const lo = Math.floor(x);
  const hi = Math.min(colours.length - 1, lo + 1);
  const t = x - lo;
  const c0 = hexRgb(colours[lo]);
  const c1 = hexRgb(colours[hi]);
  return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * t)) as [number, number, number];
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Makes the picture again from the temperatures now if they've changed (Game.ts calls this once a second while it's on). */
export function refreshThermal() {
  if (!on) return;
  const from = `${temperatureStamp()}|${JSON.stringify(CONFIG.thermal)}`;
  if (from === madeFrom) return;
  madeFrom = from;
  if (!picture) {
    const canvas = document.createElement('canvas');
    canvas.width = MAP_W;
    canvas.height = MAP_H;
    const ctx = canvas.getContext('2d')!;
    const sprite: Sprite = { frames: [{ image: canvas, sx: 0, sy: 0, w: MAP_W, h: MAP_H }], fps: 0, loop: true, anchorX: 0, anchorY: 0 };
    picture = { canvas, ctx, image: ctx.createImageData(MAP_W, MAP_H), sprite };
    packed = new Uint32Array(picture.image.data.buffer);
  }
  // (Colours by the half degree, worked out once each time.)
  const cache: number[] = new Array(LUT * 2).fill(-1);
  const px = packed!;
  for (let i = 0; i < MAP_W * MAP_H; i++) {
    const key = Math.max(-LUT, Math.min(LUT - 1, Math.round(tileTemperature(i) * 2)));
    let c = cache[key + LUT];
    if (c < 0) {
      const [r, g, b] = thermalColour(key / 2);
      c = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      cache[key + LUT] = c;
    }
    px[i] = c;
  }
  picture.ctx.putImageData(picture.image, 0, 0);
  stamp++;
}

/** The picture to draw over the map (one pixel per tile), or null when Thermal View is off. */
export function thermalPicture(): Sprite | null {
  return on && picture && stamp ? picture.sprite : null;
}

/** A tile's Thermal View colour, packed like the globe's surface (null: off or not made yet). */
export function thermalPacked(i: number): number | null {
  return on && packed && stamp ? packed[i] : null;
}
