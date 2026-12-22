// The furthest zoom: the planet seen from space, as a globe that turns as you drag, lit by
// the sun (the same day and night as the flat map), in front of a dim nebula and softly
// twinkling stars.
//
// The map (800 x 128 tiles) wraps all the way round, so it is a band around the middle of
// the globe (about 29 degrees north and south). Beyond it are the polar regions: the same
// kind of terrain (made with the map, see PlanetTerrain in terrain.ts), getting colder toward
// the poles: frost, tendrils of slime (it likes the cold), then ice at the very top and bottom.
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
import { GLOBE_H, MAP_H, MAP_W, POLE_ROWS, wrapX } from './grid';
import { coldAt, fbm } from './cold';
import { lightFromHeight, noonX } from './sun';
import { planetPixels } from './terrainRender';
import { FAR_SLIME, coolColour } from './terrainPixels';
import { SLIME_SHADES, slimeShade, type World } from './world';

/** The globe's picture: TW across (= the map, 360 degrees), TH down (180 degrees). */
const TW = MAP_W;
const TH = GLOBE_H;
/** The first texture row of the map. */
const BAND_TOP = POLE_ROWS;

const SLIME = FAR_SLIME;

/** The texture (one 32-bit colour per pixel) and what it was made from. */
let tex: { data: Uint32Array; cold: Float32Array; seed: number; version: number; terrain: Uint8Array | null; slime: Uint8Array | null; stamp: number } | null = null;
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

// ---------- Between the flat map and the globe ----------

/** What drawMorph shows: see there. */
export interface MorphView {
  /** 0 = the flat map, 1 = the globe. */
  g: number;
  /** Where the flat map is centred (game pixels). */
  camX: number;
  camY: number;
  /** Frame pixels per tile on the flat map, at the zoom it morphs from or to. */
  tilePx: number;
  /** How solid it is drawn over the flat map under it (1 = it covers it). */
  alpha: number;
}

const morphCanvas = document.createElement('canvas');
const morphCtx = morphCanvas.getContext('2d')!;
let morphImg: ImageData | null = null;

/**
 * The planet partway between the flat map and the globe, for the zoom from one to the other.
 * The flat map is treated as a small patch on a huge ball (so small it looks flat). As it
 * plays, the ball shrinks to the globe's size while the patch grows to cover all of it: the
 * map wraps round the ball like a sheet, its edges always on the ball's round surface (or
 * unwraps, the other way). Anything round the back is drawn first, darkened (the back of the
 * sheet), then the front over it. The tilt and the day-night shading change over too.
 */
export function drawMorph(r: PixelRenderer, assets: Assets, w: World, m: MorphView) {
  r.drawRaw((ctx, fw, fh) => {
    updateTexture(assets, w);
    const ts = CONFIG.map.tileSize;
    // Worked out at about 1 pixel per tile at the flat end (smoothed up).
    const k = Math.max(1, Math.floor(m.tilePx));
    const bw = Math.ceil(fw / k);
    const bh = Math.ceil(fh / k);
    if (morphCanvas.width !== bw || morphCanvas.height !== bh || !morphImg) {
      morphCanvas.width = bw;
      morphCanvas.height = bh;
      morphImg = morphCtx.createImageData(bw, bh);
    }
    const out = new Uint32Array(morphImg.data.buffer);
    out.fill(0);
    const t = tex!.data;
    const g = m.g;
    // How much of the ball the map covers: across (s) and from top to bottom (sLat, which
    // closes up a little sooner, so the poles meet before the sides do).
    const s = 0.001 + 0.999 * g;
    const sLat = Math.min(1, s + 0.6 * s * s);
    // The flat map's scale, the globe's radius, and the ball's radius now (huge at the flat end).
    const R0 = (m.tilePx * TW) / (2 * Math.PI) / k;
    const R = (R0 + (globeGeometry(fw, fh).r / k - R0) * g) / s;
    const cx = bw / 2;
    const cy = bh / 2;
    // The flat view's middle row starts in the middle of the patch; by the end the globe's own tilt takes over.
    const latC = (0.5 - (m.camY / ts + BAND_TOP) / TH) * Math.PI;
    const latShift = latC * (1 - g);
    const tau = ((CONFIG.globe.tilt * Math.PI) / 180) * g;
    const ct = Math.cos(tau);
    const st = Math.sin(tau);
    const view = m.camX / ts;
    const noon = noonX(w.dayPhase);
    const day = CONFIG.day;
    const night = rgbOf(day.nightColor);
    const STEPS = 256;
    const lightTable = new Float32Array(STEPS + 1);
    for (let i = 0; i <= STEPS; i++) lightTable[i] = lightFromHeight((i / STEPS) * 2 - 1);
    // Per column: longitude from the middle of the view (on the ball: times s), and the sun.
    const sinLon = new Float32Array(TW);
    const cosLon = new Float32Array(TW);
    const sun = new Float32Array(TW);
    for (let c = 0; c < TW; c++) {
      let a = (2 * Math.PI * (c + 0.5 - view)) / TW;
      a -= 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
      sinLon[c] = Math.sin(a * s);
      cosLon[c] = Math.cos(a * s);
      sun[c] = Math.cos((2 * Math.PI * (c + 0.5 - noon)) / TW);
    }
    // The far side first, then the near side over it.
    for (const near of [false, true])
      for (let j = 0; j < TH; j++) {
        const lat = (0.5 - (j + 0.5) / TH) * Math.PI;
        // (Its real latitude, for the sunlight; where it is on the ball, for where it's drawn.)
        const cosLat = Math.cos(lat);
        const onBall = (lat - latShift) * sLat;
        const sinB = Math.sin(onBall);
        const cosB = Math.cos(onBall);
        for (let c = 0; c < TW; c++) {
          const pz = cosB * cosLon[c];
          const z = sinB * st + pz * ct;
          if ((z >= 0) !== near) continue;
          const X = cx + cosB * sinLon[c] * R;
          const Y = cy - (sinB * ct - pz * st) * R;
          const ix = Math.floor(X);
          const iy = Math.floor(Y);
          if (ix < -1 || iy < -1 || ix >= bw || iy >= bh) continue;
          const height = sun[c] * (1 - g + cosLat * g);
          const n = day.nightStrength * (1 - lightTable[Math.round((height + 1) * 0.5 * STEPS)]);
          // Toward the globe's rim it darkens (so it looks round); the far side darkens as it goes round.
          const shade = near ? 1 + (0.62 + 0.38 * Math.sqrt(z) - 1) * g : 0.45;
          const f = shade * (1 - n);
          const colour = t[j * TW + c];
          const rr = (colour & 255) * f + night[0] * n;
          const gg = ((colour >> 8) & 255) * f + night[1] * n;
          const bb = ((colour >> 16) & 255) * f + night[2] * n;
          const px = (255 << 24) | (bb << 16) | (gg << 8) | rr;
          // 2 x 2, so no gaps open between spots.
          for (let dy = 0; dy < 2; dy++) {
            const y = iy + dy;
            if (y < 0 || y >= bh) continue;
            if (ix >= 0) out[y * bw + ix] = px;
            if (ix + 1 < bw) out[y * bw + ix + 1] = px;
          }
        }
      }
    morphCtx.putImageData(morphImg, 0, 0);

    ctx.globalAlpha = m.alpha;
    drawSpace(ctx, fw, fh);
    ctx.globalAlpha = m.alpha;
    const geo = globeGeometry(fw, fh);
    const haze = ctx.createRadialGradient(geo.cx, geo.cy, geo.r * 0.96, geo.cx, geo.cy, geo.r * 1.08);
    haze.addColorStop(0, `rgba(120,150,255,${0.18 * g})`);
    haze.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(geo.cx - geo.r * 1.1, geo.cy - geo.r * 1.1, geo.r * 2.2, geo.r * 2.2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(morphCanvas, 0, 0, bw * k, bh * k);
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

/** Brings the globe's picture up to date: the planet's surface, the cold toward the poles, and the slime on the map. */
function updateTexture(assets: Assets, w: World) {
  if (!tex || tex.seed !== w.coldSeed) tex = { data: new Uint32Array(TW * TH), cold: coldLayer(w.coldSeed), seed: w.coldSeed, version: -1, terrain: null, slime: null, stamp: 0 };
  const planet = planetPixels(assets, w);
  if (tex.version === w.version && tex.terrain === (planet ? w.terrain : null) && tex.slime === w.slime) return;
  const t = tex.data;
  // A new planet surface: the polar rows (they never change after this).
  if (planet && tex.terrain !== w.terrain) {
    for (let row = 0; row < TH; row++) {
      if (row >= BAND_TOP && row < BAND_TOP + MAP_H) continue;
      for (let col = 0; col < TW; col++) {
        const i = row * TW + col;
        t[i] = cooled(planet.data, i, tex.cold, i);
      }
    }
  }
  tex.version = w.version;
  tex.terrain = planet ? w.terrain : null;
  tex.slime = w.slime;
  tex.stamp++;
  // The map's rows: its surface, with the slime as it is now.
  const darkness = CONFIG.slime.sunDarkness;
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      const ti = (ty + BAND_TOP) * TW + tx;
      let r = 40;
      let g = 36;
      let b = 44;
      if (planet) {
        const o = ti * 4;
        r = planet.data[o];
        g = planet.data[o + 1];
        b = planet.data[o + 2];
      }
      if (w.slime[i]) {
        const k = 1 - (darkness * slimeShade(w.slimeSun[i])) / (SLIME_SHADES - 1);
        r = SLIME[0] * k;
        g = SLIME[1] * k;
        b = SLIME[2] * k;
      }
      t[ti] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
}

/**
 * How cold each spot of the polar regions looks, worked out once (it doesn't depend on the
 * map): frost (pales the ground, growing toward the poles), slime tendrils (the slime likes
 * the cold), and the ice caps at the very top and bottom. Three numbers per spot, 0 to 1.
 */
function coldLayer(seed: number): Float32Array {
  const cold = new Float32Array(TW * TH * 3);
  for (let row = 0; row < TH; row++) {
    if (row >= BAND_TOP && row < BAND_TOP + MAP_H) continue;
    for (let col = 0; col < TW; col++) {
      const c = coldAt(col, row, seed);
      const i = (row * TW + col) * 3;
      cold[i] = c.frost;
      cold[i + 1] = c.slime;
      cold[i + 2] = c.ice;
    }
  }
  return cold;
}

/** One polar spot: the planet's own surface there, frosted, with slime tendrils and ice on top. */
function cooled(surface: Uint8ClampedArray, i: number, cold: Float32Array, c: number): number {
  const [r, g, b] = coolColour(surface[i * 4], surface[i * 4 + 1], surface[i * 4 + 2], cold[c * 3], cold[c * 3 + 1], cold[c * 3 + 2], ((i * 2654435761) >>> 28) / 16);
  return (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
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

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
