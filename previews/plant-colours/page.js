// Plant colours: plant life returning to a planet, from orbit and close up, under suns of three colours.

import { el, makeChoices } from './choices.js';
import { H, ICE, KINDS, W, makePlanet } from './planet.js';

// light: what the star does to the colour of everything it shines on (red, green, blue).
const STARS = {
  yellow: { name: 'Yellow sun', colour: '#ffdf8a', light: [1.04, 1, 0.9], why: "Like Earth's: there, plants use mostly red and blue light, and give back green." },
  blue: { name: 'Hot blue-white star', colour: '#cfe0ff', light: [0.9, 0.98, 1.16], why: 'So much strong blue light that plants use mainly that, and may turn some away. Predicted: mostly orange.' },
  red: { name: 'Small red star', colour: '#ff7a4a', light: [1.16, 0.84, 0.7], why: 'Little visible light, so plants would take in all they can. Predicted: nearly black.' },
};
// Colours: lake shore, forest, dry plains, highland, edge of the ice.
const PLANTS = {
  yellow: {
    green: ['Greens', ['#3f8f5a', '#1f5f3c', '#6c8f5c', '#4f7a6a', '#8fa89a'], 'Closest to Earth.'],
    teal: ['Blue-greens', ['#2f9a86', '#17605e', '#6a9a80', '#3f7480', '#93b0b4'], 'Furthest from the slime.'],
    autumn: ['Golds and reds', ['#b08a3a', '#8a4a2c', '#c2a45a', '#9a6248', '#b8a48c'], 'Also possible under a yellow sun.'],
  },
  blue: {
    orange: ['Oranges', ['#e08a2e', '#b4541c', '#dcae5c', '#b8704a', '#ccae98'], 'What the predictions favour.'],
    crimson: ['Crimsons', ['#cc4a4a', '#8c2436', '#d08a6c', '#a0566a', '#c8a4a8'], 'Redder, more dramatic.'],
    amber: ['Pale ambers', ['#ecc060', '#c08a34', '#ecd89c', '#c4a070', '#dccfb8'], 'Light leaves that turn the glare away.'],
  },
  red: {
    violet: ['Violet-blacks', ['#4a3a78', '#241a3c', '#5e4a66', '#3a3658', '#7c7692'], 'Nearly black, with enough violet to see.'],
    wine: ['Wine-blacks', ['#6c2a4a', '#321422', '#6e4650', '#4c2c40', '#8a7280'], 'Warmer, closer to the land.'],
    ink: ['Blue-blacks', ['#22506a', '#101f30', '#465c68', '#283c50', '#6e8492'], 'Cold and quiet.'],
  },
};
const OWN = 'own';
const LAND = ['#33262b', '#3d2e34', '#48373d', '#544147', '#604c52'];
const WATER = '#22404e';
const SNOW = '#c4d2dc';
const SLIME = '#c9dc48';

const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a, b, k) => a.map((x, n) => x + (b[n] - x) * k);
const css = (c) => `rgb(${c.map((x) => Math.round(clamp(x, 0, 255))).join()})`;
const [land, water, snow, slime] = [LAND.map(rgb), rgb(WATER), rgb(SNOW), rgb(SLIME)];

function toHsl([r, g, b]) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const hi = Math.max(r, g, b);
  const d = hi - Math.min(r, g, b);
  const l = hi - d / 2;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function fromHsl(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30 + 24) % 12;
    return (l - s * Math.min(l, 1 - l) * clamp(Math.min(k - 3, 9 - k), -1, 1)) * 255;
  };
  return [f(0), f(8), f(4)];
}

const planet = makePlanet();
const byId = (id) => document.getElementById(id);
const canvas = document.querySelector('#view canvas');
const ctx = canvas.getContext('2d');
const state = { grown: 0.7, zoom: 0, all: false, slime: false };
let choices = null;

// ---------- The choices ----------

const title = { yellow: 'Plants under a yellow sun', blue: 'Plants under a hot blue-white star', red: 'Plants under a small red star' };
const plantChoice = (star) => ({
  title: title[star], first: Object.keys(PLANTS[star])[0], own: true,
  options: { ...Object.fromEntries(Object.entries(PLANTS[star]).map(([id, [name, colours]]) => [id, `${name} (${colours.map((c, n) => `${KINDS[n].toLowerCase()} ${c}`).join(', ')})`])), [OWN]: 'My own colours (below)' },
});

const cards = [];
const choose = (id, value) => () => made.set(id, value);
function mark(button, picked) {
  button.classList.toggle('picked', picked);
  button.setAttribute('aria-pressed', picked);
}
for (const [id, star] of Object.entries(STARS)) {
  const b = el('button', { type: 'button', onclick: choose('star', id) }, el('i', { style: `background:${star.colour}` }), star.name);
  cards.push(() => mark(b, choices.star === id));
  byId('stars').append(b);
  for (const [key, [name, colours, about]] of [...Object.entries(PLANTS[id]), [OWN, ['My own colours', null, 'Set them under Adjust, below.']]]) {
    const stripes = el('i', { className: 'five' }, ...KINDS.map(() => el('b')));
    const card = el('button', { type: 'button', onclick: choose(id, key) }, stripes, name, el('small', { textContent: about }));
    cards.push(() => {
      card.hidden = choices.star !== id;
      card.style.display = card.hidden ? 'none' : '';
      mark(card, choices[id] === key);
      [...stripes.children].forEach((s, n) => (s.style.background = (colours ?? ownColours())[n]));
    });
    byId('plants').append(card);
  }
}
const ownColours = () => KINDS.map((_, n) => choices[`own${n}`]);

const made = makeChoices({
  title: 'Plant colours',
  folder: 'previews/plant-colours',
  choices: {
    star: { title: 'The star shown', first: 'yellow', own: true, options: Object.fromEntries(Object.entries(STARS).map(([id, s]) => [id, s.name])) },
    yellow: plantChoice('yellow'),
    blue: plantChoice('blue'),
    red: plantChoice('red'),
    kinds: { title: 'Biomes', first: 'five', options: { five: 'Five, by the land', three: 'Three (shore, plains, cold)', one: 'One everywhere (to compare)' } },
    apart: { title: 'How different the biomes look', first: 100, min: 0, max: 160, step: 10, unit: '%' },
    local: { title: 'Each continent its own shades', first: 40, min: 0, max: 100, step: 5, unit: '%' },
    grain: { title: 'Light and dark spots within a biome', first: 40, min: 0, max: 100, step: 5, unit: '%' },
    spread: { title: 'How plants spread', first: 'seeders', options: { seeders: 'Outward from Seeders', shores: 'Inland from the shores', evenly: 'Here and there' } },
    stages: { title: 'Moss first: how long until an area is fully grown', first: 35, min: 5, max: 70, step: 5, unit: '% of the recovery' },
    cover: { title: 'How much bare ground still shows when fully grown', first: 10, min: 0, max: 50, step: 5, unit: '%' },
    hue: { title: 'Shift every hue', first: 0, min: -60, max: 60, step: 5, unit: ' degrees' },
    vivid: { title: 'How vivid', first: 100, min: 40, max: 160, step: 10, unit: '%' },
    bright: { title: 'How bright', first: 100, min: 60, max: 160, step: 10, unit: '%' },
    light: { title: "How much the star's light colours everything", first: 60, min: 0, max: 100, step: 10, unit: '%' },
    edges: { title: 'Close up: light edges on plants', first: 'dark', options: { dark: 'Only on dark plants', all: 'On all', none: 'None' } },
    animals: { title: 'Close up: animals, once enough has grown', first: 'all', options: { all: 'Flying, walking and swimming', flocks: 'Only flying', none: 'None' } },
    counter: { title: 'What the counter shows', first: 'both', options: { both: 'Biomes and species', species: 'Species', biomes: 'Biomes' } },
    species: { title: 'Species on a fully restored planet', first: 380, min: 100, max: 900, step: 20 },
    own0: { title: 'My own: lake shore', first: '#3f8f5a', colour: true },
    own1: { title: 'My own: forest', first: '#1f5f3c', colour: true },
    own2: { title: 'My own: dry plains', first: '#6c8f5c', colour: true },
    own3: { title: 'My own: highland', first: '#4f7a6a', colour: true },
    own4: { title: 'My own: edge of the ice', first: '#8fa89a', colour: true },
  },
  changed: (now) => {
    choices = now;
    version++;
    for (const f of cards) f();
    byId('why').textContent = STARS[now.star].why;
    byId('plants-title').textContent = title[now.star];
  },
});
let version = 0;

// ---------- The colours ----------

/** Which community a kind of land gets, with the number of communities chosen. */
const community = (k) => (choices.kinds === 'one' ? 1 : choices.kinds === 'three' ? [0, 0, 2, 4, 4][k] : k);

/** A star's five plant colours, with every setting applied. */
function palette(star) {
  const base = (choices[star] === OWN ? ownColours() : PLANTS[star][choices[star]][1]).map(rgb);
  const mean = [0, 1, 2].map((n) => base.reduce((s, c) => s + c[n], 0) / base.length);
  return base.map((c) => {
    const [h, s, l] = toHsl(mix(mean, c, choices.apart / 100).map((x) => clamp(x, 0, 255)));
    return fromHsl(h + choices.hue, clamp((s * choices.vivid) / 100), clamp((l * choices.bright) / 100, 0.03, 0.95));
  });
}
/** A colour as this continent has it: a little to one side or the other. (Always the same for the same continent.) */
function localShade(colour, continent) {
  const k = choices.local / 100;
  const [h, s, l] = toHsl(colour);
  const a = ((continent * 0.618 + 0.31) % 1) * 2 - 1;
  const b = ((continent * 0.414 + 0.77) % 1) * 2 - 1;
  return fromHsl(h + a * 28 * k, s, clamp(l * (1 + b * 0.25 * k), 0.03, 0.95));
}
const litBy = (star) => STARS[star].light.map((x) => 1 + ((x - 1) * choices.light) / 100);

/** How far plants have come at a spot, 0 (bare) to 1 (fully grown). */
function growth(when) {
  const span = choices.stages / 100;
  return clamp((state.grown - when * (1 - span)) / span);
}
/** Moss first (a thin, pale cover), then the community itself, in visible steps. */
function planted(ground, plant, g) {
  if (g <= 0) return ground;
  const full = 1 - choices.cover / 100;
  const moss = mix(ground, mix(plant, [150, 140, 128], 0.35), 0.4);
  const step = Math.ceil(g * 4) / 4;
  return step <= 0.25 ? mix(ground, moss, 0.6) : step <= 0.5 ? moss : mix(moss, plant, (step >= 1 ? 1 : 0.55) * full);
}

/** The planet's map in a star's colours, kept until something changes. */
const maps = {};
function mapOf(star) {
  const key = `${version}|${state.grown.toFixed(3)}|${state.slime}`;
  if (maps[star]?.key === key) return maps[star].data;
  const data = maps[star]?.data ?? new Float32Array(W * H * 3);
  const five = palette(star);
  const light = litBy(star);
  const shades = new Map();
  const when = planet.when[choices.spread];
  for (let i = 0; i < W * H; i++) {
    let c;
    if (planet.kind[i] === ICE) c = snow;
    else if (!planet.land[i]) c = water.map((x) => x * (1 - planet.deep[i] * 0.4));
    else if (state.slime && planet.slime[i]) c = slime;
    else {
      const ground = land[planet.land[i] - 1];
      const g = growth(when[i]);
      if (g <= 0) c = ground;
      else {
        const k = community(planet.kind[i]);
        const id = (planet.continent[i] % 64) * 8 + k;
        let plant = shades.get(id);
        if (!plant) shades.set(id, (plant = localShade(five[k], planet.continent[i] % 64)));
        const spot = 1 + (Math.round((planet.grain[i] - 0.5) * 6) / 3) * (choices.grain / 100);
        c = planted(ground, plant.map((x) => x * spot), g);
      }
    }
    for (let n = 0; n < 3; n++) data[i * 3 + n] = c[n] * light[n];
  }
  maps[star] = { key, data };
  return data;
}

// ---------- Drawing ----------

let picture = null;

/** A planet from orbit, in the middle of part of the picture. */
function orbit(star, left, right, up, down, r, now) {
  const p = picture.data;
  const map = mapOf(star);
  const turn = (now / 80 + 0.18) * W;
  const cx = (left + right) / 2;
  const cy = (up + down) / 2;
  const rim = rgb(STARS[star].colour);
  for (let y = Math.floor(up); y < Math.floor(down); y++)
    for (let x = Math.floor(left); x < Math.floor(right); x++) {
      const o = (y * picture.width + x) * 4;
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const d2 = dx * dx + dy * dy;
      let c0 = 2, c1 = 3, c2 = 8;
      if (d2 <= 1) {
        const z = Math.sqrt(1 - d2);
        const u = ((((Math.atan2(dx, z) / (2 * Math.PI)) * W + turn) % W) + W) % W | 0;
        const v = Math.min(H - 1, ((Math.asin(dy) / Math.PI + 0.5) * H) | 0);
        const i = (v * W + u) * 3;
        const lit = 0.12 + 0.95 * smooth((-dx * 0.75 - dy * 0.2 + z * 0.6 + 0.25) / 0.6);
        c0 = map[i] * lit;
        c1 = map[i + 1] * lit;
        c2 = map[i + 2] * lit;
      } else if (d2 < 1.12) {
        // (A thin rim of air, lit by the star.)
        const k = Math.round((1 - (Math.sqrt(d2) - 1) / 0.0583) * 4) / 4 * 0.4 * smooth((-dx * 0.75 - dy * 0.2 + 0.3) / 0.8);
        c0 += rim[0] * k;
        c1 += rim[1] * k;
        c2 += rim[2] * k;
      }
      p[o] = c0;
      p[o + 1] = c1;
      p[o + 2] = c2;
      p[o + 3] = 255;
    }
}

// Close up: every kind of land side by side, with a small station. Plants are drawn from these: # the plant, o its light edge, | a stem.
const SHAPES = [
  ['..o.....', '..#..o..', 'o.#..#..', '#.|..#.o', '|.|.o|.#', '|.|.#|.|', '|.|.||.|', '.||.||.|'],
  ['..oooo..', '.o####o.', 'o######.', '########', '########', '.######.', '...||...', '...||...'],
  ['........', '........', '....o...', '.o..#..o', '.#.o#..#', '.#.##.o#', '##.##.##', '.#####|.'],
  ['........', '........', '........', '..ooo...', '.o###o..', '.######.', '.##|###.', '...|....'],
  ['........', '........', '.oo.....', '.###.oo.', '..##.###', '......#.', '.oo.....', '.###....'],
];
const FISH = ['.....##..', '#..#####.', '.########', '#..#####.', '.....##..'];
const art = Object.fromEntries(['soil', 'solar-panel', 'water-generator', 'mine', 'command', 'bio-generator'].map((n) => [n, Object.assign(new Image(), { src: `./art/${n}.png` })]));
const STATION = [['command', 0, 0], ['solar-panel', -1, 0], ['mine', 1, -1], ['bio-generator', 0, -1], ['water-generator', 1, 0]];
const hash = (x, y) => {
  const h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** What grows at a place in the close view: from the ice on the left to the lake on the right. */
const closeKind = (across, y) => {
  const a = across + Math.sin(y / 23) * 0.025 + Math.sin(y / 9) * 0.012;
  return a < 0.06 ? ICE : a < 0.2 ? 4 : a < 0.38 ? 3 : a < 0.58 ? 2 : a < 0.74 ? 1 : a < 0.83 ? 0 : -1;
};

function close(star, w, h, now, alpha) {
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  const light = litBy(star);
  const shine = (c) => css(c.map((x, n) => x * light[n]));
  for (let y = 0; y < h; y += 224) for (let x = 0; x < w; x += 256) if (art.soil.naturalWidth) ctx.drawImage(art.soil, x, y);
  const five = palette(star).map((c) => localShade(c, 0));
  const cell = 16;
  const mx = Math.floor((w * 0.48) / 32) * 32;
  const my = Math.floor(h / 64) * 32;
  // The ground: ice, water, and a cover of plants in blocks.
  for (let y = 0; y < h; y += 8)
    for (let x = 0; x < w; x += 8) {
      const kind = closeKind(x / w, y);
      if (kind === ICE || kind < 0) {
        ctx.fillStyle = shine(kind === ICE ? snow : water.map((c) => c * (x / w > 0.92 ? 0.8 : 1)));
        ctx.fillRect(x, y, 8, 8);
        continue;
      }
      const k = community(kind);
      const g = growth(hash(x >> 5, y >> 5) * 0.45 + hash(x >> 3, y >> 3) * 0.3 + (kind === 0 ? 0 : 0.2));
      if (g <= 0) continue;
      ctx.globalAlpha = alpha * (0.25 + 0.35 * Math.ceil(g * 3) / 3);
      ctx.fillStyle = shine(five[k].map((c) => c * (0.75 + hash(x, y) * 0.004 * choices.grain)));
      ctx.fillRect(x, y, 8, 8);
      ctx.globalAlpha = alpha;
    }
  // The plants themselves, from the back to the front.
  const near = (x, y) => STATION.some(([, sx, sy]) => x > mx + sx * 32 - 12 && x < mx + sx * 32 + 32 && y > my + sy * 32 - 12 && y < my + sy * 32 + 30);
  for (let cy = 0; cy * cell < h; cy++)
    for (let cx = 0; cx * cell < w; cx++) {
      const x = cx * cell + Math.round((hash(cx, cy) - 0.5) * 8);
      const y = cy * cell + Math.round((hash(cy, cx) - 0.5) * 8);
      const kind = closeKind((x + 8) / w, y + 8);
      if (kind === ICE || kind < 0 || near(x, y) || hash(cx + 91, cy) > [0.85, 0.8, 0.5, 0.45, 0.45][kind]) continue;
      const g = growth(0.25 + hash(cx + 7, cy + 3) * 0.75);
      if (g < 0.25) continue;
      const k = community(kind);
      const plant = five[k].map((c) => c * (1 + (hash(cx, cy + 50) - 0.5) * 0.008 * choices.grain));
      const dark = toHsl(plant)[2] < 0.24;
      const edge = choices.edges === 'all' || (choices.edges === 'dark' && dark) ? mix(plant, [214, 204, 220], 0.45) : mix(plant, [255, 255, 255], 0.08);
      const ink = { '#': shine(plant), o: shine(edge), '|': shine(mix(plant, [48, 36, 34], 0.6)) };
      const px = g < 0.6 ? 1 : 2;
      const sway = kind === 0 || kind === 2 ? Math.round(Math.sin(now * 1.3 + cx * 0.9 + cy) * 0.6) : 0;
      SHAPES[k].forEach((row, ry) => {
        for (let rx = 0; rx < 8; rx++) {
          if (!ink[row[rx]]) continue;
          ctx.fillStyle = ink[row[rx]];
          ctx.fillRect(x + (rx + (ry < 4 ? sway : 0)) * px + (px === 1 ? 4 : 0), y + ry * px + (px === 1 ? 8 : 0), px, px);
        }
      });
    }
  if (state.slime)
    for (let y = 0; y < h; y += 8) {
      const x = w * 0.27 + Math.round((Math.sin(y / 19) * 14 + Math.sin(y / 7) * 6) / 8) * 8;
      ctx.fillStyle = shine(mix(slime, [40, 36, 20], 0.55));
      ctx.fillRect(x, y, 40, 8);
      ctx.fillStyle = shine(slime);
      ctx.fillRect(x, y, 4, 8);
      ctx.fillRect(x + 36, y, 4, 8);
      if (y % 24 === 0) ctx.fillRect(x, y, 40, 3);
    }
  for (const [name, x, y] of STATION) if (art[name].naturalWidth) ctx.drawImage(art[name], mx + x * 32, my + y * 32, 32, 32);
  const life = clamp((state.grown - 0.65) / 0.3);
  if (life > 0 && choices.animals === 'all') {
    // A herd, wandering over the plains.
    const n = Math.ceil(life * 7);
    for (let a = 0; a < n; a++) {
      const x = Math.round(w * 0.47 + Math.sin(now / 9 + a * 0.35) * w * 0.05 + (hash(a, 3) - 0.5) * 60);
      const y = Math.round(h * 0.78 + Math.cos(now / 13 + a * 0.2) * 14 + (hash(a, 4) - 0.5) * 36);
      const step = Math.floor(now * 3 + a) % 2;
      ctx.fillStyle = shine([206, 190, 168]);
      ctx.fillRect(x, y, 7, 4);
      ctx.fillRect(x + (Math.cos(now / 9 + a * 0.35) > 0 ? 6 : -2), y - 2, 3, 3);
      ctx.fillStyle = shine([120, 104, 92]);
      ctx.fillRect(x + step, y + 4, 1, 3);
      ctx.fillRect(x + 5 + step, y + 4, 1, 3);
    }
  }
  if (life > 0 && choices.animals === 'all') {
    // A few swimmers in the lake: dark backs under the water, and now and then one breaks the surface.
    const n = Math.ceil(life * 5);
    for (let a = 0; a < n; a++) {
      const round = now / (5 + hash(a, 8) * 4) + a * 2.1;
      const x = Math.round(w * 0.915 + Math.cos(round) * Math.min(24, w * 0.045));
      const y = Math.round(h * (0.14 + 0.72 * hash(a, 9)) + Math.sin(round) * 9);
      // (It heads the way it's going, and its tail wags.)
      const ahead = Math.sin(round) > 0 ? -1 : 1;
      const up = (now + a * 1.7) % 6;
      if (up < 1.6) {
        ctx.fillStyle = shine(mix(water, [220, 235, 240], 0.5 * (1 - up / 1.6)));
        const wide = 4 + up * 6;
        for (let d = 0; d < 28; d++) ctx.fillRect(Math.round(x + Math.cos((d / 14) * Math.PI) * wide), Math.round(y + Math.sin((d / 14) * Math.PI) * wide * 0.55), 1, 1);
      }
      const tail = Math.round(Math.sin(now * 6 + a));
      ctx.fillStyle = shine(up < 1.6 ? mix(water, [150, 176, 184], 0.6) : water.map((c) => c * 0.5));
      FISH.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') ctx.fillRect(x + (rx - 4) * ahead, y + ry - 2 + (rx < 2 ? tail : 0), 1, 1);
      });
    }
  }
  if (life > 0 && choices.animals !== 'none') {
    // A flock, crossing over everything.
    const n = Math.ceil(life * 11);
    const fx = ((now * 14) % (w + 160)) - 80;
    for (let a = 0; a < n; a++) {
      const row = Math.ceil(a / 2);
      const x = Math.round(fx - row * 9);
      const y = Math.round(h * 0.3 + Math.sin(now / 5) * 20 + (a % 2 ? 1 : -1) * row * 6);
      const up = Math.sin(now * 7 + a) > 0 ? -2 : 1;
      ctx.fillStyle = shine([236, 232, 224]);
      ctx.fillRect(x, y, 3, 2);
      ctx.fillRect(x - 1, y + up, 2, 2);
      ctx.fillRect(x + 1, y - 1 + up, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- The legend ----------

const legend = KINDS.map((name) => {
  const swatch = el('i');
  const share = el('b');
  const row = el('li', {}, swatch, name, share);
  byId('legend').append(row);
  return { swatch, share, row };
});
let counted = '';
/** Species on an area: ten times as much holds a bit under twice as many. */
const speciesOn = (area) => area ** 0.25;
/** Every biome on every continent has species of its own. This is the land of each: `continent * 8 + biome`. */
function areas(biomeOf, grownOnly) {
  const when = planet.when[choices.spread];
  const all = new Map();
  for (let i = 0; i < W * H; i++) {
    if (!planet.land[i] || planet.kind[i] === ICE || (grownOnly && growth(when[i]) < 0.25)) continue;
    const id = planet.continent[i] * 8 + biomeOf(planet.kind[i]);
    all.set(id, (all.get(id) ?? 0) + 1);
  }
  return all;
}
const sum = (map, biome = null) => [...map].reduce((s, [id, area]) => s + (biome === null || id % 8 === biome ? speciesOn(area) : 0), 0);
/** The most there could be: every biome, on all the land that suits it. */
let most = 0;

/** How far each biome has come, how many are established (at least a third of where they can grow), and the species living there. */
function tell() {
  const key = `${version}|${state.grown.toFixed(2)}`;
  if (key === counted) return;
  counted = key;
  const all = KINDS.map(() => 0);
  const has = KINDS.map(() => 0);
  const when = planet.when[choices.spread];
  for (let i = 0; i < W * H; i += 5) {
    if (!planet.land[i] || planet.kind[i] === ICE) continue;
    const k = community(planet.kind[i]);
    all[k]++;
    if (growth(when[i]) > 0.5) has[k]++;
  }
  const five = palette(choices.star);
  most ||= sum(areas((k) => k, false));
  const living = areas(community, true);
  const species = (biome) => Math.floor((sum(living, biome) / most) * choices.species + 1e-6);
  let there = 0;
  legend.forEach(({ swatch, share, row }, k) => {
    row.style.display = all[k] ? '' : 'none';
    swatch.style.background = css(five[k]);
    const part = all[k] ? has[k] / all[k] : 0;
    share.textContent = `${Math.round(part * 100)}%`;
    row.title = `${species(k)} species`;
    if (part >= 1 / 3) there++;
  });
  const biomes = `Biomes ${there} of ${KINDS.length}`;
  const count = `Species ${species(null)} of ${choices.species}`;
  byId('note').textContent = { both: `${biomes} · ${count}`, species: count, biomes }[choices.counter];
}

// ---------- The clock ----------

const scale = matchMedia('(max-width: 700px)').matches ? 1.5 : 2;
let playing = null;
let last = 0;
for (const id of ['grown', 'zoom']) byId(id).oninput = () => {
  if (id === 'grown') playing = null;
  state[id] = byId(id).value / 100;
};
for (const id of ['all', 'slime']) byId(id).onclick = () => {
  state[id] = !state[id];
  // (Three planets are only for the view from orbit.)
  if (state.all && id === 'all') state.zoom = 0;
  mark(byId(id), state[id]);
};
byId('play').onclick = () => (playing = playing === null ? performance.now() : null);

const PLAY_SECONDS = 20;
function frame(ms) {
  requestAnimationFrame(frame);
  // (30 pictures a second is plenty for something this slow.)
  if (!choices || ms - last < 32) return;
  last = ms;
  if (playing !== null) {
    // (In steps: each one colours the whole map anew.)
    state.grown = Math.round(clamp((ms - playing) / 1000 / PLAY_SECONDS) * 200) / 200;
    if (state.grown >= 1) playing = null;
  }
  byId('play').textContent = playing === null ? 'Play the recovery' : 'Stop';
  for (const id of ['grown', 'zoom']) {
    byId(id).value = Math.round(state[id] * 100);
    byId(id).nextElementSibling.value = id === 'zoom' ? (state.zoom < 0.35 ? 'Orbit' : state.zoom > 0.65 ? 'Close' : '') : `${Math.round(state.grown * 100)}%`;
  }
  tell();
  const box = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(box.width / scale));
  const h = Math.max(1, Math.round(box.height / scale));
  if (canvas.width !== w || canvas.height !== h || !picture) {
    canvas.width = w;
    canvas.height = h;
    picture = ctx.createImageData(w, h);
  }
  const now = ms / 1000;
  const closer = smooth((state.zoom - 0.35) / 0.3);
  if (closer < 1) {
    const stars = state.all ? Object.keys(STARS) : [choices.star];
    const part = w / stars.length;
    const r = Math.min(h * 0.42, part * 0.44) * (1 + state.zoom * 2.5);
    stars.forEach((star, n) => orbit(star, n * part, (n + 1) * part, 0, h, r, now));
    ctx.putImageData(picture, 0, 0);
  }
  if (closer > 0) close(choices.star, w, h, now, closer);
}
requestAnimationFrame(frame);
