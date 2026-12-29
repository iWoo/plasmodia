// Planet and nebula: the polluted and the restored planet against the nebula in different colours.

import { el, makeChoices } from './choices.js';
import { globe } from './globe.js';
import { loadNebula, look, palette } from './nebula.js';

// name, what it's like, then its colours: gas, thin dust, the glow in the dust, the brightest glow.
const SKIES = {
  today: ['Flame violet', "The game's nebula today.", '#6136a3', '#5a2814', '#9a4a1c', '#d48636'],
  dusk: ['Quiet dusk', 'The same colours, dimmer: the planet comes forward.', '#3f2769', '#3a1d14', '#64321a', '#94602c'],
  teal: ['Teal and gold', 'Oxygen green-blue with warm dust, as in many space photographs.', '#1f6672', '#4a2a18', '#9a5626', '#e0a852'],
  blue: ['Starlit blue', 'Dust lit by young blue stars. Cool all over.', '#2f58a6', '#20283c', '#4a6ca8', '#9cbce0'],
  rose: ['Rose', 'Glowing hydrogen: red and pink.', '#8f2f56', '#3c1a22', '#b44c3a', '#eca070'],
  ash: ['Ash', 'Nearly without colour: only the planet has any.', '#465064', '#272329', '#6c5448', '#a88868'],
  gold: ['Old gold', 'Sepia: close to the haze, far from clean water.', '#80602c', '#33231a', '#a86c2c', '#e4b45c'],
  neon: ['Magenta and cyan', 'The boldest.', '#7c2f8e', '#1c2c46', '#1f7c94', '#6cccd6'],
};
const NEBULA = ['gas', 'dust', 'glow', 'gold'];
const MODES = { side: 'Side by side', split: 'Half and half', flip: 'One at a time' };

const canvas = document.querySelector('#view canvas');
const view = document.getElementById('view');
const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
const state = { mode: 'side', healthy: false, cut: 0.5, sky: 0.76, turn: 0.12 };
let choices = null;
let ready = false;

// ---------- Drawing ----------

/** The last few pictures made, by what they show (making them is the slow part). */
function kept(most, make) {
  const all = new Map();
  return (...of) => {
    const key = JSON.stringify(of);
    if (!all.has(key)) all.set(key, make(...of));
    const it = all.get(key);
    all.delete(key);
    all.set(key, it);
    if (all.size > most) all.delete(all.keys().next().value);
    return it;
  };
}
const lookOf = kept(6, look);
const globeOf = kept(12, globe);

/** A sky with the planet in front: mode as in MODES. */
function draw(target, w, h, colours, mode) {
  if (target.width !== w || target.height !== h) Object.assign(target, { width: w, height: h });
  const ctx = target.getContext('2d');
  const picture = ctx.createImageData(w, h);
  const px = new Uint32Array(picture.data.buffer);
  // (Side by side: the same part of the sky behind both, to compare fairly.)
  const across = mode === 'side' ? Math.ceil(w / 2) : w;
  const which = lookOf(across, h, state.sky);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) px[i] = colours[which[y * across + (x % across)]];
  ctx.putImageData(picture, 0, 0);

  const planet = { dirty: rgb(choices.dirty), clean: rgb(choices.clean), haze: rgb(choices.haze) };
  const r = Math.round(mode === 'side' ? Math.min(h * 0.38, w * 0.19) : Math.min(h * 0.4, w * 0.4));
  const put = (healthy, x) => {
    const g = globeOf(r, healthy, state.turn, planet);
    ctx.drawImage(g, Math.round(x - g.width / 2), Math.round(h / 2 - g.height / 2));
  };
  if (mode === 'side') {
    put(0, w * 0.25);
    put(1, w * 0.75);
    ctx.fillStyle = '#0b0f16';
    ctx.fillRect(across - 1, 0, 2, h);
  } else if (mode === 'flip') put(state.healthy ? 1 : 0, w / 2);
  else {
    const cut = Math.round(w * state.cut);
    for (const healthy of [0, 1]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(healthy ? cut : 0, 0, healthy ? w - cut : cut, h);
      ctx.clip();
      put(healthy, w / 2);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff80';
    ctx.fillRect(cut, 0, 1, h);
  }
}

let asked = false;
/** Draws again on the next frame (once, however often it's asked). */
function redraw() {
  if (asked || !ready || !choices) return;
  asked = true;
  requestAnimationFrame(() => {
    asked = false;
    const box = canvas.getBoundingClientRect();
    draw(canvas, Math.max(2, Math.round(box.width / 2)), Math.max(2, Math.round(box.height / 2)), palette(choices), state.mode);
    for (const { key, picture, button } of cards) {
      const [, , ...hex] = SKIES[key];
      draw(picture, 200, 100, palette({ ...Object.fromEntries(NEBULA.map((n, i) => [n, hex[i]])), brightness: choices.brightness }), 'side');
      const picked = NEBULA.every((n, i) => choices[n] === hex[i]);
      button.classList.toggle('picked', picked);
      button.setAttribute('aria-pressed', picked);
    }
    for (const [mode, b] of Object.entries(modes)) {
      b.classList.toggle('picked', state.mode === mode);
      b.setAttribute('aria-pressed', state.mode === mode);
    }
    modes.flip.textContent = state.mode === 'flip' ? `${MODES.flip}: ${state.healthy ? 'restored' : 'polluted'}` : MODES.flip;
    view.className = state.mode;
  });
}

// ---------- What can be pressed ----------

const cards = Object.entries(SKIES).map(([key, [name, about, ...hex]]) => {
  const picture = document.createElement('canvas');
  const button = el('button', { type: 'button', onclick: () => NEBULA.forEach((n, i) => made.set(n, hex[i])) }, picture, el('span', { textContent: name }), el('small', { textContent: about }));
  document.getElementById('skies').append(button);
  return { key, picture, button };
});

const modes = {};
for (const [mode, name] of Object.entries(MODES)) {
  modes[mode] = el('button', {
    type: 'button',
    textContent: name,
    onclick: () => {
      // (Pressed again: the other planet.)
      if (mode === 'flip' && state.mode === 'flip') state.healthy = !state.healthy;
      state.mode = mode;
      redraw();
    },
  });
  document.getElementById('modes').append(modes[mode]);
}

const cutAt = (e) => {
  const box = view.getBoundingClientRect();
  state.cut = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
  redraw();
};
view.addEventListener('pointerdown', (e) => {
  if (state.mode === 'flip') state.healthy = !state.healthy;
  if (state.mode === 'split') {
    view.setPointerCapture(e.pointerId);
    cutAt(e);
  }
  redraw();
});
view.addEventListener('pointermove', (e) => state.mode === 'split' && view.hasPointerCapture(e.pointerId) && cutAt(e));
for (const id of ['sky', 'turn'])
  document.getElementById(id).oninput = (e) => {
    state[id] = e.target.value / 100;
    redraw();
  };
addEventListener('resize', redraw);

const [, , gas, dust, glow, gold] = SKIES.today;
const made = makeChoices({
  title: 'Planet and nebula',
  folder: 'previews/planet-sky',
  choices: {
    gas: { title: 'Nebula: gas', config: 'sky.nebula.gas.color', first: gas, colour: true },
    dust: { title: 'Nebula: dust, where it is thin', config: 'sky.nebula.dust.color', first: dust, colour: true },
    glow: { title: 'Nebula: glow in the dust', config: 'sky.nebula.hot[0]', first: glow, colour: true },
    gold: { title: 'Nebula: brightest glow', config: 'sky.nebula.hot[1]', first: gold, colour: true },
    brightness: { title: 'Nebula: brightness', config: 'sky.nebula.brightness', first: 100, min: 20, max: 150, step: 5, unit: '%' },
    haze: { title: 'Planet: haze', first: '#b0714a', colour: true },
    dirty: { title: 'Planet: dirty water', first: '#5a2b22', colour: true },
    clean: { title: 'Planet: clean water', first: '#22404e', colour: true },
  },
  changed: (now) => {
    choices = now;
    redraw();
  },
});

await loadNebula();
ready = true;
redraw();
