// The page: a big view that switches between the styles in place, all of them side by side, and the pick.

import { STYLES, TIMES, areaFor, closeUp, draw, load } from './styles.js';

const PICK = 'plasmodia-previews.slime-zoom';
const page = document.getElementById('page');
const el = (tag, props = {}, ...inside) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...inside);
  return e;
};

const state = { style: 'allglow', zoom: 8, time: 'day', stage: 1, x: 40, y: 44, stain: 0.3, glow: 0.1, trunk: 0.2 };
const START = { stain: state.stain, glow: state.glow, trunk: state.trunk };
let picked = null;
try {
  picked = localStorage.getItem(PICK);
} catch {
  // Storage blocked: the pick still works for this visit.
}

/** Real screen pixels per tile at a zoom (the game counts against a 1080-pixel-tall screen, and rounds from 32 up). */
const tilePixels = (zoom = state.zoom) => {
  const art = ((zoom / 32) * window.screen.height * window.devicePixelRatio) / 1080;
  return (art >= 1 ? Math.round(art) : art) * 32;
};

/** The part of the area a canvas shows, centred on where you're looking, kept inside the area. */
function viewOf(canvas, shape) {
  const dpr = window.devicePixelRatio;
  const px = tilePixels();
  const area = areaFor(px);
  // (The space round it, not its own size, which follows from this.)
  const css = canvas.parentElement.clientWidth;
  const w = Math.max(1, Math.round(Math.min(css * dpr, area.w * px)));
  const h = Math.max(1, Math.round(Math.min(css * dpr * shape, area.h * px)));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.aspectRatio = `${w} / ${h}`;
    // (Never stretched: one canvas pixel is one screen pixel.)
    canvas.style.maxWidth = `${w / dpr}px`;
  }
  const middle = (at, size, from, most) => Math.max(from, Math.min(from + most - size, at - size / 2));
  return { ctx: canvas.getContext('2d'), w, h, px, left: middle(state.x, w / px, area.x, area.w), top: middle(state.y, h / px, area.y, area.h) };
}

const world = await load();

// ---------- Controls ----------

const updates = [];
const choices = (label, key, list) => {
  const buttons = list.map(([value, name]) => el('button', { textContent: name, onclick: () => set({ [key]: value }) }));
  updates.push(() => buttons.forEach((b, i) => b.classList.toggle('on', list[i][0] === state[key])));
  return el('div', { className: 'line' }, el('span', { className: 'dim', textContent: label }), ...buttons);
};
const slider = (label, key, min, max, step) => {
  const input = el('input', { type: 'range', min, max, step });
  const shown = el('span', { className: 'dim' });
  input.oninput = () => set({ [key]: Number(input.value) });
  updates.push(() => {
    input.value = state[key];
    shown.textContent = state[key].toFixed(2);
  });
  return el('label', {}, label, input, shown);
};

const big = el('canvas', { id: 'big' });
const about = el('p', { className: 'dim' });
const screen = el('p', { className: 'dim', id: 'screen' });
const cards = STYLES.map((style) => {
  const canvas = el('canvas', { onclick: () => {
    set({ style: style.id });
    big.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } });
  const facts = el('p', { className: 'dim' });
  const button = el('button', { onclick: () => pick(style.id) });
  return { style, canvas, facts, button, box: el('div', { className: 'card' }, el('div', { className: 'line' }, el('strong', { textContent: style.name }), button), canvas, el('p', { textContent: style.about }), facts) };
});

// Only for the styles that leave out thin tubes.
const trunkSlider = slider('Thinnest trunk (tiles)', 'trunk', 0.06, 0.4, 0.01);
updates.push(() => (trunkSlider.style.display = STYLES.find((s) => s.id === state.style).trunksOnly?.(state.zoom) ? '' : 'none'));

const manual = el('textarea', { hidden: true, readOnly: true, rows: 5, cols: 60 });
const copy = el('button', { textContent: 'Copy my pick for Claude' });
copy.onclick = async () => {
  const name = STYLES.find((s) => s.id === picked)?.name ?? 'none yet';
  const words = `Zoomed-out slime (previews/slime-zoom): ${name}. Looked at last: ${state.zoom}px zoom, ${state.time}. Settings: stain ${state.stain}, glow ${state.glow}, thinnest trunk ${state.trunk} tiles.`;
  try {
    await navigator.clipboard.writeText(words);
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my pick for Claude'), 1500);
  } catch {
    manual.hidden = false;
    manual.value = words;
    manual.select();
  }
};

page.append(
  choices('Style', 'style', STYLES.map((s) => [s.id, s.name])),
  choices('Zoom', 'zoom', [[4, '4px'], [8, '8px'], [16, '16px'], [32, '32px']]),
  choices('Time', 'time', [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']]),
  choices('Slime', 'stage', [[0, 'Small'], [1, 'Medium'], [2, 'Large']]),
  el('div', { className: 'line' }, slider('Stain', 'stain', 0, 1, 0.05), slider('Glow', 'glow', 0, 1, 0.05), trunkSlider, el('button', { textContent: 'Reset', onclick: () => set(START) })),
  big,
  about,
  screen,
  el('h2', { textContent: 'All of them' }),
  el('p', { className: 'dim', textContent: 'Memory is for the zoomed-out slime pictures if slime covered the whole planet, worked out from their sizes. Time is how long this device takes to draw one frame of the big view, ground included.' }),
  el('div', { className: 'grid' }, ...cards.map((c) => c.box)),
  el('div', { className: 'line' }, copy),
  manual,
);

function pick(id) {
  picked = picked === id ? null : id;
  try {
    if (picked) localStorage.setItem(PICK, picked);
    else localStorage.removeItem(PICK);
  } catch {
    // Storage blocked: the pick still works for this visit.
  }
  show();
}

function set(changes) {
  Object.assign(state, changes);
  show();
}

// ---------- Drawing ----------

let waiting = 0;
let measuring = 0;
function show() {
  cancelAnimationFrame(waiting);
  waiting = requestAnimationFrame(() => {
    for (const u of updates) u();
    closeUp(tilePixels(), state.stage, show);
    explain();
    const dark = TIMES[state.time];
    const style = STYLES.find((s) => s.id === state.style);
    draw(viewOf(big, 0.5), world, state.stage, style, state, dark);
    about.textContent = style.about;
    for (const c of cards) {
      draw(viewOf(c.canvas, 0.75), world, state.stage, c.style, state, dark);
      c.box.classList.toggle('picked', picked === c.style.id);
      c.button.textContent = picked === c.style.id ? 'Picked' : 'Pick';
      c.button.classList.toggle('on', picked === c.style.id);
    }
    clearTimeout(measuring);
    measuring = setTimeout(measure, 400);
  });
}

/** Times each style on a spare canvas the size of the big view, one style at a time so the page stays quick. */
function measure(n = 0) {
  const card = cards[n];
  if (!card) return;
  const v = viewOf(big, 0.5);
  // (A new view cancels this and starts again.)
  const spare = Object.assign(document.createElement('canvas'), { width: v.w, height: v.h });
  const on = { ...v, ctx: spare.getContext('2d') };
  const once = () => draw(on, world, state.stage, card.style, state, TIMES[state.time]);
  // (Reading a pixel back makes the browser really finish drawing. Once first, to warm up.)
  const finish = () => on.ctx.getImageData(0, 0, 1, 1);
  once();
  finish();
  const start = performance.now();
  const FRAMES = 10;
  for (let i = 0; i < FRAMES; i++) once();
  finish();
  const each = (performance.now() - start) / FRAMES;
  spare.width = 0;
  card.facts.textContent = `Memory: ${card.style.memory(v)}. Time: ${each.toFixed(1)} ms.`;
  measuring = setTimeout(() => measure(n + 1), 30);
}

let from = null;
big.addEventListener('pointerdown', (e) => {
  from = { x: e.clientX, y: e.clientY, at: { x: state.x, y: state.y } };
  big.setPointerCapture(e.pointerId);
});
big.addEventListener('pointermove', (e) => {
  if (!from) return;
  const k = window.devicePixelRatio / tilePixels();
  const half = { x: big.width / tilePixels() / 2, y: big.height / tilePixels() / 2 };
  const area = areaFor(tilePixels());
  const keep = (at, h, start, most) => Math.max(start + h, Math.min(start + most - h, at));
  set({ x: keep(from.at.x - (e.clientX - from.x) * k, half.x, area.x, area.w), y: keep(from.at.y - (e.clientY - from.y) * k, half.y, area.y, area.h) });
});
for (const end of ['pointerup', 'pointercancel']) big.addEventListener(end, () => (from = null));

function explain() {
  const px = tilePixels();
  const now = px <= 4 ? 'plain coloured tiles, with no tubes' : px <= 16 ? 'its simple, jagged picture' : 'its detailed close-up slime (pulses not shown here)';
  screen.textContent = `At the ${state.zoom}px zoom, a tile is ${Math.round(px * 10) / 10} real pixels wide on this screen. Here the game used to draw ${now}.`;
}
window.addEventListener('resize', show);
show();
