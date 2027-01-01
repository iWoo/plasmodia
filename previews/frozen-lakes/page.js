// Five looks for the ice on a lake, beside the one in the game. The ground and the ice on land are a copy of the game's own drawing (today.js).

import { el, makeChoices } from './choices.js';
import { ICE, noise } from './ice.js';
import { loadPlanet } from './planet.js';
import { CONFIG, LEVEL, MAP_H, MAP_W, POLE_ROWS, coldPass, compose, paintIce } from './today.js';

/** Places with a lake that's half frozen: the left and top sector. */
const SPOTS = { bay: [112, 24], coast: [548, 48], islands: [228, 48] };
const WATER = { polluted: '#5a2b22', clean: '#22404e', green: '#2c5a38' };
/** The pictures' size in their own pixels: as large as there's room for (see measure). */
let [W, H] = [480, 304];
/** The ice is painted this many sectors at a time (ICE_BLOCK in the game). */
const BLOCK = 16;
const names = Object.fromEntries(Object.entries(ICE).map(([id, i]) => [id, i.name]));

const planet = await loadPlanet();
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });

const panels = Object.entries(ICE).map(([id, ice]) => {
  const canvas = el('canvas');
  canvas.setAttribute('aria-label', ice.name);
  const button = el('button', { type: 'button', onclick: () => choices.set('ice', id) }, ice.name, el('small', { textContent: ice.about }));
  const box = el('div', {}, canvas, button);
  document.querySelector('#views').append(box);
  return { id, ice, box, ctx: canvas.getContext('2d'), button };
});

/** The ground with open water, and over it the ice as it is now. */
let made = { key: '' };
function base(now) {
  const key = [now.spot, now.zoom, now.water, W, H].join();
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

/**
 * How far each pixel of a lake's ice is from a start, going only over ice (so not across open water to ice that doesn't reach that
 * shore), in sectors. starts(k): whether pixel k, which has no lake ice, is one. near: the start each is nearest to.
 */
function overIce(lake, w, h, p, starts) {
  const far = new Float32Array(w * h).fill(Infinity);
  const near = new Int32Array(w * h).fill(-1);
  const waiting = [[], [], []];
  const STEPS = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]];
  const reach = (k, d, from) => {
    if (d >= far[k]) return;
    far[k] = d;
    near[k] = from;
    (waiting[d] ??= []).push(k);
  };
  for (let k = 0; k < w * h; k++) {
    if (lake[k] || !starts(k)) continue;
    const x = k % w;
    for (const [dx, dy, d] of STEPS) if (x + dx >= 0 && x + dx < w && lake[k + dy * w + dx]) reach(k + dy * w + dx, d, k);
  }
  // (Nearest first: a list for each distance, a pixel being 5 and a slanting step 7.)
  for (let d = 0; d < waiting.length; d++)
    for (const k of waiting[d] ?? []) {
      if (far[k] !== d) continue;
      const x = k % w;
      for (const [dx, dy, more] of STEPS) if (x + dx >= 0 && x + dx < w && lake[k + dy * w + dx]) reach(k + dy * w + dx, d + more, near[k]);
    }
  return { far: far.map((d) => d / 5 / p), near };
}

/** For each pixel: whether it's ice on a lake, and how far that is over the ice from the land its snow blows from, and from open water. */
let shores = { key: '' };
function shoresOf(now) {
  const { key: baseKey, p, left, top, w, h, ice } = base(now);
  const key = `${baseKey}|${now.source}`;
  if (shores.key === key) return shores;
  const lake = new Uint8Array(w * h);
  const wet = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) {
    const u = left + ((k % w) + 0.5) / p;
    const v = top + (Math.floor(k / w) + 0.5) / p;
    wet[k] = waterAt(u, v) + (noise(u, v, 0.4, 81) - 0.5) * 0.3 >= 0.5;
    lake[k] = wet[k] && ice.data[k * 4 + 3];
  }
  const land = overIce(lake, w, h, p, (k) => !wet[k] && (now.source === 'all' || ice.data[k * 4 + 3] > 0));
  const open = overIce(lake, w, h, p, (k) => wet[k]);
  return (shores = { key, lake, wet, land, open });
}

/** every: only each 2nd pixel across and down is worked out, and drawn twice as large (while a slider moves), or 1: all of them. */
function paint(panel, now, every) {
  const { p, left, top, w, h, open, ice } = base(now);
  const out = new ImageData(new Uint8ClampedArray(open.data), w, h);
  const { lake, wet, land, open: toOpen } = shoresOf(now);
  const settings = { px: 1 / p, size: now.size / 100, blue: now.blue / 100, detail: now.detail / 100, seen: now.seen / 100, reach: now.reach, thick: now.thick / 100, turns: now.wind / 100 };
  for (let y = 0; y < h; y += every)
    for (let x = 0; x < w; x += every) {
      const at = y * w + x;
      const k = at * 4;
      if (!ice.data[k + 3]) continue;
      let c = [ice.data[k], ice.data[k + 1], ice.data[k + 2]];
      if (panel.ice.at && lake[at]) {
        const from = land.near[at];
        c = panel.ice.at({
          ...settings,
          u: left + (x + 0.5) / p,
          v: top + (y + 0.5) / p,
          water: [open.data[k], open.data[k + 1], open.data[k + 2]],
          shore: land.far[at],
          from: from < 0 ? 0 : Math.atan2(y - Math.floor(from / w), x - (from % w)),
          open: toOpen.far[at],
        });
        // A pale line where the ice ends and the open water begins.
        const ends = (i) => wet[i] && !lake[i];
        if (now.rim === 'on' && x && y && x < w - 1 && y < h - 1 && (ends(at - 1) || ends(at + 1) || ends(at - w) || ends(at + w))) c = [233, 239, 245];
      }
      for (let j = 0; j < every && y + j < h; j++) for (let i = 0; i < every && x + i < w; i++) out.data.set(c, k + (j * w + i) * 4);
    }
  const full = canvasOf(w, h);
  full.putImageData(out, 0, 0);
  panel.ctx.drawImage(full.canvas, 0, 0);
}

// ---------- All of them, or only the chosen one ----------

const SHOW = 'preview.frozen-lakes.show';
let show = 'one';
try {
  show = localStorage.getItem(SHOW) === 'all' ? 'all' : 'one';
} catch {
  // (Not remembered: only the chosen one.)
}
const views = document.querySelector('#views');
const chosen = el('span');
const toggles = Object.entries({ one: 'Only the chosen one', all: 'All' }).map(([id, name]) => {
  const b = el('button', { type: 'button', textContent: name });
  b.onclick = () => {
    show = id;
    try {
      localStorage.setItem(SHOW, id);
    } catch {
      // (Not remembered.)
    }
    refresh();
  };
  return [id, b];
});
document.querySelector('#show').append(...toggles.map(([, b]) => b), chosen);

/** Sets the pictures' size from the room they have: each of their pixels is one on the screen, or two where there's plenty. */
function measure(canvas) {
  const room = canvas.getBoundingClientRect();
  const each = room.width > 560 ? 2 : 1;
  [W, H] = [Math.max(16, Math.ceil(room.width / each)), Math.max(16, Math.ceil(room.height / each))];
}

let asked = 0;
let askedAt = 0;
let later = 0;
/** Draws what's showing, at most once a frame however fast a slider moves: coarse while it does, then in full. */
function refresh() {
  const quick = performance.now() - askedAt < 400;
  askedAt = performance.now();
  clearTimeout(later);
  if (quick) later = setTimeout(() => draw(1), 200);
  draw(quick ? 2 : 1);
}
function draw(every) {
  cancelAnimationFrame(asked);
  asked = requestAnimationFrame(() => {
    const { now } = choices;
    views.classList.toggle('one', show === 'one');
    chosen.textContent = show === 'one' ? names[now.ice] : '';
    for (const [id, b] of toggles) {
      b.classList.toggle('picked', show === id);
      b.setAttribute('aria-pressed', show === id);
    }
    for (const panel of panels) {
      panel.button.classList.toggle('picked', panel.id === now.ice);
      panel.button.setAttribute('aria-pressed', panel.id === now.ice);
      panel.box.hidden = show === 'one' && panel.id !== now.ice;
    }
    const shown = panels.filter((panel) => !panel.box.hidden);
    measure(shown[0].ctx.canvas);
    for (const panel of shown) {
      Object.assign(panel.ctx.canvas, { width: W, height: H });
      paint(panel, now, every);
    }
  });
}

const choices = makeChoices({
  title: 'Frozen lakes',
  folder: 'previews/frozen-lakes',
  choices: {
    ice: { title: 'Ice on lakes', first: 'shores', options: names },
    seen: { title: 'How much the water shows through', first: 65, min: 0, max: 100, step: 5, unit: '%' },
    blue: { title: 'How blue the ice itself is', first: 0, min: 0, max: 100, step: 5, unit: '%' },
    detail: { title: 'How strong the pattern is', first: 20, min: 0, max: 100, step: 5, unit: '%' },
    size: { title: 'Size of the pattern', first: 250, min: 50, max: 250, step: 10, unit: '%' },
    wind: { title: 'How much the wind turns from place to place', first: 60, min: 0, max: 100, step: 5, unit: '%' },
    source: { title: 'Snowy shores: snow blows from', first: 'snowy', options: { snowy: 'Snowy land only', all: 'All land' } },
    reach: { title: 'Snowy shores: how far the snow reaches', first: 1.5, min: 0, max: 4, step: 0.25, unit: ' sectors' },
    thick: { title: 'Snowy shores: how thick the snow is', first: 70, min: 0, max: 100, step: 5, unit: '%' },
    rim: { title: 'Pale line beside open water', first: 'on', options: { on: 'On', off: 'Off' } },
    zoom: { title: 'Only for this preview: zoom', first: '16', options: { 8: 'Further out', 16: 'Middle', 32: 'Close up' } },
    spot: { title: 'Only for this preview: place', first: 'bay', options: { bay: 'Bay', coast: 'Coast', islands: 'Islands' } },
    water: { title: 'Only for this preview: water', first: 'polluted', options: { polluted: 'Polluted', clean: 'Clean', green: 'Green (as an example of other water)' } },
  },
  changed: refresh,
});
new ResizeObserver(refresh).observe(views);
