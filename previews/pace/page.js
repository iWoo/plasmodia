// Pace: a forecast of how long a planet takes to restore, from how hard each part is. The speed (how much every restoring
// building does) only changes when asked to fit the goal.

import { el, makeChoices } from './choices.js';
import { FASTEST, PARTS, SLOWEST, simulate, speedFor } from './model.js';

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

const CONDITIONS = PARTS.filter((p) => p !== 'life');

/** What's shown now, and how it was before the last change (faint lines): made again after each. */
let shown = null;
let before = null;
/** Whether the last change is over (a whole drag of a slider counts as one). */
let settled = true;
document.addEventListener('change', () => (settled = true));
document.addEventListener('click', (e) => (settled ||= e.target.closest('button') !== null));

const setupOf = (now) => ({
  weights: Object.fromEntries(PARTS.map((p) => [p, now[p]])),
  station: { ...STATIONS[now.station], every: STATIONS.large.every / (now.growth / 100), tierEvery: STATIONS.large.tierEvery / (now.growth / 100) },
  warmth: WARMTH[now.ground],
  landings: now.landings,
});

function work(now) {
  const setup = { ...setupOf(now), speed: now.speed, most: LONGEST };
  const run = simulate(setup);
  run.lines.index = run.lines.air.map((_, s) => PARTS.reduce((sum, p) => sum + run.lines[p][s], 0) / PARTS.length);
  const saved = Object.fromEntries(PARTS.map((p) => [p, run.end - simulate({ ...setup, weights: { ...setup.weights, [p]: setup.weights[p] / 2 } }).end]));
  return { goal: now.goal, speed: now.speed, saved, ...run };
}

// ---------- The answer and the table ----------

/** How far from the goal (spins; within 1% counts as on it). */
const off = () => (Math.abs(shown.end - shown.goal) <= Math.max(1, shown.goal / 100) ? 0 : shown.end - shown.goal);

function answer() {
  const { goal, end } = shown;
  if (end === Infinity) return `Not done after ${LONGEST} spins. The goal is ${goal}.`;
  const by = off();
  return `The whole planet takes ${end} spins, ${hours(end)} of play: ${by ? `${Math.abs(by)} spins ${by > 0 ? 'over' : 'under'} the goal` : 'on the goal'}.`;
}

function showFit(note) {
  fit.disabled = off() === 0;
  byId('fit-note').textContent = note ?? `Speed ${shown.speed}: how much every restoring building does. "Fit to the goal" changes only this, for all parts alike.`;
}

const fit = el('button', { type: 'button', textContent: 'Fit to the goal' });
fit.onclick = () => {
  const speed = speedFor(shown.goal, setupOf(choices.now));
  if (speed === null) showFit(`${shown.goal} spins can't be met at any speed: this station grows, and learns, too slowly for it.`);
  else choices.set('speed', speed);
};

/** The table's rows, made once (so a slider isn't replaced while it's being dragged): what to fill in, by line. */
const cells = {};
function makeTable() {
  const heads = [['Difficulty', 'work'], [''], ['Half recovered, spin', 'half'], ['100%, spin'], ['Real time', 'time'], ['Saved if half as hard']];
  const row = (id) => {
    const c = (cells[id] = { half: el('td', { className: 'half' }), at: el('td'), time: el('td', { className: 'time' }), saved: el('td') });
    const work = el('td', { className: 'work' });
    if (id !== 'index') work.append(slider(id));
    return el('tr', {}, work, nameOf(el('th', { scope: 'row' }), id), c.half, c.at, c.time, c.saved);
  };
  const part = (textContent) => el('tr', { className: 'part' }, el('th', { colSpan: 6, scope: 'colgroup', textContent }));
  const rows = [part('Conditions (abiotic)'), ...CONDITIONS.map(row), part('Life (biotic)'), row('life'), part('Together'), row('index')];
  byId('table').append(el('table', {}, el('thead', {}, el('tr', {}, ...heads.map(([textContent, className = '']) => el('th', { scope: 'col', className, textContent })))), el('tbody', {}, ...rows)));
}

function table() {
  const { lines, saved } = shown;
  const most = Math.max(...Object.values(saved).filter(Number.isFinite), 0);
  for (const id of LINES) {
    const c = cells[id];
    const half = lines[id].findIndex((x) => x >= 0.5);
    const at = doneAt(shown, id);
    const by = before ? at - doneAt(before, id) : 0;
    const less = saved[id];
    c.half.textContent = half < 0 ? '–' : half;
    c.at.replaceChildren(at < Infinity ? `${at}` : '–', ...(by && Number.isFinite(by) ? [el('small', { textContent: `${by > 0 ? '+' : '−'}${Math.abs(by)}` })] : []));
    c.time.textContent = at < Infinity ? hours(at) : '–';
    c.saved.textContent = Number.isFinite(less) ? Math.max(0, less) : '';
    c.saved.className = less > 0 && less === most ? 'most' : '';
  }
}

const doneAt = (run, id) => (id === 'index' ? run.end : (run.done[id] ?? Infinity));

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
  const { lines, goal, end } = shown;
  const w = view.clientWidth;
  const h = view.clientHeight;
  const [left, right, top, bottom] = [42, 14, 22, 26];
  const last = Math.max(lines.index.length - 1, before ? before.lines.index.length - 1 : 0, goal) * 1.02;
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
  const leftOf = x(goal) > w - 110;
  art.append(svg('line', { x1: x(goal), x2: x(goal), y1: top - 6, y2: h - bottom, stroke: '#ffb050', 'stroke-dasharray': '4 4' }));
  art.append(svg('text', { class: 'goal', x: x(goal) + (leftOf ? -6 : 6), y: 13, 'text-anchor': leftOf ? 'end' : 'start' }, `Goal: ${goal}`));
  const line = (id, run, faint) =>
    svg('polyline', {
      points: run.lines[id].map((v, s) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`).join(' '),
      fill: 'none',
      stroke: lookOf(id)[1],
      'stroke-width': faint ? 1.5 : 2,
      'stroke-linejoin': 'round',
      ...(faint ? { opacity: 0.35 } : {}),
      ...(id === 'index' ? { 'stroke-dasharray': '1 5', 'stroke-linecap': 'round' } : {}),
    });
  if (before) for (const id of LINES) art.append(line(id, before, true));
  for (const id of LINES) art.append(line(id, shown, false));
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

const PLANET = { group: 'Planet settings', own: true };
const PLAYER = { group: 'Pretend player (preview only)' };
const hard = (title) => ({ ...PLANET, title, first: 1, min: 0.25, max: 5, step: 0.25, unit: 'x' });
const CHOICES = {
  goal: { ...PLANET, title: 'Goal: the whole planet in', first: 240, min: 60, max: 960, step: 10, unit: ' spins' },
  air: hard('Difficulty of the Atmosphere (1x: Plasmodia; more is harder)'),
  soil: hard('Difficulty of the Soil'),
  water: hard('Difficulty of the Water'),
  heat: hard('Difficulty of the Temperature'),
  life: hard('Difficulty of the Biomass'),
  speed: { ...PLANET, title: 'Speed', first: 1.178, min: SLOWEST, max: FASTEST },
  station: { ...PLAYER, title: 'Size the station grows to', first: 'large', options: Object.fromEntries(Object.entries(STATIONS).map(([id, s]) => [id, s.name])) },
  growth: { ...PLAYER, title: 'How quickly it grows', first: 100, min: 50, max: 200, step: 10, unit: '%' },
  ground: { ...PLAYER, title: 'Thermal Siphons stand on', first: 'warm', options: { warm: 'The warmest ground', mild: 'Mild ground', cold: 'Cold ground' } },
  landings: { ...PLAYER, title: 'Places Seeders have sowed from', first: 1, min: 1, max: 6, step: 1 },
};
byId('legend').append(...LINES.map((id) => nameOf(el('li'), id)), el('li', { textContent: 'Faint: before your last change' }));
byId('goal').append(el('span', { textContent: CHOICES.goal.title }), slider('goal'), fit);
makeTable();
const choices = makeChoices({
  title: 'Pace',
  folder: 'previews/pace',
  choices: CHOICES,
  changed: (now) => {
    for (const f of sliders) f(now);
    if (settled) before = shown;
    // (Opening the page isn't a change.)
    settled = shown === null;
    shown = work(now);
    byId('answer').textContent = answer();
    showFit();
    table();
    draw();
  },
  also: () => ['', `Result: ${answer()}`, `100% at spin: ${PARTS.map((p) => `${LOOK[p][0]} ${shown.done[p] ?? 'never'}`).join(', ')}.`],
});
new ResizeObserver(() => shown && draw()).observe(view);
