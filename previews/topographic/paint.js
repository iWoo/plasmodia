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
  dots: (p, x, y) => (p.moveTo(x + 0.5, y + 0.5), p.lineTo(x + 0.501, y + 0.5)),
  slants: (p, x, y) => (p.moveTo(x, y + 1), p.lineTo(x + 1, y)),
};

/** A line's colour: one for all, or a colour each for water, dust and mountains, from darker (lowest) to lighter (highest). */
function lineColour(now, level) {
  if (now.colours === 'one') return rgb(now.lineColour);
  const [low, high, t] = level < LAND ? [now.waterLow, now.waterHigh, (level - 1) / (LAND - 2)] : level < MOUNTAIN ? [now.dustLow, now.dustHigh, (level - LAND) / (MOUNTAIN - 1 - LAND)] : [now.rockLow, now.rockHigh, (level - MOUNTAIN) / (TOP - MOUNTAIN)];
  const [a, b] = [rgb(low), rgb(high)];
  return a.map((v, k) => Math.round(v + (b[k] - v) * t));
}
const markColour = (now) => (now.colours === 'one' ? now.lineColour : now.waterHigh);
/** The marks on all the water in this part of the map, as one shape (null: none). */
function marksIn(land, box, px, now) {
  if (!MARKS[now.marks] || px < 12) return null;
  const marks = new Path2D();
  for (let y = Math.floor(box[1]); y < box[3]; y++) for (let x = Math.floor(box[0]); x < box[2]; x++) if (x >= 0 && y >= 0 && x < W && y < H && land.height[y * W + x] < LAND) MARKS[now.marks](marks, x, y);
  return marks;
}

/**
 * The same map in whole pixels, like the game's art: no soft edges anywhere. The heights are painted as numbers (level x 17 in red, marks in
 * green, rivers in blue), then each pixel gets its level's colour, or a line's where a pixel beside it is lower. res: pixels a sector.
 */
let numbers = null;
function paintPixels(c, land, box, px, res, now) {
  const { levels, rivers } = linesOf(land, now.round, now.iron);
  const { width, height } = c.canvas;
  numbers ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const n = numbers;
  n.canvas.width = width;
  n.canvas.height = height;
  n.fillRect(0, 0, width, height);
  n.setTransform(c.getTransform());
  for (let level = 1; level <= TOP; level++) {
    n.fillStyle = `rgb(${level * 17}, 0, 0)`;
    n.fill(shape(levels[level], box), 'evenodd');
  }
  n.globalCompositeOperation = 'lighter';
  n.fillStyle = '#00f';
  n.fill(shape(rivers, box), 'evenodd');
  const marks = marksIn(land, box, px, now);
  if (marks) {
    n.lineCap = 'square';
    n.strokeStyle = '#0f0';
    n.lineWidth = (now.marks === 'dots' ? 2 : 1.2) / res;
    n.stroke(marks);
  }
  const data = n.getImageData(0, 0, width, height).data;
  const level = new Uint8Array(width * height);
  for (let i = 0; i < level.length; i++) level[i] = Math.round(data[i * 4] / 17);

  const out = c.createImageData(width, height);
  const [low, high, water, mark] = [now.low, now.high, now.water, markColour(now)].map(rgb);
  const ground = Array.from({ length: TOP + 1 }, (_, l) => (l < LAND ? water : low.map((v, k) => v + ((high[k] - v) * (l - LAND)) / (TOP - LAND))));
  const lines = Array.from({ length: TOP + 1 }, (_, l) => (l ? lineColour(now, l) : null));
  const first = now.underwater === 'yes' ? 1 : LAND;
  const wide = (w) => Math.max(1, Math.round((w * res) / px));
  const thin = wide(now.thin);
  const thick = now.thick > now.thin ? Math.max(thin + 1, wide(now.thick)) : wide(now.thick);
  const far = now.every ? Math.max(thin, thick) : thin;
  const [solid, marked] = [now.lineAlpha / 100, now.marksAlpha / 100];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const l = level[i];
      // The line here: the highest one this pixel stands just inside of, a thick one before a thin one.
      let line = 0;
      for (let d = 1; d <= far && l >= first; d++) {
        let lowest = l;
        if (x >= d) lowest = Math.min(lowest, level[i - d]);
        if (x + d < width) lowest = Math.min(lowest, level[i + d]);
        if (y >= d) lowest = Math.min(lowest, level[i - d * width]);
        if (y + d < height) lowest = Math.min(lowest, level[i + d * width]);
        for (let k = l; k > lowest && k >= first; k--) {
          const main = now.every > 0 && k % now.every === 0;
          if (d <= (main ? thick : thin) && (!line || (main && line % now.every))) line = k;
        }
      }
      let colour = data[i * 4 + 2] > 127 ? water : ground[l];
      const [over, alpha] = line ? [lines[line], solid] : l < LAND && data[i * 4 + 1] > 127 ? [mark, marked] : [colour, 0];
      for (let k = 0; k < 3; k++) out.data[i * 4 + k] = colour[k] + (over[k] - colour[k]) * alpha;
      out.data[i * 4 + 3] = 255;
    }
  c.putImageData(out, 0, 0);
}

function paintHeights(c, land, box, px, now) {
  const { levels, rivers } = linesOf(land, now.round, now.iron);
  c.fillStyle = now.water;
  c.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
  c.lineCap = c.lineJoin = 'round';
  const marks = marksIn(land, box, px, now);
  if (marks) {
    c.strokeStyle = markColour(now);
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
    c.strokeStyle = `rgb(${lineColour(now, level).join()})`;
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

// ---------- The lines the game draws on water ----------

/** Water with water all round it, where the game draws them. */
let open = null;
function openWater(land) {
  if (open?.land === land) return open.tiles;
  const tiles = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      let all = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) all &&= isWater(land, (y + dy) * W + x + dx);
      if (all) tiles[y * W + x] = 1;
    }
  open = { land, tiles };
  return tiles;
}
/** (The game's own way of giving each sector a look of its own.) */
function tileHash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
/** The game's ripples: the same picture (2 looks, 4 steps each), sectors and movement. */
export function drawRipples(c, land, sheet, [x0, y0, x1, y1], step, toX, toY, px) {
  const tiles = openWater(land);
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) {
      if (!tiles[y * W + x]) continue;
      const h = tileHash(x, y);
      c.drawImage(sheet, ((h % 2) * 4 + ((step + (h >>> 8)) % 4)) * 32, 0, 32, 32, toX(x), toY(y), px, px);
    }
}

/** res: pixels a sector, for the two ways in whole pixels (0: with soft edges). */
export function paintMap(c, land, view, box, px, res, now) {
  if (view === 'topo' && res) paintPixels(c, land, box, px, res, now);
  else if (view === 'topo') paintHeights(c, land, box, px, now);
  else paintTiles(c, land, view, box, now);
}
