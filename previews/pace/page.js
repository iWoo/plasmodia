// Pace: how long a planet takes to restore, from a goal in spins and how much work each part takes.

import { el, makeChoices } from './choices.js';
import { PARTS, simulate, speedFor } from './model.js';

// (Colours checked to stay apart for colour-blind readers, in this order, on this background.)
const LOOK = {
  air: ['Atmosphere', '#338ced'],
  soil: ['Soil', '#e76624'],
  water: ['Water', '#00a888'],
  heat: ['Temperature', '#d28e05'],
  life: ['Biomass', '#e24d8b'],
};
const INDEX = ['Recovery Index', '#ffffff'];
const LINES = [...PARTS, 'index'];
const lookOf = (id) => LOOK[id] ?? INDEX;
const STATIONS = {
  large: { name: 'Large (10 of each, tier 7)', most: 10, tier: 7, every: 12, tierEvery: 30 },
  small: { name: 'Small (5 of each, tier 5)', most: 5, tier: 5, every: 12, tierEvery: 30 },
  tiny: { name: 'Tiny (2 of each, tier 3)', most: 2, tier: 3, every: 12, tierEvery: 30 },
};
const WARMTH = { warm: 1, mild: 0.6, cold: 0.3 };
const MINUTES = 5; // a spin
const LONGEST = 1500;

const byId = (id) => document.getElementById(id);
const hours = (spins) => `${Math.round((spins * MINUTES) / 6) / 10} hours`;
const percent = (x) => `${Math.floor(x * 100 + 0.05)}%`;

/** What's shown now: made again after each change. */
let shown = null;

function work(now) {
  const setup = {
    weights: Object.fromEntries(PARTS.map((p) => [p, now[p]])),
    station: { ...STATIONS[now.station], every: STATIONS.large.every / (now.growth / 100), tierEvery: STATIONS.large.tierEvery / (now.growth / 100) },
    warmth: WARMTH[now.ground],
    landings: now.landings,
  };
  const found = now.speed === 'found' ? speedFor(now.goal, setup) : 1;
  const speed = found ?? 1;
  const run = simulate({ ...setup, speed, most: LONGEST });
  run.lines.index = run.lines.air.map((_, s) => PARTS.reduce((sum, p) => sum + run.lines[p][s], 0) / PARTS.length);
  const saved = Object.fromEntries(
    PARTS.map((p) => [p, run.end - simulate({ ...setup, speed, weights: { ...setup.weights, [p]: setup.weights[p] / 2 }, most: LONGEST }).end]),
  );
  return { goal: now.goal, found, speed, saved, ...run };
}

// ---------- The answer and the table ----------

function answer() {
  const { goal, found, speed, end } = shown;
  if (found === null) return `${goal} spins can't be met: this station grows, and learns, too slowly for it. Shown instead: at speed 1.`;
  const total = end === Infinity ? `Not done after ${LONGEST} spins` : `Done in ${end} spins, ${hours(end)} of play`;
  return `Speed ${speed}. ${total}.`;
}

/** The table's rows, made once (so a slider isn't replaced while it's being dragged): what to fill in, by line. */
const cells = {};
function makeTable() {
  const heads = [['Work', 'work'], [''], ['Half recovered, spin', 'half'], ['100%, spin'], ['Real time', 'time'], ['Saved by half the work']];
  const rows = LINES.map((id) => {
    const c = (cells[id] = { half: el('td', { className: 'half' }), at: el('td'), time: el('td', { className: 'time' }), saved: el('td') });
    const work = el('td', { className: 'work' });
    if (id !== 'index') work.append(slider(id));
    return el('tr', {}, work, nameOf(el('th', { scope: 'row' }), id), c.half, c.at, c.time, c.saved);
  });
  byId('table').append(el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(([textContent, className = '']) => el('th', { scope: 'col', className, textContent })))), el('tbody', {}, ...rows)));
}

function table() {
  const { lines, done, saved, end } = shown;
  const most = Math.max(...Object.values(saved).filter(Number.isFinite), 0);
  for (const id of LINES) {
    const c = cells[id];
    const half = lines[id].findIndex((x) => x >= 0.5);
    const at = id === 'index' ? end : (done[id] ?? Infinity);
    const less = saved[id];
    c.half.textContent = half < 0 ? '–' : half;
    c.at.textContent = at < Infinity ? at : '–';
    c.time.textContent = at < Infinity ? hours(at) : '–';
    c.saved.textContent = Number.isFinite(less) ? Math.max(0, less) : '';
    c.saved.className = less > 0 && less === most ? 'most' : '';
  }
}

/** A choice's slider, with its value beside it (choices.js leaves out the ones marked `own`). */
const sliders = [];
function slider(id) {
  const { title, min, max, step, unit } = CHOICES[id];
  const input = el('input', { type: 'range', min, max, step, ariaLabel: title });
  const value = el('output');
  input.oninput = () => choices.set(id, Number(input.value));
  sliders.push((now) => {
    input.value = now[id];
    value.textContent = `${now[id]}${unit}`;
    input.setAttribute('aria-valuetext', value.textContent);
  });
  return el('span', { className: 'slide' }, input, value);
}

function nameOf(e, id) {
  const key = el('span', { className: 'key' });
  key.style.background = lookOf(id)[1];
  e.append(key, lookOf(id)[0]);
  return e;
}

// ---------- The chart ----------

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, props, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}
const view = byId('view');
const tip = el('div', { id: 'tip', hidden: true });
let scale = null;
let hovered = null;

function draw() {
  const { lines, goal, found, end } = shown;
  const w = view.clientWidth;
  const h = view.clientHeight;
  const [left, right, top, bottom] = [42, 14, 22, 26];
  const last = Math.max(lines.index.length - 1, goal) * 1.02;
  const x = (s) => left + ((w - left - right) * s) / last;
  const y = (v) => h - bottom - (h - top - bottom) * v;
  scale = { x, last: lines.index.length - 1, left, inner: w - left - right, spins: last, top, foot: h - bottom };
  const art = svg('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    art.append(svg('line', { x1: left, x2: w - right, y1: y(v), y2: y(v), stroke: '#22303f' }));
    art.append(svg('text', { x: left - 6, y: y(v) + 4, 'text-anchor': 'end' }, `${v * 100}%`));
  }
  const step = [10, 20, 30, 60, 120, 240, 480].find((n) => (n / last) * scale.inner >= 48) ?? 960;
  for (let s = 0; s <= last; s += step) art.append(svg('text', { x: x(s), y: h - 8, 'text-anchor': 'middle' }, s ? s : 'spin 0'));
  // The goal: its name goes on whichever side has room.
  const before = x(goal) > w - 110;
  art.append(svg('line', { x1: x(goal), x2: x(goal), y1: top - 6, y2: h - bottom, stroke: '#ffb050', 'stroke-dasharray': '4 4' }));
  art.append(svg('text', { class: 'goal', x: x(goal) + (before ? -6 : 6), y: 13, 'text-anchor': before ? 'end' : 'start' }, `Goal: ${goal}${found === null ? ' (not met)' : ''}`));
  for (const id of LINES)
    art.append(svg('polyline', { points: lines[id].map((v, s) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`).join(' '), fill: 'none', stroke: lookOf(id)[1], 'stroke-width': 2, 'stroke-linejoin': 'round', ...(id === 'index' ? { 'stroke-dasharray': '1 5', 'stroke-linecap': 'round' } : {}) }));
  if (end < Infinity) art.append(svg('circle', { cx: x(end), cy: y(1), r: 4, fill: '#ffffff', stroke: '#131a24', 'stroke-width': 2 }));
  const cross = svg('line', { id: 'cross', x1: 0, x2: 0, y1: top, y2: h - bottom, stroke: '#8a96a2', visibility: 'hidden' });
  art.append(cross);
  view.replaceChildren(art, tip);
  point(hovered);
}

/** Shows the numbers of one spin (null: none). */
function point(spin) {
  hovered = spin === null ? null : Math.min(scale.last, Math.max(0, Math.round(spin)));
  const cross = byId('cross');
  tip.hidden = hovered === null;
  cross.setAttribute('visibility', hovered === null ? 'hidden' : 'visible');
  if (hovered === null) return;
  const px = scale.x(hovered);
  cross.setAttribute('x1', px);
  cross.setAttribute('x2', px);
  const rows = LINES.map((id) => {
    const key = el('span', { className: 'key' });
    key.style.background = lookOf(id)[1];
    return el('li', {}, key, el('b', { textContent: percent(shown.lines[id][hovered]) }), lookOf(id)[0]);
  });
  tip.replaceChildren(`Spin ${hovered}, ${hours(hovered)}`, el('ul', {}, ...rows));
  const after = px + 12 + tip.offsetWidth < view.clientWidth;
  tip.style.left = `${after ? px + 12 : Math.max(0, px - 12 - tip.offsetWidth)}px`;
}
const spinAt = (e) => ((e.clientX - view.getBoundingClientRect().left - scale.left) / scale.inner) * scale.spins;
view.onpointermove = view.onpointerdown = (e) => point(spinAt(e));
view.onpointerleave = () => point(null);
view.onblur = () => point(null);
view.onkeydown = (e) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!by) return;
  e.preventDefault();
  point((hovered ?? 0) + by * (e.shiftKey ? 1 : 10));
};

// ---------- The choices ----------

const weight = (title) => ({ title, first: 1, min: 0.25, max: 5, step: 0.25, unit: 'x', own: true });
const CHOICES = {
  goal: { title: 'Goal: the whole planet in', first: 240, min: 60, max: 960, step: 10, unit: ' spins', own: true },
  air: weight('Work for the Atmosphere (1 = Plasmodia)'),
  soil: weight('Work for the Soil'),
  water: weight('Work for the Water'),
  heat: weight('Work for the Temperature'),
  life: weight('Work for the Biomass'),
  speed: { title: 'Speed', first: 'found', options: { found: 'The one that meets the goal', today: "Today's (1), to compare" } },
  station: { title: 'Size the station grows to', first: 'large', options: Object.fromEntries(Object.entries(STATIONS).map(([id, s]) => [id, s.name])) },
  growth: { title: 'How quickly it grows', first: 100, min: 50, max: 200, step: 10, unit: '%' },
  ground: { title: 'Thermal Siphons stand on', first: 'warm', options: { warm: 'The warmest ground', mild: 'Mild ground', cold: 'Cold ground' } },
  landings: { title: 'Places Seeders have sowed from', first: 1, min: 1, max: 6, step: 1 },
};
byId('legend').append(...LINES.map((id) => nameOf(el('li'), id)));
byId('goal').append(el('span', { textContent: CHOICES.goal.title }), slider('goal'));
makeTable();
const choices = makeChoices({
  title: 'Pace',
  folder: 'previews/pace',
  choices: CHOICES,
  changed: (now) => {
    for (const f of sliders) f(now);
    shown = work(now);
    byId('answer').textContent = answer();
    table();
    draw();
  },
  also: () => ['', `Result: ${answer()}`, `100% at spin: ${PARTS.map((p) => `${LOOK[p][0]} ${shown.done[p] ?? 'never'}`).join(', ')}.`],
});
new ResizeObserver(() => shown && draw()).observe(view);
