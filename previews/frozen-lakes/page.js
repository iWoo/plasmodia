// Five looks for the ice on a lake, beside the one in the game. The ground and the ice on land are a copy of the game's own drawing (today.js).

import { el, makeChoices } from './choices.js';
import { ICE, noise } from './ice.js';
import { loadPlanet } from './planet.js';
import { CONFIG, LEVEL, MAP_H, MAP_W, POLE_ROWS, coldPass, compose, paintIce } from './today.js';

/** Places with a lake that's half frozen: the left and top sector. */
const SPOTS = { bay: [112, 24], coast: [548, 48], islands: [228, 48] };
const WATER = { polluted: '#5a2b22', clean: '#22404e', green: '#2c5a38' };
/** The picture's size in its own pixels: 30 x 19 sectors at 16 pixels each. */
const [W, H] = [480, 304];
/** The ice is painted this many sectors at a time (ICE_BLOCK in the game). */
const BLOCK = 16;
const names = Object.fromEntries(Object.entries(ICE).map(([id, i]) => [id, i.name]));

const planet = await loadPlanet();
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });

const panels = Object.entries(ICE).map(([id, ice]) => {
  const canvas = el('canvas', { width: W, height: H });
  canvas.setAttribute('aria-label', ice.name);
  const button = el('button', { type: 'button', onclick: () => choices.set('ice', id) }, ice.name, el('small', { textContent: ice.about }));
  const box = el('div', {}, canvas, button);
  document.querySelector('#views').append(box);
  return { id, ice, ctx: canvas.getContext('2d'), button };
});

/** The ground with open water, and over it the ice as it is now. */
let made = { key: '' };
function base(now) {
  const key = [now.spot, now.zoom, now.water].join();
  if (made.key === key) return made;
  const p = Number(now.zoom);
  const tw = Math.ceil(W / p);
  const th = Math.ceil(H / p);
  // (Closer in, and further out, it keeps the same middle.)
  const left = Math.max(0, Math.min(MAP_W - tw, SPOTS[now.spot][0] + 15 - Math.round(tw / 2)));
  const top = Math.max(0, Math.min(MAP_H - th, SPOTS[now.spot][1] + 10 - Math.round(th / 2)));
  CONFIG.terrain.colors.water = WATER[now.water];
  const ground = coldPass(compose(planet.sizes, planet.terrain, planet.height, p, left, top, tw, th), left, top + POLE_ROWS, p, planet.seed);
  const open = new ImageData(ground.data, ground.w, ground.h);
  const layer = canvasOf(tw * p, th * p);
  for (let y = Math.floor(top / BLOCK) * BLOCK; y < top + th; y += BLOCK) for (let x = Math.floor(left / BLOCK) * BLOCK; x < left + tw; x += BLOCK) paintIce(layer, planet, x, y, p, (x - left) * p, (y - top) * p);
  const ice = layer.getImageData(0, 0, tw * p, th * p);
  return (made = { key, p, left, top, w: tw * p, h: th * p, open, ice });
}

/** How much of the ground round a place is water, 0 to 1, blended between the sectors' middles. */
function waterAt(u, v) {
  const [fx, fy] = [u - 0.5, v - 0.5];
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const at = (x, y) => (planet.height[Math.max(0, Math.min(MAP_H - 1, y)) * MAP_W + ((x + MAP_W) % MAP_W)] < LEVEL.land ? 1 : 0);
  const [a, b] = [fx - ix, fy - iy];
  return (at(ix, iy) * (1 - a) + at(ix + 1, iy) * a) * (1 - b) + (at(ix, iy + 1) * (1 - a) + at(ix + 1, iy + 1) * a) * b;
}

/** How far the nearest land is from a place, in sectors (looked for up to `most` away). */
function shoreFrom(u, v, most) {
  const [ix, iy] = [Math.floor(u), Math.floor(v)];
  const r = Math.ceil(most);
  let near = most * most;
  for (let y = Math.max(0, iy - r); y <= Math.min(MAP_H - 1, iy + r); y++)
    for (let x = ix - r; x <= ix + r; x++) {
      if (planet.height[y * MAP_W + ((x + MAP_W) % MAP_W)] < LEVEL.land) continue;
      const dx = Math.max(x - u, 0, u - x - 1);
      const dy = Math.max(y - v, 0, v - y - 1);
      near = Math.min(near, dx * dx + dy * dy);
    }
  return Math.sqrt(near);
}

function paint(panel, now) {
  const { p, left, top, w, h, open, ice } = base(now);
  const out = new ImageData(new Uint8ClampedArray(open.data), w, h);
  const settings = { px: 1 / p, size: now.size / 100, blue: now.blue / 100, detail: now.detail / 100, seen: now.seen / 100, reach: now.reach, thick: now.thick / 100 };
  const frozen = (x, y) => x >= 0 && y >= 0 && x < w && y < h && ice.data[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (!ice.data[k + 3]) continue;
      const u = left + (x + 0.5) / p;
      const v = top + (y + 0.5) / p;
      let c = [ice.data[k], ice.data[k + 1], ice.data[k + 2]];
      if (panel.ice.at && waterAt(u, v) + (noise(u, v, 0.4, 81) - 0.5) * 0.3 >= 0.5) {
        c = panel.ice.at({ u, v, water: [open.data[k], open.data[k + 1], open.data[k + 2]], shore: panel.id === 'shores' ? shoreFrom(u, v, now.reach * 1.5 + 0.1) : 0, ...settings });
        // A pale line where the ice ends and the open water begins.
        if (now.rim === 'on' && waterAt(u, v) > 0.6 && !(frozen(x - 1, y) && frozen(x + 1, y) && frozen(x, y - 1) && frozen(x, y + 1)) && x && y && x < w - 1 && y < h - 1) c = [233, 239, 245];
      }
      out.data.set(c, k);
    }
  const full = canvasOf(w, h);
  full.putImageData(out, 0, 0);
  panel.ctx.drawImage(full.canvas, 0, 0);
}

const choices = makeChoices({
  title: 'Frozen lakes',
  folder: 'previews/frozen-lakes',
  choices: {
    ice: { title: 'Ice on lakes', first: 'shores', options: names, own: true },
    seen: { title: 'How much the water shows through', first: 65, min: 0, max: 100, step: 5, unit: '%' },
    blue: { title: 'How blue the ice itself is', first: 0, min: 0, max: 100, step: 5, unit: '%' },
    detail: { title: 'How strong the pattern is', first: 20, min: 0, max: 100, step: 5, unit: '%' },
    size: { title: 'Size of the pattern', first: 250, min: 50, max: 250, step: 10, unit: '%' },
    reach: { title: 'Snowy shores: how far the snow reaches', first: 1, min: 0, max: 3, step: 0.25, unit: ' sectors' },
    thick: { title: 'Snowy shores: how thick the snow is', first: 70, min: 0, max: 100, step: 5, unit: '%' },
    rim: { title: 'Pale line beside open water', first: 'on', options: { on: 'On', off: 'Off' } },
    zoom: { title: 'Only for this preview: zoom', first: '16', options: { 8: 'Further out', 16: 'Middle', 32: 'Close up' } },
    spot: { title: 'Only for this preview: place', first: 'bay', options: { bay: 'Bay', coast: 'Coast', islands: 'Islands' } },
    water: { title: 'Only for this preview: water', first: 'polluted', options: { polluted: 'Polluted', clean: 'Clean', green: 'Green (as an example of other water)' } },
  },
  changed(now) {
    for (const panel of panels) {
      panel.button.classList.toggle('picked', panel.id === now.ice);
      panel.button.setAttribute('aria-pressed', panel.id === now.ice);
      paint(panel, now);
    }
  },
});
