// Ways to show and change the zoom level. The designs are controls.js, the stand-in map is scene.js, the buttons, sliders and
// copy button are choices.js.

import { el, makeChoices } from './choices.js';
import { DESIGNS } from './controls.js';
import { LEVELS, draw, ready } from './scene.js';

const view = document.querySelector('#view');
const canvas = el('canvas');
const g = canvas.getContext('2d');
const checklist = el('div', { id: 'checklist' }, el('b', { textContent: 'Restoration protocol' }), ...['Build two Solar Panels', 'Build a Salvager', 'Build a Metal Depot'].map((s) => el('span', { textContent: `▢ ${s}` })), el('hr'), ...['Biological', 'Air', 'Land', 'Water'].map((s) => el('span', { textContent: `▢ ${s}` })));
view.append(canvas, el('div', { id: 'top', textContent: '⚡ 300   ▤ 300   ● 200   ❧ 200' }), checklist, el('div', { id: 'bar', textContent: 'Build bar' }));

let look = null;
let levels = LEVELS;
let control = null;
/** The level asked for, where the picture is on its way there, and where a finger holds the control (null: nowhere). */
let want = 5;
let z = 5;
let held = null;

const cards = new Map();
const { set } = makeChoices({
  title: 'Zoom control',
  folder: 'previews/zoom-control',
  choices: {
    design: { title: 'Design', first: 'tether', options: Object.fromEntries(Object.entries(DESIGNS).map(([id, d]) => [id, d.name])), own: true },
    words: { title: 'Words', first: 'name', options: { px: 'Pixels (before)', name: 'Names', height: 'Height (km)', times: 'Magnification' } },
    show: { title: 'Which words show', first: 'now', options: { all: 'All', use: 'This level; all while in use', now: 'Only this level' } },
    fade: { title: 'The word fades after (0: it stays)', first: 2, min: 0, max: 6, step: 0.5, unit: ' s' },
    hint: { title: 'Signs that it moves', first: 'both', options: { none: 'None', arrows: 'Small arrows', nudge: 'A nudge at the start', both: 'Both' } },
    ends: { title: 'Buttons at the ends', first: 'yes', options: { no: 'No', yes: '− and +' } },
    side: { title: 'Side of the screen', first: 'right', options: { left: 'Left (before)', right: 'Right' } },
    gap: { title: 'Space between levels', first: 20, min: 16, max: 36, step: 1, unit: ' px' },
    follow: { title: 'Time to zoom one level', first: 0.4, min: 0.1, max: 1, step: 0.05, unit: ' s' },
    screen: { title: 'Try it on', first: innerWidth < 700 ? 'phone' : 'computer', options: { computer: 'A computer', phone: 'A phone' } },
    list: { title: 'With the checklist', first: 'open', options: { folded: 'Folded', open: 'Open' } },
  },
  changed: (now) => {
    const before = look;
    look = { ...now };
    for (const [id, card] of cards) {
      card.classList.toggle('picked', id === now.design);
      card.setAttribute('aria-pressed', id === now.design);
    }
    view.className = `${now.screen} ${now.side} checklist-${now.list}`;
    const shown = LEVELS.filter((l) => now.screen === 'phone' || !l.phone);
    if (shown.length !== levels.length) {
      // (The same view, though it's another step on this screen.)
      const at = levels[want];
      levels = shown;
      want = z = Math.max(0, levels.findIndex((l) => l === at || l.px > at.px));
    }
    build(!before || before.design !== now.design || before.hint !== now.hint);
  },
});
for (const [id, d] of Object.entries(DESIGNS)) {
  const card = el('button', { type: 'button', onclick: () => set('design', id) }, d.name, el('span', { textContent: d.about }));
  cards.set(id, card);
}
document.querySelector('.cards').append(...cards.values());

const go = (level) => (want = Math.max(0, Math.min(levels.length - 1, level)));

/** A small picture of a level, for the design that shows them. */
function picture(i) {
  const large = el('canvas', { width: 320, height: 200 });
  draw(large.getContext('2d'), 320, 200, i, levels);
  const c = el('canvas', { width: 80, height: 50 });
  const small = c.getContext('2d');
  small.imageSmoothingQuality = 'high';
  small.drawImage(large, 0, 0, 80, 50);
  return c;
}

function build(nudge) {
  control?.element.remove();
  held = null;
  const word = (l) => (look.words === 'px' && l.px ? `${l.px}px` : look.words === 'px' ? l.name : l[look.words]);
  control = DESIGNS[look.design].make({ levels, word, gap: look.gap, buttons: look.ends === 'yes', picture, step: (d) => go(want + d) });
  const { element: e, reach, drag } = control;
  e.classList.add(`show-${look.show}`);
  // (Only when it's the only one that shows.)
  e.classList.toggle('fades', look.fade > 0 && look.show === 'now');
  e.style.setProperty('--fade', `${look.fade}s`);
  e.classList.toggle('arrows', look.hint === 'arrows' || look.hint === 'both');
  e.classList.toggle('nudge', nudge && (look.hint === 'nudge' || look.hint === 'both'));
  Object.assign(e, { tabIndex: 0, role: 'slider', ariaLabel: 'Zoom level', ariaOrientation: 'vertical', ariaValueMin: '0', ariaValueMax: String(levels.length - 1) });

  let from = null;
  const place = (ev) => {
    const r = reach.getBoundingClientRect();
    return ((ev.clientY - r.top) / r.height) * levels.length - 0.5;
  };
  const clamp = (v) => Math.max(0, Math.min(levels.length - 1, v));
  e.onpointerdown = (ev) => {
    if (ev.target.closest('.end')) return;
    e.setPointerCapture(ev.pointerId);
    e.classList.add('using');
    e.classList.remove('nudge');
    from = { y: ev.clientY, want, moved: false };
    if (drag === 'place') {
      held = clamp(place(ev));
      go(Math.round(held));
    }
  };
  e.onpointermove = (ev) => {
    if (!from) return;
    if (Math.abs(ev.clientY - from.y) > 4) from.moved = true;
    if (drag === 'place') held = clamp(place(ev));
    else if (from.moved) held = clamp(from.want - (ev.clientY - from.y) / look.gap);
    if (held !== null) go(Math.round(held));
  };
  e.onpointerup = e.onpointercancel = (ev) => {
    if (!from) return;
    // A tap on something that turns: toward the end that was tapped (on a scale, to the level there).
    if (drag === 'turn' && !from.moved && ev.type === 'pointerup') {
      const r = reach.getBoundingClientRect();
      const steps = (ev.clientY - (r.top + r.height / 2)) / look.gap;
      go(want + (look.design === 'tape' ? Math.round(steps) : Math.sign(steps)));
    }
    from = held = null;
    e.classList.remove('using');
  };
  e.onkeydown = (ev) => {
    const d = { ArrowUp: -1, ArrowDown: 1 }[ev.key];
    if (!d) return;
    ev.preventDefault();
    go(want + d);
  };
  view.append(e);
  if (document.activeElement === document.body) e.blur();
}

// The mouse wheel over the picture, as in the game: one level at a time.
let wheelAt = 0;
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.timeStamp < wheelAt + 90 || !e.deltaY) return;
  wheelAt = e.timeStamp;
  go(want + (e.deltaY < 0 ? 1 : -1));
}, { passive: false });

let last = 0;
let drawn = '';
function frame(now) {
  requestAnimationFrame(frame);
  if (!control) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  z += (want - z) * (1 - Math.exp((-dt * 4) / look.follow));
  if (Math.abs(want - z) < 0.004) z = want;
  control.move(held ?? z, want);
  control.element.ariaValueNow = String(want);
  control.element.ariaValueText = levels[want].name;
  const w = view.clientWidth;
  const h = view.clientHeight;
  // (Only when something changed.)
  const key = `${w} ${h} ${z} ${levels.length}`;
  if (key === drawn) return;
  drawn = key;
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  draw(g, w, h, z, levels);
}
// (The little pictures and the map need the art first.)
void ready.then(() => {
  build(true);
  requestAnimationFrame(frame);
});
