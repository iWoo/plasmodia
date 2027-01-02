// The furthest zoom: the planet seen from space, as a globe that turns as you drag (left-right
// turns it round, up-down tips it toward a pole), lit by the sun (the same day and night as the
// flat map), in front of the sky (sky.ts), which turns with it.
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
//
// The reveal: the planet's detailed picture is made in the background, which takes a moment
// after loading. To cover that, the first time the globe shows (when the game loads at the
// globe zoom, or the picture isn't ready yet) it plays a reveal: a black globe, then chunky
// stand-in pixels (made at once from the map's heights, slime and cold) painting in row by
// row (the equator first, starting round the back, then the rows above and below it, out to
// the poles), a wait until the detailed picture is ready, then the stand-in clearing away in
// the same order, with a light glitch. See CONFIG.globe.reveal.

import type { Assets } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { drawGlitch } from '../engine/glitch';
import { CONFIG } from './config';
import { deltaX, GLOBE_H, MAP_H, MAP_W, POLE_ROWS, wrapX } from './grid';
import { coldLayer } from './cold';
import { coldJob } from './jobs';
import { LEVEL, TERRAIN, isWater, planetRows } from './terrain';
import { lightFromHeight, noonX } from './sun';
import { markChanged, planetPixels } from './terrainRender';
import { coolColour } from './terrainPixels';
import { slimeStain } from './slimeRender';
import { wetLook } from './waterLook';
import { drawHaze, flatHazeNow, hazeSignature, getHazeReady } from './haze';
import { iceColour } from './iceRender';
import { cloudLayer } from './rainRender';
import { stormKey } from './rain';
import { thermalPacked, thermalStamp } from './thermal';
import { drawAurora, sunActivity } from './auroraRender';
import { skyPixel, drawSky, skySignature, type SkyTurn } from './sky';
import { drawSun, drawSunDisc, drawSunlight, getSunReady, sunSharpness } from './skySun';
import { drawLens, lensBusy, getFrostReady } from './lens';
import { artPixel, drawDrop, drawShip, type ShipView } from './shipRender';
import { drawOrbitShots, orbitShots } from './siphonRender';
import { defOf, type Building, type World } from './world';
import { freeWhenIdle } from '../engine/idle';

/** The globe's picture: TW across (= the map, 360 degrees), TH down (180 degrees). */
const TW = MAP_W;
const TH = GLOBE_H;
/** The first texture row of the map. */
const BAND_TOP = POLE_ROWS;

/** The texture (one 32-bit colour per pixel) and what it was made from. */
interface Surface {
  data: Uint32Array;
  cold: Float32Array;
  seed: number;
  version: number;
  terrain: Uint8Array | null;
  slime: Uint8Array | null;
  stamp: number;
  thermal: number;
  storms: string;
}
let tex: Surface | null = null;
/** The next picture, made out of sight a strip at a time (CONFIG.globe.surface): the map rows done so far (null: none on its way). */
let next: { data: Uint32Array; row: number; clouds: Float32Array | null; of: Surface } | null = null;
/** The picture the last one took the place of, to be used again. */
let spare: Uint32Array | null = null;
/** When the last picture was started, and when it was last asked for (performance.now). */
let startedAt = 0;
let askedAt = 0;
/** For each globe pixel, worked out in advance: which pixel of the picture, and how the light falls there. */
type Disc = {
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
};
let disc: Disc | null = null;
/** The globe picture. */
const pic = document.createElement('canvas');
const picCtx = pic.getContext('2d')!;
let picImg: ImageData | null = null;
let picKey = '';
/** The globe's picture and look-up tables are let go when the globe hasn't been shown for a while (made again in a moment when it is). */
const usedGlobe = freeWhenIdle(() => {
  pic.width = 0;
  pic.height = 0;
  picImg = null;
  picKey = '';
  disc = null;
});

/** The planet's size now, as a share of its usual size (far orbit: globe.far.scale), and whether it's changing. */
let sizeNow = 1;
let resizing = false;
export function setGlobeSize(share: number, changing: boolean) {
  sizeNow = share;
  resizing = changing;
}

/** Where the globe is in the frame (frame pixels). */
export function globeGeometry(fw: number, fh: number) {
  return { cx: fw / 2, cy: fh / 2, r: Math.min(fw, fh) * CONFIG.globe.radius * sizeNow };
}

/**
 * The map tile at a point in the frame, if the globe is there. `onMap`: false over the
 * poles (beyond the map); tx is still the column there. `tilt`: how far the globe is tipped
 * toward you (radians, north pole up); camX: the map column facing you (game pixels).
 */
export function globeTileAt(fx: number, fy: number, fw: number, fh: number, camX: number, tilt: number) {
  const g = globeGeometry(fw, fh);
  const x = (fx - g.cx) / g.r;
  const y = (fy - g.cy) / g.r;
  if (x * x + y * y >= 1) return null;
  const { lat, lon } = latLon(x, y, tilt);
  const tx = wrapX(Math.floor(viewCol(camX) + (lon / (2 * Math.PI)) * TW));
  const ty = Math.floor((0.5 - lat / Math.PI) * TH) - BAND_TOP;
  return { tx, ty: Math.min(MAP_H - 1, Math.max(0, ty)), onMap: ty >= 0 && ty < MAP_H };
}

/** Where a map tile's middle is in the frame, or null when it's on the far side of the globe. */
export function globeFramePos(tx: number, ty: number, fw: number, fh: number, camX: number, tilt: number) {
  const p = globePoint(tx, ty, fw, fh, camX, tilt);
  return p.z > 0 ? p : null;
}

/** Where a spot over a map tile's middle is in the frame: `out` planet radiuses from the planet's middle (1 = on the ground). z: above 0 on the side facing you. */
function globePoint(tx: number, ty: number, fw: number, fh: number, camX: number, tilt: number, out = 1) {
  const g = globeGeometry(fw, fh);
  const t = tilt;
  const lon = (2 * Math.PI * (tx + 0.5 - viewCol(camX))) / TW;
  const lat = (0.5 - (ty + 0.5 + BAND_TOP) / TH) * Math.PI;
  // A point on the globe, then turned toward us by the tilt.
  const px = Math.cos(lat) * Math.sin(lon);
  const py = Math.sin(lat);
  const pz = Math.cos(lat) * Math.cos(lon);
  const Y = py * Math.cos(t) - pz * Math.sin(t);
  const z = py * Math.sin(t) + pz * Math.cos(t);
  return { x: g.cx + px * g.r * out, y: g.cy - Y * g.r * out, z };
}

/** Where the ship in orbit is in the frame. `unit`: frame pixels per screen point. z: above 0 on the side facing you. */
export function shipPoint(ship: ShipView, fw: number, fh: number, camX: number, tilt: number, unit: number) {
  const far = CONFIG.globe.far.ship;
  const at = globePoint(ship.tx, ship.ty, fw, fh, camX, tilt, 1 + far.altitude);
  at.y += far.offset * ship.offset * unit;
  return at;
}

/** The map column in the middle of the view. */
function viewCol(camX: number) {
  return camX / CONFIG.map.tileSize;
}

/** The latitude (radians) of a row of the flat map, at y game pixels from its top. */
export function latitudeAt(y: number) {
  return (0.5 - (y / CONFIG.map.tileSize + BAND_TOP) / TH) * Math.PI;
}

/** The opposite of latitudeAt: the y (game pixels) of a latitude (radians). */
export function yAtLatitude(lat: number) {
  return ((0.5 - lat / Math.PI) * TH - BAND_TOP) * CONFIG.map.tileSize;
}

/** Where the camera is in space, apart from its tip (Game works it out; see SkyTurn in sky.ts). */
export type SkyAngles = Omit<SkyTurn, 'pitch'>;

/** The sun's art (the first frame of sky.sun). */
function sunFrame(assets: Assets) {
  return assets.get('sky.sun').frames[0] ?? null;
}

/** Latitude and longitude (from the middle of the view) at a point on the round globe (-1 to 1 across), tipped by t (radians). */
function latLon(x: number, y: number, t: number) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  const Y = -y;
  const lat = Math.asin(Math.max(-1, Math.min(1, Y * Math.cos(t) + z * Math.sin(t))));
  const lon = Math.atan2(x, -Y * Math.sin(t) + z * Math.cos(t));
  return { lat, lon, z };
}

/**
 * What the globe view on screen depends on (for skipping frames that wouldn't change). Turning
 * or tipping it changes this at once; on its own (twinkling stars, the sun's flickers) it's
 * redrawn globe.idleFps times a second, or globe.busyFps while the reveal plays or the lens
 * shows a flare, frost or glints (they move quickly).
 */
export function globeSignature(w: World, camX: number, tilt: number) {
  const fps = revealPlaying() || lensBusy() ? CONFIG.globe.busyFps : CONFIG.globe.idleFps;
  return `${Math.floor((performance.now() / 1000) * Math.max(1, fps))}|${Math.round(viewCol(camX) * 4)}|${tilt.toFixed(4)}|${Math.round(noonX(w.dayPhase))}|${w.version}|${stormKey(w)}|${thermalStamp()}|${skySignature()}|${hazeSignature(w)}`;
}

/** Options → Sharpness "Lighter" (for older phones): the globe picture is worked out at globe.lighterDetail instead. */
let lighter = false;
export function setGlobeLighter(value: boolean) {
  lighter = value;
}

/**
 * The globe view: sky, sun, the planet, and the lens. Drawn at screen size (in screen pixels),
 * on a frame globe.frameScale times smaller than the screen (Game.ts sets the renderer's farFrame).
 * `ship`: the ship in orbit (null: not shown).
 */
export function drawGlobe(r: PixelRenderer, assets: Assets, w: World, camX: number, tilt: number, sky: SkyAngles, ship: ShipView | null) {
  const turn = { ...sky, pitch: tilt };
  const sun = sunFrame(assets);
  let sunDisc = { alpha: 0, fw: 1 };
  r.drawRaw((ctx, fw, fh) => {
    const g = globeGeometry(fw, fh);
    drawSky(ctx, fw, fh, turn);
    sunDisc = { alpha: sunSharpness(turn, fw, fh, g, 1 + Math.max(0.08, CONFIG.haze.reach), sun), fw };
    drawSun(ctx, fw, fh, turn, 1, sun, sunActivity(w), 1 - sunDisc.alpha);
    const size = discSize(resizing ? g.r / sizeNow : g.r);
    // (While it changes size, the same picture is stretched: working it out anew each frame is slow.)
    updateTexture(assets, w);
    const rv = revealNow(w, viewCol(camX));
    renderGlobe(size, w, camX, tilt, rv);

    // A thin haze of atmosphere around the edge.
    const haze = ctx.createRadialGradient(g.cx, g.cy, g.r * 0.96, g.cx, g.cy, g.r * 1.08);
    haze.addColorStop(0, 'rgba(120,150,255,0.18)');
    haze.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(g.cx - g.r * 1.1, g.cy - g.r * 1.1, g.r * 2.2, g.r * 2.2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pic, 0, 0, size, size, g.cx - g.r, g.cy - g.r, g.r * 2, g.r * 2);
    // The haze of polluted air, outside the planet (not over Thermal View; and not until the reveal is over).
    if (!thermalStamp()) drawHaze(ctx, w, g, resizing ? g.r / sizeNow : g.r, viewCol(camX), tilt, CONFIG.globe.frameScale, rv ? rv.clear : 1);
    if (!thermalStamp()) drawAurora(ctx, w, g, resizing ? g.r / sizeNow : g.r, viewCol(camX), tilt, CONFIG.aurora.pixel * skyPixel(), rv ? rv.clear : 1);
    drawSunlight(ctx, fw, fh, turn, g, 1, 1);
    if (rv && rv.glitch > 0.005) {
      const gl = CONFIG.glitch;
      drawGlitch(ctx, fw, fh, rv.glitch * gl.strength, Math.floor((performance.now() / 1000) * gl.rate), gl);
    }
    // On the camera's lens, over everything: flare and frost when the sun is at the planet's edge.
    drawLens(ctx, fw, fh, turn, g, assets.get('fx.lensfrost').frames[0] ?? null);
  }, true);
  const shots = orbitShots(w);
  if (!ship && !shots.length && !sunDisc.alpha) return;
  // The sun's disc, the siphons' beams and the ship, at the screen's full sharpness (the globe itself is drawn coarser).
  r.drawSharp((ctx, sw, sh) => {
    const g = globeGeometry(sw, sh);
    const unit = sw / Math.max(1, ship ? ship.screenWidth : window.innerWidth);
    if (sun && sunDisc.alpha) drawSunDisc(ctx, sw, sh, sunDisc.fw, turn, sunDisc.alpha, sun);
    if (shots.length) drawOrbitShots(ctx, w, shots, (b) => globePoint(b.tx + (defOf(b.type).tilesWide - 1) / 2, b.ty + (defOf(b.type).tilesHigh - 1) / 2, sw, sh, camX, tilt), artPixel(unit), { x: g.cx, y: g.cy, g: 1, globe: g.r, ball: g.r });
    if (!ship) return;
    const at = shipPoint(ship, sw, sh, camX, tilt, unit);
    ctx.save();
    if (at.z <= 0) {
      // Round the back: only what sticks out past the planet's edge.
      ctx.beginPath();
      ctx.rect(0, 0, sw, sh);
      ctx.arc(g.cx, g.cy, g.r, 0, Math.PI * 2);
      ctx.clip('evenodd');
    }
    drawShip(ctx, assets, ship, at, unit);
    ctx.restore();
    if (ship.drop) {
      const ground = globePoint(ship.drop.tx, ship.drop.ty, sw, sh, camX, tilt);
      if (ground.z > 0) drawDrop(ctx, assets, ship.drop, at, ground, unit);
    }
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
  /** The latitude in the middle of the view (radians). The flat map is centred on it, and at the globe end it's how far the globe is tipped. */
  tilt: number;
  /** How strong the glitch over the picture is now (0 to 1). */
  glitch: number;
  /** Where the camera is in space, for the sky and the sun. */
  sky: SkyAngles;
}

const morphCanvas = document.createElement('canvas');
const morphCtx = morphCanvas.getContext('2d')!;
let morphImg: ImageData | null = null;
const usedMorph = freeWhenIdle(() => {
  morphCanvas.width = 0;
  morphCanvas.height = 0;
  morphImg = null;
});

/**
 * The planet partway between the flat map and the globe, for the zoom from one to the other.
 * The flat map is treated as a small patch on a huge ball (so small it looks flat). As it
 * plays, the ball shrinks to the globe's size while the patch grows to cover all of it: the
 * map wraps round the ball like a sheet, its edges always on the ball's round surface (or
 * unwraps, the other way). Anything round the back is drawn first, darkened (the back of the
 * sheet), then the front over it. The spot in the middle of the view stays in the middle the
 * whole time, and nothing tips: the patch's middle row slides to its true latitude on the
 * ball while the ball turns by just as much, so the two always cancel out. The day-night
 * shading changes over too, and a glitch plays over the picture.
 */
export function drawMorph(r: PixelRenderer, assets: Assets, w: World, m: MorphView) {
  r.drawRaw((ctx, fw, fh) => {
    updateTexture(assets, w);
    const rv = revealNow(w, viewCol(m.camX));
    const ts = CONFIG.map.tileSize;
    // Worked out at about 1 pixel per tile at the flat end (smoothed up).
    const k = Math.max(1, Math.floor(m.tilePx));
    const bw = Math.ceil(fw / k);
    const bh = Math.ceil(fh / k);
    usedMorph();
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
    // The middle row (latitude latC) sits latC * g along the patch, and the ball turns by
    // where that is on the ball now, so it always faces you. At the globe end the ball is
    // tipped by latC.
    const latC = m.tilt;
    const latShift = latC * (1 - g);
    const tau = latC * g * sLat;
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
    // The haze over the land gives way to the layer outside the globe as it closes up.
    const haze = thermalStamp() ? null : flatHazeNow(w);
    const around = g ** 6;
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
          const colour = rv ? revealColour(rv, j, c, t[j * TW + c]) : t[j * TW + c];
          let red = colour & 255;
          let green = (colour >> 8) & 255;
          let blue = (colour >> 16) & 255;
          if (haze) {
            const k = haze.solid[(Math.max(0, Math.min(MAP_H - 1, j - BAND_TOP)) * haze.h / MAP_H | 0) * haze.w + (c * haze.w / TW | 0)] * (1 - around);
            red += (haze.color[0] - red) * k;
            green += (haze.color[1] - green) * k;
            blue += (haze.color[2] - blue) * k;
          }
          const rr = red * f + night[0] * n;
          const gg = green * f + night[1] * n;
          const bb = blue * f + night[2] * n;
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

    const turn = { ...m.sky, pitch: tau };
    drawSky(ctx, fw, fh, turn, m.alpha);
    drawSun(ctx, fw, fh, turn, m.alpha, sunFrame(assets), sunActivity(w));
    ctx.globalAlpha = m.alpha;
    const geo = globeGeometry(fw, fh);
    const glow = ctx.createRadialGradient(geo.cx, geo.cy, geo.r * 0.96, geo.cx, geo.cy, geo.r * 1.08);
    glow.addColorStop(0, `rgba(120,150,255,${0.18 * g})`);
    glow.addColorStop(1, 'rgba(120,150,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(geo.cx - geo.r * 1.1, geo.cy - geo.r * 1.1, geo.r * 2.2, geo.r * 2.2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(morphCanvas, 0, 0, bw * k, bh * k);
    if (haze) drawHaze(ctx, w, geo, geo.r, view, tau, 1, around * m.alpha);
    if (!thermalStamp()) drawAurora(ctx, w, geo, geo.r, view, tau, CONFIG.aurora.pixel * skyPixel(), around * m.alpha);
    // (The lit edge only once it's nearly a ball.)
    drawSunlight(ctx, fw, fh, turn, geo, g ** 6, m.alpha);
    ctx.globalAlpha = 1;
    // The glitch, over everything on the canvas (the flat map under it too).
    const gl = CONFIG.glitch;
    drawGlitch(ctx, fw, fh, Math.min(1, m.glitch + (rv?.glitch ?? 0)) * gl.strength, Math.floor((performance.now() / 1000) * gl.rate), gl);
    drawMorphShots(r, w, m, fw);
  });
}

/** The siphons' beams while the map curls up, turning with the ground they stand on (the same sums as drawMorph). */
function drawMorphShots(r: PixelRenderer, w: World, m: MorphView, fw: number) {
  const shots = orbitShots(w);
  if (!shots.length) return;
  r.drawSharp((ctx, sw, sh) => {
    const { g } = m;
    const geo = globeGeometry(sw, sh);
    const tilePx = (m.tilePx * sw) / fw;
    const s = 0.001 + 0.999 * g;
    const sLat = Math.min(1, s + 0.6 * s * s);
    const ball = (((tilePx * TW) / (2 * Math.PI)) * (1 - g) + geo.r * g) / s;
    const tau = m.tilt * g * sLat;
    const at = (b: Building) => {
      const def = defOf(b.type);
      const lon = (2 * Math.PI * deltaX(m.camX / CONFIG.map.tileSize, b.tx + def.tilesWide / 2)) / TW;
      const lat = (0.5 - (b.ty + def.tilesHigh / 2 + BAND_TOP) / TH) * Math.PI;
      const onBall = (lat - m.tilt * (1 - g)) * sLat;
      const pz = Math.cos(onBall) * Math.cos(lon * s);
      return {
        x: geo.cx + Math.cos(onBall) * Math.sin(lon * s) * ball,
        y: geo.cy - (Math.sin(onBall) * Math.cos(tau) - pz * Math.sin(tau)) * ball,
        z: Math.sin(onBall) * Math.sin(tau) + pz * Math.cos(tau),
      };
    };
    drawOrbitShots(ctx, w, shots, at, artPixel(sw / Math.max(1, window.innerWidth)), { x: geo.cx, y: geo.cy, g, globe: geo.r, ball }, tilePx);
  });
}

// ---------- The globe ----------

function renderGlobe(size: number, w: World, camX: number, tilt: number, rv: Reveal | null) {
  usedGlobe();
  prepareDisc(size, tilt);
  const d = disc!;
  const view4 = Math.round(viewCol(camX) * 4);
  // (The sun in quarter columns, like the view: in "still in space" both move together, so
  // they must step together, or the line between day and night would jitter.)
  const noon4 = Math.round(noonX(w.dayPhase) * 4);
  const day = CONFIG.day;
  const key = `${size}|${tilt}|${view4}|${noon4}|${tex!.stamp}|${day.duskTiles}|${day.nightStrength}|${day.nightColor}|${rv ? `${rv.paint}|${rv.clear}` : ''}`;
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
    const colour = rv ? revealColour(rv, (d.rowBase[i] / TW) | 0, col, t[d.rowBase[i] + col]) : t[d.rowBase[i] + col];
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

/** How many pixels across the globe's picture is, at this radius in the frame. */
const discSize = (r: number) => Math.max(16, Math.min(lighter ? CONFIG.globe.lighterDetail : CONFIG.globe.detail, Math.round(r * 2)));

/** The disc on its way: how many of its rows are done, and how many pixels that is. */
let making: (Disc & { rows: number; n: number }) | null = null;
/**
 * Works out, for each pixel of a globe `size` pixels across, tipped by `tilt` (radians), which spot of the planet it shows
 * (unless that's there already). Until this time (performance.now): then the rest comes next time. Whether it's done.
 */
function prepareDisc(size: number, tilt: number, until = Infinity): boolean {
  if (disc?.size === size && disc.tilt === tilt) return true;
  // (Room for every pixel of the square; only those on the round globe are kept.)
  const all = size * size;
  if (making?.size !== size || making.tilt !== tilt)
    making = { size, tilt, rows: 0, n: 0, out: new Int32Array(all), rowBase: new Int32Array(all), col4: new Int32Array(all), cosLat: new Float32Array(all), edge: new Float32Array(all) };
  const { out, rowBase, col4, cosLat, edge } = making;
  let { n } = making;
  const half = size / 2;
  for (; making.rows < size; making.rows++) {
    making.n = n;
    if (performance.now() >= until) return false;
    const py = making.rows;
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5 - half) / half;
      const y = (py + 0.5 - half) / half;
      if (x * x + y * y >= 1) continue;
      const ll = latLon(x, y, tilt);
      const row = Math.min(TH - 1, Math.max(0, Math.floor((0.5 - ll.lat / Math.PI) * TH)));
      out[n] = py * size + px;
      rowBase[n] = row * TW;
      col4[n] = Math.round((ll.lon / (2 * Math.PI)) * TW * 4);
      cosLat[n] = Math.cos(ll.lat);
      // Darker toward the rim, so it looks round.
      edge[n] = 0.62 + 0.38 * Math.sqrt(ll.z);
      n++;
    }
  }
  disc = {
    size,
    tilt,
    // (Copies of just the pixels on the globe, so the room for the rest of the square is let go.)
    out: out.slice(0, n),
    rowBase: rowBase.slice(0, n),
    col4: col4.slice(0, n),
    cosLat: cosLat.slice(0, n),
    edge: edge.slice(0, n),
  };
  making = null;
  picKey = '';
  return true;
}

// ---------- The reveal ----------

/** The reveal as it is this frame: how far the stand-in has painted in and cleared away (0 to 1, against each pixel's place in the order), and the glitch. */
interface Reveal {
  paint: number;
  clear: number;
  glitch: number;
}
/** The reveal playing: when it started, when the detailed picture was ready, the stand-in picture (SW x SH) and each stand-in pixel's place in the order (0 first ... 1 last). */
let reveal: { start: number; readyAt: number | null; sw: number; sh: number; proxy: Uint32Array; order: Float32Array; rowDone: Float32Array; colS: Int32Array; rowS: Int32Array } | null = null;
/** Whether it's been decided if the reveal plays (it plays at most once). */
let revealDecided = false;
/** When the game drew its first frame. */
let firstFrame = -1;

/** Whether the reveal is playing now (or about to: the globe hasn't been drawn yet). */
export function revealPlaying() {
  return reveal !== null || !revealDecided;
}

/** Call each frame (whatever is drawn): the reveal plays if the globe shows right after the game loads. */
export function noteFrame() {
  if (firstFrame < 0) firstFrame = performance.now();
}

/** Starts the reveal if this is the first time the globe shows and it should play; how far it's got (null: not playing). `view`: the map column facing you. */
function revealNow(w: World, view: number): Reveal | null {
  const now = performance.now();
  const ready = !!tex?.terrain;
  if (!revealDecided) {
    revealDecided = true;
    // Right after loading, or the detailed picture isn't ready yet.
    if (!ready || firstFrame < 0 || now - firstFrame < 1500) reveal = { start: now, readyAt: null, ...(early?.standIn?.view === view ? early.standIn : standIn(w, view, early?.sums ?? null)) };
  }
  if (!reveal) return null;
  if (ready && reveal.readyAt === null) reveal.readyAt = now;
  const rc = CONFIG.globe.reveal;
  const t = (now - reveal.start) / 1000;
  const step = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 2000) / 2000;
  const paint = step((t - rc.blackSeconds) / Math.max(0.01, rc.paintSeconds));
  const clearFrom = Math.max(rc.blackSeconds + rc.paintSeconds, reveal.readyAt === null ? Infinity : (reveal.readyAt - reveal.start) / 1000);
  const clear = step((t - clearFrom) / Math.max(0.01, rc.clearSeconds));
  if (clear >= 1) {
    reveal = null;
    return null;
  }
  // The glitch: rising and falling while it paints in, and again while it clears.
  const bump = (v: number) => (v > 0 && v < 1 ? Math.sin(Math.PI * v) : 0);
  return { paint, clear, glitch: rc.glitch * Math.max(bump(paint), bump(clear)) };
}

/** What one spot of the planet shows during the reveal (`row`, `col`: of the globe picture; `full`: its detailed colour). */
function revealColour(rv: Reveal, row: number, col: number, full: number): number {
  const r = reveal!;
  const i = r.rowS[row] + r.colS[col];
  if (rv.clear > r.order[i]) return full;
  if (rv.paint <= r.order[i]) return 255 << 24;
  const colour = r.proxy[i];
  // A brief brighter pulse as its row finishes painting in.
  const rc = CONFIG.globe.reveal;
  const since = (rv.paint - r.rowDone[i]) * rc.paintSeconds;
  if (since < 0 || since >= rc.pulseSeconds || rv.clear > 0) return colour;
  const k = 1 + rc.pulse * (1 - since / rc.pulseSeconds);
  const red = Math.min(255, (colour & 255) * k);
  const green = Math.min(255, ((colour >> 8) & 255) * k);
  const blue = Math.min(255, ((colour >> 16) & 255) * k);
  return (255 << 24) | (blue << 16) | (green << 8) | red;
}

/** The stand-in picture's colours, added up: for each of its pixels, the sum of the spots in it, and how many. */
type Sums = ReturnType<typeof newSums>;
function newSums() {
  const sw = Math.max(8, Math.min(TW, Math.round(CONFIG.globe.reveal.size)));
  const sh = Math.max(4, Math.round((sw * TH) / TW));
  const colS = new Int32Array(TW);
  for (let c = 0; c < TW; c++) colS[c] = Math.floor((c * sw) / TW);
  const rowS = new Int32Array(TH);
  for (let r = 0; r < TH; r++) rowS[r] = Math.floor((r * sh) / TH) * sw;
  return { sw, sh, colS, rowS, sum: new Float32Array(sw * sh * 3), count: new Float32Array(sw * sh) };
}

/** Adds some of the planet's rows to it. */
function sumRows({ colS, rowS, sum, count }: Sums, w: World, cold: Float32Array, from: number, to: number) {
  const cfg = CONFIG.terrain;
  const kinds = planetRows(w.terrain, w.poles);
  const master = { water: rgbOf(cfg.colors.water), land: rgbOf(cfg.colors.land), mountain: rgbOf(cfg.colors.mountain), snow: rgbOf(cfg.colors.snow) };
  const slimed = slimeStain();
  const wet = wetLook(w);
  const waters = wet.tints.map((tint) => tint(...master.water));
  for (let row = from; row < to; row++)
    for (let col = 0; col < TW; col++) {
      const i = row * TW + col;
      const e = w.planetHeight[i];
      let c: [number, number, number];
      let shift: number;
      if (e < LEVEL.land) {
        const row0 = row - BAND_TOP;
        c = waters[row0 >= 0 && row0 < MAP_H ? wet.shade(row0 * MAP_W + col) : 0];
        shift = (e - 2) * cfg.stepShift.water;
      } else if (e < LEVEL.mountain) {
        c = master.land;
        shift = (e - LEVEL.land - 2) * cfg.stepShift.land;
      } else {
        c = kinds[i] === TERRAIN.snow ? master.snow : master.mountain;
        shift = (e - LEVEL.mountain - 2) * cfg.stepShift.mountain;
      }
      let r = c[0] * (1 + shift);
      let g = c[1] * (1 + shift);
      let b = c[2] * (1 + shift);
      const mapRow = row - BAND_TOP;
      [r, g, b] = coolColour(r, g, b, cold[i * 3], cold[i * 3 + 1]);
      const ice = mapRow >= 0 && mapRow < MAP_H ? iceColour(w, mapRow * MAP_W + col, r, g, b) : null;
      if (ice) [r, g, b] = ice;
      if (mapRow >= 0 && mapRow < MAP_H && w.slime[mapRow * MAP_W + col]) [r, g, b] = slimed(r, g, b);
      const s = rowS[row] + colS[col];
      sum[s * 3] += r;
      sum[s * 3 + 1] += g;
      sum[s * 3 + 2] += b;
      count[s]++;
    }
}

/**
 * The stand-in picture, made from what the map already knows (beforehand, if there was time: getGlobeReady): each tile's height
 * (in the same colours as the terrain: CONFIG.terrain.colors), snow, the slime, and the cold
 * toward the poles, averaged into chunky pixels (CONFIG.globe.reveal.size across).
 */
function standIn(w: World, view: number, ready: Sums | null) {
  const made = ready ?? newSums();
  if (!ready) sumRows(made, w, tex?.cold ?? coldLayer(w.coldSeed), 0, TH);
  const { sw, sh, colS, rowS, sum, count } = made;
  const proxy = new Uint32Array(sw * sh);
  // The order: the equator's row first, then the rows above and below it together, out to
  // the poles. Each row goes round from the far side's middle (opposite the view).
  const order = new Float32Array(sw * sh);
  // When each pixel's row (with its partner on the other side of the equator) is finished.
  const rowDone = new Float32Array(sw * sh);
  const steps = Math.ceil(sh / 2);
  const back = Math.floor((((view + TW / 2) % TW) + TW) % TW * (sw / TW));
  for (let s = 0; s < sw * sh; s++) {
    const n = Math.max(1, count[s]);
    const r = Math.min(255, Math.round(sum[s * 3] / n));
    const g = Math.min(255, Math.round(sum[s * 3 + 1] / n));
    const b = Math.min(255, Math.round(sum[s * 3 + 2] / n));
    proxy[s] = (255 << 24) | (b << 16) | (g << 8) | r;
    const row = Math.floor(s / sw);
    const col = s % sw;
    const ring = Math.floor(Math.abs(row + 0.5 - sh / 2));
    const along = (((col - back) % sw) + sw) % sw;
    order[s] = (ring + along / sw) / steps;
    rowDone[s] = (ring + 1) / steps;
  }
  return { view, sw, sh, proxy, order, rowDone, colS, rowS };
}

// ---------- Getting ready beforehand ----------

/** What the globe needs, on its way: made in pieces while the welcome screen is up, so the planet's first frame has little left to do. */
let early: {
  w: World;
  /** In the background (null: not here yet). */
  cold: Float32Array | null;
  /** The stand-in picture's colours (null: not ready yet). */
  sums: Sums | null;
  /** The map column that will face you, and the stand-in picture for it (null: not ready yet). */
  view: number;
  standIn: ReturnType<typeof standIn> | null;
  /** Each step makes another piece. 'wait': there's nothing to do until something comes from the background. */
  steps: Generator<'wait' | undefined, void>;
  done: boolean;
} | null = null;

/**
 * Makes more of what the globe needs for this world, for about `ms` milliseconds. Call every frame while the globe isn't shown yet.
 * frame: how big the frame will be; camX and tilt: how it will be seen. (Should any of them change, only what depends on it is made again.)
 */
export function getGlobeReady(assets: Assets, w: World, frame: { w: number; h: number }, camX: number, tilt: number, ms: number) {
  const until = performance.now() + ms;
  const view = viewCol(camX);
  if (early?.w !== w) {
    const e: NonNullable<typeof early> = { w, cold: null, sums: null, view, standIn: null, steps: makeEarly(assets, w), done: false };
    early = e;
    void coldJob(w.coldSeed).then((cold) => (e.cold ??= cold));
  }
  early!.view = view;
  const { r } = globeGeometry(frame.w, frame.h);
  if (prepareDisc(discSize(r), tilt, until)) {
    moreEarly(until);
    // (While the background is busy, or after the rest.)
    if (performance.now() < until) getHazeReady(w, r, tilt, CONFIG.globe.frameScale, until);
  }
  // (So it counts as being shown already, and isn't all made again at once: updateTexture.)
  askedAt = performance.now();
}

/** Goes on until this time (performance.now), one step at least. */
function moreEarly(until: number) {
  while (early && !early.done) {
    const { done, value } = early.steps.next();
    if (done) early.done = true;
    if (value === 'wait' || performance.now() >= until) return;
  }
}

function* makeEarly(assets: Assets, w: World): Generator<'wait' | undefined, void> {
  const PIECE = 10;
  // (Asks the background for it.)
  planetPixels(assets, w);
  yield;
  getSunReady();
  yield;
  const frost = assets.get('fx.lensfrost').frames[0];
  if (frost) getFrostReady(frost);
  yield;
  // (No map pictures are made yet, so this only empties the list.)
  markChanged(w);
  yield;
  let cold = early!.cold;
  for (; !cold; cold = early!.cold) yield 'wait';
  const sums = newSums();
  for (let row = 0; row < TH; row += PIECE) {
    sumRows(sums, w, cold, row, Math.min(TH, row + PIECE));
    yield;
  }
  const t = new Uint32Array(TW * TH);
  const mine: Surface = { data: t, cold, seed: w.coldSeed, version: -1, terrain: null, slime: null, stamp: 0, thermal: 0, storms: '' };
  tex = mine;
  early!.sums = sums;
  yield;
  early!.standIn = standIn(w, early!.view, sums);
  yield;
  let planet = planetPixels(assets, w);
  for (; !planet; planet = planetPixels(assets, w)) yield 'wait';
  // (What changes from here on, while it's being made, shows in the picture after.)
  const now = { version: w.version, slime: w.slime, thermal: thermalStamp(), storms: stormKey(w) };
  const clouds = cloudLayer(w);
  poleRows(planet, mine);
  yield;
  for (let row = 0; row < MAP_H; row += PIECE) {
    mapRows(w, planet, t, clouds, row, Math.min(MAP_H, row + PIECE));
    yield;
  }
  Object.assign(mine, now, { terrain: w.terrain, stamp: 1 });
  startedAt = performance.now();
}

// ---------- The planet's surface picture ----------

/**
 * Brings the globe's picture up to date: the planet's surface, the cold toward the poles, and the slime on the map.
 * While it's on screen that's a strip a frame, and the new picture shows once it's whole (CONFIG.globe.surface). All at
 * once when what's there would be wrong: another planet, Thermal View switched, or the globe just opened.
 */
function updateTexture(assets: Assets, w: World) {
  if (early && (early.w !== w || (revealDecided && !reveal))) early = null;
  if (early && !early.done) {
    // (The stand-in is needed now. The rest goes on a little each frame: it covers the planet until that's ready.)
    early.cold ??= coldLayer(w.coldSeed);
    while (!early.sums) moreEarly(0);
    moreEarly(performance.now() + CONFIG.globe.readyMs);
    askedAt = performance.now();
    if (!early.done) return;
  }
  if (!tex || tex.seed !== w.coldSeed) tex = { data: new Uint32Array(TW * TH), cold: coldLayer(w.coldSeed), seed: w.coldSeed, version: -1, terrain: null, slime: null, stamp: 0, thermal: 0, storms: '' };
  const planet = planetPixels(assets, w);
  const thermal = thermalStamp();
  const storms = stormKey(w);
  const { seconds, parts } = CONFIG.globe.surface;
  const now = performance.now();
  const opened = now - askedAt > seconds * 1000;
  askedAt = now;
  const atOnce = opened || tex.version < 0 || tex.terrain !== (planet ? w.terrain : null) || !tex.thermal !== !thermal;
  if (atOnce || next?.of !== tex) next = null;
  if (next) {
    // The next strip of the one on its way.
    const to = Math.min(MAP_H, next.row + Math.ceil(MAP_H / Math.max(1, parts)));
    mapRows(w, planet, next.data, next.clouds, next.row, to);
    next.row = to;
    if (to < MAP_H) return;
    spare = tex.data;
    tex.data = next.data;
    tex.stamp++;
    next = null;
    return;
  }
  if (tex.version === w.version && tex.terrain === (planet ? w.terrain : null) && tex.slime === w.slime && tex.thermal === thermal && tex.storms === storms) return;
  if (!atOnce && now - startedAt < seconds * 1000) return;
  startedAt = now;
  // (What changes from here on, while it's being made, shows in the one after.)
  tex.storms = storms;
  tex.thermal = thermal;
  tex.version = w.version;
  tex.slime = w.slime;
  // Rain clouds, over all of it.
  const clouds = cloudLayer(w);
  if (!atOnce) {
    // (With the polar rows, which stay as they are.)
    const data = spare ?? new Uint32Array(TW * TH);
    spare = null;
    data.set(tex.data);
    next = { data, row: 0, clouds, of: tex };
    return;
  }
  const t = tex.data;
  // A new planet surface: the polar rows (they never change after this).
  if (planet && tex.terrain !== w.terrain) poleRows(planet, tex);
  tex.terrain = planet ? w.terrain : null;
  tex.stamp++;
  mapRows(w, planet, t, clouds, 0, MAP_H);
}

/** The polar rows in the globe's picture. */
function poleRows(planet: NonNullable<ReturnType<typeof planetPixels>>, { data, cold }: Surface) {
  for (let row = 0; row < TH; row++) {
    if (row >= BAND_TOP && row < BAND_TOP + MAP_H) continue;
    for (let i = row * TW; i < (row + 1) * TW; i++) data[i] = cooled(planet.data, i, cold, i);
  }
}

/** Some of the map's rows in the globe's picture: its surface, with the water, ice, slime, clouds and Thermal View as they are now. */
function mapRows(w: World, planet: ReturnType<typeof planetPixels>, t: Uint32Array, clouds: Float32Array | null, from: number, to: number) {
  const { cloudColor, cloud } = CONFIG.weather.rain.look;
  const pale = rgbOf(cloudColor);
  // Thermal View: each tile's colour mixed over its surface (thermal.ts).
  const mix = thermalStamp() ? CONFIG.thermal.opacity : 0;
  const slimed = slimeStain();
  const wet = wetLook(w);
  for (let ty = from; ty < to; ty++)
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
        if (isWater(w.terrain[i])) [r, g, b] = wet.tints[wet.shade(i)](r, g, b);
      }
      const ice = iceColour(w, i, r, g, b);
      if (ice) [r, g, b] = ice;
      if (w.slime[i]) [r, g, b] = slimed(r, g, b);
      if (clouds && clouds[i]) {
        const k = clouds[i] * cloud;
        r += (pale[0] - r) * k;
        g += (pale[1] - g) * k;
        b += (pale[2] - b) * k;
      }
      const heat = mix ? thermalPacked(i) : null;
      if (heat !== null) {
        r += ((heat & 255) - r) * mix;
        g += (((heat >> 8) & 255) - g) * mix;
        b += (((heat >> 16) & 255) - b) * mix;
      }
      t[ti] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
}

/** One polar spot: the planet's own surface there, frosted, with slime tendrils and ice on top. */
function cooled(surface: Uint8ClampedArray, i: number, cold: Float32Array, c: number): number {
  const [r, g, b] = coolColour(surface[i * 4], surface[i * 4 + 1], surface[i * 4 + 2], cold[c * 3], cold[c * 3 + 1]);
  return (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
}

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
