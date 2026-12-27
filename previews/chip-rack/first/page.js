// Chip rack: every building type has a board of chip slots; a jog wheel turns from one to the next.
// Try it as a clothes rack or as a six-sided column, with different ways for the slots to leave and arrive.

import { chipPicture, slotPicture } from './art.js';
import { MOTIONS } from './motions.js';
import { WORDS } from './words.js';

// ---------- What there is ----------

/** What each kind does, as shares. The special ones are made up for this page. */
const CHIPS = {
  cluster: { art: 'cluster', does: { output: 0.32 } },
  learning: { art: 'learning', does: { output: 0.4 } },
  armoured: { art: 'armoured', does: { hp: 1, output: -0.2 } },
  efficient: { art: 'efficient', does: { upkeep: -0.3, output: -0.1 } },
  insulated: { art: 'insulated', does: { upkeep: -0.1, cold: true } },
  heatshield: { art: 'heatshield', does: { upkeep: -0.1, heat: true } },
  core: { shape: 'hex', does: { output: 1, upkeep: 0.5 } },
  lens: { shape: 'round', does: { range: 0.3, output: 0.2 } },
  crystal: { shape: 'diamond', does: { output: 0.6, hp: -0.25 } },
  twin: { shape: 'long', does: { upkeep: -0.4, storage: 0.5 } },
};
const COLOURS = { hex: '#ff7a3a', round: '#5ac8ff', diamond: '#e070ff', long: '#ffd24a' };
const EDGES = { square: '#3a4656', hex: '#a0522e', round: '#36809c', diamond: '#8a4a9c', long: '#9a8036' };
const shapeOf = (kind) => CHIPS[kind].shape ?? 'square';
const pictureOf = (kind) => (CHIPS[kind].shape ? chipPicture(CHIPS[kind].shape, COLOURS[CHIPS[kind].shape]) : `../art/${CHIPS[kind].art}.png`);

// Slots, five across: s square, h hexagon, o round, d diamond, L- long (two wide). `open`: how many square ones are open.
const LETTERS = { s: 'square', h: 'hex', o: 'round', d: 'diamond', L: 'long' };
const BUILDINGS = [
  { id: 'solar', art: 'solar-panel', open: 9, rows: ['ssoss', 'sssss', 'L-hss', 'sssss', 'ossso', 'sssss'], fitted: { 0: 'cluster', 1: 'learning', 3: 'efficient' } },
  { id: 'mine', art: 'mine', open: 7, rows: ['sdsds', 'sssss', 'shsL-', 'sssss', 'sssss', 'sdsds'], fitted: { 0: 'cluster', 2: 'armoured' } },
  { id: 'water', art: 'water-generator', open: 8, rows: ['sosos', 'sssss', 'sL-ss', 'ssdss', 'sssss', 'sosos'], fitted: { 0: 'insulated', 5: 'learning' } },
  { id: 'bio', art: 'bio-generator', open: 4, rows: ['sshss', 'sssss', 'L-sL-', 'ssoss', 'sssss', 'sssss'], fitted: { 0: 'cluster' } },
  { id: 'salvager', art: 'salvager', open: 3, rows: ['dsssd', 'sssss', 'ssoss', 'sL-ss', 'sssss', 'dsssd'], fitted: { 1: 'armoured' } },
  { id: 'geo', art: 'geothermal-generator', open: 5, rows: ['shshs', 'sssss', 'dsssd', 'ssoss', 'sssss', 'shshs'], fitted: { 0: 'heatshield', 2: 'learning' } },
];
/** What's fitted: "solar:0:1" -> a kind. */
const fitted = new Map(BUILDINGS.flatMap((b) => Object.entries(b.fitted).map(([n, kind]) => [`${b.id}:${Math.floor(n / 5)}:${n % 5}`, kind])));

const look = { form: 'rack', motion: 'one', rows: 4, language: 'en', openAll: false, stack: 'once', seconds: 0.6, stagger: 0.5, step: 0 };
const w = (key) => WORDS[look.language][key];

// ---------- Sizes ----------

const CELL = 48;
const GAP = 14;
const PITCH = CELL + GAP;
/** The circuit lines are drawn at half size, so each of their pixels is two of the screen's. */
const HEADER = 46;
const ROW = PITCH / 2;
const boardHeight = () => 122 + look.rows * PITCH + 98;

const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);

// ---------- The page ----------

const stage = el('div', { id: 'stage' });
const jog = el('canvas', { id: 'jog', width: 148, height: 18, tabIndex: 0 });
jog.setAttribute('role', 'slider');
const lights = el('div', { id: 'lights' }, ...BUILDINGS.map(() => el('i')));
const says = el('div', { id: 'says' });
says.setAttribute('role', 'status');
const store = el('div', { id: 'store' });
const arrow = (text, by, label) => {
  const b = el('button', { type: 'button', textContent: text, onclick: () => turnBy(by) });
  b.setAttribute('aria-label', label);
  return b;
};
document.getElementById('window').append(stage, el('div', { id: 'wheel' }, arrow('◀', -1, 'Previous building'), jog, arrow('▶', 1, 'Next building')), lights, says, store);

let boards = [];
let picked = null;
let front = 0;

function build() {
  const height = boardHeight();
  const top = look.form === 'rack' ? 26 : 6;
  stage.className = look.form;
  stage.style.height = `${height + top + 8}px`;
  boards = BUILDINGS.map((b) => {
    const icon = new Image();
    icon.src = `../art/${b.art}.png`;
    const lines = el('canvas', { width: 148, height: HEADER + look.rows * ROW });
    const pulses = el('canvas', { width: lines.width, height: lines.height });
    for (const c of [lines, pulses]) Object.assign(c.style, { width: `${c.width * 2}px`, height: `${c.height * 2}px` });
    const slotsBox = el('div', { className: 'slots' });
    const title = el('h3');
    const tally = el('div', { className: 'tally' });
    const shade = el('div', { className: 'shade' });
    const root = el('div', { className: 'board' }, el('div', { className: 'back' }), title, lines, pulses, slotsBox, tally, shade);
    Object.assign(root.style, { top: `${top}px`, height: `${height}px` });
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
        const toIcon = { x: 148 - (col * PITCH + wide / 2), y: -60 - (row * PITCH + CELL / 2) };
        const slot = { key: `${b.id}:${row}:${col}`, shape, row, col, wide, open, button, toIcon, rowShare: row / (look.rows - 1), far: 0 };
        slot.path = pathOf(slot);
        button.onclick = () => tapSlot(slot);
        button.onpointerdown = (e) => fitted.has(slot.key) && startDrag(e, fitted.get(slot.key), slot);
        slots.push(slot);
        slotsBox.append(button);
      }),
    );
    const far = slots.map((s) => Math.hypot(s.toIcon.x, s.toIcon.y));
    const [near, most] = [Math.min(...far), Math.max(...far)];
    slots.forEach((s, i) => (s.far = (far[i] - near) / (most - near)));
    const board = { ...b, root, title, lines, pulses, slotsBox, tally, shade, slots, icon };
    icon.onload = () => drawLines(board);
    return board;
  });
  stage.replaceChildren(el('div', { id: 'rail' }), ...boards.map((b) => b.root));
  refresh();
  place();
}

const isOpen = (slot) => slot.open || look.openAll;

/** Shows what's fitted, open and picked, in the chosen language. */
function refresh() {
  document.documentElement.lang = look.language;
  for (const b of boards) {
    b.title.textContent = w(b.id);
    for (const s of b.slots) {
      const kind = fitted.get(s.key);
      const open = isOpen(s);
      const fits = picked && open && shapeOf(picked) === s.shape;
      s.button.className = `slot${kind ? ' fitted' : ''}${open ? '' : ' locked'}${picked ? (fits ? ' fits' : ' nofit') : ''}`;
      s.button.style.backgroundImage = `url(${slotPicture(s.shape, open ? '#16202a' : '#0a1012', open || s.shape !== 'square' ? EDGES[s.shape] : '#222c36')})`;
      s.button.setAttribute('aria-label', kind ? WORDS[look.language][kind][0] : open ? w('empty') : s.shape === 'square' ? w('locked') : `${w('special')}: ${w('na')}`);
      s.button.replaceChildren(...(kind ? [el('img', { src: pictureOf(kind), alt: '', draggable: false })] : open ? [] : s.shape === 'square' ? [el('span', { className: 'lock' })] : [w('na')]));
    }
    drawLines(b);
    tallyUp(b);
  }
  store.replaceChildren(
    ...Object.keys(CHIPS).map((kind) => {
      const button = el('button', { type: 'button', className: `${kind === picked ? 'on' : ''}${kind === 'twin' ? ' wide' : ''}`, title: WORDS[look.language][kind][0] }, el('img', { src: pictureOf(kind), alt: WORDS[look.language][kind][0], draggable: false }));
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
}

/** The line under the wheel: a chip (its name and what it does), or a title, and something about it. */
function say(what, more) {
  const chip = what && WORDS[look.language][what];
  const text = Array.isArray(chip) ? [chip[0], `${chip[1]}.`] : [what || '', ''];
  says.replaceChildren(...(text[0] ? [el('b', { textContent: text[0] }), ` ${text[1]} `] : []), more || (what ? '' : w('hint')));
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
    return el('span', {}, w(k), el('em', { className: good ? 'good' : 'bad', textContent: text, style: 'font-style: normal' }));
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
const COUNT = BUILDINGS.length;
const around = (d) => ((((d + COUNT / 2) % COUNT) + COUNT) % COUNT) - COUNT / 2;

function place() {
  const column = look.form === 'column';
  look.step = column ? 360 / COUNT : 62;
  const depth = column ? 160 / Math.tan(Math.PI / COUNT) : 160;
  const motion = MOTIONS[look.motion];
  const base = Math.floor(pos);
  const part = pos - base;
  front = ((Math.round(pos) % COUNT) + COUNT) % COUNT;
  boards.forEach((b, i) => {
    const d = around(i - pos);
    const hidden = Math.abs(d) > (column ? 1.6 : 2.5);
    b.root.style.visibility = hidden ? 'hidden' : '';
    b.root.inert = i !== front || !!moving;
    if (hidden) return;
    if (column) b.root.style.transform = `translateZ(${-depth}px) rotateY(${d * look.step}deg) translateZ(${depth}px)`;
    else {
      // Hanging from a round rail: the board in front faces you, the others hang nearly edge-on.
      const a = d * 0.62;
      const turned = Math.sign(d) * smooth(clamp01(Math.abs(d))) * -look.step;
      b.root.style.transform = `translate3d(${Math.sin(a) * 400}px, 0, ${(Math.cos(a) - 1) * 420 - 60 * clamp01(Math.abs(d))}px) rotateY(${turned}deg)`;
    }
    b.root.style.zIndex = String(10 - Math.round(Math.abs(d) * 3));
    b.shade.style.opacity = String(Math.min(0.75, Math.abs(d) * 0.6));

    // The slots: each follows a clock of its own, a little behind the wheel's.
    let away = 0;
    for (const s of b.slots) {
      const st = s.button.style;
      if (!motion.place || part === 0) {
        if (s.moved) st.transform = st.opacity = '';
        s.moved = false;
        continue;
      }
      const mine = base + smooth(clamp01((part - motion.order(s) * look.stagger) / (1 - look.stagger)));
      const own = around(i - mine);
      const { x = 0, y = 0, size = 1, fade = 0, spin = 0, flip = 0 } = motion.place(s, own, own - d, look);
      s.moved = true;
      away = Math.max(away, Math.min(1, Math.abs(own) * 2));
      // (Turning with its row: around the middle of the column, not its own, and lifted clear of the board's flat sides.)
      const middle = 148 - (s.col * PITCH + s.wide / 2);
      st.transform = spin
        ? `translate3d(${middle}px, 0, ${-depth}px) rotateY(${column ? spin : -spin * 0.6}deg) translate3d(${-middle}px, 0, ${depth + 48 * Math.sin(Math.PI * Math.min(1, Math.abs(spin) / look.step))}px)`
        : `translate3d(${x}px, ${y}px, ${flip ? 30 : 0}px) scale(${size}) rotateX(${flip}deg)`;
      st.opacity = fade ? String(1 - fade) : '';
    }
    b.lines.style.opacity = motion.place ? String(1 - 0.75 * away) : '';
  });
  drawJog();
  [...lights.children].forEach((e, i) => e.classList.toggle('on', i === front));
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
function goTo(target, speed = 0) {
  const [from, start] = [pos, performance.now()];
  const far = Math.abs(target - from);
  if (far < 0.001) return stop(target);
  const time = look.seconds * 1000 * Math.max(0.35, Math.min(1.6, Math.sqrt(far)));
  // (Starts at the speed the finger left it with, and slows into place.)
  const push = Math.min(3, Math.max(0, (speed * time) / (target - from)));
  moving = { target };
  cancelAnimationFrame(frame);
  const step = (now) => {
    const x = clamp01((now - start) / time);
    if (x >= 1) return stop(target);
    const s = push * (x * (1 - x) ** 2) + smooth(x);
    pos = from + (target - from) * s;
    place();
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
function stop(at) {
  moving = null;
  pos = ((at % COUNT) + COUNT) % COUNT;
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
turnable(stage, 200);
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

// ---------- Fitting chips ----------

let drag = null;
let dropped = false;
/** A drag just ended: the click the browser may send after it means nothing. */
function ignoreClick() {
  dropped = true;
  setTimeout(() => (dropped = false), 0);
}
let lastTap = { key: '', time: 0 };

function fit(kind, slot) {
  if (!isOpen(slot) || shapeOf(kind) !== slot.shape) {
    slot.button.classList.remove('no');
    void slot.button.offsetWidth;
    slot.button.classList.add('no');
    if (!isOpen(slot)) sayLocked(slot);
    else says.replaceChildren(el('b', { textContent: WORDS[look.language][kind][0] }), ` ${w('wrong')}.`);
    return false;
  }
  const again = look.stack === 'once' && boards[front].slots.some((s) => s !== slot && fitted.get(s.key) === kind);
  fitted.set(slot.key, kind);
  picked = null;
  say(kind, again && w('counted'));
  return true;
}
const kindFor = (shape) => Object.keys(CHIPS).find((k) => CHIPS[k].shape === shape);
function sayLocked(s) {
  if (s.shape === 'square') says.replaceChildren(el('b', { textContent: w('locked') }), ` ${w('later')}`);
  else says.replaceChildren(el('b', { textContent: `${w('special')} (${w('na')})` }), ` ${w('takes')}${look.language === 'fr' ? '\u00a0' : ''}: ${WORDS[look.language][kindFor(s.shape)][0]}. ${w('notOpen')}`);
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
    fitted.delete(s.key);
    say();
    refresh();
  } else if (kind) say(kind);
  else if (!isOpen(s)) sayLocked(s);
  else says.replaceChildren(el('b', { textContent: w('empty') }), s.shape === 'square' ? '' : ` ${w('takes')}${look.language === 'fr' ? '\u00a0' : ''}: ${WORDS[look.language][kindFor(s.shape)][0]}.`);
}

/** Dragging a chip: from the store (from: null) or out of a slot. */
function startDrag(e, kind, from) {
  if (e.button !== 0) return;
  e.stopPropagation();
  drag = { kind, from };
  let ghost = null;
  let over = null;
  const slotAt = (m) => {
    const button = document.elementFromPoint(m.clientX, m.clientY)?.closest('.slot');
    return button && boards[front].slots.find((s) => s.button === button);
  };
  const move = (m) => {
    if (m.pointerId !== e.pointerId) return;
    if (!ghost) {
      if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 8) return;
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
    if (!ghost) return;
    ghost.remove();
    ignoreClick();
    let refused = null;
    if (u.type === 'pointerup' && over !== from) {
      if (over) {
        if (fit(kind, over)) from && fitted.delete(from.key);
        else refused = over;
      } else if (from) {
        // Dropped away from the slots: taken out.
        fitted.delete(from.key);
        say();
      }
    }
    refresh();
    refused?.button.classList.add('no');
  };
  for (const [name, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) window.addEventListener(name, f);
}

// ---------- What to try ----------

const choose = (title, key, options, after) => {
  const buttons = Object.entries(options).map(([value, text]) => {
    const v = /^\d+$/.test(value) ? Number(value) : value;
    const b = el('button', { type: 'button', textContent: text, onclick: () => {
      look[key] = v;
      buttons.forEach((x) => x.classList.toggle('on', x === b));
      after();
    } });
    b.classList.toggle('on', look[key] === v);
    return b;
  });
  return el('div', { className: 'line' }, el('span', { textContent: title }), ...buttons);
};
const slide = (title, key, min, max, step, unit) => {
  const shown = el('em', { textContent: `${look[key]}${unit}`, style: 'font-style: normal' });
  const input = el('input', { type: 'range', min, max, step, value: look[key], oninput: () => {
    look[key] = Number(input.value);
    shown.textContent = `${input.value}${unit}`;
  }, onchange: () => turnBy(1) });
  input.setAttribute('aria-label', title);
  return el('div', { className: 'line' }, el('span', { textContent: title }), input, shown);
};
const motionAbout = el('p', { className: 'dim' });
const showMotion = () => {
  motionAbout.textContent = MOTIONS[look.motion].about;
  turnBy(1);
};
const openAll = el('input', { type: 'checkbox', id: 'open-all', onchange: () => { look.openAll = openAll.checked; refresh(); } });
document.getElementById('choices').append(
  choose('The rack', 'form', { rack: 'Clothes rack', column: 'Six-sided column' }, () => { build(); turnBy(1); }),
  choose('How slots change', 'motion', Object.fromEntries(Object.entries(MOTIONS).map(([k, m]) => [k, m.name])), showMotion),
  motionAbout,
);
document.getElementById('more').append(
  slide('Time to turn', 'seconds', 0.3, 1.5, 0.1, ' s'),
  slide('One after another', 'stagger', 0, 0.8, 0.1, ''),
  choose('Rows of slots', 'rows', { 2: '2', 4: '4 (about 20 slots)', 6: '6 (about 30)' }, () => { build(); }),
  choose('Same chip twice', 'stack', { once: 'Counts once (today)', half: 'Each one half as much', all: 'Adds up' }, () => refresh()),
  choose('Language', 'language', { en: 'English', fr: 'Français' }, () => { refresh(); place(); say(); }),
  el('div', { className: 'line' }, el('span', { textContent: 'Locked slots' }), openAll, el('label', { htmlFor: 'open-all', textContent: 'Open them all, to try the special chips' })),
);
motionAbout.textContent = MOTIONS[look.motion].about;
document.getElementById('notes').append(
  el('h2', { textContent: 'Notes' }),
  el('ul', {},
    el('li', { textContent: 'Special chips only go in a slot of their own shape, so the number of those slots is the limit for each building.' }),
    el('li', { textContent: 'The special chips, their names and all the numbers are examples. How their slots open is not decided yet.' }),
    el('li', { textContent: 'In the game today a second chip of the same kind adds nothing. With twenty slots that needs a new rule: try the three above and watch the total.' }),
  ),
);

build();
say();
let drawn = 0;
const pulse = (now) => {
  // (30 times a second is plenty for the dots.)
  if (now - drawn > 32 && !document.hidden) { drawn = now; drawPulses(now); }
  requestAnimationFrame(pulse);
};
requestAnimationFrame(pulse);
// For the lab's picture and for testing: stops the wheel at any place.
window.chipRack = { look, show: (at) => { cancelAnimationFrame(frame); moving = { target: null }; pos = at; place(); }, build, refresh };
