// Haze and water: the planet from orbit and close up, polluted to clean.

import { el, makeChoices } from './choices.js';
import { H, W, makePlanet, noise } from './planet.js';

const DIRTY = {
  algae: ['Algae green', '#33502f', 'Choked with algae. Dark, so it stays apart from the slime.'],
  murk: ['Murky brown', '#4a3b27', 'Silt and sludge.'],
  rust: ['Rust red', '#5a2b22', 'Metals washed out of old mines.'],
  oil: ['Oily grey', '#2b2e33', 'Almost black, no life at all.'],
};
const CLEAN = {
  today: ['As it is today', '#22404e', "The game's dark blue."],
  blue: ['Clear blue', '#2a6f97', 'Brighter: the change is easy to see from orbit.'],
  turquoise: ['Turquoise', '#2f8f8c', 'Shallow and tropical.'],
};
const HAZE = {
  rust: ['Rust haze', '#b0714a', 'Dust and iron: warm, fits the land.'],
  sulphur: ['Sulphur', '#b5a055', 'Yellow industrial smog.'],
  smog: ['Grey smog', '#8f8d92', 'Soot and ash: the plainest.'],
  mauve: ['Mauve', '#8d6b96', 'Chemical, and less natural.'],
};
const LAND = ['#33262b', '#3d2e34', '#48373d', '#544147', '#604c52'];
const SLIME = '#c9dc48';

const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const landColours = LAND.map(rgb);
const slimeColour = rgb(SLIME);

const planet = makePlanet();
// Two layers of haze that drift past each other: so it changes slowly, and never repeats exactly.
const wide = noise(W, H, 6, 4, 71);
const fine = noise(W, H, 13, 4, 72);

const canvas = document.querySelector('#view canvas');
const ctx = canvas.getContext('2d');
const slider = (id) => document.getElementById(id);
const state = { air: 0.15, water: 0.15, zoom: 0 };
let choices = null;

// ---------- The choices ----------

const swatches = (id, set) => ({ title: { dirty: 'Dirty water', clean: 'Clean water', haze: 'Haze colour' }[id], first: { dirty: 'rust', clean: 'today', haze: 'rust' }[id], own: true, options: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, `${v[0]} ${v[1]}`])) });
const cards = [];
for (const [id, set] of Object.entries({ dirty: DIRTY, clean: CLEAN, haze: HAZE }))
  for (const [key, [name, colour, about]] of Object.entries(set)) {
    const b = el('button', { type: 'button', onclick: () => made.set(id, key) }, el('i', { style: `background:${colour}` }), name, el('small', { textContent: about }));
    cards.push(() => {
      b.classList.toggle('picked', choices[id] === key);
      b.setAttribute('aria-pressed', choices[id] === key);
    });
    document.getElementById(id).append(b);
  }

const made = makeChoices({
  title: 'Haze and water',
  folder: 'previews/planet-colours',
  choices: {
    dirty: swatches('dirty', DIRTY),
    clean: swatches('clean', CLEAN),
    haze: swatches('haze', HAZE),
    clears: { title: 'How water clears', first: 'bodies', options: { bodies: 'Lake by lake, the ocean evenly and slowly', shores: 'Lake by lake, the ocean from its shores', all: 'All together' } },
    thick: { title: 'Haze: how thick at its worst', first: 50, min: 20, max: 100, step: 5, unit: '%' },
    patches: { title: 'Haze: how patchy', first: 100, min: 0, max: 100, step: 5, unit: '%' },
    drift: { title: 'Haze: one trip round the planet', first: 120, min: 30, max: 900, step: 30, unit: ' s' },
    shell: { title: 'Haze: how far it reaches past the planet', first: 8, min: 2, max: 16, step: 1, unit: '% of its radius' },
    shades: { title: 'Haze: shades (fewer looks more like pixel art)', first: 16, min: 2, max: 16, step: 1 },
    pixel: { title: 'Haze: pixel size', first: 2, min: 1, max: 8, step: 1, unit: ' px' },
    tint: { title: 'Close up: how strong the tint is', first: 60, min: 0, max: 60, step: 5, unit: '%' },
  },
  changed: (now) => {
    choices = now;
    for (const f of cards) f();
  },
});

// ---------- Drawing ----------

/** How clean the water is at a spot, 0 to 1. */
function cleared(i) {
  if (choices.clears === 'all') return state.water;
  // (The ocean has started before the lakes are done, but takes until the very end.)
  if (choices.clears === 'bodies' && planet.ocean[i]) return clamp((state.water - 0.15) / 0.85);
  return smooth((state.water * 1.08 - planet.oneByOne[i]) / 0.08);
}

/** The planet's colour at a spot of its map. */
function surface(i, out) {
  const l = planet.land[i];
  if (planet.slime[i]) [out[0], out[1], out[2]] = slimeColour;
  else if (l) [out[0], out[1], out[2]] = landColours[l - 1];
  else {
    const k = cleared(i);
    const dark = 1 - planet.deep[i] * 0.4;
    for (let c = 0; c < 3; c++) out[c] = (dirty[c] + (clean[c] - dirty[c]) * k) * dark;
  }
}

/** How thick the haze is at a spot, 0 to 1 (before its shades). It clears in patches: the thinnest go first. */
function hazeAt(u, v, t) {
  const at = (map, x) => map[Math.min(H - 1, Math.max(0, v | 0)) * W + ((((x | 0) % W) + W) % W)];
  const n = at(wide, u + t * W) * 0.6 + at(fine, u + t * W * 1.35 + 90) * 0.4;
  const patchy = choices.patches / 100;
  const even = 1 - state.air;
  // (The noise is mostly between 0.3 and 0.7.)
  const patch = smooth(((n - 0.3) / 0.4 - state.air * 1.25 + 0.25) / 0.5);
  return (even * (1 - patchy) + patch * patchy) * (choices.thick / 100) * smooth((1 - state.air) * 8);
}
const shaded = (d) => Math.round(d * choices.shades) / choices.shades;

let dirty, clean, haze;
let picture = null;
const colour = [0, 0, 0];

/** The planet from orbit. grow: how much bigger it is while zooming in. */
function orbit(w, h, now, grow) {
  const p = picture.data;
  const r = Math.min(h * 0.4, w * 0.42) * grow;
  const outer = 1 + choices.shell / 100;
  const turn = (now / 90) * W;
  const drift = now / choices.drift;
  // (The haze is drawn in bigger pixels than the planet; a screen pixel is `scale` of these.)
  const step = Math.max(1, Math.round(choices.pixel / scale));
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const d2 = dx * dx + dy * dy;
      let R = 2;
      let G = 3;
      let B = 8;
      if (d2 <= 1) {
        const z = Math.sqrt(1 - d2);
        const u = (Math.atan2(dx, z) / (2 * Math.PI)) * W + turn;
        const v = (Math.asin(dy) / Math.PI + 0.5) * H;
        surface((v | 0) * W + (((u | 0) % W) + W) % W, colour);
        const lit = 0.12 + 0.88 * smooth((-dx * 0.75 - dy * 0.2 + z * 0.6 + 0.25) / 0.6);
        R = colour[0] * lit;
        G = colour[1] * lit;
        B = colour[2] * lit;
      }
      // The haze: a ball of its own, a little bigger, seen through more of it toward its edge.
      const hx = ((Math.floor(x / step) + 0.5) * step - cx) / (r * outer);
      const hy = ((Math.floor(y / step) + 0.5) * step - cy) / (r * outer);
      const e2 = hx * hx + hy * hy;
      if (e2 < 1) {
        const z = Math.sqrt(1 - e2);
        const u = (Math.atan2(hx, z) / (2 * Math.PI)) * W + turn;
        const v = (Math.asin(hy) / Math.PI + 0.5) * H;
        // (Past the planet's edge it thins out to nothing.)
        const past = Math.sqrt(e2) * outer;
        const edge = past > 1 ? 0.75 * (1 - (past - 1) / (outer - 1)) : 0.55 + 0.45 * (1 - Math.sqrt(Math.max(0, 1 - past * past)));
        const k = shaded(clamp(hazeAt(u, v, drift) * edge));
        const lit = 0.08 + 0.92 * smooth((-hx * 0.75 - hy * 0.2 + z * 0.6 + 0.35) / 0.7);
        R += (haze[0] * lit - R) * k;
        G += (haze[1] * lit - G) * k;
        B += (haze[2] * lit - B) * k;
      }
      p[o] = R;
      p[o + 1] = G;
      p[o + 2] = B;
      p[o + 3] = 255;
    }
  ctx.putImageData(picture, 0, 0);
}

// Close up: a lake, a small station beside it and some slime, in the game's own pictures.
const art = Object.fromEntries(['soil', 'solar-panel', 'water-generator', 'mine', 'command', 'bio-generator', 'air-scrubber'].map((n) => [n, Object.assign(new Image(), { src: `./art/${n}.png` })]));
const STATION = [['command', 0, 0], ['solar-panel', -1, 0], ['solar-panel', -1, 1], ['mine', 1, -1], ['bio-generator', 0, -1], ['air-scrubber', 1, 0], ['water-generator', 2, 1]];
const css = (c) => `rgb(${c.map(Math.round).join()})`;
const mixed = (a, b, k) => a.map((x, n) => x + (b[n] - x) * k);

function close(w, h, now, alpha) {
  const ts = 32;
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  const mx = Math.floor(w / 2 / ts) * ts;
  const my = Math.floor(h / 2 / ts) * ts;
  for (let y = 0; y < h; y += ts) for (let x = 0; x < w; x += ts) if (art.soil.complete && art.soil.naturalWidth) ctx.drawImage(art.soil, 0, 0, ts, ts, x, y, ts, ts);
  // The lake: blocky shores, darker with depth. (It's a small one: clean early on, lake by lake.)
  const k = choices.clears === 'all' ? state.water : smooth((state.water - 0.2) / 0.15);
  const water = mixed(dirty, clean, k);
  for (const [n, light] of [[0, 1], [1, 0.86], [2, 0.72]]) {
    ctx.fillStyle = css(water.map((c) => c * light));
    for (let y = 0; y < h; y += 8) {
      const from = mx + ts * 3 + n * 28 + Math.round((Math.sin(y / 37 + n) * 14 + Math.sin(y / 17) * 7) / 8) * 8;
      ctx.fillRect(from, y, w - from, 8);
    }
  }
  // The slime, from the left.
  for (let y = 0; y < h; y += 8) {
    const to = mx - ts * 3 + Math.round((Math.sin(y / 29) * 18 + Math.sin(y / 11) * 8) / 8) * 8;
    ctx.fillStyle = css(mixed(slimeColour, [40, 36, 20], 0.72));
    ctx.fillRect(0, y, to, 8);
    ctx.fillStyle = SLIME;
    ctx.fillRect(to - 8, y, 8, 8);
    if (y % 40 === 0) ctx.fillRect(0, y, to, 4);
  }
  for (const [name, x, y] of STATION) if (art[name].complete && art[name].naturalWidth) ctx.drawImage(art[name], mx + x * ts, my + y * ts, ts, ts);
  // The tint: the same haze, very close, so its patches are huge.
  const block = 16;
  for (let y = 0; y < h; y += block)
    for (let x = 0; x < w; x += block) {
      const d = shaded(clamp(hazeAt(x / 14, 90 + y / 14, now / choices.drift) / (choices.thick / 100)));
      if (d <= 0) continue;
      ctx.globalAlpha = (alpha * d * choices.tint) / 100;
      ctx.fillStyle = css(haze);
      ctx.fillRect(x, y, block, block);
    }
  ctx.globalAlpha = 1;
}

// ---------- The clock ----------

const phone = matchMedia('(max-width: 700px)').matches;
const scale = phone ? 1.5 : 2;
let playing = null;
let last = 0;

for (const id of ['air', 'water', 'zoom']) slider(id).oninput = () => {
  playing = null;
  state[id] = slider(id).value / 100;
};
slider('play').onclick = () => (playing = playing === null ? performance.now() : null);

const PLAY_SECONDS = 24;
function frame(ms) {
  requestAnimationFrame(frame);
  // (30 pictures a second is plenty for something this slow.)
  if (!choices || ms - last < 32) return;
  last = ms;
  if (playing !== null) {
    const k = clamp((ms - playing) / 1000 / PLAY_SECONDS);
    state.air = clamp(k * 1.15);
    state.water = clamp(k * 1.1 - 0.08);
    if (k >= 1) playing = null;
  }
  slider('play').textContent = playing === null ? 'Play the recovery' : 'Stop';
  for (const id of ['air', 'water', 'zoom']) {
    slider(id).value = Math.round(state[id] * 100);
    slider(id).nextElementSibling.value = id === 'zoom' ? (state.zoom < 0.35 ? 'Orbit' : state.zoom > 0.65 ? 'Close' : '') : `${Math.round(state[id] * 100)}%`;
  }
  dirty = rgb(DIRTY[choices.dirty][1]);
  clean = rgb(CLEAN[choices.clean][1]);
  haze = rgb(HAZE[choices.haze][1]);

  const box = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(box.width / scale));
  const h = Math.max(1, Math.round(box.height / scale));
  if (canvas.width !== w || canvas.height !== h || !picture) {
    canvas.width = w;
    canvas.height = h;
    picture = ctx.createImageData(w, h);
  }
  const closer = smooth((state.zoom - 0.35) / 0.3);
  if (closer < 1) orbit(w, h, ms / 1000, 1 + state.zoom * 2.5);
  if (closer > 0) close(w, h, ms / 1000, closer);
  slider('note').textContent = state.water > 0.98 && state.air > 0.98 ? 'Restored' : '';
}
requestAnimationFrame(frame);
