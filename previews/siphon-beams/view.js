// Where things are on the screen at any zoom: a flat map, curling up into a globe, then the globe further away. As in the game, the flat
// map is a small patch on a huge ball; the ball shrinks to the globe's size while the patch grows to cover it.

import { H, W, makePlanet } from './planet.js';

/** The planet: sectors round it and from pole to pole. */
export const ACROSS = 800;
export const DOWN = 400;
/** The game's zoom levels, nearest first, and the pixels a sector takes on a screen 1080 pixels tall. The last two are the globe. */
export const LEVELS = ['Detail', 'Closer', 'Close', 'Station', 'Area', 'Region', 'Continent', 'Orbit', 'Far orbit'];
const SECTOR = [96, 64, 48, 32, 16, 8, 4];

const planet = makePlanet();
const LAND = ['#22404e', '#4a393f', '#544147', '#604c52', '#6c575c', '#786468'].map((hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16)));
const speck = (x, y) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** What a picture w by h shows at `zoom` (0 to 8), with `cam` (sectors) in its middle. */
export function makeView(zoom, cam, w, h) {
  const flat = Math.min(6, zoom);
  const i = Math.min(5, Math.floor(flat));
  const sector = SECTOR[i] * (SECTOR[i + 1] / SECTOR[i]) ** (flat - i) * (h / 1080);
  const g = Math.min(1, Math.max(0, zoom - 6));
  const globe = Math.min(w, h) * 0.42 * (1 - 0.5 * Math.min(1, Math.max(0, zoom - 7)));
  const s = 0.001 + 0.999 * g;
  const sLat = Math.min(1, s + 0.6 * s * s);
  const R = ((sector * ACROSS) / (2 * Math.PI) * (1 - g) + globe * g) / s;
  const latC = (0.5 - cam.y / DOWN) * Math.PI;
  const shift = latC * (1 - g);
  const tau = latC * g * sLat;
  return { zoom, cam, w, h, g, sector, globe, s, sLat, R, shift, ct: Math.cos(tau), st: Math.sin(tau), cx: w / 2, cy: h / 2 };
}

/** Where a spot of the map is in the picture. z: how much it faces you (below 0: round the back). */
export function toScreen(v, x, y) {
  let lon = ((x - v.cam.x) / ACROSS) * 2 * Math.PI;
  lon -= 2 * Math.PI * Math.floor((lon + Math.PI) / (2 * Math.PI));
  if (!v.g) return { x: v.cx + (lon / (2 * Math.PI)) * ACROSS * v.sector, y: v.cy + (y - v.cam.y) * v.sector, z: 1 };
  const b = ((0.5 - y / DOWN) * Math.PI - v.shift) * v.sLat;
  const pz = Math.cos(b) * Math.cos(lon * v.s);
  return { x: v.cx + Math.cos(b) * Math.sin(lon * v.s) * v.R, y: v.cy - (Math.sin(b) * v.ct - pz * v.st) * v.R, z: Math.sin(b) * v.st + pz * v.ct };
}

/** The spot of the map at a point of the picture (null: sky). back: it's the far side of the sheet. */
export function toMap(v, px, py) {
  if (!v.g) {
    const y = v.cam.y + (py - v.cy) / v.sector;
    return y < 0 || y >= DOWN ? null : { x: v.cam.x + (px - v.cx) / v.sector, y, z: 1 };
  }
  const X = (px - v.cx) / v.R;
  const Y = -(py - v.cy) / v.R;
  const zz = 1 - X * X - Y * Y;
  if (zz < 0) return null;
  for (const side of [1, -1]) {
    const z = Math.sqrt(zz) * side;
    const lon = Math.atan2(X, z * v.ct - Y * v.st) / v.s;
    const lat = Math.asin(Math.max(-1, Math.min(1, Y * v.ct + z * v.st))) / v.sLat + v.shift;
    if (Math.abs(lon) <= Math.PI && Math.abs(lat) <= Math.PI / 2) return { x: v.cam.x + (lon / (2 * Math.PI)) * ACROSS, y: (0.5 - lat / Math.PI) * DOWN, z };
  }
  return null;
}

/** Paints the ground, `grain` screen pixels to a dot. light: 0 to 1. */
export function paintGround(ctx, v, light, grain) {
  const [w, h] = [Math.ceil(v.w / grain), Math.ceil(v.h / grain)];
  ctx.canvas.width = w;
  ctx.canvas.height = h;
  const image = ctx.createImageData(w, h);
  const out = image.data;
  // (Single sectors only show close up.)
  const rough = Math.min(1, Math.max(0, (v.sector - 3) / 12)) * 0.16;
  for (let j = 0, o = 0; j < h; j++)
    for (let i = 0; i < w; i++, o += 4) {
      const at = toMap(v, (i + 0.5) * grain, (j + 0.5) * grain);
      out[o + 3] = 255;
      if (!at) {
        const star = speck(i + 3, j + 7) > 0.9985 ? 150 : 0;
        out[o] = 5 + star;
        out[o + 1] = 7 + star;
        out[o + 2] = 13 + star;
        continue;
      }
      const x = ((at.x % ACROSS) + ACROSS) % ACROSS;
      const colour = LAND[planet.land[Math.min(H - 1, Math.floor((at.y / DOWN) * H)) * W + Math.min(W - 1, Math.floor((x / ACROSS) * W))]];
      const round = at.z < 0 ? 0.4 : 1 - 0.38 * v.g * (1 - Math.sqrt(at.z));
      const k = light * round * (1 - rough / 2 + rough * (0.6 * speck(Math.floor(x), Math.floor(at.y)) + 0.4 * speck(Math.floor(x * 8), Math.floor(at.y * 8))));
      out[o] = colour[0] * k;
      out[o + 1] = colour[1] * k;
      out[o + 2] = colour[2] * k * (light < 1 ? 1.2 : 1);
    }
  ctx.putImageData(image, 0, 0);
}
