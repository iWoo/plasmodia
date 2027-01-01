// A burst on the sun, a wait, then aurorae: three looks for them, on a planet seen from space.

import { AIR, LOOKS, paintAurorae } from './aurora.js';
import { el, makeChoices } from './choices.js';
import { drawSun, loadPlanet, makeView, moveFlares, paintPlanet, planetPixels, stars } from './space.js';

const planet = await loadPlanet();
const names = Object.fromEntries(Object.entries(LOOKS).map(([id, l]) => [id, l.name]));
/** Seconds of game time: one spin, and the calm before each burst here. */
const SPIN = 300;
const CALM = 20;
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
const remember = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem(`preview.aurorae.${key}`);
    localStorage.setItem(`preview.aurorae.${key}`, value);
  } catch {
    // (Not remembered: everything else still works.)
  }
  return null;
};

// ---------- What happens when ----------

/** Seconds from the burst until the first light: the smaller the sun looks, the further it is, and the longer it takes. */
const waitOf = (now) => Math.round((now.wait * 60) / (now.size / 100));
const endOf = (now) => waitOf(now) + now.rise + now.stay * 60 + now.fade;
/** How active the sun is, and how strong the aurorae are (0 to 1), `t` seconds after the burst. */
function at(now, t) {
  const sun = t < 0 ? 0 : t < 3 ? t / 3 : Math.exp((-(t - 3) / now.calm) * 2.5);
  const since = t - waitOf(now);
  const up = smooth(since / now.rise);
  const down = 1 - smooth((since - now.rise - now.stay * 60) / now.fade);
  // (While it lasts it swells and sinks a little.)
  const swell = 0.85 + 0.15 * Math.sin(since / 17) * Math.sin(since / 7.3 + 1);
  return { sun: sun < 0.01 ? 0 : sun, aurora: since < 0 ? 0 : up * down * swell };
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function words(now, t) {
  const wait = waitOf(now);
  if (t < 0) return 'A calm sun';
  if (t < wait) return `${t < now.calm ? 'The sun bursts, then calms down.' : 'On its way.'} Aurorae in ${clock(wait - t)}`;
  if (t < wait + now.rise) return 'The aurorae begin';
  if (t < wait + now.rise + now.stay * 60) return 'Aurorae';
  return t < endOf(now) ? 'The aurorae fade' : 'Over, until the next burst';
}

// ---------- The pictures ----------

const panels = Object.entries(LOOKS).map(([id, look]) => {
  const canvas = el('canvas');
  canvas.setAttribute('aria-label', look.name);
  const button = el('button', { type: 'button', onclick: () => choices.set('look', id) }, look.name, el('small', { textContent: look.about }));
  const box = el('div', {}, canvas, button);
  document.querySelector('#views').append(box);
  return { id, box, button, ctx: canvas.getContext('2d') };
});
const views = document.querySelector('#views');
const chosen = el('span');
let show = remember('show') === 'all' ? 'all' : 'one';
const toggles = Object.entries({ one: 'Only the chosen one', all: 'All' }).map(([id, name]) => {
  const b = el('button', { type: 'button', textContent: name });
  b.onclick = () => {
    show = id;
    remember('show', id);
    layout();
  };
  return [id, b];
});
document.querySelector('#show').append(...toggles.map(([, b]) => b), chosen);

/** Everything that stays the same until a setting or the size changes. */
let scene = null;
function layout() {
  const { now } = choices;
  views.classList.toggle('one', show === 'one');
  chosen.textContent = show === 'one' ? names[now.look] : '';
  for (const [id, b] of toggles) {
    b.classList.toggle('picked', show === id);
    b.setAttribute('aria-pressed', show === id);
  }
  for (const p of panels) {
    p.button.classList.toggle('picked', p.id === now.look);
    p.button.setAttribute('aria-pressed', p.id === now.look);
    p.box.hidden = show === 'one' && p.id !== now.look;
  }
  const room = panels.find((p) => !p.box.hidden).ctx.canvas.getBoundingClientRect();
  const each = room.width > 560 ? 3 : room.width > 300 ? 2 : 1;
  const [w, h] = [room.width, room.height].map((v) => Math.max(16, Math.ceil(v / each)));
  for (const p of panels) if (!p.box.hidden && (p.ctx.canvas.width !== w || p.ctx.canvas.height !== h)) Object.assign(p.ctx.canvas, { width: w, height: h });
  const view = makeView(w, h, now.around, now.tilt);
  const key = [w, h, now.around, now.tilt].join();
  if (scene?.key !== key) {
    const back = canvasOf(w, h);
    stars(back, w, h);
    const ground = canvasOf(w, h);
    const glow = canvasOf(w, h);
    scene = { key, view, back, ground, glow, pixels: planetPixels(planet, view), image: ground.createImageData(w, h), light: glow.createImageData(w, h) };
  }
}

// ---------- The time ----------

let t = -CALM;
let playing = true;
let speed = Number(remember('speed') ?? 10) || 10;
const slider = el('input', { type: 'range', min: -CALM, step: 1, ariaLabel: 'Time since the burst' });
slider.oninput = () => {
  t = Number(slider.value);
  playing = false;
  draw();
};
const play = el('button', { type: 'button', onclick: () => (playing = !playing) });
const jump = (name, to) => el('button', { type: 'button', textContent: name, onclick: () => ((t = to(choices.now)), (playing = true)) });
const speeds = [1, 10, 30].map((n) => {
  const b = el('button', { type: 'button', textContent: `${n}×` });
  b.ariaLabel = n === 1 ? 'Real time' : `${n} times faster`;
  b.onclick = () => {
    speed = n;
    remember('speed', n);
  };
  return [n, b];
});
const said = el('span');
document.querySelector('#time').append(said, play, slider, jump('The burst', () => -2), jump('The aurorae', (now) => waitOf(now) - 5), ...speeds.map(([, b]) => b));

let seconds = 0;
function draw() {
  const { now } = choices;
  const { view, back, ground, glow, pixels, image, light } = scene;
  const state = at(now, t);
  const turn = t / SPIN;
  const slowest = { bright: now.bright / 100, height: now.height / 100, ring: now.ring, day: now.day / 100, speed: now.speed / 100 };
  paintPlanet(image, planet, pixels, turn);
  ground.putImageData(image, 0, 0);
  for (const p of panels) {
    if (p.box.hidden) continue;
    const { ctx } = p;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back.canvas, 0, 0);
    drawSun(ctx, view, now.size / 100, state.sun, now.burst / 100);
    ctx.drawImage(ground.canvas, 0, 0);
    if (!state.aurora) continue;
    paintAurorae(light, view, p.id, now.air, state.aurora, turn, seconds, slowest);
    glow.putImageData(light, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow.canvas, 0, 0);
  }
  slider.max = endOf(now) + CALM;
  slider.value = t;
  said.textContent = words(now, t);
  play.textContent = playing ? 'Pause' : 'Play';
  for (const [n, b] of speeds) b.classList.toggle('picked', n === speed);
}

// (20 pictures a second, as the game draws its planet when nothing else moves.)
let last = performance.now();
function frame(time) {
  requestAnimationFrame(frame);
  const dt = (time - last) / 1000;
  if (dt < 0.048) return;
  last = time;
  const step = Math.min(0.2, dt);
  seconds += step;
  if (playing) t += step * speed;
  if (t > endOf(choices.now) + CALM) t = -CALM;
  moveFlares(step, at(choices.now, t).sun, choices.now.burst / 100);
  draw();
}

const choices = makeChoices({
  title: 'Aurorae',
  folder: 'previews/aurorae',
  choices: {
    look: { title: 'Look', first: 'curtains', options: names },
    air: { title: 'Colours (each planet could have its own, from its air)', first: 'both', options: Object.fromEntries(Object.entries(AIR).map(([id, a]) => [id, a.name])) },
    bright: { title: 'How bright', first: 100, min: 20, max: 200, step: 10, unit: '%' },
    height: { title: 'How tall the rays are (of the planet\'s radius)', first: 14, min: 2, max: 40, step: 1, unit: '%' },
    ring: { title: 'How far the ring is from the pole', first: 22, min: 8, max: 45, step: 1, unit: '°' },
    speed: { title: 'How fast they move', first: 100, min: 20, max: 300, step: 10, unit: '%' },
    day: { title: 'How much still shows on the day side', first: 15, min: 0, max: 100, step: 5, unit: '%' },
    burst: { title: 'The sun: how strong the burst is', first: 100, min: 0, max: 200, step: 10, unit: '%' },
    calm: { title: 'The sun: calms down over', first: 90, min: 10, max: 300, step: 10, unit: ' seconds' },
    wait: { title: 'From the burst to the first light, with the sun as large as now', first: 4, min: 0.5, max: 15, step: 0.5, unit: ' minutes' },
    rise: { title: 'The aurorae grow over', first: 60, min: 5, max: 240, step: 5, unit: ' seconds' },
    stay: { title: 'They stay for', first: 3, min: 0.5, max: 15, step: 0.5, unit: ' minutes' },
    fade: { title: 'They fade over', first: 120, min: 10, max: 300, step: 10, unit: ' seconds' },
    every: { title: 'A burst about every (not shown here; a spin is 5 minutes)', first: 8, min: 2, max: 40, step: 1, unit: ' spins' },
    size: { title: 'Only for this preview: the sun\'s size (100%: as in the game). It changes the wait too', first: 100, min: 40, max: 250, step: 10, unit: '%' },
    around: { title: 'Only for this preview: round the planet, away from the sun', first: 38, min: -180, max: 180, step: 2, unit: '°' },
    tilt: { title: 'Only for this preview: the north pole leans toward you', first: 24, min: -80, max: 80, step: 2, unit: '°' },
  },
  changed: () => layout(),
});
new ResizeObserver(layout).observe(views);
queueMicrotask(() => requestAnimationFrame(frame));
