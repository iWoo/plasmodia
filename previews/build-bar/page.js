// The page: the same build bar in several styles, controls for the resources, and the pick.
// Each style is a set of class names; how they look is all in styles.css.

const PICK = 'plasmodia-previews.build-bar';
const RES = ['energy', 'metal', 'water', 'food'];
const RES_NAMES = { energy: 'energy', metal: 'metal', water: 'water', food: 'biomass' };

const STYLES = [
  { id: 'today', name: 'Today', look: 'today', text: 'What you can’t afford is slightly darker and slightly faded.' },
  { id: 'lit', name: 'A. Lit edge', look: 'new lit', text: 'What you can build has a cyan edge. The rest is grey. The simplest and quietest.' },
  { id: 'fill', name: 'B. Fills up', look: 'new fill', text: 'Grey pictures fill with colour from the bottom as you save. Full brightness means ready.' },
  { id: 'missing', name: 'C. What’s missing', look: 'new missing', text: 'Grey, with the icon of the resource you’re furthest from having in the corner.' },
  { id: 'strips', name: 'D. Status strip', look: 'new strips', text: 'A strip under each picture: orange grows as you save, solid cyan is ready, broken orange needs more storage.' },
  { id: 'chosen', name: 'F. Chosen: a cup that fills, then the lit edge', look: 'new lit cup', text: 'The background fills from the bottom with the share of the whole price you have. Cyan edge and a brighter background when ready. Dashed orange edge when you need more storage.' },
  { id: 'mix', name: 'E. Lit edge + fills up + what’s missing', look: 'new lit fill missing', text: 'Cyan edge when ready. Until then, the picture fills up and the corner shows what to save. A short flash when one becomes ready.' },
];

// Prices of the first of each building (copied from the game in v220).
const BUILDINGS = [
  ['Solar Panel', 'solar-panel', { metal: 200 }],
  ['Mine', 'mine', { energy: 200 }],
  ['Water Generator', 'water-generator', { energy: 160, metal: 100 }],
  ['Bioreactor', 'bio-generator', { water: 160, energy: 100 }],
  ['Salvager', 'salvager', { energy: 300 }],
  ['Research Lab', 'research-lab', { metal: 800, energy: 600 }],
  ['Geothermal Generator', 'geothermal-generator', { metal: 800, energy: 400 }],
  ['Climate Regulator', 'climate-regulator', { metal: 900, energy: 600 }],
  ['Battery Bank', 'battery-bank', { metal: 400 }],
  ['Metal Depot', 'metal-depot', { energy: 400 }],
  ['Water Tank', 'water-tank', { metal: 300, energy: 200 }],
  ['Biomass Silo', 'food-silo', { metal: 300, water: 200 }],
].map(([name, art, cost]) => ({ name, art, cost }));

const SCENES = [
  { name: 'Some of each', have: { energy: 420, metal: 260, water: 90, food: 0 }, cap: 850, lab: true },
  { name: 'Just landed', have: { energy: 210, metal: 120, water: 40, food: 0 }, cap: 1000, lab: false },
  { name: 'Almost there', have: { energy: 185, metal: 190, water: 150, food: 0 }, cap: 1000, lab: true },
  { name: 'Rich', have: { energy: 1000, metal: 1000, water: 800, food: 300 }, cap: 1000, lab: true },
];
const PER_SECOND = { energy: 40, metal: 30, water: 20, food: 10 };

const state = { have: {}, cap: 1000, lab: true };
let running = false;
let picked = null;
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

/** A building's state, how far along saving for it is (0 to 1), and the resource furthest from enough. */
function look(b) {
  if (b.name === 'Research Lab' && state.lab) return { is: 'built', p: 1, short: null };
  let p = 1;
  let short = null;
  let over = null;
  for (const [r, n] of Object.entries(b.cost)) {
    const part = Math.min(1, state.have[r] / n);
    if (part < p) [p, short] = [part, r];
    if (n > state.cap && state.have[r] < n) over = r;
  }
  if (over) return { is: 'storage', p, short: over };
  return { is: short ? 'saving' : 'ready', p, short };
}

function describe(b) {
  const s = look(b);
  const cost = Object.entries(b.cost).map(([r, n]) => `${n} ${RES_NAMES[r]}`).join(', ');
  if (s.is === 'built') return `${b.name}: already built, only one allowed`;
  if (s.is === 'ready') return `${b.name}: can build now (${cost})`;
  if (s.is === 'storage') return `${b.name}: costs more ${RES_NAMES[s.short]} than you can store (${cost})`;
  return `${b.name}: still saving, most of all ${RES_NAMES[s.short]} (${cost})`;
}

const cards = STYLES.map((style) => {
  const says = el('p', { className: 'dim', textContent: 'Point at or tap a building.' });
  const buttons = BUILDINGS.map((b, n) => {
    const badge = el('img', { alt: '' });
    const e = el('button', { className: 'b' },
      el('span', { className: 'pic' },
        el('img', { className: 'grey', src: `./art/${b.art}.png`, alt: '' }),
        el('img', { className: 'colour', src: `./art/${b.art}.png`, alt: '' })),
      el('span', { className: 'key', textContent: n + 1 }),
      el('span', { className: 'strip' }, el('i')),
      el('span', { className: 'badge' }, badge),
      el('span', { className: 'tick', textContent: '✓' }));
    const tell = () => (says.textContent = describe(b));
    e.onpointerenter = tell;
    e.onclick = tell;
    return { b, e, badge, was: '' };
  });
  const pickButton = el('button', { onclick: () => pick(style.id) });
  const box = el('section', { className: 'card' },
    el('div', { className: 'head' }, el('h2', { textContent: style.name }), pickButton),
    el('p', { className: 'dim', textContent: style.text }),
    el('div', { className: `bar ${style.look}` }, ...buttons.map((x) => x.e)),
    says);
  return { style, box, buttons, pickButton };
});

const sliders = RES.map((r) => {
  const input = el('input', { type: 'range', min: 0, step: 5 });
  input.setAttribute('aria-label', RES_NAMES[r]);
  const text = el('span');
  input.oninput = () => {
    state.have[r] = Number(input.value);
    draw();
  };
  return { r, input, text, row: el('label', {}, el('img', { src: `./art/${r}.png`, alt: '' }), input, text) };
});
const capInput = el('input', { type: 'range', min: 500, max: 1500, step: 50 });
capInput.setAttribute('aria-label', 'storage limit');
const capText = el('span');
capInput.oninput = () => {
  state.cap = Number(capInput.value);
  for (const r of RES) state.have[r] = Math.min(state.have[r], state.cap);
  draw();
};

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
  };
  show();
  return b;
};

const copy = el('button', { textContent: 'Copy my pick for Claude' });
copy.onclick = async () => {
  const name = STYLES.find((s) => s.id === picked)?.name ?? 'none yet';
  const text = `Build bar (previews/build-bar): ${name}.`;
  try {
    await navigator.clipboard.writeText(text);
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my pick for Claude'), 1500);
  } catch {
    prompt('Copy this:', text);
  }
};

document.getElementById('page').append(
  el('div', { className: 'line' }, ...SCENES.map((s) => el('button', { textContent: s.name, onclick: () => scene(s) }))),
  el('div', { className: 'sliders' }, ...sliders.map((s) => s.row), el('label', {}, el('span', { textContent: '▣' }), capInput, capText)),
  el('div', { className: 'line' },
    toggle('Income running', false, (on) => (running = on)),
    toggle('Phone layout', false, (on) => document.body.classList.toggle('phone', on)),
    toggle('Without colour', false, (on) => document.body.classList.toggle('nocolour', on))),
  ...cards.map((c) => c.box),
  el('div', { className: 'line' }, copy),
);

function scene(s) {
  state.have = { ...s.have };
  state.cap = s.cap;
  state.lab = s.lab;
  for (const r of RES) state.have[r] = Math.min(state.have[r], s.cap);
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
  for (const s of sliders) {
    s.input.max = state.cap;
    s.input.value = state.have[s.r];
    s.text.textContent = `${Math.floor(state.have[s.r])}/${state.cap}`;
  }
  capInput.value = state.cap;
  capText.textContent = `limit ${state.cap}`;
  for (const c of cards) {
    c.box.classList.toggle('picked', picked === c.style.id);
    c.pickButton.textContent = picked === c.style.id ? 'Picked' : 'Pick';
    c.pickButton.classList.toggle('on', picked === c.style.id);
    for (const x of c.buttons) {
      const s = look(x.b);
      x.e.style.setProperty('--p', s.p.toFixed(3));
      const all = Object.entries(x.b.cost);
      x.e.style.setProperty('--share', all.reduce((a, [r, n]) => a + Math.min(n, state.have[r]), 0) / all.reduce((a, [, n]) => a + n, 0));
      x.e.setAttribute('aria-label', describe(x.b));
      if (s.short) x.badge.src = `./art/${s.short}.png`;
      if (s.is === x.was) continue;
      // (Flashes only when saving up has just finished.)
      x.e.className = `b ${s.is}${s.is === 'ready' && x.was ? ' just' : ''}`;
      x.was = s.is;
    }
  }
}

scene(SCENES[0]);
setInterval(() => {
  if (!running) return;
  for (const r of RES) state.have[r] = Math.min(state.cap, state.have[r] + PER_SECOND[r] / 5);
  draw();
}, 200);
