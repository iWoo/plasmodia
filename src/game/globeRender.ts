// The furthest zoom: the planet seen from space, as a globe that turns as you drag, lit by
// the sun (the same day and night as the flat map), in front of a dim nebula and softly
// twinkling stars.
//
// The map (800 x 128 tiles) wraps all the way round, so it is a band around the middle of
// the globe (about 29 degrees north and south). Beyond it, toward the poles: frozen ground
// with tendrils of slime (it likes the cold), then ice at the very top and bottom.
//
// How it's drawn (no 3D library): the globe's surface is one flat picture, 1 pixel per tile
// ("texture", with the poles added above and below the map). For each pixel of the round
// globe on screen, which spot of that picture it shows is worked out once in advance. Each
// redraw then only looks those up, shifted by how far the globe has turned, and darkens the
// night side. The globe is worked out at a modest size (CONFIG.globe.detail) and smoothed
// up, and only redrawn when it turns, the sun moves a step, or the map changes.

import type { Assets } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_W, wrapX } from './grid';
import { lightFromHeight, noonX } from './sun';
import { terrainPixels1 } from './terrainRender';
import { SLIME_SHADES, slimeShade, type World } from './world';

/** The globe's picture: TW across (= the map, 360 degrees), TH down (180 degrees). */
const TW = MAP_W;
const TH = Math.round(MAP_W / 2);
/** The first texture row of the map. */
const BAND_TOP = Math.floor((TH - MAP_H) / 2);

const SLIME = [154, 184, 50];

/** The texture (one 32-bit colour per pixel) and what it was made from. */
let tex: { data: Uint32Array; polar: Uint32Array; version: number; terrain: Uint8Array | null; slime: Uint8Array | null; stamp: number } | null = null;
/** Rows beyond the map's top and bottom where its ground fades into the frozen polar ground. */
const FADE_ROWS = 18;
/** For each globe pixel, worked out in advance: which pixel of the picture, and how the light falls there. */
let disc: {
  size: number;
  tilt: number;
  /** Index into the globe picture, for each pixel on the globe. */
  out: Int32Array;
  /** Texture row start (row * TW). */
  rowBase: Int32Array;
  /** Texture column at the middle of the view = 0, in quarter columns. */
  col4: Int32Array;
  /** Cosine of the latitude (how directly the sun can reach it). */
  cosLat: Float32Array;
  /** Shading toward the edge of the globe. */
  edge: Float32Array;
} | null = null;
/** The globe picture. */
const pic = document.createElement('canvas');
const picCtx = pic.getContext('2d')!;
let picImg: ImageData | null = null;
let picKey = '';
/** The space backdrop for the current frame size. */
let space: { w: number; h: number; nebula: HTMLCanvasElement; stars: Float32Array; key: string } | null = null;

/** Where the globe is in the frame (frame pixels). */
export function globeGeometry(fw: number, fh: number) {
  return { cx: fw / 2, cy: fh / 2, r: Math.min(fw, fh) * CONFIG.globe.radius };
}

/**
 * The map tile at a point in the frame, if the globe is there. `onMap`: false over the
 * poles (beyond the map); tx is still the column there.
 */
export function globeTileAt(fx: number, fy: number, fw: number, fh: number, camX: number) {
  const g = globeGeometry(fw, fh);
  const x = (fx - g.cx) / g.r;
  const y = (fy - g.cy) / g.r;
  if (x * x + y * y >= 1) return null;
  const { lat, lon } = latLon(x, y);
  const tx = wrapX(Math.floor(viewCol(camX) + (lon / (2 * Math.PI)) * TW));
  const ty = Math.floor((0.5 - lat / Math.PI) * TH) - BAND_TOP;
  return { tx, ty: Math.min(MAP_H - 1, Math.max(0, ty)), onMap: ty >= 0 && ty < MAP_H };
}

/** Where a map tile's middle is in the frame, or null when it's on the far side of the globe. */
export function globeFramePos(tx: number, ty: number, fw: number, fh: number, camX: number) {
  const g = globeGeometry(fw, fh);
  const t = (CONFIG.globe.tilt * Math.PI) / 180;
  const lon = (2 * Math.PI * (tx + 0.5 - viewCol(camX))) / TW;
  const lat = (0.5 - (ty + 0.5 + BAND_TOP) / TH) * Math.PI;
  // A point on the globe, then turned toward us by the tilt.
  const px = Math.cos(lat) * Math.sin(lon);
  const py = Math.sin(lat);
  const pz = Math.cos(lat) * Math.cos(lon);
  const Y = py * Math.cos(t) - pz * Math.sin(t);
  const z = py * Math.sin(t) + pz * Math.cos(t);
  if (z <= 0) return null;
  return { x: g.cx + px * g.r, y: g.cy - Y * g.r };
}

/** The map column in the middle of the view. */
function viewCol(camX: number) {
  return camX / CONFIG.map.tileSize;
}

/** Latitude and longitude (from the middle of the view) at a point on the round globe (-1 to 1 across). */
function latLon(x: number, y: number) {
  const t = (CONFIG.globe.tilt * Math.PI) / 180;
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  const Y = -y;
  const lat = Math.asin(Math.max(-1, Math.min(1, Y * Math.cos(t) + z * Math.sin(t))));
  const lon = Math.atan2(x, -Y * Math.sin(t) + z * Math.cos(t));
  return { lat, lon, z };
}

/** What the globe view on screen depends on (for skipping frames that wouldn't change): it's redrawn about 12 times a second for the twinkling stars. */
export function globeSignature(w: World, camX: number) {
  return `${Math.floor(performance.now() / 83)}|${Math.round(viewCol(camX) * 4)}|${Math.round(noonX(w.dayPhase))}|${w.version}`;
}

export function drawGlobe(r: PixelRenderer, assets: Assets, w: World, camX: number) {
  r.drawRaw((ctx, fw, fh) => {
    drawSpace(ctx, fw, fh);
    const g = globeGeometry(fw, fh);
    const size = Math.max(16, Math.min(CONFIG.globe.detail, Math.round(g.r * 2)));
    updateTexture(assets, w);
    renderGlobe(size, w, camX);

    // A thin haze of atmosphere around the edge.
    const haze = ctx.createRadialGradient(g.cx, g.cy, g.r * 0.96, g.cx, g.cy, g.r * 1.08);
    haze.addColorStop(0, 'rgba(120,150,255,0.18)');
    haze.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(g.cx - g.r * 1.1, g.cy - g.r * 1.1, g.r * 2.2, g.r * 2.2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic, 0, 0, size, size, g.cx - g.r, g.cy - g.r, g.r * 2, g.r * 2);
  });
}

// ---------- The globe ----------

function renderGlobe(size: number, w: World, camX: number) {
  const tilt = CONFIG.globe.tilt;
  if (!disc || disc.size !== size || disc.tilt !== tilt) prepareDisc(size, tilt);
  const d = disc!;
  const view4 = Math.round(viewCol(camX) * 4);
  // (The sun in whole columns: it moves slowly, so the globe needs redrawing less often.)
  const noon4 = Math.round(noonX(w.dayPhase)) * 4;
  const day = CONFIG.day;
  const key = `${size}|${view4}|${noon4}|${tex!.stamp}|${day.duskTiles}|${day.nightStrength}|${day.nightColor}`;
  if (key === picKey) return;
  picKey = key;

  if (pic.width !== size || pic.height !== size || !picImg) {
    pic.width = size;
    pic.height = size;
    picImg = picCtx.createImageData(size, size);
  }
  const out = new Uint32Array(picImg.data.buffer);
  out.fill(0);
  const t = tex!.data;
  const night = rgbOf(day.nightColor);
  const strength = day.nightStrength;
  // Daylight by the sun's height, looked up rather than worked out for every pixel.
  const STEPS = 512;
  const lightTable = new Float32Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) lightTable[i] = lightFromHeight((i / STEPS) * 2 - 1);
  const W4 = TW * 4;
  const cosCol = cosTable();

  for (let i = 0; i < d.out.length; i++) {
    let c4 = d.col4[i] + view4;
    c4 = ((c4 % W4) + W4) % W4;
    const col = c4 >> 2;
    const colour = t[d.rowBase[i] + col];
    // How high the sun is here: 1 overhead ... -1 at midnight.
    let s4 = c4 - noon4;
    s4 = ((s4 % W4) + W4) % W4;
    const height = d.cosLat[i] * cosCol[s4];
    const light = lightTable[Math.round((height + 1) * 0.5 * STEPS)];
    const n = strength * (1 - light);
    const k = d.edge[i] * (1 - n);
    const r = (colour & 255) * k + night[0] * n;
    const g = ((colour >> 8) & 255) * k + night[1] * n;
    const b = ((colour >> 16) & 255) * k + night[2] * n;
    out[d.out[i]] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  picCtx.putImageData(picImg, 0, 0);
}

let cosCache: Float32Array | null = null;
/** Cosine of the angle for each quarter column round the planet. */
function cosTable() {
  if (cosCache) return cosCache;
  cosCache = new Float32Array(TW * 4);
  for (let i = 0; i < TW * 4; i++) cosCache[i] = Math.cos((2 * Math.PI * i) / (TW * 4));
  return cosCache;
}

/** Works out, for each pixel of a globe `size` pixels across, which spot of the planet it shows. */
function prepareDisc(size: number, tilt: number) {
  const out: number[] = [];
  const rowBase: number[] = [];
  const col4: number[] = [];
  const cosLat: number[] = [];
  const edge: number[] = [];
  const half = size / 2;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - half) / half;
      const y = (py + 0.5 - half) / half;
      if (x * x + y * y >= 1) continue;
      const ll = latLon(x, y);
      const row = Math.min(TH - 1, Math.max(0, Math.floor((0.5 - ll.lat / Math.PI) * TH)));
      out.push(py * size + px);
      rowBase.push(row * TW);
      col4.push(Math.round((ll.lon / (2 * Math.PI)) * TW * 4));
      cosLat.push(Math.cos(ll.lat));
      // Darker toward the rim, so it looks round.
      edge.push(0.62 + 0.38 * Math.sqrt(ll.z));
    }
  disc = {
    size,
    tilt,
    out: Int32Array.from(out),
    rowBase: Int32Array.from(rowBase),
    col4: Int32Array.from(col4),
    cosLat: Float32Array.from(cosLat),
    edge: Float32Array.from(edge),
  };
  picKey = '';
}

// ---------- The planet's surface picture ----------

/** Brings the globe's picture up to date with the map (terrain and slime). */
function updateTexture(assets: Assets, w: World) {
  if (!tex) {
    const polar = polarTexture();
    tex = { data: polar.slice(), polar, version: -1, terrain: null, slime: null, stamp: 0 };
  }
  const ground = terrainPixels1(assets, w);
  if (tex.version === w.version && tex.terrain === (ground ? w.terrain : null) && tex.slime === w.slime) return;
  if (ground && tex.terrain !== w.terrain) fadeEdges(tex.data, tex.polar, ground);
  tex.version = w.version;
  tex.terrain = ground ? w.terrain : null;
  tex.slime = w.slime;
  tex.stamp++;
  const t = tex.data;
  const darkness = CONFIG.slime.sunDarkness;
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      let r = 40;
      let g = 36;
      let b = 44;
      if (ground) {
        const o = i * 4;
        r = ground.data[o];
        g = ground.data[o + 1];
        b = ground.data[o + 2];
      }
      if (w.slime[i]) {
        const k = 1 - (darkness * slimeShade(w.slimeSun[i])) / (SLIME_SHADES - 1);
        r = SLIME[0] * k;
        g = SLIME[1] * k;
        b = SLIME[2] * k;
      }
      t[(ty + BAND_TOP) * TW + tx] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
}

/**
 * Blends the map's top and bottom rows into the polar ground, so there's no hard line where
 * the map ends: a few rows past each edge start as the map's own colours (softened) and fade.
 */
function fadeEdges(t: Uint32Array, polar: Uint32Array, ground: { data: Uint8ClampedArray }) {
  const edgeColour = (ty: number, tx: number, ch: number) => {
    // A little average along the row, so the fade isn't stripy.
    let sum = 0;
    for (let dx = -3; dx <= 3; dx++) sum += ground.data[(ty * MAP_W + wrapX(tx + dx)) * 4 + ch];
    return sum / 7;
  };
  for (let k = 0; k < FADE_ROWS; k++) {
    const keep = (1 - (k + 1) / (FADE_ROWS + 1)) ** 1.5;
    for (const [row, edgeRow] of [[BAND_TOP - 1 - k, 0], [BAND_TOP + MAP_H + k, MAP_H - 1]]) {
      for (let tx = 0; tx < TW; tx++) {
        const p = polar[row * TW + tx];
        const pr = p & 255;
        const pg = (p >> 8) & 255;
        const pb = (p >> 16) & 255;
        const r = pr + (edgeColour(edgeRow, tx, 0) - pr) * keep;
        const g = pg + (edgeColour(edgeRow, tx, 1) - pg) * keep;
        const b = pb + (edgeColour(edgeRow, tx, 2) - pb) * keep;
        t[row * TW + tx] = (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
      }
    }
  }
}

/** The texture with the poles filled in (made once): frozen ground, slime tendrils, then ice. The map's rows are filled in later. */
function polarTexture(): Uint32Array {
  const t = new Uint32Array(TW * TH);
  const bandDeg = (MAP_H / TH) * 90;
  for (let row = 0; row < TH; row++) {
    if (row >= BAND_TOP && row < BAND_TOP + MAP_H) continue;
    const lat = Math.abs(90 - ((row + 0.5) / TH) * 180);
    // 0 at the map's edge, 1 at the pole.
    const toPole = (lat - bandDeg) / (90 - bandDeg);
    for (let col = 0; col < TW; col++) {
      const ground = fbm(col / 14, row / 14, TW / 14, 3);
      // Tendrils: thin lines where a smooth noise crosses its middle; more of them nearer the cold.
      const vein = 1 - Math.abs(2 * fbm(col / 22 + 40, row / 22, TW / 22, 4) - 1);
      const vein2 = 1 - Math.abs(2 * fbm(col / 9 + 90, row / 9, TW / 9, 3) - 1);
      const more = smooth(0.04, 0.45, toPole);
      const slime = more * Math.max(smooth(0.965 - more * 0.17, 0.99 - more * 0.12, vein), 0.6 * smooth(0.975 - more * 0.12, 0.995, vein2));
      // Ice at the very top and bottom, with a ragged edge.
      const ice = smooth(0.62, 0.8, toPole + (fbm(col / 18 + 7, row / 18, TW / 18, 3) - 0.5) * 0.25);
      // Frozen ground: as dark as the map's ground, a little cooler.
      let r = 36 + ground * 22;
      let g = 30 + ground * 18;
      let b = 40 + ground * 22;
      r += (SLIME[0] * 0.75 - r) * slime;
      g += (SLIME[1] * 0.75 - g) * slime;
      b += (SLIME[2] * 0.75 - b) * slime;
      const iceShade = 0.85 + ground * 0.15;
      r += (190 * iceShade - r) * ice;
      g += (208 * iceShade - g) * ice;
      b += (228 * iceShade - b) * ice;
      t[row * TW + col] = (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
    }
  }
  return t;
}

// ---------- Space ----------

/** The nebula (made once per frame size) and the stars (twinkling, drawn every redraw). */
function drawSpace(ctx: CanvasRenderingContext2D, fw: number, fh: number) {
  const key = `${fw}x${fh}|${CONFIG.globe.nebulaBrightness}|${CONFIG.globe.starDensity}`;
  if (!space || space.key !== key) space = makeSpace(fw, fh, key);
  ctx.fillStyle = '#04030a';
  ctx.fillRect(0, 0, fw, fh);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(space.nebula, 0, 0, fw, fh);
  const now = performance.now() / 1000;
  const s = space.stars;
  for (let i = 0; i < s.length; i += 6) {
    const twinkle = 0.7 + 0.3 * Math.sin(now * s[i + 4] + s[i + 5]);
    ctx.globalAlpha = s[i + 2] * twinkle;
    const tint = s[i + 5] % 3;
    ctx.fillStyle = tint < 1 ? '#ffffff' : tint < 2 ? '#cfe0ff' : '#ffe9c8';
    ctx.fillRect(s[i], s[i + 1], s[i + 3], s[i + 3]);
  }
  ctx.globalAlpha = 1;
}

function makeSpace(fw: number, fh: number, key: string) {
  // The nebula at a quarter of the size (it's soft anyway), smoothed up when drawn.
  const nw = Math.max(1, Math.ceil(fw / 4));
  const nh = Math.max(1, Math.ceil(fh / 4));
  const nebula = document.createElement('canvas');
  nebula.width = nw;
  nebula.height = nh;
  const nctx = nebula.getContext('2d')!;
  const img = nctx.createImageData(nw, nh);
  const bright = CONFIG.globe.nebulaBrightness;
  const scale = 1 / Math.max(nw, nh);
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      const u = x * scale * 6;
      const v = y * scale * 6;
      // Three clouds of colour, each with its own pattern: violet, teal and rose.
      const a = Math.max(0, fbm(u, v, 0, 5) - 0.42) * 2.2;
      const b = Math.max(0, fbm(u + 31, v + 17, 0, 5) - 0.5) * 2.4;
      const c = Math.max(0, fbm(u + 63, v + 47, 0, 4) - 0.52) * 2.6;
      const o = (y * nw + x) * 4;
      img.data[o] = Math.min(255, (110 * a + 30 * b + 170 * c) * bright);
      img.data[o + 1] = Math.min(255, (40 * a + 120 * b + 50 * c) * bright);
      img.data[o + 2] = Math.min(255, (170 * a + 140 * b + 120 * c) * bright);
      img.data[o + 3] = 255;
    }
  nctx.putImageData(img, 0, 0);

  // Stars: x, y, brightness, size, twinkle speed, twinkle offset.
  const count = Math.round((fw * fh * CONFIG.globe.starDensity) / 1_000_000);
  const stars = new Float32Array(count * 6);
  let seed = 12345;
  const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    stars[i * 6] = Math.floor(rand() * fw);
    stars[i * 6 + 1] = Math.floor(rand() * fh);
    stars[i * 6 + 2] = 0.25 + rand() ** 3 * 0.75;
    stars[i * 6 + 3] = rand() < 0.06 ? 2 : 1;
    stars[i * 6 + 4] = 0.8 + rand() * 2.5;
    stars[i * 6 + 5] = rand() * 6.28;
  }
  return { w: fw, h: fh, nebula, stars, key };
}

// ---------- Noise ----------

/** Smooth random values, 0 to 1, in layers of finer detail. `period`: repeats every this many across (0 = never), so it joins up round the globe. */
function fbm(x: number, y: number, period: number, layers: number) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let f = 1;
  for (let i = 0; i < layers; i++) {
    sum += noise(x * f, y * f, period * f) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / total;
}

function noise(x: number, y: number, period: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = Math.round(period);
  const h = (ix: number, iy: number) => hash01(p > 0 ? ((ix % p) + p) % p : ix, iy);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * sx;
  const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

function hash01(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(a: number, b: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
