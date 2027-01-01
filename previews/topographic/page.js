// Topographic view: the heights as shades of one colour with contour lines, and what a building would earn round the pointer.

import { el, makeChoices } from './choices.js';
import { ICONS, drawIcon } from './icons.js';
import { H, HOME, LAND, MOUNTAIN, STEEP, W, isWater, makeLand } from './land.js';
import { forgetLines, paintMap } from './paint.js';

const $ = (what) => document.querySelector(what);
const canvas = $('#view > canvas');
const ctx = canvas.getContext('2d');
const art = {};
function picture(name) {
  return (art[name] ??= Object.assign(new Image(), { src: `./art/${name}.png`, onload: ask }));
}
let asked = true;
function ask() {
  asked = true;
}

// ---------- The planet and the camera ----------

let seed = 7;
let land = makeLand(seed);
/** Screen pixels per sector. */
const ZOOMS = [8, 12, 16, 24, 32, 48, 64];
let zoom = 4;
/** (Between mountains and a shore on the first planet, a little above the middle of what's shown: the buttons cover the bottom.) */
const START = { x: HOME.x - 5.5, y: HOME.y + 1.5 };
const cam = { ...START };
/** Sectors kept out of sight at the edges of this small map. */
const EDGE = 2;
function keepIn() {
  const [a, b] = [canvas.clientWidth, canvas.clientHeight].map((s) => s / ZOOMS[zoom] / 2 + EDGE);
  cam.x = Math.max(a, Math.min(W - a, cam.x));
  cam.y = Math.max(b, Math.min(H - b, cam.y));
}

// ---------- The buildings ----------

/** view: what choosing it switches to. The bonuses are the game's: see its Manual. */
const BUILDINGS = {
  mine: { name: 'Metal Mine', art: 'mine', view: 'topo', perMountain: 0.15, most: 4 },
  water: { name: 'Water Generator', art: 'water-generator', view: 'topo', perStep: -0.08, nextToWater: 0.4 },
  bio: { name: 'Bioremediator', art: 'lake-restorer', view: 'topo', shore: true },
  climate: { name: 'Climate Regulator', art: 'climate-regulator', view: 'thermal' },
  solar: { name: 'Solar Panel', art: 'solar-panel', view: null },
};
const around = (x, y, near, count) => {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (!near || !dx || !dy) && x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && count((y + dy) * W + x + dx)) n++;
  return n;
};
/** Whether it can stand there, and its bonus (0.3 = 30% more). */
function look(b, x, y) {
  const i = y * W + x;
  const ok = x >= 0 && y >= 0 && x < W && y < H && !isWater(land, i) && land.height[i] < STEEP && !(x === HOME.x && y === HOME.y) && (!b.shore || around(x, y, true, (j) => land.height[j] < LAND) > 0);
  if (!ok) return { ok, bonus: 0 };
  let bonus = 0;
  if (b.perMountain) bonus += b.perMountain * Math.min(b.most, around(x, y, false, (j) => land.height[j] >= MOUNTAIN));
  if (b.perStep) bonus += b.perStep * (land.height[i] - LAND);
  if (b.nextToWater && around(x, y, false, (j) => isWater(land, j))) bonus += b.nextToWater;
  return { ok, bonus: Math.round(bonus * 100) };
}

// ---------- The choices ----------

let now = null;
const SHOWN = { topo: 'Topographic View', thermal: 'Thermal View', land: 'Normal view' };
let view = 'topo';
/** The view to go back to after placing (null: it wasn't switched, or you switched it yourself). */
let before = null;
let auto = true;
let placing = null;
let pointer = null;

const made = makeChoices({
  title: 'Topographic view',
  folder: 'previews/topographic',
  choices: {
    icon: { title: 'Icon', first: 'hill', own: true, options: Object.fromEntries(Object.entries(ICONS).map(([id, i]) => [id, i.name])) },
    round: { title: 'Lines: how round corners are', first: 100, min: 0, max: 100, step: 5, unit: '%' },
    iron: { title: 'Lines: iron out the steps of slanting edges', first: 3, min: 0, max: 10, step: 1 },
    lineColour: { title: 'Lines: colour', first: '#a8dfe8', colour: true },
    lineAlpha: { title: 'Lines: how solid', first: 70, min: 10, max: 100, step: 5, unit: '%' },
    thin: { title: 'Lines: thickness', first: 1, min: 0.5, max: 5, step: 0.25, unit: ' px' },
    every: { title: 'Every so many lines, a thicker one (0: none)', first: 5, min: 0, max: 7, step: 1 },
    thick: { title: 'Thickness of those', first: 2.5, min: 0.5, max: 8, step: 0.25, unit: ' px' },
    underwater: { title: 'Lines for the depth of water', first: 'no', options: { no: 'No', yes: 'Yes' } },
    low: { title: 'Lowest land', first: '#10202a', colour: true },
    high: { title: 'Highest peaks', first: '#a3bcc4', colour: true },
    water: { title: 'Water', first: '#060b12', colour: true },
    marks: { title: 'Marks on water', first: 'waves', options: { none: 'None', dashes: 'Dashes', waves: 'Waves', dots: 'Dots', slants: 'Slanted lines' } },
    marksAlpha: { title: 'Marks on water: how solid', first: 30, min: 5, max: 100, step: 5, unit: '%' },
    drawn: { title: 'Drawn', first: 'sharp', options: { sharp: 'Sharp', pixels: 'In large pixels' } },
    bonus: { title: 'Bonuses round the pointer', first: 'both', options: { both: 'Colour and numbers', colour: 'Colour only', text: 'Numbers only', best: 'Colour, and a number on the best', off: 'Not unlocked yet' } },
    textSize: { title: 'Size of the numbers', first: 11, min: 7, max: 18, step: 1, unit: ' px' },
    reach: { title: 'Sectors marked each way from the pointer (the game: 2)', first: 2, min: 1, max: 6, step: 1 },
    haze: { title: 'Haze in the normal view', first: 75, min: 0, max: 100, step: 5, unit: '%' },
  },
  changed: (all) => {
    now = all;
    $('#view').style.setProperty('--lines', now.lineColour);
    drawIcon($('#topo canvas'), now.icon, now.lineColour);
    for (const b of document.querySelectorAll('#icons button')) {
      b.classList.toggle('picked', b.dataset.id === now.icon);
      b.setAttribute('aria-pressed', b.dataset.id === now.icon);
      for (const c of b.querySelectorAll('canvas')) drawIcon(c, b.dataset.id, now.lineColour);
    }
    map = null;
    ask();
  },
});
for (const [id, { name }] of Object.entries(ICONS)) {
  const b = el('button', { type: 'button', onclick: () => made.set('icon', id) }, el('canvas', { width: 16, height: 16 }), el('canvas', { width: 16, height: 16, className: 'small' }), name);
  b.dataset.id = id;
  $('#icons').append(b);
}

// ---------- Buttons ----------

function setView(next) {
  view = next;
  for (const id of ['thermal', 'topo']) {
    $(`#${id}`).classList.toggle('on', view === id);
    $(`#${id}`).setAttribute('aria-pressed', view === id);
  }
  map = null;
  ask();
}
for (const id of ['thermal', 'topo'])
  $(`#${id}`).onclick = () => {
    // (Your own choice stands, also after placing.)
    before = null;
    setView(view === id ? 'land' : id);
  };

function choose(id) {
  placing = placing === id ? null : id;
  const wanted = placing && auto ? BUILDINGS[placing].view : null;
  if (wanted && wanted !== view) {
    before ??= view;
    setView(wanted);
  } else if (!wanted && before) {
    setView(before);
    before = null;
  }
  for (const b of document.querySelectorAll('#bar [data-id]')) {
    b.classList.toggle('picked', b.dataset.id === placing);
    b.setAttribute('aria-pressed', b.dataset.id === placing);
  }
  // (On a phone nothing points at the map yet: the marks start in the middle.)
  if (placing) pointer ??= { x: canvas.clientWidth / 2, y: canvas.clientHeight * 0.4 };
  canvas.classList.toggle('placing', !!placing);
  ask();
}
const autoButton = el('button', { type: 'button', id: 'auto', className: 'on', onclick: () => {
  auto = !auto;
  autoButton.classList.toggle('on', auto);
  autoButton.setAttribute('aria-pressed', auto);
  if (!auto) before = null;
  else if (placing) {
    const id = placing;
    placing = null;
    choose(id);
  }
} }, el('i'), 'Auto view');
autoButton.setAttribute('aria-pressed', true);
autoButton.title = 'Switches to the view a building needs, and back after';
$('#bar').append(autoButton, ...Object.entries(BUILDINGS).map(([id, b]) => {
  const button = el('button', { type: 'button', onclick: () => choose(id) }, el('img', { src: `./art/${b.art}.png`, alt: '' }), b.name);
  button.dataset.id = id;
  return button;
}));

function setZoom(z) {
  zoom = Math.max(0, Math.min(ZOOMS.length - 1, z));
  $('#zoom').textContent = `${ZOOMS[zoom]} pixels a sector`;
  $('#out').disabled = zoom === 0;
  $('#in').disabled = zoom === ZOOMS.length - 1;
  keepIn();
  map = null;
  ask();
}
$('#out').onclick = () => setZoom(zoom - 1);
$('#in').onclick = () => setZoom(zoom + 1);
$('#other').onclick = () => {
  land = makeLand(++seed);
  forgetLines();
  Object.assign(cam, START);
  setZoom(zoom);
};

const spot = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
let held = null;
canvas.onpointerdown = (e) => {
  held = spot(e);
  canvas.setPointerCapture(e.pointerId);
  pointer = held;
  ask();
};
canvas.onpointermove = (e) => {
  const at = spot(e);
  // (With a building in hand, a finger moves the building; a mouse can still drag the map.)
  if (held && !(placing && e.pointerType === 'touch')) {
    cam.x -= (at.x - held.x) / ZOOMS[zoom];
    cam.y -= (at.y - held.y) / ZOOMS[zoom];
    keepIn();
  }
  if (held) held = at;
  pointer = at;
  ask();
};
canvas.onpointerup = canvas.onpointercancel = () => (held = null);
canvas.onpointerleave = (e) => {
  if (e.pointerType === 'touch') return;
  pointer = null;
  ask();
};
new ResizeObserver(() => {
  keepIn();
  map = null;
  ask();
}).observe(canvas);

// ---------- Drawing ----------

/** The map's picture, bigger than the screen, so moving about only slides it. Made again when you get to its edge, or something about it changes. */
let map = null;
const MARGIN = 0.35;
const times = { map: 0, made: 0, frames: [] };

function mapPicture(w, h, sharp) {
  const px = ZOOMS[zoom];
  const [a, b] = [(w / px) * (0.5 + MARGIN), (h / px) * (0.5 + MARGIN)];
  if (map && Math.abs(cam.x - map.x) * px <= w * MARGIN && Math.abs(cam.y - map.y) * px <= h * MARGIN) return map;
  const from = performance.now();
  const box = [cam.x - a, cam.y - b, cam.x + a, cam.y + b];
  const pixels = view === 'topo' && now.drawn === 'pixels' ? 1 / 2 : sharp;
  const picture = map?.canvas ?? document.createElement('canvas');
  picture.width = Math.ceil(2 * a * px * pixels);
  picture.height = Math.ceil(2 * b * px * pixels);
  const c = picture.getContext('2d');
  c.setTransform(pixels * px, 0, 0, pixels * px, -box[0] * pixels * px, -box[1] * pixels * px);
  paintMap(c, land, view, box, px, now);
  // (Reading a pixel back makes the browser finish painting, so the time is right.)
  c.getImageData(0, 0, 1, 1);
  times.map = performance.now() - from;
  times.made++;
  return (map = { canvas: picture, x: cam.x, y: cam.y, a, b });
}

/** From no bonus to the biggest there can be: green, then brighter. A loss: amber. */
function tint({ ok, bonus }, most) {
  if (!ok) return 'rgba(255, 90, 80, 0.3)';
  if (now.bonus === 'off' || now.bonus === 'text' || !bonus) return 'rgba(125, 255, 138, 0.15)';
  if (bonus < 0) return `rgba(255, 190, 70, ${0.2 + 0.3 * Math.min(1, -bonus / 50)})`;
  return `rgba(90, 255, 130, ${0.25 + 0.45 * Math.min(1, bonus / most)})`;
}
const sign = (bonus) => `${bonus > 0 ? '+' : '\u2212'}${Math.abs(bonus)}%`;

function drawMarks(b, at, toX, toY, px) {
  const most = b.perMountain ? b.perMountain * b.most * 100 : (b.nextToWater ?? 0.5) * 100;
  const spots = [];
  for (let y = at.y - now.reach; y <= at.y + now.reach; y++) for (let x = at.x - now.reach; x <= at.x + now.reach; x++) spots.push({ x, y, ...look(b, x, y) });
  const best = Math.max(0, ...spots.map((s) => s.bonus));
  for (const s of spots) {
    ctx.fillStyle = tint(s, most);
    ctx.fillRect(toX(s.x), toY(s.y), px - (px > 12 ? 1 : 0), px - (px > 12 ? 1 : 0));
  }
  const here = spots.find((s) => s.x === at.x && s.y === at.y);
  ctx.globalAlpha = 0.6;
  ctx.imageSmoothingEnabled = false;
  const image = picture(b.art);
  if (image.complete) ctx.drawImage(image, toX(at.x), toY(at.y), px, px);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = here.ok ? '#7dff8a' : '#ff5a50';
  ctx.lineWidth = 2;
  ctx.strokeRect(toX(at.x) + 1, toY(at.y) + 1, px - 2, px - 2);
  if (now.bonus === 'both' || now.bonus === 'text' || now.bonus === 'best') {
    ctx.font = `bold ${now.textSize}px ui-monospace, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const s of spots) {
      if (!s.ok || !s.bonus || (now.bonus === 'best' && s.bonus !== best)) continue;
      // (Too small to read side by side: the line of text at the bottom still says it.)
      if (ctx.measureText(sign(s.bonus)).width > px + 2) continue;
      const [x, y] = [toX(s.x) + px / 2, toY(s.y) + px / 2];
      ctx.strokeStyle = '#000c';
      ctx.lineWidth = 3;
      ctx.strokeText(sign(s.bonus), x, y);
      ctx.fillStyle = s.bonus > 0 ? '#e9fff0' : '#ffd28a';
      ctx.fillText(sign(s.bonus), x, y);
    }
  }
  return here;
}

const says = el('span');
$('#says').append(says);
function words(b, here) {
  if (!b) return '';
  const switched = before ? ` (${SHOWN[view]}, by itself)` : '';
  if (!here) return `${b.name}${switched}`;
  if (!here.ok) return b.shore ? 'Has to touch a lake' : "Can't build here";
  return `${b.name} here: ${now.bonus === 'off' ? 'can be built' : here.bonus ? sign(here.bonus) : 'no bonus from the ground'}${switched}`;
}

let spoke = 0;
function frame(time) {
  requestAnimationFrame(frame);
  if (!asked || !now) return;
  asked = false;
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (!w || !h) return;
  const sharp = Math.min(2, devicePixelRatio || 1);
  const made = times.made;
  const from = performance.now();
  if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
    canvas.width = Math.round(w * sharp);
    canvas.height = Math.round(h * sharp);
  }
  const px = ZOOMS[zoom];
  const m = mapPicture(w, h, sharp);
  ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
  const snap = (v) => Math.round(v * sharp) / sharp;
  const toX = (x) => snap(w / 2 + (x - cam.x) * px);
  const toY = (y) => snap(h / 2 + (y - cam.y) * px);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(m.canvas, toX(m.x - m.a), toY(m.y - m.b), 2 * m.a * px, 2 * m.b * px);
  const command = picture('command-module');
  if (command.complete) ctx.drawImage(command, toX(HOME.x), toY(HOME.y), px, px);

  const b = placing && BUILDINGS[placing];
  let here = null;
  if (b && pointer) here = drawMarks(b, { x: Math.floor(cam.x + (pointer.x - w / 2) / px), y: Math.floor(cam.y + (pointer.y - h / 2) / px) }, toX, toY, px);
  const text = words(b, here);
  if (says.textContent !== text) says.textContent = text;

  // (Only frames that slide the picture: the others made it too.)
  if (made === times.made) times.frames = [...times.frames.slice(-59), performance.now() - from];
  if (time - spoke < 300) return;
  spoke = time;
  const usual = times.frames.length ? times.frames.reduce((a, t) => a + t, 0) / times.frames.length : 0;
  $('#speed').textContent = `On this device: the map's picture takes ${times.map.toFixed(0)} ms, made ${times.made} ${times.made === 1 ? 'time' : 'times'} so far (only when the zoom, the view or a setting changes, or you move past its edge). Every other frame just slides it: ${usual.toFixed(1)} ms.`;
}
setView(view);
setZoom(zoom);
requestAnimationFrame(frame);
