// Effects on the "satellite" camera's own lens, over the finished globe picture, while the sun
// is near the planet's edge (CONFIG.sun.lensFlare and lensFrost):
// - a lens flare: an eight-point star on the sun, and a line of faint green ghosts running from
//   the sun through the middle of the screen (where real lens flares line up);
// - frost: ice crystals on the lens (the picture fx.lensfrost), lit for a moment in a band
//   along the planet's edge where the sun is, shimmering, with a glint sweeping along it; and
//   while the sun is just out of view, lit steadily on the far side of the screen. Glints (tiny
//   eight-point flare bursts) flash once each at random spots in whatever frost is lit.
// Sizes in config are pixels of a 1080-pixel-tall screen, and scale with it. The flare is pixel
// art (in sky pixels, like the sun); the frost is the picture as painted.

import type { Frame } from '../engine/assets';
import { CONFIG } from './config';
import { focalLength, skyPixel, type SkyTurn } from './sky';
import { sunInCamera, sunOnScreen } from './skySun';
import { freeWhenIdle } from './idle';

/** The sun's art is this many sky pixels across, near enough (for how much of it peeks past the planet). */
const SUN_SIZE = 23;

/** Where the sun's middle was last frame (see lensEffects' `edge`; NaN: unknown), when, and when the last burst began. */
let lastEdge = NaN;
let lastSeen = 0;
let burstStart = -Infinity;

/** A part of the frost that's lit this frame: how much (k), how much of that reaches a spot (0 to 1), and a random spot in it. */
interface Lit {
  k: number;
  weight(x: number, y: number): number;
  pick(): { x: number; y: number };
}

/** A glint's eight points: direction and length (share of the long points). */
const GLINT_RAYS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 0.5], [1, -1, 0.5], [-1, 1, 0.5], [-1, -1, 0.5],
];

/** Glints playing: where (frame pixels) and when they started (seconds). */
const glints: { x: number; y: number; born: number }[] = [];
let glintDue = 0;
let lastGlintTime = 0;

let flareLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
/** The working layer: the frost picture is copied in, cut down to a band, then added as light. */
let frostLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
/** The whole frost picture (the tile repeated over the frame), made once and kept until its size or look changes. */
let frostWhole: { canvas: HTMLCanvasElement; key: string } | null = null;
/** Whether the lens showed anything that moves quickly last frame (see lensBusy). */
let busy = false;
const usedFlare = freeWhenIdle(() => {
  if (flareLayer) flareLayer.canvas.width = 0;
  flareLayer = null;
});
const usedFrost = freeWhenIdle(() => {
  if (frostLayer) frostLayer.canvas.width = 0;
  frostLayer = null;
  if (frostWhole) frostWhole.canvas.width = 0;
  frostWhole = null;
});

/**
 * Whether the lens showed a flare, frost or glints in the last frame: they shimmer and move
 * quickly, so the globe is redrawn at full rate meanwhile (globeRender.ts).
 */
export function lensBusy() {
  return busy;
}

/** Draws the lens effects, if the sun is near the planet's edge or just out of view. `frost`: the frost picture's frame. */
export function drawLens(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, globe: { cx: number; cy: number; r: number }, frost: Frame | null) {
  const lit: Lit[] = [];
  busy = false;
  lensEffects(ctx, fw, fh, turn, globe, frost, lit);
  drawGlints(ctx, lit);
  if (lit.length || glints.length) busy = true;
}

/** The flare and frost; the frost lit this frame is added to `lit`. */
function lensEffects(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, globe: { cx: number; cy: number; r: number }, frost: Frame | null, lit: Lit[]) {
  const sun = sunOnScreen(turn, fw, fh);
  if (frost) {
    const l = offScreenFrost(ctx, fw, fh, turn, frost);
    if (l) lit.push(l);
  }
  const now = performance.now() / 1000;
  if (!sun) {
    lastEdge = NaN;
    return;
  }
  const scale = fh / 1080;
  const P = skyPixel();
  // How far the sun's middle is outside the planet's edge (below 0: behind the planet), in 1080-screen pixels.
  const dx = sun.x - globe.cx;
  const dy = sun.y - globe.cy;
  const away = Math.hypot(dx, dy);
  const edge = (away - globe.r) / scale;
  // A burst when the sun's middle comes out from behind the planet (not when it comes in from
  // off screen, nor when the globe view has only just opened).
  if (now - lastSeen > 0.5) lastEdge = NaN;
  if (lastEdge <= 0 && edge > 0) burstStart = now;
  lastEdge = edge;
  lastSeen = now;
  const flare = CONFIG.sun.lensFlare;
  // How much of the burst is left: 1 as it begins, easing to 0 over burstSeconds.
  const u = (now - burstStart) / Math.max(0.05, flare.burstSeconds);
  const burst = u < 1 ? (1 - u) * (1 - u) : 0;
  if (burst > 0) busy = true;
  if (burst > 0 && flare.contrast > 0) boostContrast(ctx, flare.contrast * burst);
  // How much of the sun shows past the edge: 0 hidden ... 1 all of it.
  const sunR = (SUN_SIZE * Math.max(0.1, CONFIG.sun.size) * P) / 2 / scale;
  const showing = Math.min(1, Math.max(0, (edge + sunR) / (2 * sunR)));
  if (showing <= 0) return;

  // The flare only once the sun's middle is clear of the planet (fading in as the rest of it
  // clears); none at all while it's behind.
  const clear = Math.min(1, Math.max(0, edge / sunR));
  if (clear > 0 && edge < flare.range) {
    const k = flare.strength * (1 - edge / flare.range) * clear * clear * (3 - 2 * clear);
    // The burst: `grow` times its size as the sun comes out, shrinking back to its usual size.
    const size = 1 + (flare.grow - 1) * burst;
    if (k > 0.005) {
      drawFlare(ctx, fw, fh, sun, k, P, size);
      busy = true;
    }
  }

  const lf = CONFIG.sun.lensFrost;
  if (frost && Math.abs(edge) < lf.range && away > 0) {
    // Shimmer: two waves and a random sparkle each frame.
    const wave = 0.5 + 0.25 * Math.sin(now * lf.shimmerSpeed) + 0.25 * Math.sin(now * lf.shimmerSpeed * 2.37 + 1.3);
    const sparkle = (Math.random() - 0.5) * lf.sparkle;
    // (How much of the sun shows only switches the frost on: it doesn't dim it.)
    const near = lf.strength * (1 - Math.abs(edge) / lf.range);
    const k = near * Math.max(0, 1 - lf.shimmer * wave + sparkle);
    const out = { x: dx / away, y: dy / away };
    const width = lf.bandWidth * scale;
    const length = lf.bandLength * scale;
    if (k > 0.005) {
      frostBand(ctx, fw, fh, sun, out, k, width, length, 0, now, frost);
      lit.push(bandLit(sun, out, k, width, length, now));
    }
    // The glint: a short, bright stretch sweeping along the band.
    const glint = near * lf.glint * (0.75 + Math.random() * 0.5);
    const at = Math.sin(now * lf.glintSpeed * Math.PI) * (length - lf.glintLength * scale) * 0.5;
    if (glint > 0.005) frostBand(ctx, fw, fh, sun, out, glint, width * 0.8, lf.glintLength * scale, at, now, frost);
  }
}

/**
 * The frost lit in a column on the far side of the screen while the sun is just out of view
 * (lensFrost.offScreen): it lies across the line to the sun and sweeps in from the opposite
 * edge as the sun gets closer, like a mirror image of it. Once the sun is on screen it fades
 * out (over offScreen.fadeOut degrees) while the band at the planet's edge takes over.
 * What it lit, if anything.
 */
function offScreenFrost(ctx: CanvasRenderingContext2D, fw: number, fh: number, turn: SkyTurn, frost: Frame): Lit | null {
  const lf = CONFIG.sun.lensFrost;
  const o = lf.offScreen;
  const s = sunInCamera(turn);
  const side = Math.hypot(s.X, s.Y);
  if (o.strength <= 0 || side < 0.001) return null;
  // Which way the sun is on screen, and how far past the screen's edge (as an angle; below 0: on screen).
  const dx = s.X / side;
  const dy = -s.Y / side;
  const toEdge = Math.min(fw / 2 / Math.max(1e-6, Math.abs(dx)), fh / 2 / Math.max(1e-6, Math.abs(dy)));
  const edgeAngle = Math.atan(toEdge / focalLength(fw, fh));
  const past = ((Math.acos(Math.max(-1, Math.min(1, s.Z))) - edgeAngle) * 180) / Math.PI;
  if (past >= o.reach || past <= -o.fadeOut) return null;
  // Brightest as the sun reaches the screen's edge; fading out once it's on screen.
  const near = past >= 0 ? 1 - past / o.reach : 1 + past / o.fadeOut;
  const now = performance.now() / 1000;
  // The same shimmer and sparkle as the band at the planet's edge.
  const wave = 0.5 + 0.25 * Math.sin(now * lf.shimmerSpeed) + 0.25 * Math.sin(now * lf.shimmerSpeed * 2.37 + 1.3);
  const sparkle = (Math.random() - 0.5) * lf.sparkle;
  const k = o.strength * near * Math.max(0, 1 - lf.shimmer * wave + sparkle);
  if (k <= 0.005) return null;

  // Where the column's middle is: just past the opposite edge while the sun is `reach` away,
  // `travel` of the screen in from that edge when the sun reaches its own edge (and on inward after).
  const width = o.width * (fh / 1080);
  const from = toEdge + width / 2;
  const to = toEdge * (1 - 2 * o.travel);
  const dist = to + (from - to) * (past / o.reach);
  const cx = fw / 2 - dx * dist;
  const cy = fh / 2 - dy * dist;
  const fade = Math.min(0.5, Math.max(0.001, o.fade));

  // (Only the part of the screen the column crosses is worked on.)
  const diag = Math.hypot(fw, fh);
  const box = boxAround(
    [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: cx - dy * a * diag + (dx * b * width) / 2, y: cy + dx * a * diag + (dy * b * width) / 2 }))),
    fw,
    fh,
  );
  if (!box) return null;
  const { c, area } = frostPicture(ctx, fw, fh, frost, box);
  c.globalCompositeOperation = 'destination-in';
  const across = c.createLinearGradient(cx - (dx * width) / 2, cy - (dy * width) / 2, cx + (dx * width) / 2, cy + (dy * width) / 2);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(fade, 'rgba(255,255,255,1)');
  across.addColorStop(1 - fade, 'rgba(255,255,255,1)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = across;
  c.fillRect(box.x, box.y, box.w, box.h);
  c.restore();
  addFrost(ctx, k, area);

  return {
    k,
    // The same fade as the gradient above.
    weight: (x, y) => {
      const p = ((x - cx) * dx + (y - cy) * dy) / width + 0.5;
      if (p <= 0 || p >= 1) return 0;
      return Math.min(1, p / fade, (1 - p) / fade);
    },
    // Somewhere in its bright middle, on screen.
    pick: () => {
      for (let i = 0; i < 8; i++) {
        const a = (Math.random() - 0.5) * diag;
        const b = (Math.random() - 0.5) * width * (1 - 2 * fade);
        const x = cx - dy * a + dx * b;
        const y = cy + dx * a + dy * b;
        if (x >= 0 && y >= 0 && x <= fw && y <= fh) return { x, y };
      }
      return { x: cx, y: cy };
    },
  };
}

/** The band of frost (see frostBand) as a lit part: the same fade along and across it. */
function bandLit(sun: { x: number; y: number }, out: { x: number; y: number }, k: number, width: number, length: number, now: number): Lit {
  const drift = Math.sin(now * 1.7) * width * 0.15;
  const cx = sun.x + out.x * drift;
  const cy = sun.y + out.y * drift;
  // Along the band is across `out`.
  const tx = -out.y;
  const ty = out.x;
  return {
    k,
    weight: (x, y) => {
      const a = ((x - cx) * tx + (y - cy) * ty) / (length / 2);
      const b = ((x - cx) * out.x + (y - cy) * out.y) / (width / 2);
      return Math.max(0, 1 - Math.abs(a)) * Math.max(0, 1 - Math.abs(b));
    },
    pick: () => {
      const a = (Math.random() * 2 - 1) * 0.8 * (length / 2);
      const b = (Math.random() * 2 - 1) * 0.6 * (width / 2);
      return { x: cx + tx * a + out.x * b, y: cy + ty * a + out.y * b };
    },
  };
}

/**
 * Starts glints in the lit frost and plays them: each is a tiny eight-point flare burst that
 * shrinks and fades out where it started, then goes. It's also only as bright as the frost at
 * its spot (so it fades with it).
 */
function drawGlints(ctx: CanvasRenderingContext2D, lit: Lit[]) {
  const cfg = CONFIG.sun.lensFrost.glints;
  const now = performance.now() / 1000;
  const dt = Math.min(0.25, Math.max(0, now - lastGlintTime));
  lastGlintTime = now;
  // New ones, more where the frost is brighter.
  const total = lit.reduce((sum, l) => sum + Math.min(1, l.k), 0);
  glintDue += dt * cfg.perSecond * Math.min(1, total);
  if (total <= 0) glintDue = 0;
  while (glintDue >= 1) {
    glintDue -= 1;
    if (glints.length >= cfg.most) continue;
    let r = Math.random() * total;
    const from = lit.find((l) => (r -= Math.min(1, l.k)) <= 0) ?? lit[0];
    glints.push({ ...from.pick(), born: now });
  }
  const P = skyPixel();
  const color = CONFIG.sun.lensFlare.rayColor;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = color;
  for (let i = glints.length - 1; i >= 0; i--) {
    const g = glints[i];
    const t = (now - g.born) / Math.max(0.01, cfg.seconds);
    if (t >= 1) {
      glints.splice(i, 1);
      continue;
    }
    const alpha = Math.min(1, lit.reduce((best, l) => Math.max(best, l.k * l.weight(g.x, g.y)), 0)) * (1 - t);
    if (alpha <= 0.005) continue;
    // Points shrink from `from` to `to` sky pixels long; the diagonals are half as long, like the sun's star.
    const len = Math.round(cfg.from + (cfg.to - cfg.from) * t);
    const gx = Math.floor(g.x / P) * P;
    const gy = Math.floor(g.y / P) * P;
    ctx.globalAlpha = alpha;
    ctx.fillRect(gx, gy, P, P);
    for (const [ux, uy, l] of GLINT_RAYS) {
      const n = Math.round(len * l);
      for (let j = 1; j <= n; j++) {
        ctx.globalAlpha = alpha * (1 - j / (n + 1)) ** 2;
        ctx.fillRect(gx + ux * j * P, gy + uy * j * P, P, P);
      }
    }
  }
  ctx.restore();
}

/** The eight-point star and the ghosts, drawn in sky pixels on a small layer, then enlarged as light. `size`: how much bigger than set (rays and ghosts). */
function drawFlare(ctx: CanvasRenderingContext2D, fw: number, fh: number, sun: { x: number; y: number }, k: number, P: number, size: number) {
  const flare = CONFIG.sun.lensFlare;
  const bw = Math.ceil(fw / P);
  const bh = Math.ceil(fh / P);
  usedFlare();
  if (!flareLayer || flareLayer.canvas.width !== bw || flareLayer.canvas.height !== bh) {
    const canvas = flareLayer?.canvas ?? document.createElement('canvas');
    canvas.width = bw;
    canvas.height = bh;
    flareLayer = { canvas, ctx: canvas.getContext('2d')! };
  }
  const c = flareLayer.ctx;
  c.clearRect(0, 0, bw, bh);
  const sx = Math.floor(sun.x / P);
  const sy = Math.floor(sun.y / P);

  // The star: four long points straight out, four short ones on the diagonals, fading to their tips.
  c.fillStyle = flare.rayColor;
  const rays: [number, number, number][] = [
    [1, 0, flare.longRay * size], [-1, 0, flare.longRay * size], [0, 1, flare.longRay * size], [0, -1, flare.longRay * size],
    [1, 1, flare.shortRay * size], [1, -1, flare.shortRay * size], [-1, 1, flare.shortRay * size], [-1, -1, flare.shortRay * size],
  ];
  for (const [ux, uy, len] of rays)
    for (let i = 1; i <= len; i++) {
      c.globalAlpha = Math.min(1, k * (1 - i / len) ** 2);
      c.fillRect(sx + ux * i, sy + uy * i, 1, 1);
    }

  // The ghosts: octagons (the shape of the lens's opening) along the line through the middle.
  const mx = fw / 2 / P;
  const my = fh / 2 / P;
  flare.ghosts.forEach((g, i) => {
    const gx = sx + (mx - sx) * g.at;
    const gy = sy + (my - sy) * g.at;
    c.globalAlpha = Math.min(1, k * g.strength);
    c.fillStyle = flare.ghostColors[i % flare.ghostColors.length];
    c.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = Math.PI / 8 + (j * Math.PI) / 4;
      const x = gx + Math.cos(a) * g.size * size;
      const y = gy + Math.sin(a) * g.size * size;
      if (j === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
  });
  c.globalAlpha = 1;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(flareLayer.canvas, 0, 0, bw, bh, 0, 0, bw * P, bh * P);
  ctx.restore();
}

/** Fills the frost layer with the whole frost picture, covering the screen, ready to be cut down (draw on it with destination-in). */
function frostPicture(ctx: CanvasRenderingContext2D, fw: number, fh: number, frost: Frame, box: Box) {
  usedFrost();
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  // The frame's own pixels per screen pixel (the globe's frame can be smaller than the screen).
  const m = ctx.getTransform();
  const lf = CONFIG.sun.lensFrost;
  const key = [W, H, fw, fh, lf.tileScale, lf.secondScale, frost.sx, frost.sy, frost.w, frost.h].join();
  if (!frostWhole || frostWhole.key !== key) {
    const canvas = frostWhole?.canvas ?? document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const w = canvas.getContext('2d')!;
    w.setTransform(m);
    // The tile repeated over the screen, twice: the second layer bigger and turned a quarter, so
    // between them the pattern only repeats over a far larger distance than either one.
    const pattern = w.createPattern(frostTile(frost), 'repeat');
    if (pattern) {
      const s = (fh / 1080) * lf.tileScale;
      w.fillStyle = pattern;
      pattern.setTransform(new DOMMatrix().translate(fw / 2, fh / 2).scale(s));
      w.fillRect(0, 0, fw, fh);
      pattern.setTransform(new DOMMatrix().translate(fw / 2 + 97 * s, fh / 2 + 41 * s).rotate(90).scale(s * lf.secondScale));
      w.fillRect(0, 0, fw, fh);
    }
    frostWhole = { canvas, key };
  }
  if (!frostLayer || frostLayer.canvas.width !== W || frostLayer.canvas.height !== H) {
    const canvas = frostLayer?.canvas ?? document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    frostLayer = { canvas, ctx: canvas.getContext('2d')! };
  }
  // The box in the frame's own pixels.
  const x0 = Math.max(0, Math.floor(box.x * m.a + m.e));
  const y0 = Math.max(0, Math.floor(box.y * m.d + m.f));
  const x1 = Math.min(W, Math.ceil((box.x + box.w) * m.a + m.e));
  const y1 = Math.min(H, Math.ceil((box.y + box.h) * m.d + m.f));
  const area = { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  const c = frostLayer.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(area.x, area.y, area.w, area.h);
  c.drawImage(frostWhole.canvas, area.x, area.y, area.w, area.h, area.x, area.y, area.w, area.h);
  // Ready to be cut down, in screen pixels like the frame, only within the box.
  c.save();
  c.setTransform(m);
  c.beginPath();
  c.rect(box.x, box.y, box.w, box.h);
  c.clip();
  return { c, area };
}

/** A box on screen (screen pixels). */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box around some points, cut to the screen (with a pixel to spare); null if it's off screen. */
function boxAround(points: { x: number; y: number }[], fw: number, fh: number): Box | null {
  const x0 = Math.max(0, Math.floor(Math.min(...points.map((p) => p.x))) - 1);
  const y0 = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y))) - 1);
  const x1 = Math.min(fw, Math.ceil(Math.max(...points.map((p) => p.x))) + 1);
  const y1 = Math.min(fh, Math.ceil(Math.max(...points.map((p) => p.y))) + 1);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** The frost tile on a canvas of its own (it's on the shared art sheet, and a repeating fill needs it alone). */
let tileOf: { frame: Frame; canvas: HTMLCanvasElement } | null = null;
function frostTile(frost: Frame) {
  if (tileOf?.frame === frost) return tileOf.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = frost.w;
  canvas.height = frost.h;
  canvas.getContext('2d')!.drawImage(frost.image, frost.sx, frost.sy, frost.w, frost.h, 0, 0, frost.w, frost.h);
  tileOf = { frame: frost, canvas };
  return canvas;
}

/** Adds what's left on the frost layer (within `area`, in the frame's own pixels) to the picture, as light (`k`: how much). */
function addFrost(ctx: CanvasRenderingContext2D, k: number, area: Box) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  // Above 1, add it again on top so it shines extra bright (at most 3 times).
  for (let left = Math.min(k, 3); left > 0.005; left -= 1) {
    ctx.globalAlpha = Math.min(1, left);
    ctx.drawImage(frostLayer!.canvas, area.x, area.y, area.w, area.h, area.x, area.y, area.w, area.h);
  }
  ctx.restore();
}

/**
 * The frost cut down to a band along the planet's edge (`out`: the way out from the planet's
 * middle to the sun), `width` across and `length` along, its middle `at` along the edge from
 * the sun, fading toward its ends and sides, added as light (`k`: how much).
 */
function frostBand(ctx: CanvasRenderingContext2D, fw: number, fh: number, sun: { x: number; y: number }, out: { x: number; y: number }, k: number, width: number, length: number, at: number, now: number, frost: Frame) {
  // Keep only the band: along the edge (across `out`), drifting a little in and out.
  const drift = Math.sin(now * 1.7) * width * 0.15;
  // (Only the band's own corner-to-corner box is worked on.)
  const angle = Math.atan2(out.y, out.x) + Math.PI / 2;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const mx = sun.x + out.x * drift + ux * at;
  const my = sun.y + out.y * drift + uy * at;
  const box = boxAround(
    [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: mx + (ux * a * length) / 2 - (uy * b * width) / 2, y: my + (uy * a * length) / 2 + (ux * b * width) / 2 }))),
    fw,
    fh,
  );
  if (!box) return;
  const { c, area } = frostPicture(ctx, fw, fh, frost, box);
  c.translate(sun.x + out.x * drift, sun.y + out.y * drift);
  c.rotate(Math.atan2(out.y, out.x) + Math.PI / 2);
  c.translate(at, 0);
  c.globalCompositeOperation = 'destination-in';
  const along = c.createLinearGradient(-length / 2, 0, length / 2, 0);
  along.addColorStop(0, 'rgba(255,255,255,0)');
  along.addColorStop(0.5, 'rgba(255,255,255,1)');
  along.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = along;
  c.fillRect(-length / 2, -width / 2, length, width);
  const across = c.createLinearGradient(0, -width / 2, 0, width / 2);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(0.5, 'rgba(255,255,255,1)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = across;
  c.fillRect(-length, -width / 2, length * 2, width);
  c.restore();
  addFrost(ctx, k, area);
}

/**
 * The camera "overwhelmed" by the sun: more contrast across the whole picture so far (darks
 * darker, lights lighter), by laying the picture over itself in 'overlay' mode. `k`: 0 none ... 1 full.
 * (Drawn before the flare and frost, so they aren't boosted.)
 */
function boostContrast(ctx: CanvasRenderingContext2D, k: number) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = Math.min(1, k);
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.restore();
}
