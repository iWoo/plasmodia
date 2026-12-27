// The rooms of the orbiter: ways to move between them, how to choose one, the trip up from the Command Center, and the door's
// sound. The rooms are stand-ins. The buttons, sliders and copy button under the picture are choices.js.

import { el, makeChoices } from './choices.js';
import { render } from './synth.js';
import { tuned } from './tune.js';

// ---------- What there is to choose ----------

const WAYS = {
  slide: ['Slide past a wall', 'The rooms are side by side, with a thick bulkhead between them.'],
  corridor: ['Along a corridor', 'You pass windows onto space and the planet on the way. Takes longer.'],
  depth: ['Slide with depth', 'What is in the room moves fast, the hull behind it slowly.'],
  drum: ['Turning ring', 'The rooms are on a ring that turns, like the Cortex itself.'],
  airlock: ['Airlock', 'Two doors close over the room, and open on the next one.'],
  back: ['Step back', 'You move back until both rooms are in view, across, and in again.'],
};
const NAVS = { tabs: 'Names along the top', edges: 'Doors at the sides', map: 'Little map of the ship' };

const air = (at, gain, from, to, attack, decay, q = 1) => ({ wave: 'noise', at, attack, decay, gain, band: { from, to, q } });
const tone = (at, gain, freq, to, glide, decay) => ({ wave: 'sine', at, attack: 0.002, decay, gain, freq, to, glide });
const SOUNDS = {
  none: null,
  panel: { voices: [{ wave: 'sawtooth', freq: 210, to: 330, glide: 0.25, at: 0, attack: 0.06, hold: 0.12, decay: 0.12, gain: 0.3, lowpass: { from: 500, to: 1100 } }, air(0, 0.35, 900, 1500, 0.08, 0.3), tone(0.3, 0.9, 300, 150, 0.06, 0.14), air(0.3, 0.5, 1500, 900, 0.001, 0.03)], room: { mix: 0.12, seconds: 0.7 }, loudness: 0.1 },
  airlock: { voices: [air(0, 1, 3200, 1100, 0.01, 0.4), tone(0.28, 1, 250, 105, 0.12, 0.25), air(0.28, 0.7, 1000, 600, 0.001, 0.05), air(0.36, 0.3, 2400, 900, 0.02, 0.3)], room: { mix: 0.18, seconds: 1 }, loudness: 0.1 },
  pass: { voices: [air(0, 1, 500, 1400, 0.16, 0.45, 0.8), { wave: 'sine', freq: 294, to: 392, glide: 0.3, at: 0.02, attack: 0.15, decay: 0.35, gain: 0.25 }], room: { mix: 0.25, seconds: 1.2 }, loudness: 0.08 },
  seal: { voices: [{ wave: 'sawtooth', freq: 220, to: 415, glide: 0.07, at: 0, attack: 0.05, decay: 0.05, gain: 0.35, lowpass: { from: 500, to: 1300 } }, tone(0.07, 1, 440, 262, 0.03, 0.2), air(0.07, 0.6, 2100, 1300, 0.001, 0.035), tone(0.34, 0.7, 392, 220, 0.03, 0.18)], room: { mix: 0.12, seconds: 0.7 }, loudness: 0.1 },
};
let audio = null;
const made = new Map();
async function play({ sound, pitch, length, bright, noise, volume }) {
  if (!SOUNDS[sound] || !volume) return;
  // (Browsers only allow sound after a press, so it starts then.)
  audio ??= new AudioContext();
  void audio.resume();
  const changes = { pitch, length, bright, noise };
  const key = sound + JSON.stringify(changes);
  if (!made.has(key)) made.set(key, render(tuned(SOUNDS[sound], changes)));
  const source = new AudioBufferSourceNode(audio, { buffer: await made.get(key) });
  source.connect(new GainNode(audio, { gain: volume })).connect(audio.destination);
  source.start();
}

let look = null;
let soon = 0;
const cards = new Map();
const { set } = makeChoices({
  title: 'Rooms of the orbiter',
  folder: 'previews/orbiter-rooms',
  choices: {
    way: { title: 'Moving between rooms', first: 'slide', options: Object.fromEntries(Object.entries(WAYS).map(([id, [name]]) => [id, name])), own: true },
    seconds: { title: 'Time to move', first: 0.6, min: 0.2, max: 2, step: 0.1, unit: ' s' },
    overshoot: { title: 'Overshoot (sliding ways)', first: 3, min: 0, max: 12, step: 1, unit: '%' },
    nav: { title: 'Choosing a room', first: 'tabs', options: NAVS },
    enter: { title: 'Going aboard', first: 'zoom', options: { zoom: 'Zoom into the front', fade: 'Fade' } },
    enterSeconds: { title: 'Time to go aboard', first: 0.8, min: 0.3, max: 2, step: 0.1, unit: ' s' },
    engine: { title: 'Try a third room', first: 'no', options: { no: 'Two rooms', yes: 'With an engine room' } },
    sound: { title: 'Sound of a door', first: 'panel', options: { none: 'None', panel: 'Sliding panel', airlock: 'Airlock', pass: 'Soft pass', seal: 'Magnetic seal' }, play },
    pitch: { title: 'Pitch', first: 0, min: -24, max: 24, step: 1, unit: ' semitones', play },
    length: { title: 'Length', first: 1, min: 0.3, max: 3, step: 0.05, unit: 'x', play },
    bright: { title: 'Brightness', first: 1, min: 0.3, max: 3, step: 0.05, unit: 'x', play },
    noise: { title: 'Air and clicks', first: 1, min: 0, max: 3, step: 0.05, unit: 'x', play },
    volume: { title: 'Volume', first: 0.5, min: 0, max: 1, step: 0.05, play },
  },
  changed: (now) => {
    const before = look;
    look = { ...now };
    for (const [id, card] of cards) {
      card.classList.toggle('picked', id === now.way);
      card.setAttribute('aria-pressed', id === now.way);
    }
    if (look.engine === 'no' && current === 'engine') show('cortex');
    showNav();
    // (Something about moving changed: show it.)
    if (before && where === 'inside' && ['way', 'seconds', 'overshoot'].some((k) => before[k] !== look[k])) {
      clearTimeout(soon);
      // (Not at every step of a slider.)
      soon = setTimeout(demo, before.way === look.way ? 250 : 0);
    }
    if (before && before.enter !== look.enter && where === 'inside') void leave().then(() => goAboard(current));
  },
});
for (const [id, [name, about]] of Object.entries(WAYS)) {
  // (Pressing the chosen one again shows it again.)
  const card = el('button', { type: 'button', onclick: () => (look.way === id ? demo() : set('way', id)) }, name, el('span', { textContent: about }));
  cards.set(id, card);
}
document.querySelector('.cards').append(...cards.values());

// ---------- The rooms ----------

const image = (name, x, y, size) => `<image href="./art/${name}.png" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" style="image-rendering:pixelated"/>`;

function telemetryRoom() {
  const spokes = ['hull', 'repair', 'standby', 'reach', 'relay', 'laser', 'cargo', 'economy', 'biopower', 'drone', 'fabrication', 'survey'];
  const parts = spokes.map((name, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const at = (r) => [Math.cos(a) * r * 1.35, Math.sin(a) * r];
    const owned = (i * 7) % 4;
    const line = `<line x1="${at(88)[0]}" y1="${at(88)[1]}" x2="${at(178)[0]}" y2="${at(178)[1]}" stroke="#4a5a6c" stroke-width="2"/>`;
    return line + [92, 134, 176].map((r, n) => {
      const [x, y] = at(r);
      const colour = n < owned ? '#ffb050' : n === owned ? '#7dff8a' : '#4a5a6c';
      return `<circle cx="${x}" cy="${y}" r="15" fill="#10161f" stroke="${colour}" stroke-width="2"/><g opacity="${n < owned ? 1 : 0.5}">${image(`orbiter-${name}`, x, y, 16)}</g>`;
    }).join('');
  });
  return `<svg viewBox="-270 -200 540 400">${parts.join('')}<image href="./art/orbiter.png" x="-92" y="-47" width="184" height="94" style="image-rendering:pixelated"/></svg>`;
}
function cortexRoom() {
  const slots = [[-90, 60], [0, 60], [90, 60], [-45, 128], [45, 128]];
  const chips = ['chip-cluster', 'chip-learning', 'chip-efficient'];
  return `<svg viewBox="-270 -200 540 400"><rect x="-160" y="-190" width="320" height="372" fill="#101a1c" stroke="#33414f" stroke-width="2"/>
    <path d="M-160-190l-46 24v324l46 24zM160-190l46 24v324l-46 24z" fill="#0b1214" stroke="#22303a" stroke-width="2"/>
    <text class="big" y="-164">Solar Panel</text><text y="-146">Output +30%   Upkeep -30%</text>
    ${slots.map(([x, y]) => `<path d="M0-60V${y > 100 ? 95 : 10}H${x}V${y - 28}" fill="none" stroke="#2aa0b0" stroke-width="2"/>`).join('')}
    ${image('solar-panel', 0, -90, 72)}
    ${slots.map(([x, y], i) => `<rect x="${x - 27}" y="${y - 27}" width="54" height="54" fill="#0a1412" stroke="#5a6672" stroke-width="2"/>${chips[i] ? image(chips[i], x, y, 46) : ''}`).join('')}</svg>`;
}
const engineRoom = () => `<svg viewBox="-270 -200 540 400"><text class="big" y="-164">Engine room (an idea)</text>
    ${[130, 104, 78].map((r, i) => `<circle r="${r}" fill="none" stroke="#33414f" stroke-width="${10 - i * 2}"/>`).join('')}
    <circle r="52" fill="#123038" stroke="#4ad0e0" stroke-width="3"/><circle r="30" fill="#8af4ff" opacity="0.8"/>
    <rect x="-150" y="150" width="300" height="10" fill="#1a232e"/><rect x="-150" y="150" width="96" height="10" fill="#ffb050"/><text y="180">Drive charged for the next planet: 32%</text></svg>`;

const NAMES = { telemetry: 'Telemetry', cortex: 'Cortex', engine: 'Engine room' };
const ORDER = ['telemetry', 'cortex', 'engine'];
const open = () => (look?.engine === 'yes' ? ORDER : ORDER.slice(0, 2));

const view = document.querySelector('#view');
const stars = el('canvas', { id: 'stars' });
const planet = el('div', { id: 'planet' });
const ship = el('button', { id: 'ship', type: 'button', ariaLabel: 'Orbiter: go aboard', onclick: () => goAboard(current) }, el('img', { src: './art/orbiter.png', alt: '', draggable: false }), el('i'));
const wall = el('div', { id: 'wall' });
const between = el('div', { id: 'between', hidden: true });
const rooms = el('div', { id: 'rooms' });
const roomOf = {};
for (const [id, html] of [['telemetry', telemetryRoom()], ['cortex', cortexRoom()], ['engine', engineRoom()]]) {
  roomOf[id] = el('div', { className: 'room', hidden: true });
  roomOf[id].innerHTML = html;
  rooms.append(roomOf[id]);
}
rooms.append(between);
const leaves = ['left', 'right'].map((side) => el('div', { className: `leaf ${side}` }));
const nav = el('div', { id: 'nav' });
const inside = el('div', { id: 'inside', hidden: true }, wall, rooms, ...leaves, nav);
const black = el('div', { id: 'black' });

const TIPS = [
  'The planet keeps turning before you deploy. Land at the start of the day: Solar Panels make little in the dark.',
  '1 minute = 1 Earth hour.',
  'Chips and opened slots are kept when a Command Center is lost.',
  'Only a Climate Regulator protects buildings from heatwaves and cold snaps.',
];
let tip = 0;
const tipText = el('span', { textContent: `Tip: ${TIPS[0]}` });
const cardRooms = el('div', { className: 'go' });
const station = el('div', { id: 'station', hidden: true },
  el('img', { src: './art/command.png', alt: 'Command Center' }),
  el('div', { className: 'card' }, el('b', { textContent: 'Command Center' }), el('div', { textContent: 'HP 100/100' }), el('div', { textContent: 'Aboard the orbiter:' }), cardRooms,
    el('small', {}, tipText, el('button', { type: 'button', textContent: 'Next tip', onclick: () => (tipText.textContent = `Tip: ${TIPS[++tip % TIPS.length]}`) }))));
const says = el('div', { className: 'says', textContent: 'Press the orbiter to go aboard', hidden: true });
view.append(stars, planet, ship, station, says, inside, black);

// ---------- Moving between rooms ----------

let where = 'inside';
let current = 'telemetry';
/** Ends the move that's going on, at once. */
let finish = null;

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** Eased, and past the end by the chosen overshoot before it settles. */
const settle = (t) => ease(Math.min(1, t / 0.75)) + (look.overshoot / 100) * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.6) / 0.4))) * (t > 0.6 ? 1 : 0);

/** Runs `frame` with 0 to 1 over some seconds. Resolves when it's done, or was cut short by `finish`. */
function run(seconds, frame) {
  return new Promise((done) => {
    const start = performance.now();
    let id = 0;
    finish = () => {
      cancelAnimationFrame(id);
      finish = null;
      frame(1);
      done();
    };
    const step = (now) => {
      const p = Math.max(0, now - start) / 1000 / seconds;
      if (p >= 1) return finish?.();
      frame(p);
      id = requestAnimationFrame(step);
    };
    frame(0);
    id = requestAnimationFrame(step);
  });
}

/** One room, at rest. */
function show(id) {
  current = id;
  for (const [k, room] of Object.entries(roomOf)) {
    room.hidden = k !== id;
    room.style.transform = '';
  }
  between.hidden = true;
  between.style.cssText = '';
  between.replaceChildren();
  rooms.style.cssText = '';
  inside.classList.remove('solid');
  for (const l of leaves) l.style.cssText = '';
  showNav();
}

const x = (e, px) => (e.style.transform = `translateX(${px}px)`);
let wallAt = 0;
const moveWall = (px) => (wall.style.backgroundPositionX = `${px}px`);

/** Each way: what's on screen at `p` (0 to 1), going from one room to another. `dir`: 1 to the right, -1 to the left. */
const MOVES = {
  slide: ({ from, to, dir, W }) => {
    const gap = 36;
    between.className = 'bulkhead';
    between.hidden = false;
    return (p) => {
      const at = -dir * (W + gap) * settle(p);
      x(from, at);
      x(to, at + dir * (W + gap));
      x(between, at + (dir > 0 ? W : -gap));
      moveWall(wallAt + at);
    };
  },
  corridor: ({ from, to, dir, W }) => {
    const gap = Math.round(W * 1.1);
    between.className = 'corridor';
    between.style.width = `${gap}px`;
    between.replaceChildren(...[8, 39, 70].map((left) => Object.assign(el('i'), { style: `left:${left}%` })));
    between.hidden = false;
    return (p) => {
      const at = -dir * (W + gap) * settle(p);
      x(from, at);
      x(to, at + dir * (W + gap));
      x(between, at + (dir > 0 ? W : -gap));
      moveWall(wallAt + at);
    };
  },
  depth: ({ from, to, dir, W }) => (p) => {
    const at = -dir * W * settle(p);
    x(from, at);
    x(to, at + dir * W);
    moveWall(wallAt + at * 0.35);
  },
  drum: ({ from, to, dir, W }) => {
    // (A six-sided ring seen from the outside, like the Cortex.)
    const deep = W / 2 / Math.tan(Math.PI / 6);
    inside.classList.add('solid');
    rooms.style.perspective = `${W * 1.6}px`;
    rooms.style.transformStyle = 'flat';
    const face = (e, angle) => (e.style.transform = `translateZ(${-deep}px) rotateY(${angle}deg) translateZ(${deep}px)`);
    return (p) => {
      const turn = -dir * 60 * settle(p);
      face(from, turn);
      face(to, turn + dir * 60);
      moveWall(wallAt + turn);
    };
  },
  airlock: ({ from, to }) => (p) => {
    const closed = p < 0.42 ? ease(p / 0.42) : p > 0.58 ? 1 - ease((p - 0.58) / 0.42) : 1;
    from.hidden = p >= 0.5;
    to.hidden = p < 0.5;
    leaves.forEach((l, i) => {
      l.style.visibility = 'visible';
      l.style.transform = `translateX(${(i ? 1 : -1) * 102 * (1 - closed)}%)`;
    });
  },
  back: ({ from, to, dir, W }) => {
    const gap = 36;
    inside.classList.add('solid');
    between.className = 'bulkhead';
    between.hidden = false;
    x(from, 0);
    x(to, dir * (W + gap));
    x(between, dir > 0 ? W : -gap);
    return (p) => {
      const small = Math.min(ease(Math.min(1, p / 0.45)), ease(Math.min(1, (1 - p) / 0.45)));
      rooms.style.transform = `scale(${1 - 0.55 * small}) translateX(${-dir * (W + gap) * ease(Math.min(1, Math.max(0, (p - 0.2) / 0.6)))}px)`;
    };
  },
};
/** Some take longer than a plain slide, for the same chosen time. */
const SLOWER = { corridor: 1.8, airlock: 1.4, back: 1.8 };

async function goTo(id, quiet = false) {
  if (id === current && !finish) return;
  finish?.();
  // (Cut short: the room it was going to is the one it leaves from. Its own end runs a moment later.)
  await Promise.resolve();
  if (id === current) return;
  const from = roomOf[current];
  const to = roomOf[id];
  const dir = Math.sign(ORDER.indexOf(id) - ORDER.indexOf(current));
  current = id;
  showNav();
  to.hidden = false;
  if (!quiet) void play(look);
  const frame = MOVES[look.way]({ from, to, dir, W: view.clientWidth });
  await run(look.seconds * (SLOWER[look.way] ?? 1), frame);
  if (current === id) {
    // (The wall stays where the move left it, so it doesn't jump.)
    wallAt = parseFloat(wall.style.backgroundPositionX) || 0;
    show(id);
  }
}
/** Shows the chosen way: to the next room (from the last, back to the one before). */
function demo() {
  if (where !== 'inside') return;
  const list = open();
  void goTo(list[list.indexOf(current) + 1] ?? list[list.length - 2]);
}

// ---------- Choosing a room ----------

function showNav() {
  if (!look) return;
  const list = open();
  const n = list.indexOf(current);
  const room = (id) => el('button', { type: 'button', textContent: NAMES[id], ariaPressed: String(id === current), onclick: () => goTo(id) });
  const top = el('div', { className: 'bar' },
    look.nav === 'tabs' ? el('div', { className: 'tabs' }, ...list.map(room)) : el('div', { className: 'name', textContent: NAMES[current] }),
    el('button', { type: 'button', textContent: 'Leave the ship', onclick: () => backToPlanet() }));
  const more = [];
  if (look.nav === 'edges') for (const [id, side, arrow] of [[list[n - 1], 'before', '◀'], [list[n + 1], 'after', '▶']]) if (id) more.push(el('button', { type: 'button', className: `edge ${side}`, textContent: `${NAMES[id]} ${arrow}`, onclick: () => goTo(id) }));
  if (look.nav === 'map') more.push(el('div', { className: 'map' }, ...list.map(room)));
  inside.classList.toggle('nav-map', look.nav === 'map');
  nav.replaceChildren(top, ...more);
  cardRooms.replaceChildren(...list.map((id) => el('button', { type: 'button', textContent: NAMES[id], onclick: () => flyUp(id) })));
}
window.addEventListener('keydown', (e) => {
  if (where !== 'inside' || e.target.matches?.('input')) return;
  const id = open()[open().indexOf(current) + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? NaN)];
  if (id) {
    e.preventDefault();
    void goTo(id);
  }
});

// ---------- Up from the planet, aboard, and back ----------

/** 0: on the planet's surface. 1: in far orbit. */
function height(h) {
  const near = Math.max(view.clientWidth, view.clientHeight) / 224 * 2;
  planet.style.transform = `scale(${near ** (1 - h)})`;
  ship.style.opacity = Math.max(0, h * 2 - 1);
}
const place = (p) => {
  where = p;
  inside.hidden = p !== 'inside';
  station.hidden = p !== 'planet';
  says.hidden = p !== 'orbit';
  ship.disabled = p !== 'orbit';
};
async function flyUp(id) {
  place('moving');
  await run(1.2, (p) => height(ease(p)));
  await goAboard(id);
}
async function goAboard(id) {
  if (where === 'inside') return;
  place('moving');
  show(id);
  void play(look);
  const zoom = look.enter === 'zoom';
  await run(look.enterSeconds, (p) => {
    // (Faster and faster, into the front window.)
    if (zoom) ship.style.transform = `scale(${14 ** (p ** 2)})`;
    black.style.opacity = Math.max(0, (p - 0.55) / 0.45);
  });
  place('inside');
  ship.style.transform = '';
  await run(0.25, (p) => (black.style.opacity = 1 - p));
}
async function leave() {
  finish?.();
  await Promise.resolve();
  if (where !== 'inside') return;
  await run(0.2, (p) => (black.style.opacity = p));
  place('orbit');
  height(1);
  await run(0.25, (p) => (black.style.opacity = 1 - p));
}
async function backToPlanet() {
  void play(look);
  await leave();
  place('moving');
  await run(1, (p) => height(1 - ease(p)));
  place('planet');
}

// ---------- The start ----------

function sky() {
  const [w, h] = [view.clientWidth, view.clientHeight];
  stars.width = w / 2;
  stars.height = h / 2;
  stars.style.imageRendering = 'pixelated';
  const c = stars.getContext('2d');
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) {
    c.fillStyle = `rgb(200 220 255 / ${0.2 + random() * 0.7})`;
    c.fillRect(Math.floor(random() * stars.width), Math.floor(random() * stars.height), 1, 1);
  }
}
new ResizeObserver(() => {
  sky();
  height(where === 'planet' ? 0 : 1);
}).observe(view);
place('inside');
show('telemetry');
