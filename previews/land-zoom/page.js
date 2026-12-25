// The page: a big view that switches between the styles in place, all of them side by side, a speed
// test on this device, and the pick.

import { MAP_H, MAP_W, load } from './land.js';
import { STYLES } from './styles.js';

const PICK = 'plasmodia-previews.land-zoom';
const page = document.getElementById('page');
const el = (tag, props = {}, ...inside) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...inside);
  return e;
};

const state = { style: 'today', zoom: 8, ridges: true, ice: false, glide: false, x: 400, y: 200 };
let picked = null;
try {
  picked = localStorage.getItem(PICK);
} catch {
  // Storage blocked: the pick still works for this visit.
}

/** Real screen pixels per tile at a zoom (the game counts against a 1080-pixel-tall screen, and rounds from 32 up). */
const tilePixels = (zoom = state.zoom) => {
  const art = ((zoom / 32) * window.screen.height * window.devicePixelRatio) / 1080;
  return (art >= 1 ? Math.round(art) : art) * 32;
};

/** What a canvas shows, centred on where you're looking (it wraps left to right; up and down it stops at the poles). */
function viewOf(canvas, shape) {
  const dpr = window.devicePixelRatio;
  const px = tilePixels();
  // (The space round it, not its own size, which follows from this.)
  const w = Math.max(1, Math.round(canvas.parentElement.clientWidth * dpr));
  const h = Math.max(1, Math.round(Math.min(w * shape, MAP_H * px)));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.aspectRatio = `${w} / ${h}`;
  }
  return lookAt(canvas.getContext('2d'), w, h, px, state.x, state.y);
}
function lookAt(ctx, w, h, px, x, y) {
  return { ctx, w, h, px, left: x - w / px / 2, top: Math.max(0, Math.min(MAP_H - h / px, y - h / px / 2)) };
}

let land;
try {
  land = await load();
} catch (e) {
  page.textContent = `The planet couldn't be loaded: ${e.message}`;
  throw e;
}

/** The drawers in use: made when first needed, a few kept (they hold big pictures). */
const drawers = new Map();
function drawerOf(style, zoom = state.zoom, ridges = state.ridges) {
  // (At 16px and closer the game would carry on as today.)
  const s = zoom > 8 ? STYLES[0] : style;
  const px = tilePixels(zoom);
  const key = `${s.id}|${px}|${s.fixed || ridges}`;
  let d = drawers.get(key);
  if (d) drawers.delete(key);
  else d = s.make(land, px, ridges);
  drawers.set(key, d);
  while (drawers.size > 8) drawers.delete(drawers.keys().next().value);
  return d;
}
function moveIce(steps) {
  const tiles = land.advance(steps);
  if (tiles.length) for (const d of drawers.values()) d?.changed(tiles);
  return tiles.length > 0;
}

// ---------- Controls ----------

const updates = [];
const choices = (label, key, list) => {
  const buttons = list.map(([value, name]) => el('button', { textContent: name, onclick: () => set({ [key]: value }) }));
  updates.push(() => buttons.forEach((b, i) => b.classList.toggle('on', list[i][0] === state[key])));
  return el('div', { className: 'line' }, el('span', { className: 'dim', textContent: label }), ...buttons);
};
const big = el('canvas', { id: 'big' });
const about = el('p', { className: 'dim' });
const rate = el('p', { className: 'dim' });
const cardFor = (name, note, props) => {
  const canvas = el('canvas', { onclick: props.open });
  return { canvas, ...props, box: el('div', { className: 'card' }, el('div', { className: 'line' }, el('strong', { textContent: name }), ...(props.button ? [props.button] : [])), canvas, el('p', { textContent: note }), ...(props.facts ? [props.facts] : [])) };
};
const open = (changes) => {
  set(changes);
  big.scrollIntoView({ behavior: 'smooth', block: 'center' });
};
const cards = STYLES.map((style) => cardFor(style.name, style.about, { style, open: () => open({ style: style.id }), facts: el('p', { className: 'dim' }), button: el('button', { onclick: () => pick(style.id) }) }));
const pair = [true, false].map((ridges) => cardFor(ridges ? 'Ridge shading on' : 'Ridge shading off', '', { ridges, open: () => open({ ridges }) }));
const pairTitle = el('p', { className: 'dim' });

const copy = el('button', { textContent: 'Copy my pick and times for Claude' });
const manual = el('textarea', { hidden: true, readOnly: true, rows: 12 });
copy.onclick = async () => {
  const name = STYLES.find((s) => s.id === picked)?.name ?? 'none yet';
  const words = [`Zoomed-out land (previews/land-zoom): ${name}, ridge shading ${state.ridges ? 'on' : 'off'}. Looked at last: ${state.zoom}px zoom.`, ...report].join('\n');
  try {
    await navigator.clipboard.writeText(words);
    copy.textContent = 'Copied!';
    setTimeout(() => (copy.textContent = 'Copy my pick and times for Claude'), 1500);
  } catch {
    manual.hidden = false;
    manual.value = words;
    manual.select();
  }
};
const testButton = el('button', { textContent: 'Time them on this device' });
testButton.onclick = () => speedTest();
const thumb = el('canvas', { id: 'thumb', width: 256, height: 144, hidden: true });
const results = el('div', { className: 'wide' });
const testNote = el('p', { className: 'dim', textContent: 'Takes about half a minute. Leave this tab in front while it runs.' });

page.replaceChildren(
  choices('Style', 'style', STYLES.map((s) => [s.id, s.name])),
  choices('Ridge shading', 'ridges', [[true, 'On'], [false, 'Off']]),
  choices('Zoom', 'zoom', [[4, '4px'], [8, '8px'], [16, '16px (stays as today)']]),
  el('div', { className: 'line' }, el('span', { className: 'dim', textContent: 'Go to' }), el('button', { textContent: 'Coast', onclick: () => set({ x: 400, y: 200 }) }), el('button', { textContent: 'Ice', onclick: () => set(land.busy) })),
  choices('Ice', 'ice', [[false, 'Still'], [true, 'Moving']]),
  choices('Map', 'glide', [[false, 'Still'], [true, 'Gliding']]),
  big,
  about,
  rate,
  el('h2', { textContent: 'All of them' }),
  el('div', { className: 'grid' }, ...cards.map((c) => c.box)),
  el('h2', { textContent: 'Ridge shading, side by side' }),
  pairTitle,
  el('div', { className: 'grid' }, ...pair.map((c) => c.box)),
  el('h2', { textContent: 'Speed on this device' }),
  el('p', { className: 'dim', textContent: "How long one full screen of land takes to draw. 60 frames a second leaves 16.7 ms for everything, and the game has more to draw than land. Moving ice replays the busiest minute from about two hours of play; most minutes have far less." }),
  el('div', { className: 'line' }, testButton, thumb),
  testNote,
  results,
  el('div', { className: 'line' }, copy),
  manual,
);

function pick(id) {
  picked = picked === id ? null : id;
  try {
    if (picked) localStorage.setItem(PICK, picked);
    else localStorage.removeItem(PICK);
  } catch {
    // Storage blocked: the pick still works for this visit.
  }
  show();
}
function set(changes) {
  Object.assign(state, changes);
  show();
}

// ---------- Drawing ----------

let testing = false;
let all = true;
let waiting = 0;
let last = 0;
const frames = [];
const show = () => {
  all = true;
  waiting ||= requestAnimationFrame(frame);
};

/** Draws a style into a canvas. False: some of it is still being made. */
function drawTo(canvas, shape, style, ridges = state.ridges) {
  const v = viewOf(canvas, shape);
  const d = drawerOf(style, state.zoom, ridges);
  v.ctx.clearRect(0, 0, v.w, v.h);
  if (d) return d.draw(v);
  v.ctx.fillStyle = '#8a96a2';
  v.ctx.font = '16px monospace';
  v.ctx.fillText("This browser can't do this one (no WebGL 2).", 16, 32);
  return true;
}

function frame(now) {
  waiting = 0;
  if (testing) return;
  const gap = Math.min(100, now - last);
  last = now;
  const style = STYLES.find((s) => s.id === state.style);
  if (state.ice) moveIce(Math.max(1, Math.round((gap * 60) / 1000)));
  if (state.glide) state.x = (state.x + gap / 40) % MAP_W;
  let done = drawTo(big, 0.5, style);
  if (all) {
    // (The small ones only when something was changed: while the map or ice moves, only the big view does.)
    for (const u of updates) u();
    for (const c of cards) {
      done = drawTo(c.canvas, 0.5, c.style) && done;
      const px = tilePixels();
      const mb = drawerOf(c.style)?.bytes((window.screen.width * window.devicePixelRatio) / px, Math.min(MAP_H, (window.screen.height * window.devicePixelRatio) / px));
      c.facts.textContent = mb ? `Memory for a full screen here: about ${(mb / 1e6).toFixed(mb < 1e7 ? 1 : 0)} MB.` : '';
      c.box.classList.toggle('picked', picked === c.style.id);
      c.button.textContent = picked === c.style.id ? 'Picked' : 'Pick';
      c.button.classList.toggle('on', picked === c.style.id);
    }
    const shown = style.fixed ? STYLES[2] : style;
    pairTitle.textContent = `${shown.name}${style.fixed ? " (Today can't switch it)" : ''}, at the ${state.zoom}px zoom.`;
    for (const c of pair) done = drawTo(c.canvas, 0.5, shown, c.ridges) && done;
    about.textContent = `${style.about} At the ${state.zoom}px zoom, a tile is ${Math.round(tilePixels() * 10) / 10} real pixels wide on this screen.${state.zoom > 8 ? ' From here in, every style looks as today: compare how big the change is.' : ''}`;
    all = !done;
  }
  const moving = state.ice || state.glide;
  if (moving) {
    frames.push(now);
    while (frames[0] < now - 1000) frames.shift();
    rate.textContent = `${frames.length} frames a second in the big view (your screen's own limit is the most it can be).`;
  } else {
    frames.length = 0;
    rate.textContent = 'Set the ice moving or the map gliding to see frames per second.';
  }
  if (moving || !done) waiting = requestAnimationFrame(frame);
}

let from = null;
big.addEventListener('pointerdown', (e) => {
  big.setPointerCapture(e.pointerId);
  from = { x: e.clientX, y: e.clientY, at: { x: state.x, y: state.y } };
});
big.addEventListener('pointermove', (e) => {
  if (!from) return;
  const k = big.width / big.clientWidth / tilePixels();
  const half = big.height / tilePixels() / 2;
  state.x = (((from.at.x - (e.clientX - from.x) * k) % MAP_W) + MAP_W) % MAP_W;
  state.y = Math.max(half, Math.min(MAP_H - half, from.at.y - (e.clientY - from.y) * k));
  waiting ||= requestAnimationFrame(frame);
});
for (const end of ['pointerup', 'pointercancel'])
  big.addEventListener(end, () => {
    if (from) show();
    from = null;
  });
window.addEventListener('resize', show);

// ---------- The speed test ----------

const report = [];
const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

/**
 * Milliseconds to draw one screen. Browsers only show finished frames as often as the screen refreshes,
 * so it draws more and more screens for each one shown until that slows down, then divides.
 */
async function timeOne(drawer, view, ice, refresh) {
  let x = land.busy.x;
  const small = thumb.getContext('2d');
  const once = () => {
    if (ice) moveIce(1);
    // (Always a little further along, so no two are the same.)
    x += 0.25;
    return drawer.draw(lookAt(view.ctx, view.w, view.h, view.px, x, land.busy.y));
  };
  // Everything made first.
  for (let k = 0; k < 3000 && !once(); k++) if (k % 20 === 19) await nextFrame();
  x = land.busy.x;
  /** The time between shown frames while each draws `n` screens. */
  const paced = async (n) => {
    const count = n > 1 ? 11 : 16;
    let start = 0;
    for (let k = 0; k <= count; k++) {
      const now = await nextFrame();
      // (The first ones are still catching up.)
      if (k === 3) start = now;
      if (k === count) return (now - start) / (count - 3);
      for (let i = 0; i < n; i++) once();
      // (Showing it makes the browser really draw it.)
      small.drawImage(view.ctx.canvas, 0, 0, thumb.width, thumb.height);
    }
  };
  const slow = refresh * 2.5;
  for (let n = 1; ; n *= 2) {
    let each = await paced(n);
    // (Again to be sure: a hiccup elsewhere on the computer can only make it slower.)
    if (each > slow) each = Math.min(each, await paced(n));
    if (each > slow || n >= 256) return { ms: each / n, less: each <= slow };
  }
}

async function speedTest() {
  if (testing) return;
  testing = true;
  testButton.disabled = true;
  thumb.hidden = false;
  report.length = 0;
  const w = Math.round(window.screen.width * window.devicePixelRatio);
  const h = Math.round(window.screen.height * window.devicePixelRatio);
  // (See-through, as the game's: an opaque one lets browsers skip screens that get covered.)
  const canvas = el('canvas', { width: w, height: h });
  const table = el('table', {}, el('tr', {}, ...['', '4px, still', '4px, ice moving', '8px, still', '8px, ice moving'].map((t) => el('th', { textContent: t }))));
  results.replaceChildren(table);
  const gaps = [];
  let before = await nextFrame();
  for (let k = 0; k < 20; k++) {
    const now = await nextFrame();
    gaps.push(now - before);
    before = now;
  }
  const refresh = gaps.sort((a, b) => a - b)[10];
  report.push(`Times for one ${w}x${h} screen of land (screen refreshes ${Math.round(1000 / refresh)} times a second), ridge shading ${state.ridges ? 'on' : 'off'}:`);
  // (Once for nothing first: the page is still warming up.)
  testNote.textContent = 'Warming up...';
  await timeOne(drawerOf(STYLES[0], 4), { ctx: canvas.getContext('2d'), w, h, px: tilePixels(4) }, true, refresh);
  for (const style of STYLES) {
    const row = el('tr', {}, el('td', { textContent: style.name }));
    table.append(row);
    const line = [];
    for (const zoom of [4, 8])
      for (const ice of [false, true]) {
        testNote.textContent = `Timing ${style.name}, ${zoom}px${ice ? ', ice moving' : ''}...`;
        const drawer = drawerOf(style, zoom);
        let text = 'not possible';
        if (drawer) {
          const t = await timeOne(drawer, { ctx: canvas.getContext('2d'), w, h, px: tilePixels(zoom) }, ice, refresh);
          text = `${t.less ? 'under ' : ''}${t.ms.toFixed(t.ms < 1 ? 2 : 1)} ms`;
        }
        row.append(el('td', { textContent: text }));
        line.push(`${zoom}px ${ice ? 'ice moving' : 'still'} ${text}`);
      }
    report.push(`- ${style.name}: ${line.join(', ')}`);
  }
  testNote.textContent = `Done, for a whole ${w} x ${h} screen. Lower is better.`;
  canvas.width = 0;
  thumb.hidden = true;
  testButton.disabled = false;
  testing = false;
  show();
}

show();
