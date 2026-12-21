// Draws the world. Art is asked for by manifest name, never by file.

import type { Assets, Sprite } from '../engine/assets';
import type { PixelRenderer } from '../engine/renderer';
import { CONFIG, type BuildingType } from './config';
import { defOf, type Building, type World } from './world';

/** What the player is pointing at or has chosen (Game.ts works this out). */
export interface Pointer {
  /** The tile under the mouse, or null when it's off the map or over a menu. */
  hover: { tx: number; ty: number } | null;
  /** The building kind being placed, if any. */
  placing: BuildingType | null;
  /** Whether it can go on the hovered tile now. */
  placeOk: boolean;
  selected: Building | null;
}

const COLORS = {
  placeOk: '#7dff8a',
  placeBad: '#ff6060',
  hover: '#ffffff',
  selected: '#ffd24a',
  tierPip: '#ffd24a',
  hpBack: '#202030',
  hpGood: '#7dff8a',
  hpLow: '#ff6060',
};

/** How thickly slime is drawn over a building that is overgrown, or being consumed. */
const OVERGROWTH_ALPHA = { overgrown: 0.6, consumed: 0.85 };

export function drawWorld(r: PixelRenderer, assets: Assets, w: World, p: Pointer, frameDt: number) {
  const ts = CONFIG.map.tileSize;
  r.begin(frameDt);
  r.drawSprite(groundSprite(assets), 0, 0);

  // Only draw what is on screen (the map is big).
  const v = r.view;
  drawSlime(r, assets, w);
  for (const b of w.buildings) {
    const def = defOf(b.type);
    const x = b.tx * ts;
    const y = b.ty * ts;
    const bw = def.tilesWide * ts;
    const bh = def.tilesHigh * ts;
    if (x + bw < v.x || y + bh < v.y || x > v.x + v.w || y > v.y + v.h) continue;
    r.drawSprite(assets.get(def.sprite), x + bw / 2, y + bh / 2, 0, w.time);
    // One small dot per tier above 1, in rows of 5 from the bottom-left corner.
    for (let i = 0; i < b.tier - 1; i++)
      r.fillRect(x + 1 + (i % 5) * 3, y + bh - 2 - Math.floor(i / 5) * 2, 1, 1, COLORS.tierPip);
    if (b.status !== 'ok') r.drawSprite(assets.get('slime'), x + bw / 2, y + bh / 2, 0, w.time, OVERGROWTH_ALPHA[b.status]);
    // A health bar along the top once it's damaged.
    const maxHp = def.hitPoints;
    if (b.status === 'ok' && b.hp < maxHp) {
      // (1 pixel down, so the selection frame doesn't cover it.)
      r.fillRect(x + 1, y + 1, bw - 2, 2, COLORS.hpBack);
      r.fillRect(x + 1, y + 1, (bw - 2) * (b.hp / maxHp), 2, b.hp / maxHp > 0.35 ? COLORS.hpGood : COLORS.hpLow);
    }
  }

  if (p.selected) {
    const def = defOf(p.selected.type);
    outline(r, p.selected.tx, p.selected.ty, def.tilesWide, def.tilesHigh, COLORS.selected);
  }
  if (p.hover) {
    if (p.placing) {
      const def = defOf(p.placing);
      const x = p.hover.tx * ts + (def.tilesWide * ts) / 2;
      const y = p.hover.ty * ts + (def.tilesHigh * ts) / 2;
      r.drawSprite(assets.get(def.sprite), x, y, 0, w.time, 0.6);
      outline(r, p.hover.tx, p.hover.ty, def.tilesWide, def.tilesHigh, p.placeOk ? COLORS.placeOk : COLORS.placeBad);
    } else {
      outline(r, p.hover.tx, p.hover.ty, 1, 1, COLORS.hover);
    }
  }
  r.end();
}

/** Slime tiles and vents in view. */
function drawSlime(r: PixelRenderer, assets: Assets, w: World) {
  const ts = CONFIG.map.tileSize;
  const size = CONFIG.map.size;
  const v = r.view;
  const x0 = Math.max(0, Math.floor(v.x / ts));
  const y0 = Math.max(0, Math.floor(v.y / ts));
  const x1 = Math.min(size - 1, Math.floor((v.x + v.w) / ts));
  const y1 = Math.min(size - 1, Math.floor((v.y + v.h) / ts));
  const tile = assets.get('slime');
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      const i = ty * size + tx;
      // Overgrown buildings draw their own slime on top of themselves.
      if (w.slime[i] && !w.tiles[i]) r.drawSprite(tile, tx * ts + ts / 2, ty * ts + ts / 2);
    }
  const vent = assets.get('slime.vent');
  for (const vt of w.vents) r.drawSprite(vent, vt.tx * ts + ts / 2, vt.ty * ts + ts / 2, 0, w.time);
}

/** A 1-pixel frame around some tiles. */
function outline(r: PixelRenderer, tx: number, ty: number, tw: number, th: number, color: string) {
  const ts = CONFIG.map.tileSize;
  const x = tx * ts;
  const y = ty * ts;
  const w = tw * ts;
  const h = th * ts;
  r.fillRect(x, y, w, 1, color);
  r.fillRect(x, y + h - 1, w, 1, color);
  r.fillRect(x, y, 1, h, color);
  r.fillRect(x + w - 1, y, 1, h, color);
}

/**
 * The whole map's ground as one big picture, made once from the "ground" tile.
 * One big picture is much faster to draw than 65,000 small tiles when zoomed out.
 */
let ground: { source: Sprite; sprite: Sprite } | null = null;
function groundSprite(assets: Assets): Sprite {
  const tile = assets.get('ground');
  if (ground?.source === tile) return ground.sprite;
  const size = CONFIG.map.size * CONFIG.map.tileSize;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const f = tile.frames[0];
  for (let y = 0; y < size; y += f.h)
    for (let x = 0; x < size; x += f.w) ctx.drawImage(f.image, f.sx, f.sy, f.w, f.h, x, y, f.w, f.h);
  const sprite: Sprite = { frames: [{ image: canvas, sx: 0, sy: 0, w: size, h: size }], fps: 0, loop: true, anchorX: 0, anchorY: 0 };
  ground = { source: tile, sprite };
  return sprite;
}
