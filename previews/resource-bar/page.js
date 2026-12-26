// The page: the line along the top of the game in several styles, controls for the resources, and the pick.

import { chosenVersion } from './chosen.js';

const PICK = 'plasmodia-previews.resource-bar';
const CYCLE = 5;
const RES = [
  { id: 'energy', name: 'Energy', cap: 1000 },
  { id: 'metal', name: 'Metal', cap: 1000 },
  { id: 'water', name: 'Water', cap: 800 },
  { id: 'food', name: 'Biomass', cap: 800 },
];

/** ahead: how many income cycles the green and red look ahead. */
const STYLES = [
  { id: 'today', name: 'Today, on phones', old: true, ahead: 0, text: 'The number sits on top of the bar.' },
  { id: 'tick', name: 'A. Next tick (as you described)', ahead: 1, text: 'The true size of the next 5-second tick. Exact, but only a sliver while income is small next to storage.' },
  { id: 'half', name: 'B. Next 30 seconds', ahead: 6, text: 'Six ticks ahead: small incomes show, and it rarely fills the whole line.' },
  { id: 'minute', name: 'C. Next minute', ahead: 12, text: 'Twelve ticks ahead: the easiest to see, and it matches the one-minute “runs out” alert: when all the white is red, that alert is due.' },
];

const SCENES = [
  { name: 'A bit of everything', have: [420, 1000, 610, 90], rate: [60, 55, -45, 25] },
  { name: 'Just landed', have: [300, 300, 200, 200], rate: [25, 25, 25, 25] },
  { name: 'Night shortage', have: [240, 700, 500, 640], rate: [-85, 40, 30, 50] },
  { name: 'Big income', have: [150, 380, 90, 260], rate: [220, 160, 180, 125] },
  { name: 'Late game', have: [48200, 121000, 9300, 25600], rate: [3850, 12400, -1250, 940], cap: [64000, 180000, 25600, 25600] },
  { name: 'Millions', have: [999400, 1250000, 48200, 7300000], rate: [38500, 124000, -1250, 94000], cap: [1500000, 2000000, 64000, 12000000] },
  { name: 'Almost full', have: [980, 940, 790, 800], rate: [60, 55, 30, 50] },
];

let caps = RES.map((r) => r.cap);
let have = [];
let rate = [];
let picked = null;
let running = true;
try {
  picked = localStorage.getItem(PICK);
} catch {
  // Storage blocked: the pick still works for this visit.
}

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/** One line along the top: closed, or as it looks with the drawer open. */
function topLine(style, open) {
  const parts = RES.map((r) => {
    const now = el('span', { className: 'now' });
    const [white, green, red] = ['have', 'gain', 'loss'].map((className) => el('i', { className }));
    const income = el('span', { className: 'rate' });
    const box = el('span', { className: 'r' },
      el('img', { src: `./art/${r.id}.png`, alt: r.name }),
      el('span', { className: 'sum' }, now, el('span', { className: 'bar' }, white, green, red), el('span', { className: 'cap', textContent: '' })),
      income);
    return { box, cap: box.querySelector('.cap'), now, white, green, red, income };
  });
  const top = el('div', { className: `top ${open ? 'open' : 'closed'}${style.old ? ' old' : ''}` },
    el('span', { className: 'menu' }, el('i'), el('i'), el('i')),
    el('span', { className: 'all' }, ...parts.map((p) => p.box)),
    el('span', { className: 'temp' }, el('img', { src: './art/temperature.png', alt: '' }), '16°'));
  const draw = (showRates) => RES.forEach((r, i) => {
    const p = parts[i];
    const pct = (n) => `${(n / caps[i]) * 100}%`;
    const change = rate[i] * style.ahead;
    const gain = Math.min(caps[i] - have[i], Math.max(0, change));
    const loss = Math.min(have[i], Math.max(0, -change));
    p.now.textContent = Math.floor(have[i]).toLocaleString('en-US');
    p.box.classList.toggle('full', have[i] >= caps[i]);
    p.cap.textContent = caps[i].toLocaleString('en-US');
    p.white.style.width = pct(have[i]);
    p.green.style.left = pct(have[i]);
    p.green.style.width = pct(gain);
    p.red.style.left = pct(have[i] - loss);
    p.red.style.width = pct(loss);
    p.income.hidden = !showRates;
    p.income.classList.toggle('falling', rate[i] < 0);
    p.income.textContent = `${rate[i] < 0 ? '−' : '+'}${Math.abs(rate[i])}`;
  });
  return { top, draw };
}

const cards = STYLES.map((style) => {
  const closed = topLine(style, false);
  const open = style.old ? null : topLine(style, true);
  const pickButton = el('button', { onclick: () => pick(style.id) });
  const box = el('section', { className: 'card' },
    el('div', { className: 'head' }, el('h2', { textContent: style.name }), pickButton),
    el('p', { className: 'dim', textContent: style.text }),
    ...(open ? [el('p', { className: 'what', textContent: 'Drawer closed' })] : []),
    el('div', { className: 'screen' }, closed.top),
    ...(open ? [el('p', { className: 'what', textContent: 'Drawer open' }), el('div', { className: 'screen' }, open.top)] : []));
  return { style, box, pickButton, lines: [closed, open].filter(Boolean) };
});

const rows = RES.map((r, i) => {
  const make = (label, min, max, set) => {
    const input = el('input', { type: 'range', min, max, step: 5 });
    input.setAttribute('aria-label', `${r.name} ${label}`);
    const text = el('span');
    input.oninput = () => {
      set(Number(input.value));
      draw();
    };
    return { input, text, row: el('label', {}, el('img', { src: `./art/${r.id}.png`, alt: '' }), label, input, text) };
  };
  return { held: make('held', 0, r.cap, (v) => (have[i] = v)), income: make('per tick', -200, 250, (v) => (rate[i] = v)) };
});

let showRates = false;
let thick = 2;
const toggle = (text, on, change) => {
  const b = el('button', { textContent: text });
  const show = () => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  };
  b.onclick = () => {
    on = !on;
    show();
    change(on);
    draw();
  };
  show();
  return b;
};
const thickness = el('button');
thickness.onclick = () => {
  thick = thick === 4 ? 2 : thick + 1;
  draw();
};

const copy = el('button', { textContent: 'Copy my choice for Claude' });
copy.onclick = async () => {
  const text = `Resource bar (previews/resource-bar): the chosen version, ${chosen.look()}.`;
  try {
    await navigator.clipboard.writeText(text);
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my choice for Claude'), 1500);
  } catch {
    prompt('Copy this:', text);
  }
};

const chosen = chosenVersion(RES, []);
const page = document.getElementById('page');
page.classList.add('phone');
page.append(
  el('div', { className: 'line' }, ...SCENES.map((s) => el('button', { textContent: s.name, onclick: () => scene(s) }))),
  el('div', { className: 'sliders' }, ...rows.flatMap((r) => [r.held.row, r.income.row])),
  el('div', { className: 'line' },
    toggle('Time running', true, (on) => (running = on)),
    toggle('Phone width', true, (on) => page.classList.toggle('phone', on)),
    copy),
  chosen.box,
  el('h2', { className: 'earlier', textContent: 'Earlier: the styles it was picked from' }),
  el('div', { className: 'line' }, toggle('Income numbers', false, (on) => (showRates = on)), thickness),
  ...cards.map((c) => c.box),
);

function scene(s) {
  have = [...s.have];
  rate = [...s.rate];
  caps = s.cap ?? RES.map((r) => r.cap);
  draw();
}

function pick(id) {
  picked = picked === id ? null : id;
  try {
    if (picked) localStorage.setItem(PICK, picked);
    else localStorage.removeItem(PICK);
  } catch {
    // Storage blocked: the pick still works for this visit.
  }
  draw();
}

function draw() {
  page.style.setProperty('--thick', `${thick}px`);
  thickness.textContent = `Line: ${thick}px`;
  chosen.draw({ have, rate, cap: caps });
  rows.forEach((r, i) => {
    r.held.input.max = caps[i];
    r.income.input.min = -caps[i] / 5;
    r.income.input.max = caps[i] / 4;
    r.held.input.value = have[i];
    r.held.text.textContent = Math.floor(have[i]);
    r.income.input.value = rate[i];
    r.income.text.textContent = `${rate[i] < 0 ? '−' : '+'}${Math.abs(rate[i])}`;
  });
  for (const c of cards) {
    c.box.classList.toggle('picked', picked === c.style.id);
    c.pickButton.textContent = picked === c.style.id ? 'Picked' : 'Pick';
    c.pickButton.classList.toggle('on', picked === c.style.id);
    for (const l of c.lines) l.draw(showRates);
  }
}

scene(SCENES[0]);
let elapsed = 0;
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = running ? Math.min(1, (now - last) / 1000) : 0;
  last = now;
  elapsed += dt;
  if (elapsed >= CYCLE) {
    elapsed -= CYCLE;
    chosen.pay();
    have = have.map((n, i) => Math.min(caps[i], Math.max(0, n + rate[i])));
    draw();
  }
  chosen.tick(dt, elapsed);
}, 100);
