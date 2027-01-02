// Clouds over the planet and over a station, with sliders for how they look. The planet, its map and the station are this page's own copies.

import { el, makeChoices } from './choices.js';
import { CLOSE, STYLES, drawClose, REACH, drawGlobe, flashPlace, stormAt, whenOverhead } from './clouds.js';
import { drawStrike, flashAt, makeStrike, strikeSeconds } from './lightning.js';
import { BEAM, drawBeam, openness } from './scars.js';
import { START, loadPlanet, picture, rgb, surface } from './planet.js';
import { drawStation, loadArt, makeStation } from './station.js';
import { GLOBE_H, LEVEL, MAP_H, MAP_W, POLE_ROWS } from './today.js';

const COLORS = { white: ['Cool white', '#e4ebf2'], cream: ['Warm cream', '#efe4d2'], grey: ['Pale grey', '#c3ccd8'] };
const BOLTS = { blue: ['Blue-white', '#8fc4ff'], violet: ['Violet', '#b48cff'], yellow: ['Pale yellow', '#ffe98a'] };
const SUN = { day: ['Day', -0.07], evening: ['Evening', -0.24], night: ['Night', 0.46] };
const named = (list) => Object.fromEntries(Object.entries(list).map(([id, v]) => [id, v.name ?? v[0]]));

const [planet, siphonArt] = await Promise.all([loadPlanet(), picture('./art/thermal-siphon.png'), loadArt()]);
const station = makeStation(planet, 26, false);
const canvas = (id, label) => {
  const c = el('canvas', { id });
  c.setAttribute('aria-label', label);
  return c;
};
const globe = canvas('globe', 'The planet from orbit');
const close = canvas('close', 'The station, close up');
const views = document.querySelector('#views');
views.append(globe, close);
const all = el('div', { id: 'all' });
views.after(all);

// ---------- The choices ----------

const choices = makeChoices({
  title: 'Clouds',
  folder: 'previews/clouds',
  choices: {
    style: { title: 'The clouds’ pattern', first: 'wind', options: named(STYLES) },
    close: { title: 'Close up', first: 'none', options: named(CLOSE) },
    start: { title: 'How much of the sky is clouded on a ravaged planet', first: 10, min: 0, max: 100, step: 5, unit: '%' },
    full: { title: 'How much of it once the planet is restored', first: 45, min: 0, max: 100, step: 5, unit: '%' },
    size: { title: 'Size of the clouds', first: 100, min: 40, max: 250, step: 10, unit: '%' },
    wind: { title: 'Wind-blown: how much the wind swirls (the snow on the lakes: 70%)', first: 70, min: 0, max: 100, step: 5, unit: '%' },
    seconds: { title: 'Seconds to drift once round the planet (the haze: 120)', first: 400, min: 60, max: 1200, step: 20, unit: ' s' },
    solid: { title: 'How solid they are', first: 85, min: 10, max: 100, step: 5, unit: '%' },
    edge: { title: 'How soft their edges are', first: 35, min: 5, max: 100, step: 5, unit: '%' },
    relief: { title: 'Light and shade on them', first: 60, min: 0, max: 100, step: 5, unit: '%' },
    shades: { title: 'Steps of thickness (fewer looks more like pixel art)', first: 5, min: 2, max: 16, step: 1, unit: '' },
    height: { title: 'How high above the ground (from orbit)', first: 1.5, min: 0, max: 6, step: 0.5, unit: '%' },
    shadow: { title: 'How dark their shadows are', first: 35, min: 0, max: 80, step: 5, unit: '%' },
    soft: { title: 'Shadows close up', first: 'soft', options: { soft: 'Soft', pixels: 'In pixels' } },
    color: { title: 'Colour', first: 'white', options: named(COLORS) },
    fps: { title: 'Drawings a second (fewer is lighter on phones; the haze: 5)', first: 10, min: 2, max: 30, step: 1, unit: '' },
    lightning: { title: 'Lightning', first: 'both', options: { off: 'None', rain: 'Only in rainstorms', both: 'Flashes in any thick cloud, strikes in rainstorms' } },
    flashEvery: { title: 'Lightning from orbit: a flash about every', first: 2, min: 0.5, max: 20, step: 0.5, unit: ' s' },
    flashWide: { title: 'Lightning from orbit: how large a flash is', first: 100, min: 40, max: 250, step: 10, unit: '%' },
    strikeEvery: { title: 'Lightning close up: a strike about every', first: 5, min: 1, max: 60, step: 1, unit: ' s' },
    glow: { title: 'Lightning close up: how far its white glow reaches (the Thermal Siphon: 5)', first: 6, min: 0, max: 15, step: 1, unit: ' sectors' },
    glowStrong: { title: 'Lightning close up: how bright its glow is', first: 45, min: 10, max: 100, step: 5, unit: '%' },
    glowSeconds: { title: 'Lightning close up: how long it glows', first: 0.1, min: 0.05, max: 0.5, step: 0.05, unit: ' s' },
    bolt: { title: 'Lightning close up: the bolt itself', first: 'on', options: { on: 'Shown', off: 'Only the glow and the sparks' } },
    sparks: { title: 'Lightning close up: how many sparks', first: 24, min: 0, max: 60, step: 2, unit: '' },
    sparkColor: { title: 'Lightning: colour of the sparks and flashes', first: 'blue', options: named(BOLTS) },
    scars: { title: 'Thermal Siphon beams burn through clouds and haze', first: 'on', options: { on: 'Yes', off: 'No' } },
    scarWide: { title: 'Siphon scars: how wide', first: 14, min: 2, max: 30, step: 1, unit: ' sectors' },
    scarHeal: { title: 'Siphon scars: how long until they close', first: 20, min: 2, max: 90, step: 1, unit: ' s' },
    scarRagged: { title: 'Siphon scars: how ragged their edges are', first: 50, min: 0, max: 100, step: 5, unit: '%' },
    scarGlow: { title: 'Siphon scars: how strongly their edges glow while fresh', first: 40, min: 0, max: 100, step: 5, unit: '%' },
    siphons: { title: 'Only for this preview: Thermal Siphons', first: 8, min: 1, max: 24, step: 1, unit: '' },
    siphonEvery: { title: 'Only for this preview: each fires every (the game: 60)', first: 15, min: 8, max: 60, step: 1, unit: ' s' },
    air: { title: 'Only for this preview: Atmosphere recovered (clears the haze, brings clouds)', first: 50, min: 0, max: 100, step: 5, unit: '%' },
    water: { title: 'Only for this preview: Water recovered (brings clouds)', first: 50, min: 0, max: 100, step: 5, unit: '%' },
    heat: { title: 'Only for this preview: Temperature recovered (brings clouds)', first: 50, min: 0, max: 100, step: 5, unit: '%' },
    haze: { title: 'Only for this preview: the haze', first: 'on', options: { on: 'As in the game', off: 'Without' } },
    storm: { title: 'Only for this preview: a rainstorm near the station', first: 'on', options: { on: 'Passing by', off: 'None' } },
    sun: { title: 'Only for this preview: time of day', first: 'day', options: named(SUN) },
    zoom: { title: 'Only for this preview: zoom of the close-up', first: '16', options: { 8: 'Further out', 16: 'Middle', 32: 'Close up' } },
    rush: { title: 'Only for this preview: time', first: '1', options: { 1: 'As in the game', 10: '10 times as fast' } },
  },
  changed: () => {
    // (Another pattern: its clouds somewhere worth seeing.)
    const pattern = [now.style, now.size, now.wind, now.close].join();
    if (pattern !== placed) drifted = whenOverhead(lookNow(), drifted);
    placed = pattern;
    dirty = true;
    refresh();
  },
});
const { now } = choices;

// The Thermal Siphons: the first beside the station, the others all over this side of the planet. Each fires in its turn.
const dry = (x, y) => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => planet.height[(y + b) * MAP_W + x + a] >= LEVEL.land && !planet.ice[(y + b) * MAP_W + x + a]);
const free = (x, y) => dry(x, y) && station.all.every((b) => b.x < x - 1 || b.x > x + 2 || b.y < y - 1 || b.y > y + 2);
const siphonSpots = Array.from({ length: 24 }, (_, n) => {
  const [x0, y0] = n ? [START.x + Math.round(Math.cos(n * 2.4) * (50 + n * 5)), START.y - 50 + Math.round(Math.sin(n * 2.4) * (40 + n * 3.4))] : [START.x + 3, START.y + 2];
  for (let r = 0; r < 40; r++) for (let k = 0; k < 12; k++) {
    const [x, y] = [x0 + Math.round(Math.cos(k / 2) * r), y0 + Math.round(Math.sin(k / 2) * r)];
    if (y > 1 && y < MAP_H - 2 && free(x, y)) return { x, y, lon: (x + 1) / MAP_W, row: (y + 0.9 + POLE_ROWS) / GLOBE_H };
  }
  return null;
}).filter(Boolean);
let shots = [];
let siphonClock = 0;
/** The Siphons fire, and the scars get older. Returns whether a beam is opening or closing, which takes every frame. */
function fire(passed) {
  for (const s of shots) s.age += passed;
  shots = shots.filter((s) => s.age < BEAM + now.scarHeal);
  const before = siphonClock;
  siphonClock += passed;
  for (let n = 0; n < Math.min(now.siphons, siphonSpots.length); n++) {
    const turn = (t) => Math.floor((t - 1) / now.siphonEvery - n * 0.382);
    if (turn(siphonClock) > turn(before)) shots.push({ ...siphonSpots[n], age: 0 });
  }
  return now.scars === 'on' && shots.some((s) => s.age < 0.3 || (s.age > BEAM - 0.6 && s.age < BEAM + 0.1));
}

/** Seconds a flash from orbit lasts. */
const FLASH = 0.35;
let flashes = [];
let strikes = [];
let [nextFlash, nextStrike] = [1, 1.5];
let stormFor = 30;
let dirty = true;
let placed = '';
let playing = 0; // when "Watch it recover" began (0: it isn't playing)
let drifted = 300;
let [view, tilt] = [START.x, 0.25];
let turned = false;

const lookNow = (more = {}) => ({
  style: now.style, close: now.close, start: now.start / 100, full: now.full / 100, size: now.size / 100, seconds: now.seconds, solid: now.solid / 100, edge: now.edge / 100,
  relief: now.relief / 100, shades: now.shades, height: now.height / 100, shadow: now.shadow / 100, soft: now.soft === 'soft', color: rgb(COLORS[now.color][1]),
  recovery: recovery(), air: share('air'), wind: now.wind / 100, haze: now.haze === 'on', storm: now.storm === 'on', sun: SUN[now.sun][1], at: START, stormFor, lightning: now.lightning, flashColor: rgb(BOLTS[now.sparkColor][1]).map((v) => (v + 255) / 2),
  shots: now.scars === 'on' ? shots : [], scar: { wide: now.scarWide, heal: now.scarHeal, ragged: now.scarRagged / 100, glow: now.scarGlow / 100 },
  flashes: flashes.map((f) => ({ ...f, wide: (0.055 * now.flashWide) / 100, bright: flashAt(f.age, FLASH) })), ...more,
});
const WATCH = 14;
/** How far one part of the planet has recovered, 0 to 1. ("Watch it recover": all of them together.) */
const share = (part) => (playing ? Math.min(1, (performance.now() - playing) / 1000 / WATCH) : now[part] / 100);
/** What brings clouds: water to rise, warmth to lift it and air to carry it, each a third. */
const recovery = () => (share('air') + share('water') + share('heat')) / 3;

// ---------- The ground under them: made again only when the planet has recovered another step ----------

/** In so many steps from ravaged to restored. */
function partsNow(steps) {
  const [all, water, air] = [recovery(), share('water'), share('air')].map((v) => Math.round(v * steps) / steps);
  return { water, air, biomass: Math.max(0, all - 0.3) / 0.7 };
}
const grounds = new Map();
function groundNow() {
  const parts = partsNow(10);
  const key = `${parts.water}|${parts.biomass}`;
  if (!grounds.has(key)) {
    if (grounds.size > 14) grounds.clear();
    grounds.set(key, surface(planet, parts));
  }
  return grounds.get(key);
}
const scenes = new Map();
function sceneNow(w, h, px) {
  // (While it plays, in fewer steps: each of these pictures takes a moment.)
  const parts = partsNow(playing ? 4 : 10);
  const key = [w, h, px, ...Object.values(parts)].join();
  if (!scenes.has(key)) {
    if (scenes.size > 14) scenes.clear();
    const c = drawStation(planet, station, parts, w, h, { x: w / 2, y: h / 2 }, px);
    scenes.set(key, c.canvas ?? c);
  }
  return scenes.get(key);
}

// ---------- The chosen look, or all of them ----------

const SHOW = 'preview.clouds.show';
let show = 'one';
try {
  show = localStorage.getItem(SHOW) === 'all' ? 'all' : 'one';
} catch {
  // (Not remembered.)
}
const toggles = Object.entries({ one: 'Only the chosen one', all: 'All' }).map(([id, name]) => {
  const b = el('button', { type: 'button', textContent: name });
  b.onclick = () => {
    show = id;
    try {
      localStorage.setItem(SHOW, id);
    } catch {
      // (Not remembered.)
    }
    dirty = true;
    refresh();
  };
  return [id, b];
});
const watch = el('button', { type: 'button', textContent: '▶ Watch it recover' });
watch.onclick = () => {
  playing = playing ? 0 : performance.now();
  dirty = true;
  refresh();
};
const cost = el('span', { id: 'cost' });
document.querySelector('#show').append(...toggles.map(([, b]) => b), watch, cost);

const tiles = [];
for (const [id, group, title] of [['style', STYLES, 'The clouds’ pattern'], ['close', CLOSE, 'Close up']]) {
  all.append(el('h2', { textContent: title }));
  for (const [value, { name, about }] of Object.entries(group)) {
    const c = el('canvas');
    const button = el('button', { type: 'button', onclick: () => choices.set(id, value) }, c, el('span', { textContent: name }), el('small', { textContent: about }));
    tiles.push({ id, value, button, canvas: c });
    all.append(button);
  }
}
function refresh() {
  views.hidden = show !== 'one';
  all.hidden = show !== 'all';
  for (const [id, b] of toggles) {
    b.classList.toggle('picked', show === id);
    b.setAttribute('aria-pressed', show === id);
  }
  watch.textContent = playing ? '■ Stop' : '▶ Watch it recover';
  for (const t of tiles) t.button.classList.toggle('picked', now[t.id] === t.value);
}

// ---------- Drawing ----------

/** Fits a canvas's pixels to its place: 2 screen points each (1 on a small screen). Returns false while it has no place. */
function fit(c, each) {
  const [w, h] = [Math.floor(c.clientWidth / each), Math.floor(c.clientHeight / each)];
  if (w < 8 || h < 8) return false;
  if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
  return true;
}
const ball = el('canvas').getContext('2d');
function paintGlobe(c, look, size = Math.min(c.width, c.height)) {
  if (ball.canvas.width !== size) Object.assign(ball.canvas, { width: size, height: size });
  drawGlobe(ball, size, groundNow(), look, view, tilt, drifted);
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(ball.canvas, Math.round((c.width - size) / 2), Math.round((c.height - size) / 2));
  // The beams, straight out from the planet. (Those going away first.)
  const r = Math.floor((size / 2 - 1) / REACH);
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const on = look.shots.filter((s) => s.age < BEAM).map((s) => {
    const [lon, lat] = [(s.lon - view / MAP_W) * Math.PI * 2, (0.5 - s.row) * Math.PI];
    const [up, near] = [Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    return { x: c.width / 2 + Math.cos(lat) * Math.sin(lon) * r, y: c.height / 2 - (up * cos - near * sin) * r, z: up * sin + near * cos, open: openness(s.age) };
  });
  for (const b of on.sort((p, q) => p.z - q.z)) drawBeam(g, b.x, b.y, b.z, [c.width / 2, c.height / 2], r, Math.max(1, r / 90), b.open);
}
function paintClose(c, look, px) {
  const g = c.getContext('2d');
  const [w, h] = [c.width, c.height];
  g.drawImage(sceneNow(w, h, px), 0, 0);
  const [toX, toY] = [(x) => w / 2 + (x - START.x - 0.5) * px, (y) => h / 2 + (y - START.y - 0.5) * px];
  const siphon = siphonSpots[0];
  if (now.scars === 'on') g.drawImage(siphonArt, toX(siphon.x), toY(siphon.y), px * 2, px * 2);
  drawClose(g, w, h, look, START.x + 0.5 - w / 2 / px, START.y + 0.5 - h / 2 / px, px, drifted);
  for (const s of look.shots) if (s.age < BEAM && s.lon === siphon.lon) drawBeam(g, toX(s.x + 1), toY(s.y + 0.9), 1, [w / 2, h / 2], 0, px * 0.375, openness(s.age));
  const color = rgb(BOLTS[now.sparkColor][1]);
  const flash = { bolt: now.bolt === 'on', glow: now.glow, glowSeconds: now.glowSeconds, strong: now.glowStrong / 100, color, glowColor: [255, 255, 255], boltColor: color.map((v) => Math.round((v + 255 * 2) / 3)) };
  for (const s of strikes) drawStrike(g, s, toX, toY, px, flash);
}

/** Lightning: new flashes and strikes now and then, and the ones there get older. Returns whether any shows. */
function storms(passed) {
  for (const list of [flashes, strikes]) for (const one of list) one.age += passed;
  flashes = flashes.filter((f) => f.age < FLASH);
  strikes = strikes.filter((s) => s.age < strikeSeconds);
  if (now.lightning === 'off') return flashes.length + strikes.length > 0;
  const look = lookNow();
  // (Never two at once from orbit: quick flashing is unpleasant, and for some people dangerous.)
  if ((nextFlash -= passed) <= 0) {
    nextFlash = Math.max(FLASH + 0.15, now.flashEvery * (0.4 + Math.random() * 1.2));
    const at = flashPlace(look, view, drifted);
    if (at) flashes.push({ ...at, age: 0 });
  }
  if ((nextStrike -= passed) <= 0) {
    nextStrike = Math.max(0.5, now.strikeEvery * (0.4 + Math.random() * 1.2));
    const spot = now.storm === 'on' && strikePlace(stormAt(look));
    if (spot) strikes.push(makeStrike(...spot, now.sparks));
  }
  return flashes.length + strikes.length > 0;
}
/** A sector under the rainstorm, on the close-up and on dry land: never water or ice. */
function strikePlace(storm) {
  const px = Number(now.zoom);
  const [w, h] = [close.width / px / 2 - 1, close.height / px / 2 - 1];
  for (let n = 0; n < 60; n++) {
    const x = Math.round(START.x + (Math.random() * 2 - 1) * w);
    const y = Math.round(START.y + (Math.random() * 2 - 1) * h);
    if (y < 0 || y >= MAP_H || Math.hypot(x - storm.x, y - storm.y) > storm.r) continue;
    const i = y * MAP_W + (((x % MAP_W) + MAP_W) % MAP_W);
    if (planet.height[i] >= LEVEL.land && !planet.ice[i]) return [x + 0.5, y + 0.5];
  }
  return null;
}

const took = { globe: [], bare: [], close: [], closeBare: [] };
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
function time(into, f) {
  const began = performance.now();
  f();
  took[into].push(performance.now() - began);
  if (took[into].length > 24) took[into].shift();
}
let drawnAt = 0;
let before = performance.now();
let drawings = 0;
let lit = false;
function frame(ms) {
  requestAnimationFrame(frame);
  const passed = Math.min(0.1, (ms - before) / 1000);
  before = ms;
  drifted += passed * Number(now.rush);
  stormFor += passed * Number(now.rush);
  // (Lightning is quick: while there's any, every frame counts.)
  const firing = fire(passed * Number(now.rush));
  if (storms(passed) || firing) dirty = lit = true;
  else if (lit) (lit = false), (dirty = true);
  if (playing && recovery() >= 1 && ms - playing > (WATCH + 3) * 1000) {
    playing = 0;
    refresh();
    dirty = true;
  }
  if (!dirty && !turned && ms - drawnAt < 1000 / now.fps - 4) return;
  dirty = turned = false;
  drawnAt = ms;
  drawings++;
  const each = Math.min(innerWidth, innerHeight) < 600 ? 1 : 2;
  const px = Number(now.zoom);
  if (show === 'one') {
    const box = views.getBoundingClientRect();
    views.classList.toggle('tall', box.height > box.width * 0.85);
    if (!fit(globe, each) || !fit(close, each)) return;
    // (Now and then also without the clouds, out of sight: the difference is what they cost.)
    if (drawings % 8 === 1) {
      time('bare', () => paintGlobe(globe, lookNow({ style: null })));
      time('closeBare', () => paintClose(close, lookNow({ style: null }), px));
    }
    time('globe', () => paintGlobe(globe, lookNow()));
    time('close', () => paintClose(close, lookNow(), px));
    if (drawings % 10 === 0) cost.textContent = `The clouds take about ${Math.max(0, average(took.globe) - average(took.bare)).toFixed(1)} ms a drawing from orbit, ${Math.max(0, average(took.close) - average(took.closeBare)).toFixed(1)} ms close up, here.`;
  } else {
    cost.textContent = '';
    // (A few small ones at each drawing, so a phone keeps up.)
    for (const [n, t] of tiles.entries()) {
      if (!fit(t.canvas, 1) || (!playing && n % 2 !== drawings % 2)) continue;
      if (t.id === 'style') paintGlobe(t.canvas, lookNow({ style: t.value }));
      else paintClose(t.canvas, lookNow({ close: t.value }), 8);
    }
  }
}

// Dragging turns the globe, and tips it toward either pole.
let held = null;
globe.onpointerdown = (e) => {
  globe.setPointerCapture(e.pointerId);
  held = { x: e.clientX, y: e.clientY };
};
globe.onpointermove = (e) => {
  if (!held) return;
  const r = Math.min(globe.clientWidth, globe.clientHeight) / 2;
  view = (((view - ((e.clientX - held.x) / r / Math.PI / 2) * MAP_W) % MAP_W) + MAP_W) % MAP_W;
  tilt = Math.max(-1.5, Math.min(1.5, tilt + (e.clientY - held.y) / r));
  held = { x: e.clientX, y: e.clientY };
  turned = true;
};
globe.onpointerup = globe.onpointercancel = () => (held = null);
new ResizeObserver(() => {
  dirty = true;
  for (const list of Object.values(took)) list.length = 0;
}).observe(views);
requestAnimationFrame(frame);
