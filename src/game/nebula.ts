// The shapes of the nebula on the furthest sky ball (sky.ts draws it), made once in the
// background (jobs.ts). Only maths here, no drawing, so the background worker can run it.
//
// Three smooth amounts for every spot of the ball, each 0 to 255:
// - gas: the glowing gas (drawn in violets, brighter where there's more);
// - dust: dark lanes of dust in front of the gas, with fine wisps near them;
// - hot: where the gas inside the dust glows orange and gold (like a flame).
// They're worked out from noise in 3D at each spot's place on the ball, so the picture joins
// up all the way round with no seam, and isn't squeezed toward the poles. The spots are
// "warped" first (pushed about by more noise), which gives the flowing, flame-like shapes.
// The picture is longitude across (NEB_W) and latitude down (NEB_H).

export const NEB_W = 1024;
export const NEB_H = 512;

/** The shape settings (CONFIG.sky.nebula.shape: they're sent along, as the worker has its own copy of the settings). */
export interface NebulaShape {
  cloudScale: number;
  swirl: number;
  laneScale: number;
  laneFrom: number;
  laneSoftness: number;
  wispScale: number;
  wisps: number;
  wispSharpness: number;
  hotScale: number;
  seed: number;
}

/** gas, dust, hot for each spot (row by row), 0 to 255. */
export function makeNebula(sh: NebulaShape): Uint8Array {
  const out = new Uint8Array(NEB_W * NEB_H * 3);
  const scale = sh.cloudScale;
  // A different seed looks at a different part of the endless noise.
  const s = sh.seed * 37.17;
  for (let row = 0; row < NEB_H; row++) {
    const lat = (0.5 - (row + 0.5) / NEB_H) * Math.PI;
    for (let col = 0; col < NEB_W; col++) {
      const lon = ((col + 0.5) / NEB_W - 0.5) * 2 * Math.PI;
      const px = Math.cos(lat) * Math.sin(lon) * scale;
      const py = Math.sin(lat) * scale;
      const pz = Math.cos(lat) * Math.cos(lon) * scale;
      // Pushed about by noise, for flowing shapes.
      const qx = px + sh.swirl * (fbm3(px + 5.2 + s, py + 1.3, pz + 7.7, 3) - 0.5);
      const qy = py + sh.swirl * (fbm3(px + 9.1 + s, py + 4.6, pz + 2.4, 3) - 0.5);
      const qz = pz + sh.swirl * (fbm3(px + 3.3 + s, py + 8.8, pz + 6.1, 3) - 0.5);
      const gas = fbm3(qx + s, qy, qz, 5);
      // Broad lanes of dust, plus thin wisps (ridges of finer noise) at their edges.
      const ls = sh.laneScale;
      const lane = fbm3(qx * ls + 20 + s, qy * ls + 3, qz * ls + 9, 5);
      const ws = sh.wispScale;
      const wisp = 1 - Math.abs(2 * fbm3(qx * ws + 40 + s, qy * ws + 11, qz * ws + 27, 4) - 1);
      const lf = sh.laneFrom;
      const soft = Math.max(0.005, sh.laneSoftness);
      const dust = smooth(lf, lf + soft, lane) + sh.wisps * wisp ** sh.wispSharpness * smooth(lf - 0.1, lf - 0.1 + soft, lane);
      const hs = sh.hotScale;
      const hot = fbm3(qx * hs + 60 + s, qy * hs + 31, qz * hs + 17, 3);
      const o = (row * NEB_W + col) * 3;
      out[o] = Math.round(gas * 255);
      out[o + 1] = Math.round(Math.min(1, dust) * 255);
      out[o + 2] = Math.round(hot * 255);
    }
  }
  return out;
}

function smooth(a: number, b: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Smooth random values in 3D, 0 to 1, in layers of finer detail. */
function fbm3(x: number, y: number, z: number, layers: number) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let f = 1;
  for (let i = 0; i < layers; i++) {
    sum += noise3(x * f, y * f, z * f) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / total;
}

function noise3(x: number, y: number, z: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fy = y - y0;
  const fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const layer = (zz: number) => {
    const a = hash3(x0, y0, zz);
    const b = hash3(x0 + 1, y0, zz);
    const c = hash3(x0, y0 + 1, zz);
    const d = hash3(x0 + 1, y0 + 1, zz);
    const top = a + (b - a) * sx;
    return top + (c + (d - c) * sx - top) * sy;
  };
  const lo = layer(z0);
  return lo + (layer(z0 + 1) - lo) * sz;
}

function hash3(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- Painting the sky's view of it ----------
// (Done in the background too, by its own worker: jobs.ts. A sky pixel per screen pixel or two
// is a lot of them, and the sky turns slowly all the time.)

/** The nebula's look settings the painting needs (sent along: the worker has its own copy of CONFIG). */
export interface NebulaLook {
  gasRange: [number, number];
  gasShades: number;
  dustShades: number;
  hotFrom: [number, number];
}

/** What to paint: the sky-pixel view (bw x bh) of a frame fw x fh, lens f, sky pixel P, tipped by `pitch`, turned by `shift`. */
export interface NebulaView {
  bw: number;
  bh: number;
  fw: number;
  fh: number;
  f: number;
  P: number;
  pitch: number;
  shift: number;
  colours: Uint32Array;
  look: NebulaLook;
}

/** Where each sky pixel looks on the picture, kept for the last view's size and tip (it only changes when they do). */
export interface NebulaLookCache {
  key: string;
  us: Float32Array;
  vs: Float32Array;
}

/** Paints the view (see NebulaView) from the nebula's shapes, as packed colours, one per sky pixel. */
export function paintNebulaView(view: NebulaView, fields: Uint8Array, cache: NebulaLookCache): Uint32Array {
  const { bw, bh, fw, fh, f, P, pitch } = view;
  const key = [bw, bh, fw, fh, f, P, pitch].join();
  if (cache.key !== key || cache.us.length !== bw * bh) {
    if (cache.us.length !== bw * bh) {
      cache.us = new Float32Array(bw * bh);
      cache.vs = new Float32Array(bw * bh);
    }
    lookAt(cache.us, cache.vs, bw, bh, fw, fh, f, P, pitch);
    cache.key = key;
  }
  const out = new Uint32Array(bw * bh);
  paintNebula(out, cache.us, cache.vs, view.shift, view.colours, fields, view.look);
  return out;
}

/** For each sky pixel, tipped by `pitch`: the spot of the nebula picture it shows, before the turn round. */
function lookAt(us: Float32Array, vs: Float32Array, bw: number, bh: number, fw: number, fh: number, f: number, P: number, pitch: number) {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  for (let py = 0, i = 0; py < bh; py++)
    for (let px = 0; px < bw; px++, i++) {
      // Its direction through the lens, then the tip undone.
      const X = ((px + 0.5) * P - fw / 2) / f;
      const Y = -((py + 0.5) * P - fh / 2) / f;
      const len = Math.hypot(X, Y, 1);
      const y = (Y * cp + sp) / len;
      const z = (-Y * sp + cp) / len;
      us[i] = (Math.atan2(X / len, z) / (2 * Math.PI) + 0.5) * NEB_W - 0.5;
      vs[i] = (0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * NEB_H - 0.5;
    }
}

/**
 * Colours each sky pixel: its amounts of gas, dust and glow (blended from the 4 nearest spots
 * of the picture, so edges are smooth curves of whole pixels) pick one flat palette colour.
 */
function paintNebula(out: Uint32Array, us: Float32Array, vs: Float32Array, shift: number, colours: Uint32Array, t: Uint8Array, look: NebulaLook) {
  const [g0, g1] = look.gasRange;
  const gasN = Math.max(1, Math.round(look.gasShades));
  const dustN = Math.max(1, Math.round(look.dustShades));
  /** The dust shade for a thickness level, 0 (thickest) to 3 (thinnest), however many shades there are. */
  const dustShade = (level: number) => DUST + Math.round((level * (dustN - 1)) / 3);
  const GAS = 1;
  const DUST = 1 + gasN;
  const HOT = DUST + dustN;
  const hotA = look.hotFrom[0] * 255;
  const hotB = look.hotFrom[1] * 255;
  for (let i = 0; i < out.length; i++) {
    const u = us[i] + shift;
    const w = vs[i];
    const u0 = Math.floor(u);
    const w0 = Math.floor(w);
    const fu = u - u0;
    const fw = w - w0;
    const ua = ((u0 % NEB_W) + NEB_W) % NEB_W;
    const ub = ua + 1 === NEB_W ? 0 : ua + 1;
    const wa = w0 < 0 ? 0 : w0 >= NEB_H ? NEB_H - 1 : w0;
    const wb = w0 + 1 < 0 ? 0 : w0 + 1 >= NEB_H ? NEB_H - 1 : w0 + 1;
    const a = (wa * NEB_W + ua) * 3;
    const b = (wa * NEB_W + ub) * 3;
    const c = (wb * NEB_W + ua) * 3;
    const d = (wb * NEB_W + ub) * 3;
    const k0 = (1 - fu) * (1 - fw);
    const k1 = fu * (1 - fw);
    const k2 = (1 - fu) * fw;
    const k3 = fu * fw;
    const gas = (t[a] * k0 + t[b] * k1 + t[c] * k2 + t[d] * k3) / 255;
    const dust = (t[a + 1] * k0 + t[b + 1] * k1 + t[c + 1] * k2 + t[d + 1] * k3) / 255;
    const hot = t[a + 2] * k0 + t[b + 2] * k1 + t[c + 2] * k2 + t[d + 2] * k3;
    const g = (gas - g0) / (g1 - g0);
    const lit = g >= 0;
    let idx: number;
    if (dust > 0.85) idx = dustShade(0);
    else if (lit && dust > 0.25 && hot >= hotA) idx = HOT + (hot >= hotB ? 1 : 0);
    else if (dust > 0.6) idx = dustShade(1);
    else if (dust > 0.4) idx = dustShade(lit ? 2 : 1);
    else if (dust > 0.25 && lit) idx = dustShade(3);
    else if (!lit) idx = 0;
    else idx = GAS + Math.min(gasN - 1, Math.floor(g * gasN));
    out[i] = colours[idx];
  }
}

