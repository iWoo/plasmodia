// Paints the map, in sectors: the heights, the temperatures, or the ordinary land under its haze.

import { H, LAND, MOUNTAIN, TOP, W, isWater } from './land.js';
import { contours } from './lines.js';

const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const between = (a, b, t) => `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join()})`;

// ---------- Heights ----------

/** The loops round each height (1 to 14) and the rivers. They don't change with the zoom or the colours, so they're kept. */
let kept = null;
export const forgetLines = () => (kept = null);
function linesOf(land, round, iron) {
  const key = `${round}|${iron}`;
  if (kept?.key === key) return kept;
  const levels = [];
  for (let level = 1; level <= TOP; level++) levels[level] = contours(land.height.map((h) => (h >= level ? 1 : 0)), round / 100, iron);
  return (kept = { key, levels, rivers: contours(land.river, round / 100, 0) });
}
/** The loops that can be seen from this part of the map, as one shape. */
function shape(loops, [x0, y0, x1, y1]) {
  const path = new Path2D();
  for (const { points, box } of loops) {
    if (box[0] > x1 || box[2] < x0 || box[1] > y1 || box[3] < y0) continue;
    path.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
    path.closePath();
  }
  return path;
}

/** One small mark in every sector or every other one, always the same way. */
const MARKS = {
  dashes: (p, x, y) => (x + y) % 2 === 0 && (p.moveTo(x + 0.25, y + 0.5), p.lineTo(x + 0.75, y + 0.5)),
  waves: (p, x, y) => {
    if ((x + 2 * y) % 4 !== 0) return;
    p.moveTo(x + 0.1, y + 0.55);
    for (let k = 0; k < 3; k++) p.quadraticCurveTo(x + 0.25 + k * 0.3, y + (k % 2 ? 0.8 : 0.3), x + 0.4 + k * 0.3, y + 0.55);
  },
  dots: (p, x, y) => (p.moveTo(x + 0.5, y + 0.5), p.lineTo(x + 0.52, y + 0.5)),
  slants: (p, x, y) => (p.moveTo(x, y + 1), p.lineTo(x + 1, y)),
};

function paintHeights(c, land, box, px, now) {
  const { levels, rivers } = linesOf(land, now.round, now.iron);
  c.fillStyle = now.water;
  c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = now.lineColour;
  if (MARKS[now.marks] && px >= 12) {
    const marks = new Path2D();
    for (let y = Math.floor(box[1]); y < box[3]; y++) for (let x = Math.floor(box[0]); x < box[2]; x++) if (x >= 0 && y >= 0 && x < W && y < H && land.height[y * W + x] < LAND) MARKS[now.marks](marks, x, y);
    c.globalAlpha = now.marksAlpha / 100;
    c.lineWidth = (now.marks === 'dots' ? 2 : 1) / px;
    c.stroke(marks);
    c.globalAlpha = 1;
  }
  const [low, high] = [rgb(now.low), rgb(now.high)];
  const shapes = levels.map((loops) => shape(loops, box));
  for (let level = LAND; level <= TOP; level++) {
    c.fillStyle = between(low, high, (level - LAND) / (TOP - LAND));
    c.fill(shapes[level], 'evenodd');
  }
  c.fillStyle = now.water;
  c.fill(shape(rivers, box), 'evenodd');
  c.globalAlpha = now.lineAlpha / 100;
  for (let level = now.underwater === 'yes' ? 1 : LAND; level <= TOP; level++) {
    c.lineWidth = (now.every && level % now.every === 0 ? now.thick : now.thin) / px;
    c.stroke(shapes[level]);
  }
  c.globalAlpha = 1;
}

// ---------- Temperatures, and the ordinary land ----------

const HEAT = [[-20, '#415c87'], [0, '#26678a'], [12, '#638d88'], [20, '#aba97c'], [30, '#c19d60'], [45, '#af4d4c']].map(([t, c]) => [t, rgb(c)]);
function heatColour(t) {
  const k = Math.max(1, HEAT.findIndex(([at]) => at > t));
  const [[a, from], [b, to]] = t >= HEAT[HEAT.length - 1][0] ? HEAT.slice(-2) : [HEAT[k - 1], HEAT[k]];
  return between(from, to, Math.max(0, Math.min(1, (t - a) / (b - a))));
}
const [GROUND, ROCK, WET, HAZE] = ['#33262c', '#4e3c44', '#472a2c', '#7c4a30'].map(rgb);
const lighter = (c, k) => c.map((v) => v * k);

function paintTiles(c, land, view, [x0, y0, x1, y1], now) {
  const one = 1.02;
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) {
      const i = y * W + x;
      const h = land.height[i];
      if (view === 'thermal') c.fillStyle = heatColour(land.heat[i]);
      else {
        const colour = isWater(land, i) ? lighter(WET, h < LAND ? 0.6 + h * 0.1 : 1) : h < MOUNTAIN ? lighter(GROUND, 1 + (h - LAND) * 0.15) : lighter(ROCK, 1 + (h - MOUNTAIN) * 0.15);
        const thick = Math.max(0, Math.min(1, (land.haze[i] - 0.45) * 1.1)) * 0.5 + 0.5;
        c.fillStyle = between(colour, HAZE, (now.haze / 100) * thick);
      }
      c.fillRect(x, y, one, one);
    }
}

export function paintMap(c, land, view, box, px, now) {
  if (view === 'topo') paintHeights(c, land, box, px, now);
  else paintTiles(c, land, view, box, now);
}
