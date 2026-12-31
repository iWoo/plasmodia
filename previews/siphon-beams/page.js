// Siphon beams: the same ground and Siphons with each option side by side, one zoom for all.

import { OPTIONS, drawBeam, drawGlow } from './beams.js';
import { el, makeChoices } from './choices.js';
import { ACROSS, DOWN, LEVELS, makeView, paintGround, toMap, toScreen } from './view.js';

const $ = (what) => document.querySelector(what);
const picture = (name) => Object.assign(new Image(), { src: `./art/${name}.png`, onload: () => (dirty = true) });
let dirty = true;
const art = { siphon: picture('thermal-siphon'), command: picture('command-module') };

// ---------- What's on the planet (in sectors) ----------

const START = { x: 434, y: 190 };
const COMMAND = { x: 404, y: 200 };
const SIPHONS = [[436.5, 187.5], [431, 193], [380, 205], [414, 231], [466, 216], [520, 145], [325, 262], [590, 215], [250, 150]];
const cam = { ...START };
let siphons = SIPHONS.map(([x, y]) => ({ x, y }));
let zoom = 3;

// ---------- The choices ----------

let now = null;
const made = makeChoices({
  title: 'Siphon beams',
  folder: 'previews/siphon-beams',
  choices: {
    pick: { title: 'Which way they point', first: 'blend', own: true, options: Object.fromEntries(Object.entries(OPTIONS).map(([id, o]) => [id, o.name])) },
    show: { title: 'Show', first: 'all', options: { all: 'All three', one: 'Only the one picked' } },
    turn: { title: 'Blend: how they turn', first: 'point', options: { point: 'All away from one spot that slides in', evenly: 'Each turns by itself, evenly' } },
    from: { title: 'Blend: starts at zoom', first: 3, min: 0, max: 6, step: 0.5 },
    to: { title: 'Blend: finished at zoom', first: 7, min: 4, max: 7, step: 0.5 },
    tier: { title: "The Siphons' tier", first: 5, min: 1, max: 10, step: 1 },
    widest: { title: 'Options 2 and 3, toward you: at most this wide', first: 14, min: 2, max: 30, step: 1, unit: ' times' },
    fire: { title: 'Beams', first: 'on', options: { on: 'Stay on', shots: 'Fire for 5 seconds, then pause for 3' } },
    light: { title: 'Light', first: 'night', options: { night: 'Night', day: 'Day' } },
  },
  changed: (all) => {
    now = all;
    dirty = true;
    $('#views').classList.toggle('one', now.show === 'one');
    for (const p of panels) {
      p.box.hidden = now.show === 'one' && now.pick !== p.id;
      p.button.classList.toggle('picked', now.pick === p.id);
      p.button.setAttribute('aria-pressed', now.pick === p.id);
    }
  },
});
// (What the zoom numbers mean.)
$('#choices h2').after(el('p', { textContent: `Zooms: ${LEVELS.slice(0, 8).map((name, i) => `${i} ${name}`).join(', ')}.` }));

const panels = Object.entries(OPTIONS).map(([id, option]) => {
  const canvas = el('canvas', { ariaLabel: option.name });
  const button = el('button', { type: 'button', onclick: () => made.set('pick', id) }, option.name, el('small', { textContent: option.about }));
  const box = el('div', {}, canvas, button);
  $('#views').append(box);
  hold(canvas);
  return { id, option, canvas, button, box, ctx: canvas.getContext('2d') };
});

// ---------- Moving things ----------

const sizeOf = (canvas) => [canvas.clientWidth, canvas.clientHeight];
function hold(canvas) {
  let held = null;
  const spot = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left - canvas.clientLeft, e.clientY - r.top - canvas.clientTop];
  };
  canvas.onpointerdown = (e) => {
    const v = makeView(zoom, cam, ...sizeOf(canvas));
    const [x, y] = spot(e);
    const near = siphons
      .map((s) => ({ s, p: toScreen(v, s.x, s.y) }))
      .filter(({ p }) => p.z > 0)
      .map(({ s, p }) => ({ s, far: Math.hypot(p.x - x, p.y - y) }))
      .sort((a, b) => a.far - b.far)[0];
    held = { x, y, siphon: near && near.far < Math.max(18, v.sector) ? near.s : null };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('holding');
  };
  canvas.onpointermove = (e) => {
    if (!held) return;
    const v = makeView(zoom, cam, ...sizeOf(canvas));
    const [x, y] = spot(e);
    if (held.siphon) {
      const at = toMap(v, x, y);
      if (at && at.z > 0) Object.assign(held.siphon, { x: at.x, y: at.y });
    } else {
      // (Dragged across the globe, the ground keeps up with the pointer near its middle.)
      const sector = v.g ? (v.R * v.s * 2 * Math.PI) / ACROSS : v.sector;
      cam.x = (((cam.x - (x - held.x) / sector) % ACROSS) + ACROSS) % ACROSS;
      cam.y = Math.min(DOWN * 0.9, Math.max(DOWN * 0.1, cam.y - (y - held.y) / sector));
    }
    held.x = x;
    held.y = y;
    dirty = true;
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    held = null;
    canvas.classList.remove('holding');
  };
}

const slider = $('#zoom input');
let playing = null;
function setZoom(z) {
  zoom = z;
  slider.value = z;
  const i = Math.round(z);
  $('#zoom output').textContent = Math.abs(z - i) < 0.02 ? LEVELS[i] : z > 6 && z < 7 ? 'The map curls up into a globe' : `Between ${LEVELS[Math.floor(z)]} and ${LEVELS[Math.ceil(z)]}`;
  dirty = true;
}
function stop() {
  playing = null;
  $('#play').textContent = '▶ Zoom out and back';
}
slider.oninput = () => {
  stop();
  setZoom(Number(slider.value));
};
$('#play').onclick = () => {
  if (playing) return stop();
  playing = { start: performance.now(), from: zoom };
  $('#play').textContent = '■ Stop';
};
/** Seconds each way: out, a moment to look, and back in. */
const [WAY, REST] = [6, 1.5];
function play(time) {
  const t = (time - playing.start) / 1000;
  const near = Math.min(3, playing.from);
  if (t < WAY) setZoom(near + (8 - near) * (t / WAY));
  else if (t < WAY + REST) setZoom(8);
  else if (t < WAY * 2 + REST) setZoom(8 - (8 - near) * ((t - WAY - REST) / WAY));
  else {
    setZoom(near);
    stop();
  }
}
const place = (x, y) => () => {
  Object.assign(siphons[0], { x: cam.x + x, y: cam.y + y });
  dirty = true;
};
$('#middle').onclick = place(0, 0);
$('#below').onclick = place(0.5, 4);
$('#back').onclick = () => {
  siphons = SIPHONS.map(([x, y]) => ({ x, y }));
  Object.assign(cam, START);
  dirty = true;
};
new ResizeObserver(() => (dirty = true)).observe($('#views'));

// ---------- Drawing ----------

const atTier = (first, more) => first + more * (now.tier - 1);
const ground = document.createElement('canvas').getContext('2d');
/** How far open the beams are: 0 (off) to 1. */
function openness(time) {
  if (now.fire === 'on') return 1;
  const t = (time / 1000) % 8;
  return Math.ceil(Math.max(0, Math.min(1, t / 0.2, (5 - t) / 0.5)) * 6) / 6;
}

function draw({ id, canvas, ctx, option }, v, open) {
  const sharp = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(v.w * sharp);
  canvas.height = Math.round(v.h * sharp);
  ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground.canvas, 0, 0, v.w, v.h);

  // The buildings (dots once they're too small to see).
  const spots = siphons.map((s) => toScreen(v, s.x, s.y));
  const building = (image, p, size, dot) => {
    if (p.z <= 0) return;
    const px = size * v.sector;
    ctx.globalAlpha = now.light === 'night' ? 0.6 : 1;
    if (px >= 6 && !v.g) ctx.drawImage(image, p.x - px / 2, p.y - px / 2, px, px);
    else {
      ctx.fillStyle = dot;
      ctx.fillRect(Math.round(p.x) - 1.5, Math.round(p.y) - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
  };
  building(art.command, toScreen(v, COMMAND.x, COMMAND.y), 1, '#5ff4ff');
  for (const p of spots) building(art.siphon, p, 2, '#c0cad6');

  const bright = Math.min(1, atTier(0.55, 0.05));
  const reach = (5 * (1 + 0.5 * v.g) * (v.g ? v.R * v.s * 2 * Math.PI : v.sector * ACROSS)) / ACROSS;
  // (From orbit a beam is wider than it would really be, or it couldn't be seen.)
  const flatWide = Math.max(v.sector / 32, (atTier(4, 2) * v.sector) / 32);
  const wide = flatWide + (atTier(1, 0.35) * 2 - flatWide) * v.g;
  // The game draws no beams while the map curls up.
  const aims = spots.map((p) => option.aim(v, p, now));
  spots.forEach((p, i) => aims[i] && drawGlow(ctx, v, p, reach, bright * open));
  // (Those going away first, so the ones coming toward you are over them.)
  const order = spots.map((p, i) => i).sort((a, b) => spots[a].z - spots[b].z);
  for (const i of order) drawBeam(ctx, v, spots[i], aims[i], { wide, open, bright, widest: id === 'today' ? 14 : now.widest, round: id !== 'today' });
}

let lastOpen = -1;
let groundKey = '';
function frame(time) {
  requestAnimationFrame(frame);
  if (!now) return;
  if (playing) play(time);
  const open = openness(time);
  if (!dirty && open === lastOpen) return;
  dirty = false;
  lastOpen = open;
  const shown = panels.filter((p) => !p.box.hidden);
  const [w, h] = sizeOf(shown[0].canvas);
  if (!w || !h) return;
  const v = makeView(zoom, cam, w, h);
  // (All panels are the same size, so the ground is only painted once.)
  const key = [zoom, cam.x, cam.y, w, h, now.light].join();
  if (key !== groundKey) paintGround(ground, v, now.light === 'night' ? 0.45 : 1, w > 600 ? 3 : 2);
  groundKey = key;
  for (const p of shown) draw(p, v, open);
}
setZoom(zoom);
requestAnimationFrame(frame);
