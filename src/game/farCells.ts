// The finished ground of the 4 and 8 pixel zooms (the simple land, the wires, and the slime's stain and
// tubes), kept in square pictures ("cells") the size it's on screen, so a frame only has to copy
// them. Blending and drawing all the slime's tubes again each frame was most of a frame's work.
//
// - What draws a changed part says so (farChanged), and just the cells it's in are painted
//   again, a few milliseconds' worth a frame (the old picture shows until then).
// - Only cells on screen, and a few it has just left, are kept; all are let go at another zoom,
//   close up or on the globe.

import { freeWhenIdle } from '../engine/idle';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG } from './config';
import { MAP_H, MAP_PX_H, MAP_PX_W, MAP_W, wrapX } from './grid';

/** What drawing the ground needs to know of the renderer: a cell being painted stands in for it. */
export type GroundView = Pick<PixelRenderer, 'view' | 'worldScale' | 'worldScaleForStep' | 'toFrame' | 'drawRaw'>;

/** Pixels across a cell, how many unseen ones are kept, and milliseconds a frame for painting changed ones. */
const CELL = 256;
const SPARE = 12;
const TIME_BUDGET = 5;
/** Tiles per block, as what changed is reported; and how far past a block (tiles) its slime can show. */
const BLOCK = 16;
const PAD = 3;

interface Cell {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  dirty: boolean;
  used: number;
}
const cells = new Map<string, Cell>();
/** The scale (frame pixels per game pixel) the cells were painted at. */
let scale = 0;
let frame = 0;
const usedCells = freeWhenIdle(forgetCells);

/** Lets go of all the cells. */
export function forgetCells() {
  for (const c of cells.values()) c.canvas.width = 0;
  cells.clear();
}

/** These blocks of 16 x 16 tiles look different (numbered along the rows): their cells are painted again. */
export function farChanged(blocks: Iterable<number>) {
  if (!cells.size) return;
  const px = CONFIG.map.tileSize * scale;
  const across = MAP_W / BLOCK;
  const last = Math.floor((MAP_W * px) / CELL);
  for (const b of blocks) {
    const tx = (b % across) * BLOCK;
    const ty = Math.floor(b / across) * BLOCK;
    const cy0 = Math.max(0, Math.floor(((ty - PAD) * px) / CELL));
    const cy1 = Math.floor(((ty + BLOCK + PAD) * px) / CELL);
    // (Past the map's edge is its other side; and the last cell shows a little of the first tiles.)
    const spans = [[tx - PAD, tx + BLOCK + PAD]];
    if (tx < PAD) spans.push([tx - PAD + MAP_W, MAP_W + BLOCK]);
    if (tx + BLOCK + PAD > MAP_W) spans.push([0, tx + BLOCK + PAD - MAP_W]);
    for (const [from, to] of spans)
      for (let cx = Math.max(0, Math.floor((from * px) / CELL)); cx <= Math.min(last, Math.floor((to * px) / CELL)); cx++)
        for (let cy = cy0; cy <= cy1; cy++) {
          const c = cells.get(`${cx},${cy}`);
          if (c) c.dirty = true;
        }
  }
}

/** The block a tile is in. */
export const blockAt = (tx: number, ty: number) => Math.floor(Math.max(0, Math.min(MAP_H - 1, ty)) / BLOCK) * (MAP_W / BLOCK) + Math.floor(wrapX(Math.floor(tx)) / BLOCK);

/**
 * Draws the ground from its cells, painting the ones that are missing or have changed with `paint`.
 * Returns whether it's finished (false: draw again next frame).
 */
export function drawCells(r: PixelRenderer, copies: number[], paint: (to: GroundView, copies: number[]) => void): boolean {
  // While the zoom glides every frame is another size: drawn directly.
  if (!r.settled) {
    paint(r, copies);
    return true;
  }
  const ws = r.worldScale;
  if (ws !== scale) forgetCells();
  scale = ws;
  frame++;
  usedCells();
  const { w: vw, h: vh } = r.view;
  const width = vw * ws;
  const height = vh * ws;
  const lastX = Math.floor((MAP_PX_W * ws) / CELL);
  const lastY = Math.floor((MAP_PX_H * ws) / CELL);
  // Every cell on screen, on each copy of the map.
  const shown: { x: number; y: number; cx: number; cy: number }[] = [];
  for (const off of copies) {
    const at = r.toFrame(off, 0);
    const left = Math.round(at.x);
    const top = Math.round(at.y);
    for (let cy = Math.max(0, Math.floor(-top / CELL)); cy <= lastY && top + cy * CELL < height; cy++)
      for (let cx = Math.max(0, Math.floor(-left / CELL)); cx <= lastX && left + cx * CELL < width; cx++) shown.push({ x: left + cx * CELL, y: top + cy * CELL, cx, cy });
  }

  const started = performance.now();
  const timeLeft = () => performance.now() - started < TIME_BUDGET;
  const missing = shown.filter((s) => !cells.has(`${s.cx},${s.cy}`));
  // A few new ones at the edge while moving: all painted now. Most of them (another zoom): a few a frame.
  const few = missing.length < shown.length / 3;
  let waiting = 0;
  for (const s of missing) {
    const key = `${s.cx},${s.cy}`;
    if (cells.has(key)) continue;
    if (few || timeLeft()) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = CELL;
      const cell: Cell = { canvas, ctx: canvas.getContext('2d')!, dirty: false, used: frame };
      cells.set(key, cell);
      paintCell(r, cell, s.cx, s.cy, paint);
    } else waiting++;
  }
  if (waiting) {
    paint(r, copies);
    return false;
  }
  for (const s of shown) {
    const c = cells.get(`${s.cx},${s.cy}`)!;
    c.used = frame;
    if (!c.dirty) continue;
    if (timeLeft()) paintCell(r, c, s.cx, s.cy, paint);
    else waiting++;
  }
  r.drawRaw((ctx) => {
    for (const s of shown) ctx.drawImage(cells.get(`${s.cx},${s.cy}`)!.canvas, s.x, s.y);
  });
  if (cells.size > shown.length + SPARE) {
    const old = [...cells].filter(([, c]) => c.used !== frame).sort((a, b) => a[1].used - b[1].used);
    for (const [key, c] of old.slice(0, cells.size - shown.length - SPARE)) {
      c.canvas.width = 0;
      cells.delete(key);
    }
  }
  return !waiting;
}

function paintCell(r: PixelRenderer, cell: Cell, cx: number, cy: number, paint: (to: GroundView, copies: number[]) => void) {
  const { ctx } = cell;
  cell.dirty = false;
  ctx.clearRect(0, 0, CELL, CELL);
  const pad = PAD * CONFIG.map.tileSize;
  paint(
    {
      worldScale: scale,
      worldScaleForStep: (step) => r.worldScaleForStep(step),
      // (A little more than the cell, so tubes starting just outside it aren't missed.)
      view: { x: (cx * CELL) / scale - pad, y: (cy * CELL) / scale - pad, w: CELL / scale + pad * 2, h: CELL / scale + pad * 2 },
      toFrame: (x, y) => ({ x: x * scale - cx * CELL, y: y * scale - cy * CELL }),
      drawRaw: (draw) => {
        ctx.save();
        draw(ctx, CELL, CELL);
        ctx.restore();
      },
    },
    // (The map's other side shows past its edges.)
    [-MAP_PX_W, 0, MAP_PX_W].filter((off) => off < ((cx + 1) * CELL) / scale + pad && off + MAP_PX_W > (cx * CELL) / scale - pad),
  );
}
