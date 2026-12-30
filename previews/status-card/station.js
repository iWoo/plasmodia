// A made-up station on the real map, and a picture of all of it with the Command Center in the middle.

import { CONFIG, LEVEL, MAP_H, MAP_W, POLE_ROWS, coldPass, compose, paintIce } from './today.js';
import { CLEAN, DIRTY, HAZE, START, greenAt, hasPlants, picture } from './planet.js';
import { random } from './noise.js';

const MIX = { 'solar-panel': 9, mine: 7, 'water-generator': 6, 'bio-generator': 5, 'salvager-metal': 4, 'battery-bank': 4, 'metal-depot': 3, 'water-tank': 3, 'food-silo': 2, 'geothermal-generator': 2, 'air-scrubber': 3, 'soil-remediator': 3, 'lake-restorer': 2, 'climate-regulator': 2, 'research-lab': 1 };
const TYPES = Object.entries(MIX).flatMap(([type, n]) => Array(n).fill(type));
let art = {};

export async function loadArt() {
  const names = ['command-module', ...Object.keys(MIX)];
  art = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await picture(`./art/b-${n}.png`)])));
}

/** The buildings: each new one goes near one that's there, on dry land. lean: true for a station that grew mostly to one side. */
export function makeStation(planet, count, lean) {
  const next = random(8);
  const all = [{ x: START.x, y: START.y, type: 'command-module' }];
  const taken = new Set([`${START.x},${START.y}`]);
  for (let tries = 0; all.length < count && tries < count * 200; tries++) {
    const by = all[Math.floor(next() * all.length)];
    const way = next() * 2 * Math.PI;
    const far = 1.5 + next() * 3;
    const x = Math.round(by.x + Math.cos(way) * far);
    const y = Math.round(by.y + Math.sin(way) * far);
    const i = y * MAP_W + x;
    if (y < 1 || y >= MAP_H - 1 || x < 1 || x >= MAP_W - 1 || taken.has(`${x},${y}`)) continue;
    if (planet.height[i] < LEVEL.land || planet.height[i] >= LEVEL.mountain || planet.ice[i]) continue;
    // (Mostly round the Command Center, or mostly to its right.)
    const reach = Math.sqrt(count) * (lean ? 1.7 : 1.25) + 2;
    if (Math.hypot(x - START.x - (lean ? reach * 0.7 : 0), (y - START.y) * 1.1) > reach) continue;
    taken.add(`${x},${y}`);
    all.push({ x, y, type: TYPES[Math.floor(next() * TYPES.length)] });
  }
  return { all, wires: wires(all) };
}

/** Joins the buildings the shortest way, as in the game. */
function wires(all) {
  const best = all.map(() => Infinity);
  const from = all.map(() => 0);
  const joined = all.map(() => false);
  best[0] = 0;
  const out = [];
  for (let n = 0; n < all.length; n++) {
    let i = -1;
    for (let k = 0; k < all.length; k++) if (!joined[k] && (i < 0 || best[k] < best[i])) i = k;
    joined[i] = true;
    if (n) out.push([all[from[i]], all[i]]);
    for (let k = 0; k < all.length; k++) {
      const d = Math.hypot(all[i].x - all[k].x, all[i].y - all[k].y);
      if (!joined[k] && d < best[k]) (best[k] = d), (from[k] = i);
    }
  }
  return out;
}

/**
 * How large a sector is, in pixels, so every building fits: `margin` sectors free all round, `middle` (x, y) where the Command
 * Center goes in the picture, `room` how far it reaches from there, and nothing under `keepFree` (a square in the picture).
 */
export function fit(station, margin, room, middle, keepFree) {
  let ex = 0;
  let ey = 0;
  for (const b of station.all) {
    ex = Math.max(ex, Math.abs(b.x - START.x));
    ey = Math.max(ey, Math.abs(b.y - START.y));
  }
  // (Never closer than the game's closest view, so a tiny station isn't blown up.)
  let px = Math.min(112, room.x / (ex + 0.5 + margin), room.y / (ey + 0.5 + margin));
  const under = (b) => {
    const x = middle.x + (b.x - START.x) * px;
    const y = middle.y + (b.y - START.y) * px;
    return x + px / 2 > keepFree.x && x - px / 2 < keepFree.x + keepFree.w && y + px / 2 > keepFree.y && y - px / 2 < keepFree.y + keepFree.h;
  };
  if (keepFree) while (px > 6 && station.all.some(under)) px *= 0.97;
  return px;
}

/** The picture itself: w by h, with the Command Center at `middle` and sectors px wide. */
export function drawStation(planet, station, parts, w, h, middle, px) {
  // Drawn a little larger, at a size that suits pixel art, then made smaller, so every pixel stays even.
  const p = [4, 8, 16, 32].find((s) => s >= px) ?? 32;
  const s = p * Math.max(1, Math.ceil(px / p));
  const left = Math.floor(START.x + 0.5 - middle.x / px) - 1;
  const top = Math.max(0, Math.floor(START.y + 0.5 - middle.y / px) - 1);
  const tw = Math.ceil(w / px) + 3;
  const th = Math.min(MAP_H - top, Math.ceil(h / px) + 3);
  const canvas = (W, H) => Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d');

  const ground = (water) => {
    const was = CONFIG.terrain.colors.water;
    CONFIG.terrain.colors.water = water;
    const image = coldPass(compose(planet.sizes, planet.terrain, planet.height, p, left, top, tw, th), left, top + POLE_ROWS, p, planet.seed);
    CONFIG.terrain.colors.water = was;
    return new ImageData(image.data, image.w, image.h);
  };
  const land = canvas(tw * p, th * p);
  const image = ground(DIRTY);
  const clean = ground(CLEAN);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const i = (top + y) * MAP_W + left + x;
      // (Land by the water shows a little of it, at its rounded corners.)
      const clears = planet.isWater(i) ? planet.clears[i] : Math.min(...[-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => i + dy * MAP_W + dx)).map((j) => (planet.isWater(j) ? planet.clears[j] : 1)));
      if (clears >= parts.water) continue;
      for (let row = 0; row < p; row++) {
        const at = ((y * p + row) * tw * p + x * p) * 4;
        image.data.set(clean.data.subarray(at, at + p * 4), at);
      }
    }
  land.putImageData(image, 0, 0);
  paintIce(land, planet, left, top, p);

  const scene = canvas(tw * s, th * s);
  scene.imageSmoothingEnabled = false;
  scene.drawImage(land.canvas, 0, 0, tw * s, th * s);
  // Plants: soft patches of green on the ground.
  const green = canvas(tw, th);
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const i = (top + y) * MAP_W + left + x;
      if (!hasPlants(planet, i, parts.biomass)) continue;
      green.fillStyle = `rgb(${greenAt(planet, i).join(' ')} / 0.5)`;
      green.fillRect(x, y, 1, 1);
    }
  scene.imageSmoothingEnabled = true;
  scene.imageSmoothingQuality = 'high';
  scene.drawImage(green.canvas, 0, 0, tw * s, th * s);

  const X = (x) => (x - left + 0.5) * s;
  const Y = (y) => (y - top + 0.5) * s;
  scene.strokeStyle = 'rgb(90 122 138 / 0.8)';
  scene.lineWidth = Math.max(1.5, (1.5 * s) / 32);
  scene.beginPath();
  station.wires.forEach(([a, b], n) => {
    const [dx, dy] = [X(b.x) - X(a.x), Y(b.y) - Y(a.y)];
    const bend = 0.14 * (n % 2 ? 1 : -1);
    scene.moveTo(X(a.x), Y(a.y));
    scene.bezierCurveTo(X(a.x) + dx / 3 - dy * bend, Y(a.y) + dy / 3 + dx * bend, X(a.x) + (dx * 2) / 3 + dy * bend, Y(a.y) + (dy * 2) / 3 - dx * bend, X(b.x), Y(b.y));
  });
  scene.stroke();
  scene.imageSmoothingEnabled = s < 32;
  for (const b of station.all) scene.drawImage(art[b.type], X(b.x) - s / 2, Y(b.y) - s / 2, s, s);
  // The haze seen from below.
  scene.fillStyle = `rgb(${HAZE.join(' ')} / ${0.24 * (1 - parts.air)})`;
  scene.fillRect(0, 0, tw * s, th * s);

  const out = canvas(w, h);
  out.fillStyle = '#05030c';
  out.fillRect(0, 0, w, h);
  out.imageSmoothingEnabled = s !== px;
  out.imageSmoothingQuality = 'high';
  out.drawImage(scene.canvas, middle.x + (left - START.x - 0.5) * px, middle.y + (top - START.y - 0.5) * px, tw * px, th * px);
  return out.canvas;
}
