// The Cortex: every building type has a board of chip slots on one side of a column aboard the orbiter; a jog wheel turns it.
// (The first ideas, with a clothes rack and other motions, are kept in first/.)

import { chipPicture, designPicture, slotPicture } from './art.js';
import { DESIGNS } from './designs.js';
import { drawBay, drawOutside, drawWindow } from './ship.js';
import { listen, MOMENTS, MUSIC, play, prepare, ROOMS, scene, useTrack, WALLS } from './sounds.js';
import { WORDS } from './words.js';

// ---------- What there is ----------

/** Families of chips: one shape and one colour each. */
const FAMILIES = {
  output: { shape: 'square', colour: '#38f0b0' },
  armour: { shape: 'square', colour: '#5c9cff' },
  saving: { shape: 'square', colour: '#c0f048' },
  climate: { shape: 'square', colour: '#ff9440' },
  core: { shape: 'hex', colour: '#ff5468' },
  lens: { shape: 'round', colour: '#40d8ff' },
  crystal: { shape: 'diamond', colour: '#e070ff' },
  twin: { shape: 'long', colour: '#ffd24a' },
};
/** What each kind does, as shares. The special ones are made up for this page. `strength`: the number on its corner. */
const CHIPS = {
  cluster: { family: 'output', strength: 32, does: { output: 0.32 } },
  learning: { family: 'output', strength: 40, does: { output: 0.4 } },
  armoured: { family: 'armour', strength: 100, does: { hp: 1, output: -0.2 } },
  efficient: { family: 'saving', strength: 30, does: { upkeep: -0.3, output: -0.1 } },
  insulated: { family: 'climate', strength: 10, does: { upkeep: -0.1, cold: true } },
  heatshield: { family: 'climate', strength: 10, does: { upkeep: -0.1, heat: true } },
  core: { family: 'core', does: { output: 1, upkeep: 0.5 } },
  lens: { family: 'lens', does: { range: 0.3, output: 0.2 } },
  crystal: { family: 'crystal', does: { output: 0.6, hp: -0.25 } },
  twin: { family: 'twin', strength: 40, does: { upkeep: -0.4, storage: 0.5 } },
};
const KINDS = Object.keys(CHIPS);
/** Every slot has the same grey border, whatever its shape: only the chips are coloured. */
const EDGE = { open: '#3a4656', locked: '#2c3844' };
const shapeOf = (kind) => FAMILIES[CHIPS[kind].family].shape;
const pictureOf = (kind, design = look.design) => {
  const { shape, colour } = FAMILIES[CHIPS[kind].family];
  return DESIGNS[design].draw ? designPicture(shape, colour, design, kind) : chipPicture(shape, colour, WORDS[look.language].initials[kind], CHIPS[kind].strength ?? '');
};

// Slots, five across: s square, h hexagon, o round, d diamond, L- long (two wide). `open`: how many square ones are open.
const LETTERS = { s: 'square', h: 'hex', o: 'round', d: 'diamond', L: 'long' };
const ALL = [
  { id: 'solar', art: 'solar-panel', open: 9, rows: ['ssoss', 'sssss', 'L-hss', 'sssss', 'ossso', 'sssss'], fitted: { 0: 'cluster', 1: 'learning', 3: 'efficient' } },
  { id: 'mine', art: 'mine', open: 7, rows: ['sdsds', 'sssss', 'shsL-', 'sssss', 'sssss', 'sdsds'], fitted: { 0: 'cluster', 2: 'armoured' } },
  { id: 'water', art: 'water-generator', open: 8, rows: ['sosos', 'sssss', 'sL-ss', 'ssdss', 'sssss', 'sosos'], fitted: { 0: 'insulated', 5: 'learning' } },
  { id: 'bio', art: 'bio-generator', open: 4, rows: ['sshss', 'sssss', 'L-sL-', 'ssoss', 'sssss', 'sssss'], fitted: { 0: 'cluster' } },
  { id: 'salvager', art: 'salvager', open: 3, rows: ['dsssd', 'sssss', 'ssoss', 'sL-ss', 'sssss', 'dsssd'], fitted: { 1: 'armoured' } },
  { id: 'geo', art: 'geothermal-generator', open: 5, rows: ['shshs', 'sssss', 'dsssd', 'ssoss', 'sssss', 'shshs'], fitted: { 0: 'heatshield', 2: 'learning' } },
  { id: 'lab', art: 'research-lab', open: 3, rows: ['L-sL-', 'sssss', 'ssdss', 'sssss', 'L-sL-', 'sssss'], fitted: { 2: 'efficient' } },
  { id: 'climate', art: 'climate-regulator', open: 4, rows: ['ossso', 'sssss', 'ssoss', 'sssss', 'ossso', 'sssss'], fitted: { 1: 'efficient' } },
  { id: 'battery', art: 'battery-bank', open: 3, rows: ['sL-ss', 'sssss', 'ssL-s', 'sssss', 'sssss', 'sssss'], fitted: { 0: 'armoured' } },
  { id: 'depot', art: 'metal-depot', open: 3, rows: ['sL-ss', 'sssss', 'ssL-s', 'sssss', 'sssss', 'sssss'], fitted: {} },
  { id: 'tank', art: 'water-tank', open: 3, rows: ['sL-ss', 'sssss', 'ssL-s', 'sssss', 'sssss', 'sssss'], fitted: { 0: 'insulated' } },
  { id: 'silo', art: 'food-silo', open: 3, rows: ['sL-ss', 'sssss', 'ssL-s', 'sssss', 'sssss', 'sssss'], fitted: {} },
];
let BUILDINGS = ALL.slice(0, 6);
let COUNT = 6;
/** What's fitted: "solar:0:1" -> a kind. */
const fitted = new Map(ALL.flatMap((b) => Object.entries(b.fitted).map(([n, kind]) => [`${b.id}:${Math.floor(n / 5)}:${n % 5}`, kind])));
/** Every chip not fitted, one by one: there's no limit to how many. */
const store = [];
const addChips = (n) => {
  for (let i = 0; i < n; i++) store.push(KINDS[store.length < 10 && n === 24 ? i % 10 : Math.floor(Math.random() ** 1.4 * KINDS.length)]);
  store.sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b));
};
addChips(24);

// (The user's choices, 2026-12-27: see docs/plans/cortex.md.)
const look = { design: 'molecules', sides: 8, rows: 4, language: 'en', openAll: false, stack: 'all', seconds: 0.3, overshoot: 14, turn: 'glass', turnLoud: 0.75, snap: 'clunk', snapLoud: 0.5, fit: 'synapse', fitLoud: 0.8, remove: 'fade', removeLoud: 0.8, room: 'thinking', roomLoud: 0.3, music: 'pads', musicLoud: 0.6, walls: 'hull' };
/** The page's first settings, to say which ones were changed. */
const FIRST = { ...look };
const names = (list) => Object.fromEntries(Object.entries(list).map(([id, s]) => [id, s.name]));
/** A sound's two choices: which one (`loud`: the name of its volume), and how loud. */
const sound = (id, title, list) => [[id, { title, options: names(list), loud: `${id}Loud` }], [`${id}Loud`, { title: `${title}, volume`, range: [0, 1, 0.05], unit: '', part: true }]];
/** The choices to copy for Claude, and to keep when the page reloads. (Not the ones only for looking: language, opened slots.) */
const CHOICES = {
  design: { title: 'Chip design', options: Object.fromEntries(Object.entries(DESIGNS).map(([id, d]) => [id, d.name])) },
  sides: { title: 'Sides (buildings)', options: { 6: '6', 8: '8', 12: '12' } },
  seconds: { title: 'Time to turn', range: [0.3, 1.5, 0.1], unit: ' s' },
  overshoot: { title: 'Overshoot', range: [0, 30, 1], unit: '% of a side' },
  rows: { title: 'Rows of slots', options: { 2: '2', 4: '4 (about 20 slots)', 6: '6 (about 30)' } },
  stack: { title: 'Same chip twice', options: { once: 'Counts once (today)', half: 'Each one half as much', all: 'Adds up' } },
  ...Object.fromEntries(Object.entries(MOMENTS).flatMap(([id, m]) => sound(id, `Sound: ${m.title.toLowerCase()}`, m.sounds))),
  ...Object.fromEntries([...sound('room', 'Background in the Cortex', ROOMS), ...sound('music', 'Music', MUSIC)]),
  walls: { title: 'Music heard from the Cortex', options: names(WALLS) },
};
const KEPT = 'plasmodia.preview.chipColumn';
try {
  const saved = JSON.parse(localStorage.getItem(KEPT) ?? '{}') ?? {};
  for (const [key, c] of Object.entries(CHOICES)) {
    const v = saved[key];
    if (typeof v === typeof look[key] && (c.options ? Object.hasOwn(c.options, v) : v >= c.range[0] && v <= c.range[1])) look[key] = v;
  }
} catch {
  // (Nothing kept, or it can't be read: the first settings.)
}
const w = (key) => WORDS[look.language][key];

// ---------- Sizes ----------

const CELL = 48;
const GAP = 14;
const PITCH = CELL + GAP;
/** The circuit lines are drawn at half size, so each of their pixels is two of the screen's. */
const HEADER = 46;
const ROW = PITCH / 2;
/** The board's top: what the chips add up to, over the building's name and picture. (As in styles.css.) */
const boardHeight = () => 222 + look.rows * PITCH;
/** The column goes on past the boards, above and below, out of sight. */
const TOP = 22;

const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// ---------- The page ----------

const space = el('canvas', { id: 'space', height: 28 });
const shipName = el('b');
const roomName = el('span');
const leave = el('button', { type: 'button', onclick: () => goOutside() });
const bay = el('canvas', { id: 'bay' });
const column = el('div', { id: 'column' });
const stage = el('div', { id: 'stage' }, bay, column, el('div', { id: 'dark' }));
const jog = el('canvas', { id: 'jog', width: 148, height: 18, tabIndex: 0 });
jog.setAttribute('role', 'slider');
/** The buildings either side, sliding along as the column turns: five in view, and one waiting at each end. */
const AROUND = [-3, -2, -1, 0, 1, 2, 3];
const jumpRow = el('div', {}, ...AROUND.map((by) => el('button', { type: 'button', tabIndex: Math.abs(by) > 2 ? -1 : 0, onclick: () => by && turnBy(by) }, el('img', { alt: '' }))));
const jumps = el('div', { id: 'jumps' }, jumpRow, el('i'));
const says = el('div', { id: 'says' });
says.setAttribute('role', 'status');
const storeName = el('div', { id: 'store-name' });
const strip = el('div', { id: 'store' });
const arrow = (text, by, label) => {
  const b = el('button', { type: 'button', textContent: text, onclick: () => turnBy(by) });
  b.setAttribute('aria-label', label);
  return b;
};
/** The store's arrows: each only there while there's more that way. */
const scroller = (text, way, label) => {
  const b = el('button', { type: 'button', className: way < 0 ? 'left' : 'right', textContent: text, onclick: () => strip.scrollBy({ left: way * strip.clientWidth * 0.7, behavior: 'smooth' }) });
  b.setAttribute('aria-label', label);
  return b;
};
const [backward, forward] = [scroller('‹', -1, 'Earlier chips'), scroller('›', 1, 'More chips')];
const storeRow = el('div', { id: 'store-row' }, strip, backward, forward);
function showArrows() {
  const left = strip.scrollLeft > 2;
  const right = strip.scrollLeft < strip.scrollWidth - strip.clientWidth - 2;
  backward.hidden = !left;
  forward.hidden = !right;
  strip.classList.toggle('more-left', left);
  strip.classList.toggle('more-right', right);
}
strip.addEventListener('scroll', showArrows, { passive: true });
const inner = el('div', { id: 'inside' },
  el('div', { id: 'top' }, space, el('div', { id: 'top-words' }, el('div', {}, shipName, roomName), leave)),
  stage, storeName, storeRow, el('div', { id: 'wheel' }, arrow('◀', -1, 'Previous building'), jog, arrow('▶', 1, 'Next building')), says, jumps);
const sky = el('canvas', { id: 'sky' });
const enter = el('button', { type: 'button', id: 'enter', onclick: () => goInside() });
const ship = el('div', { id: 'ship' }, el('img', { src: './art/orbiter.png', alt: '', draggable: false }), el('i'));
const outside = el('div', { id: 'outside' }, sky, ship, enter);
document.getElementById('window').append(inner, outside);
inner.inert = true;

let boards = [];
let picked = null;
let front = 0;

function build() {
  BUILDINGS = ALL.slice(0, look.sides);
  COUNT = look.sides;
  pos = Math.round(pos) % COUNT;
  const height = boardHeight();
  stage.style.height = `${height + TOP * 2}px`;
  boards = BUILDINGS.map((b) => {
    const icon = new Image();
    icon.src = `./art/${b.art}.png`;
    const lines = el('canvas', { width: 148, height: HEADER + look.rows * ROW });
    const pulses = el('canvas', { width: lines.width, height: lines.height });
    for (const c of [lines, pulses]) Object.assign(c.style, { width: `${c.width * 2}px`, height: `${c.height * 2}px` });
    const slotsBox = el('div', { className: 'slots' });
    const title = el('h3');
    const tally = el('div', { className: 'tally' });
    const shade = el('div', { className: 'shade' });
    const root = el('div', { className: 'board' }, el('div', { className: 'back' }), tally, title, lines, pulses, slotsBox, shade);
    Object.assign(root.style, { top: `${TOP}px`, height: `${height}px` });
    let squares = 0;
    const slots = [];
    b.rows.slice(0, look.rows).forEach((letters, row) =>
      [...letters].forEach((letter, col) => {
        const shape = LETTERS[letter];
        if (!shape) return;
        const wide = shape === 'long' ? CELL * 2 + GAP : CELL;
        const open = shape === 'square' ? squares++ < b.open : false;
        const button = el('button', { type: 'button', className: 'slot' });
        Object.assign(button.style, { left: `${col * PITCH}px`, top: `${row * PITCH}px`, width: `${wide}px` });
        const slot = { key: `${b.id}:${row}:${col}`, shape, row, col, wide, open, button };
        slot.path = pathOf(slot);
        button.onclick = () => tapSlot(slot);
        button.onpointerdown = (e) => fitted.has(slot.key) && startDrag(e, fitted.get(slot.key), slot);
        slots.push(slot);
        slotsBox.append(button);
      }),
    );
    const board = { ...b, root, title, lines, pulses, slotsBox, tally, shade, slots, icon };
    icon.onload = () => drawLines(board);
    return board;
  });
  column.replaceChildren(...boards.map((b) => b.root));
  refresh();
  place();
  sizeUp();
}

/** The drawings behind and above the column follow the window's width. */
function sizeUp() {
  const wide = Math.ceil(stage.clientWidth / 2);
  bay.width = space.width = wide;
  bay.height = Math.ceil(stage.clientHeight / 2);
  drawBay(bay);
  sky.width = wide;
  sky.height = Math.ceil(outside.clientHeight / 2);
  drawOutside(sky);
}
window.addEventListener('resize', () => { sizeUp(); showArrows(); });

const isOpen = (slot) => slot.open || look.openAll;

/** Shows what's fitted, open and picked, in the chosen language. */
function refresh() {
  document.documentElement.lang = look.language;
  shipName.textContent = w('ship');
  roomName.textContent = w('column');
  leave.textContent = w('leave');
  enter.textContent = w('enter');
  boards.forEach((b) => {
    b.title.textContent = w(b.id);
    for (const s of b.slots) {
      const kind = fitted.get(s.key);
      const open = isOpen(s);
      const fits = picked && open && shapeOf(picked) === s.shape;
      s.button.className = `slot${kind ? ' fitted' : ''}${open ? '' : ' locked'}${picked ? (fits ? ' fits' : ' nofit') : ''}`;
      s.button.style.backgroundImage = `url(${slotPicture(s.shape, open ? '#16202a' : '#0a1012', open ? EDGE.open : EDGE.locked)})`;
      s.button.setAttribute('aria-label', kind ? w(kind)[0] : open ? w('empty') : s.shape === 'square' ? w('locked') : `${w('special')}: ${w('na')}`);
      s.button.replaceChildren(...(kind ? [el('img', { src: pictureOf(kind), alt: '', draggable: false })] : open ? [] : s.shape === 'square' ? [el('span', { className: 'lock' })] : [w('na')]));
    }
    drawLines(b);
    tallyUp(b);
  });
  storeName.textContent = `${w('store')}${look.language === 'fr' ? '\u00a0' : ''}: ${store.length}`;
  const at = strip.scrollLeft;
  strip.replaceChildren(
    ...store.map((kind, i) => {
      // (The picked one: the first of its kind, as they're all alike.)
      const button = el('button', { type: 'button', className: kind === picked && store.indexOf(kind) === i ? 'on' : '', title: w(kind)[0] }, el('img', { src: pictureOf(kind), alt: w(kind)[0], draggable: false }));
      button.onpointerdown = (e) => startDrag(e, kind, null);
      button.onclick = () => {
        if (dropped) return;
        picked = picked === kind ? null : kind;
        say(picked && kind, picked && w('picked'));
        refresh();
      };
      return button;
    }),
  );
  strip.scrollLeft = at;
  showArrows();
  showJumps(true);
}

/** The line under the wheel: a chip (its name and what it does), and something about it. */
function say(kind, more) {
  says.replaceChildren(...(kind ? [el('b', { textContent: w(kind)[0] }), ` ${w(kind)[1]}. `] : []), more || (kind ? '' : w('hint')));
}

// ---------- Adding up ----------

function tallyUp(b) {
  const kinds = new Map();
  for (const s of b.slots) if (fitted.has(s.key)) kinds.set(fitted.get(s.key), (kinds.get(fitted.get(s.key)) ?? 0) + 1);
  const sum = {};
  for (const [kind, n] of kinds) {
    // Once; all of them; or each further one half as much as the one before.
    const times = look.stack === 'once' ? 1 : look.stack === 'all' ? n : 2 - 0.5 ** (n - 1);
    for (const [what, v] of Object.entries(CHIPS[kind].does)) sum[what] = v === true ? true : (sum[what] ?? 0) + v * times;
  }
  // (Upkeep can't go below a tenth, however many chips.)
  if (sum.upkeep) sum.upkeep = Math.max(-0.9, sum.upkeep);
  if (sum.output) sum.output = Math.max(-0.9, sum.output);
  const lines = ['output', 'upkeep', 'hp', 'storage', 'range', 'cold', 'heat'].filter((k) => sum[k]).map((k) => {
    const v = sum[k];
    const good = v === true || v > 0 !== (k === 'upkeep');
    const text = v === true ? w('yes') : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}${look.language === 'fr' ? '\u00a0' : ''}%`;
    return el('span', {}, w(k), el('em', { className: good ? 'good' : 'bad', textContent: text}));
  });
  b.tally.replaceChildren(el('b', { textContent: w('total') }), lines.length ? el('div', {}, ...lines) : w('none'));
}

// ---------- Circuit lines ----------

/** The building's picture: its middle, in line pixels. */
const ICON = { x: 74, y: 16, half: 17 };

/**
 * A slot's line, as corners from the slot to the building's picture. Lines run up the gaps between the columns, and
 * the slots beside a gap share one: the first column's to the picture's left side, the last's to its right, the rest from below.
 */
function pathOf(s) {
  const y = HEADER + s.row * ROW + 12;
  const left = s.col * 31;
  const right = left + s.wide / 2;
  const mid = (left + right) / 2;
  // Which gap it uses: x is the line's place in it.
  const lane = mid < 25 ? 26 : mid > 123 ? 122 : mid < 50 ? 57 : mid > 98 ? 91 : mid < 74 || (mid === 74 && s.row % 2) ? 60 : 88;
  const start = lane > left && lane < right ? [[lane, y - 12]] : lane <= left ? [[left, y], [lane + 2, y], [lane, y - 2]] : [[right - 1, y], [lane - 2, y], [lane, y - 2]];
  if (lane === 26) return [...start, [26, ICON.y + 6], [32, ICON.y], [ICON.x - ICON.half, ICON.y]];
  if (lane === 122) return [...start, [122, ICON.y + 6], [116, ICON.y], [ICON.x + ICON.half, ICON.y]];
  const pin = { 57: 63, 60: 68, 88: 80, 91: 85 }[lane];
  return [...start, [lane, HEADER - 4], [pin, HEADER - 4 - Math.abs(pin - lane)], [pin, ICON.y + ICON.half]];
}

/** Every pixel along a line. */
function pixelsOf(path) {
  const out = [];
  for (let i = 1; i < path.length; i++) {
    const [[x0, y0], [x1, y1]] = [path[i - 1], path[i]];
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = i > 1 ? 1 : 0; k <= n; k++) out.push([Math.round(x0 + ((x1 - x0) * k) / (n || 1)), Math.round(y0 + ((y1 - y0) * k) / (n || 1))]);
  }
  return out;
}

function drawLines(b) {
  const g = b.lines.getContext('2d');
  g.clearRect(0, 0, b.lines.width, b.lines.height);
  // (First every line dark, then the ones in use lit over them.)
  for (const lit of [false, true])
    for (const s of b.slots) {
      const on = fitted.has(s.key);
      if (lit && !on) continue;
      s.pixels ??= pixelsOf(s.path);
      g.fillStyle = lit ? '#2aa0b0' : '#24443a';
      for (const [x, y] of s.pixels) g.fillRect(x, y, 1, 1);
      // A solder point where it leaves the slot.
      const [x, y] = s.pixels[0];
      g.fillStyle = lit ? '#8af4ff' : '#3d6a56';
      g.fillRect(x - 1, y - 1, 2, 2);
    }
  // The building's socket, with its picture.
  g.fillStyle = '#0a1412';
  g.fillRect(ICON.x - 17, ICON.y - 16, 34, 33);
  g.strokeStyle = '#3d6a56';
  g.strokeRect(ICON.x - 16.5, ICON.y - 15.5, 33, 32);
  if (b.icon.complete && b.icon.naturalWidth) g.drawImage(b.icon, ICON.x - 16, ICON.y - 15, 32, 31);
}

/** Bright dots running from the fitted chips up to the building. Only on the board in front, when it stands still. */
function drawPulses(now) {
  const b = boards[front];
  const g = b.pulses.getContext('2d');
  g.clearRect(0, 0, b.pulses.width, b.pulses.height);
  if (moving) return;
  for (const s of b.slots) {
    if (!fitted.has(s.key)) continue;
    const at = Math.floor(now / 22 + s.row * 37 + s.col * 61) % (s.pixels.length + 50);
    for (let k = 0; k < 3; k++) {
      const p = s.pixels[at - k];
      if (!p) continue;
      g.fillStyle = ['#ffffff', '#a0f8ff', '#50d0e0'][k];
      g.fillRect(p[0], p[1], 1, 1);
    }
  }
}

// ---------- Turning ----------

/** Which building is in front: 0, 1, 2 ... with parts of a turn between, and no end either way. */
let pos = 0;
let moving = null;
const around = (d) => ((((d + COUNT / 2) % COUNT) + COUNT) % COUNT) - COUNT / 2;

let jumpsAt = null;
/** The small pictures: which buildings they are, and how far they've slid. */
function showJumps(anew) {
  if (anew || jumpsAt !== front) {
    jumpsAt = front;
    AROUND.forEach((by, k) => {
      const b = BUILDINGS[(((front + by) % COUNT) + COUNT) % COUNT];
      const button = jumpRow.children[k];
      const src = `./art/${b.art}.png`;
      if (button.firstChild.getAttribute('src') !== src) button.firstChild.src = src;
      button.title = w(b.id);
      button.setAttribute('aria-label', w(b.id));
    });
  }
  const part = pos - Math.round(pos);
  jumpRow.style.transform = `translateX(${-part * 44}px)`;
  AROUND.forEach((by, k) => (jumpRow.children[k].style.opacity = String(clamp01(1 - 0.32 * Math.abs(by - part)))));
}

let heard = 0;
function place() {
  const step = 360 / COUNT;
  const depth = 160 / Math.tan(Math.PI / COUNT);
  front = ((Math.round(pos) % COUNT) + COUNT) % COUNT;
  // (A light tick for every side that goes past.)
  if (Math.round(pos) !== heard) {
    heard = Math.round(pos);
    if (moving) hear('turn');
  }
  boards.forEach((b, i) => {
    const d = around(i - pos);
    const turned = d * step;
    const hidden = Math.abs(turned) > 84;
    b.root.style.visibility = hidden ? 'hidden' : '';
    b.root.inert = i !== front || !!moving;
    if (hidden) return;
    b.root.style.transform = `translateZ(${-depth}px) rotateY(${turned}deg) translateZ(${depth}px)`;
    // What its chips add up to shows only in front. (Going a little too far doesn't hide it.)
    b.tally.style.opacity = String(clamp01((0.5 - Math.abs(d)) * 5));
    // Lit from the front: sides darken as they turn away.
    b.shade.style.opacity = String(Math.min(0.8, Math.abs(turned) / 75));
  });
  drawJog();
  showJumps();
  jog.setAttribute('aria-valuenow', front + 1);
  jog.setAttribute('aria-valuemin', 1);
  jog.setAttribute('aria-valuemax', COUNT);
  jog.setAttribute('aria-valuetext', w(BUILDINGS[front].id));
}

/** One building is this much of the wheel (screen pixels): the ridges move exactly with the finger. */
const WHEEL_STEP = 90;
function drawJog() {
  const g = jog.getContext('2d');
  const [W, H] = [jog.width, jog.height];
  const r = W / 2;
  g.fillStyle = '#0a0e13';
  g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x++) {
    const c = Math.sqrt(Math.max(0, 1 - ((x + 0.5 - r) / r) ** 2));
    g.fillStyle = `rgb(${20 + 34 * c}, ${26 + 42 * c}, ${34 + 52 * c})`;
    g.fillRect(x, 2, 1, H - 4);
  }
  const per = 6;
  const turned = (pos * WHEEL_STEP) / 2 / r;
  const between = WHEEL_STEP / 2 / r / per;
  const first = Math.ceil((turned - Math.PI / 2) / between);
  for (let k = first; k * between - turned < Math.PI / 2; k++) {
    const a = k * between - turned;
    const x = Math.floor(r + Math.sin(a) * r);
    const whole = k % per === 0;
    g.fillStyle = `rgba(0, 0, 0, ${0.75 * Math.cos(a)})`;
    g.fillRect(x, 2, whole ? 2 : 1, H - 4);
    g.fillStyle = whole ? `rgba(255, 176, 80, ${Math.cos(a)})` : `rgba(160, 190, 210, ${0.5 * Math.cos(a)})`;
    g.fillRect(x + 1, 2, 1, H - 4);
  }
  // The mark the chosen building's ridge stops at.
  g.fillStyle = '#40e8ff';
  g.fillRect(r - 1, 0, 3, 2);
  g.fillRect(r - 1, H - 2, 3, 2);
}

let frame = 0;
/** Turns to a side like a heavy thing on a spring: a little too far, then back into place. `speed`: sides a millisecond it already has. */
function goTo(target, speed = 0) {
  cancelAnimationFrame(frame);
  const away = pos - target;
  if (Math.abs(away) < 0.001 && !speed) return stop(target);
  const start = performance.now();
  // How far it goes past, as a share of the way there; the same few degrees however long the turn was.
  const past = Math.min(0.3, (look.overshoot / 100) / Math.max(1, Math.abs(away)));
  const damping = past > 0.001 ? -Math.log(past) / Math.hypot(Math.PI, Math.log(past)) : 1;
  const fast = 3.2 / look.seconds / Math.max(0.4, damping) / Math.sqrt(Math.max(1, Math.abs(away)));
  const swing = fast * Math.sqrt(Math.max(1e-6, 1 - damping ** 2));
  const v = speed * 1000;
  const b = (v + damping * fast * away) / swing;
  let landed = false;
  moving = { target };
  const step = (now) => {
    const s = Math.max(0, now - start) / 1000;
    const left = Math.exp(-damping * fast * s);
    const offset = left * (away * Math.cos(swing * s) + b * Math.sin(swing * s));
    pos = target + offset;
    // The clunk: when it first reaches its place.
    if (!landed && (Math.sign(offset) !== Math.sign(away) || Math.abs(offset) < 0.01)) {
      landed = true;
      heard = target;
      hear('snap');
    }
    if (landed && left * Math.hypot(away, b) < 0.002) return stop(target);
    place();
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
function stop(at) {
  moving = null;
  pos = heard = ((at % COUNT) + COUNT) % COUNT;
  place();
}
const turnBy = (n) => {
  goTo(Math.round(moving?.target ?? pos) + n);
  if (!picked) say();
};

/** A finger or the mouse turning it, on the wheel or on the board itself. */
function turnable(target, perBuilding, tapped) {
  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    cancelAnimationFrame(frame);
    const from = pos;
    const wasGoing = moving?.target;
    let turned = false;
    let last = { x: e.clientX, t: e.timeStamp };
    let speed = 0;
    const move = (m) => {
      if (m.pointerId !== e.pointerId) return;
      const dx = m.clientX - e.clientX;
      if (!turned && Math.abs(dx) < 6) return;
      turned = true;
      moving = { target: null };
      const dt = Math.max(1, m.timeStamp - last.t);
      speed = 0.6 * speed + 0.4 * (-(m.clientX - last.x) / perBuilding / dt);
      last = { x: m.clientX, t: m.timeStamp };
      pos = from - dx / perBuilding;
      place();
    };
    const end = (u) => {
      if (u.pointerId !== e.pointerId) return;
      for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.removeEventListener(name, f);
      if (!turned) {
        if (wasGoing != null) goTo(wasGoing);
        else if (u.type === 'pointerup') tapped?.(e);
        return;
      }
      ignoreClick();
      if (u.timeStamp - last.t > 80) speed = 0;
      // A flick carries it on, past several buildings if it's fast.
      goTo(Math.round(pos + Math.max(-3, Math.min(3, speed * 260))), speed);
    };
    for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.addEventListener(name, f);
  });
}
turnable(stage, 240);
turnable(jog, WHEEL_STEP, (e) => {
  const r = jog.getBoundingClientRect();
  turnBy(e.clientX < r.left + r.width / 2 ? -1 : 1);
});
jog.addEventListener('keydown', (e) => {
  const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (by) { e.preventDefault(); turnBy(by); }
});
// (The mouse's wheel turns it too: one building at a time.)
jog.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!moving) turnBy(Math.sign(e.deltaY || e.deltaX));
}, { passive: false });
// (And over the store it scrolls sideways.)
strip.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || strip.scrollWidth <= strip.clientWidth) return;
  e.preventDefault();
  strip.scrollLeft += e.deltaY;
}, { passive: false });

// ---------- Sound ----------

const hear = (event) => void play(event, look[event], look[`${event}Loud`]);
/** The background and the music, for where we are: outside the ship the music is clear, and in here it comes through the walls. */
const setScene = () => scene({ ...look, inside: outside.classList.contains('entered') });

// ---------- Into the orbiter and out again ----------

function goInside() {
  outside.classList.add('entered');
  inner.inert = false;
  setTimeout(() => hear('snap'), 620);
  setScene();
}
function goOutside() {
  outside.classList.remove('entered');
  inner.inert = true;
  setScene();
}

// ---------- Fitting chips ----------

let drag = null;
let dropped = false;
/** A drag just ended: the click the browser may send after it means nothing. */
function ignoreClick() {
  dropped = true;
  setTimeout(() => (dropped = false), 0);
}
let lastTap = { key: '', time: 0 };

function takeOut(slot) {
  store.push(fitted.get(slot.key));
  store.sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b));
  fitted.delete(slot.key);
}
/** Puts a chip in a slot: from the store, or from another slot. */
function fit(kind, slot, from) {
  if (!isOpen(slot) || shapeOf(kind) !== slot.shape) {
    shake(slot);
    if (!isOpen(slot)) sayLocked(slot);
    else says.replaceChildren(el('b', { textContent: w(kind)[0] }), ` ${w('wrong')}.`);
    return false;
  }
  if (from) fitted.delete(from.key);
  else store.splice(store.indexOf(kind), 1);
  if (fitted.has(slot.key)) takeOut(slot);
  fitted.set(slot.key, kind);
  picked = null;
  const again = look.stack === 'once' && boards[front].slots.some((s) => s !== slot && fitted.get(s.key) === kind);
  hear('fit');
  say(kind, again && w('counted'));
  return true;
}
function shake({ button }) {
  button.classList.remove('no');
  void button.offsetWidth;
  button.classList.add('no');
}
const colon = () => (look.language === 'fr' ? '\u00a0:' : ':');
const kindFor = (shape) => KINDS.find((k) => shapeOf(k) === shape);
function sayLocked(s) {
  if (s.shape === 'square') says.replaceChildren(el('b', { textContent: w('locked') }), ` ${w('later')}`);
  else says.replaceChildren(el('b', { textContent: `${w('special')} (${w('na')})` }), ` ${w('takes')}${colon()} ${w(kindFor(s.shape))[0]}. ${w('notOpen')}`);
}
function tapSlot(s) {
  if (dropped) return;
  const kind = fitted.get(s.key);
  const now = performance.now();
  const twice = lastTap.key === s.key && now - lastTap.time < 400;
  lastTap = { key: s.key, time: twice ? 0 : now };
  if (picked) {
    if (fit(picked, s)) refresh();
  } else if (kind && twice) {
    takeOut(s);
    hear('remove');
    say();
    refresh();
  } else if (kind) say(kind);
  else if (!isOpen(s)) sayLocked(s);
  else says.replaceChildren(el('b', { textContent: w('empty') }), s.shape === 'square' ? '' : ` ${w('takes')}${colon()} ${w(kindFor(s.shape))[0]}.`);
}

/** Dragging a chip: from the store (from: null) or out of a slot. Sideways in the store scrolls it instead. */
function startDrag(e, kind, from) {
  if (e.button !== 0) return;
  e.stopPropagation();
  drag = { kind, from };
  let ghost = null;
  let over = null;
  let scrolling = null;
  const slotAt = (m) => {
    const button = document.elementFromPoint(m.clientX, m.clientY)?.closest('.slot');
    return button && boards[front].slots.find((s) => s.button === button);
  };
  const move = (m) => {
    if (m.pointerId !== e.pointerId) return;
    if (scrolling !== null) return void (strip.scrollLeft = scrolling - (m.clientX - e.clientX));
    if (!ghost) {
      const [dx, dy] = [Math.abs(m.clientX - e.clientX), Math.abs(m.clientY - e.clientY)];
      if (Math.hypot(dx, dy) < 8) return;
      // (Fingers scroll the store by themselves: see touch-action in styles.css.)
      if (!from && dx > dy * 1.5) return void (scrolling = strip.scrollLeft);
      ghost = el('div', { id: 'ghost' }, el('img', { src: pictureOf(kind), alt: '' }));
      document.body.append(ghost);
      // (Shows where it fits, as when it's picked with a tap.)
      for (const s of boards[front].slots) s.button.classList.add(isOpen(s) && s.shape === shapeOf(kind) ? 'fits' : 'nofit');
    }
    Object.assign(ghost.style, { left: `${m.clientX}px`, top: `${m.clientY}px` });
    const now = slotAt(m);
    if (now !== over) {
      over?.button.classList.remove('over');
      if (now?.button.classList.contains('fits')) now.button.classList.add('over');
      over = now;
    }
  };
  const end = (u) => {
    if (u.pointerId !== e.pointerId) return;
    for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.removeEventListener(name, f);
    drag = null;
    if (scrolling !== null) return ignoreClick();
    if (!ghost) return;
    ghost.remove();
    ignoreClick();
    let refused = null;
    if (u.type === 'pointerup' && over !== from) {
      if (over) refused = fit(kind, over, from) ? null : over;
      else if (from) {
        // Dropped away from the slots: taken out.
        takeOut(from);
        hear('remove');
        say();
      }
    }
    refresh();
    if (refused) shake(refused);
  };
  for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.addEventListener(name, f);
}

// ---------- The chip designs, side by side ----------

const designs = document.getElementById('designs');
const quick = document.getElementById('quick');
function setDesign(id) {
  look.design = id;
  chosen();
  refresh();
  showDesigns();
}
function showDesigns() {
  quick.replaceChildren(el('span', { textContent: 'Chip design' }), ...Object.entries(DESIGNS).map(([id, d]) => el('button', { type: 'button', className: id === look.design ? 'on' : '', textContent: d.name, onclick: () => setDesign(id) })));
  designs.replaceChildren(...Object.entries(DESIGNS).map(([id, d]) =>
    el('section', { className: id === look.design ? 'on' : '' },
      el('div', { className: 'about' }, el('b', { textContent: d.name }), ` ${d.about}`),
      el('div', { className: 'chips' }, ...KINDS.map((kind) => el('img', { src: pictureOf(kind, id), alt: w(kind)[0], title: w(kind)[0] }))),
    ),
  ));
}
const grey = el('input', { type: 'checkbox', id: 'grey', onchange: () => document.body.classList.toggle('grey', grey.checked) });
document.getElementById('grey-line').append(grey, el('label', { htmlFor: 'grey', textContent: 'Without colour: can you still tell them apart?' }));

// ---------- What to try ----------

const nameOf = (key, v) => (CHOICES[key].options ? CHOICES[key].options[v] : `${v}${CHOICES[key].unit}`);
/** Every choice as text, saying what the changed ones were. */
const summary = () => {
  const text = (from, key, { loud }) => `${nameOf(key, from[key])}${loud && from[key] !== 'none' ? `, volume ${from[loud]}` : ''}`;
  const lines = Object.entries(CHOICES).filter(([, c]) => !c.part).map(([key, c]) => {
    const [now, first] = [text(look, key, c), text(FIRST, key, c)];
    return `- ${c.title}: ${now}${now === first ? '' : ` (changed, was ${first})`}`;
  });
  return ['Cortex (previews/chip-rack), my choices:', ...lines].join('\n');
};
const COPY = 'Copy my choices for Claude';
const copied = el('pre');
const copy = el('button', { type: 'button', id: 'copy', textContent: COPY, onclick: async () => {
  try {
    await navigator.clipboard.writeText(summary());
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = COPY), 1500);
  } catch {
    prompt('Copy this:', summary());
  }
} });
/** After any choice: shows the text to copy, and keeps the choices for next time. */
function chosen() {
  copied.textContent = summary();
  try {
    localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(Object.keys(CHOICES).map((key) => [key, look[key]]))));
  } catch {
    // (Private windows may refuse: the choices just aren't kept.)
  }
}

const choose = (title, key, options, after) => {
  const buttons = Object.entries(options).map(([value, text]) => {
    const v = /^\d+$/.test(value) ? Number(value) : value;
    const b = el('button', { type: 'button', textContent: text, onclick: () => {
      look[key] = v;
      buttons.forEach((x) => x.classList.toggle('on', x === b));
      chosen();
      after();
    } });
    b.classList.toggle('on', look[key] === v);
    return b;
  });
  return el('div', { className: 'line' }, el('span', { textContent: title }), ...buttons);
};
const pick = (key, after) => choose(CHOICES[key].title, key, CHOICES[key].options, after);
const slide = (key) => {
  const { title, range: [min, max, step], unit } = CHOICES[key];
  const shown = el('em', { textContent: `${look[key]}${unit}` });
  const input = el('input', { type: 'range', min, max, step, value: look[key], oninput: () => {
    look[key] = Number(input.value);
    shown.textContent = `${input.value}${unit}`;
    chosen();
  }, onchange: () => turnBy(1) });
  input.setAttribute('aria-label', title);
  return el('div', { className: 'line' }, el('span', { textContent: title }), input, shown);
};
/** A sound: which one, a button to hear it, and how loud. */
const chooseSound = (key, after) => {
  const { title, options, loud } = CHOICES[key];
  const event = key in MOMENTS;
  const select = el('select', { onchange: () => set(select.value) }, ...Object.entries(options).map(([id, name]) => el('option', { value: id, textContent: name })));
  select.value = look[key];
  select.setAttribute('aria-label', title);
  const set = (id) => {
    look[key] = select.value = id;
    chosen();
    if (event) hear(key);
    after?.(id);
    setScene();
  };
  const ids = Object.keys(options);
  const shown = el('em', { textContent: `${Math.round(look[loud] * 100)}%` });
  const volume = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: look[loud], oninput: () => {
    look[loud] = Number(volume.value);
    shown.textContent = `${Math.round(volume.value * 100)}%`;
    chosen();
    setScene();
  }, onchange: () => event && hear(key) });
  volume.setAttribute('aria-label', `${title}, volume`);
  const next = el('button', { type: 'button', textContent: 'Next', onclick: () => set(ids[(ids.indexOf(look[key]) + 1) % ids.length]) });
  const again = event ? [el('button', { type: 'button', textContent: '▶ Hear', onclick: () => hear(key) })] : [];
  if (event) for (const id of ids) prepare(key, id);
  return el('div', { className: 'line sound' }, el('span', { textContent: event ? MOMENTS[key].title : title }), select, next, ...again, el('div', { className: 'loud' }, volume, shown));
};
const file = el('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: () => {
  if (!file.files[0]) return;
  useTrack(file.files[0]);
  trackName.textContent = `Playing ${file.files[0].name}. It stays on this device.`;
} });
const trackName = el('em', { textContent: 'It stays on this device, and has to be chosen again after a reload.' });
const trackLine = el('div', { className: 'line' }, el('span'), el('button', { type: 'button', textContent: 'Choose an MP3', onclick: () => file.click() }), file, trackName);
trackLine.hidden = look.music !== 'mine';
const openAll = el('input', { type: 'checkbox', id: 'open-all', onchange: () => { look.openAll = openAll.checked; refresh(); } });
const more = (n) => el('button', { type: 'button', textContent: `Add ${n}`, onclick: () => { addChips(n); refresh(); } });
document.getElementById('more').append(
  el('h2', { textContent: 'Try' }),
  pick('sides', () => { build(); turnBy(1); }),
  slide('seconds'),
  slide('overshoot'),
  el('div', { className: 'line' }, el('span', { textContent: 'Chips in store' }), more(10), more(100)),
  el('div', { className: 'line' }, el('span', { textContent: 'Locked slots' }), openAll, el('label', { htmlFor: 'open-all', textContent: 'Open them all, to try the special chips' })),
  pick('rows', () => { build(); }),
  pick('stack', () => refresh()),
  choose('Language', 'language', { en: 'English', fr: 'Français' }, () => { refresh(); place(); say(); showDesigns(); }),
  el('h2', { textContent: 'Sounds' }),
  el('p', { className: 'dim', textContent: "The background plays only inside the Cortex. Music plays clearly outside the ship, and through the walls once you're in: use Open and Leave to compare." }),
  ...Object.keys(MOMENTS).map((key) => chooseSound(key)),
  chooseSound('room'),
  chooseSound('music', (id) => (trackLine.hidden = id !== 'mine')),
  trackLine,
  pick('walls', setScene),
  el('h2', { textContent: 'Your choices' }),
  copied,
  copy,
);
chosen();
document.getElementById('notes').append(
  el('h2', { textContent: 'Notes' }),
  el('ul', {},
    el('li', { textContent: 'The Cortex is aboard the orbiter, so chips and opened slots are safe when a station is lost.' }),
    el('li', { textContent: 'Chips of one shape and one type share a colour: green for output, blue for armour, lime for upkeep, orange for climate. On the lettered cards, the number in the corner is the strength.' }),
    el('li', { textContent: 'Special slots will open with achievements, such as restoring a planet to 100%. Until then they show N/A.' }),
    el('li', { textContent: 'The special chips, their names and all the numbers are examples.' }),
  ),
  el('p', {}, el('a', { href: './first/index.html', textContent: 'The first ideas: the clothes rack, and five other ways for slots to change' })),
);

build();
say();
showDesigns();
let drawn = 0;
const pulse = (now) => {
  // (30 times a second is plenty for the dots.)
  if (now - drawn > 32 && !document.hidden) {
    drawn = now;
    if (outside.classList.contains('entered')) {
      drawPulses(now);
      drawWindow(space, now);
    }
  }
  requestAnimationFrame(pulse);
};
requestAnimationFrame(pulse);
// For testing: stops the column at any place.
window.chipColumn = { look, show: (at) => { cancelAnimationFrame(frame); moving = { target: null }; pos = at; place(); }, build, refresh, addChips, at: () => pos, listen };
setScene();
