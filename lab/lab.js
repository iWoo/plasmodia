// Fills the lab's page: the list of tools and previews (pages.js), the project's numbers (previews/stats/), and
// the sky and ring from the welcome screen (copied from src/WelcomeScreen.tsx: nothing here depends on the game).

import { GROUPS, PAGES } from './pages.js';

const $ = (what) => document.querySelector(what);
function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// ---------- The list ----------

const day = (date) => new Date(`${date}T12:00`).toLocaleDateString('en', { day: 'numeric', month: 'short' });
const card = (page) =>
  el(
    'a',
    { className: `card ${page.group}`, href: page.href },
    el('img', { src: `./thumbs/${page.id}.webp`, alt: '', width: 480, height: 300 }),
    el('div', {}, el('h3', { textContent: page.title }), el('p', { textContent: page.about }), el('div', { className: 'tag', textContent: `${page.group === 'edit' ? 'Copies changes for Claude' : 'Try and compare'} · ${day(page.added)}` })),
  );
const list = (title, about, pages) => el('section', {}, el('h2', { textContent: title }), ...(about ? [el('p', { textContent: about })] : []), el('div', { className: 'cards' }, ...pages.map(card)));

const [search, sort] = [$('.bar input'), $('.bar select')];
function show() {
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  const found = PAGES.filter((p) => words.every((w) => `${p.title} ${p.about} ${GROUPS[p.group].title}`.toLowerCase().includes(w)));
  const lists =
    sort.value === 'group'
      ? Object.entries(GROUPS).map(([id, g]) => [g.title, g.about, found.filter((p) => p.group === id)])
      : [['Everything', '', found.sort(sort.value === 'name' ? (a, b) => a.title.localeCompare(b.title) : (a, b) => b.added.localeCompare(a.added))]];
  const shown = lists.filter(([, , pages]) => pages.length);
  $('#pages').replaceChildren(...(shown.length ? shown.map((l) => list(...l)) : [el('p', { textContent: 'Only static there. Try another word.' })]));
}
search.oninput = sort.onchange = show;
show();
$('.signal').textContent = `Connected: ${PAGES.length} instruments online`;

// ---------- The project's numbers ----------

try {
  const days = Object.entries(await (await fetch('../previews/stats/daily.json')).json());
  const sum = (key) => days.reduce((n, [, d]) => n + d[key], 0);
  const versions = days.flatMap(([, d]) => d.versions).sort((a, b) => b.name.slice(1) - a.name.slice(1));
  const tiles = [
    [days.length, 'days since it began'],
    [versions[0]?.name ?? '-', 'latest version'],
    [versions.length, 'versions published'],
    [sum('commits'), 'commits'],
    [days.at(-1)[1].lines, 'lines of code'],
    [Math.round(sum('activeMinutes') / 60), 'hours of work with Claude'],
  ];
  $('#numbers').append(...tiles.map(([n, what]) => el('div', {}, el('b', { textContent: typeof n === 'number' ? n.toLocaleString('en') : n }), what)));
  $('#numbers').after(el('p', {}, `Counted up to ${day(days.at(-1)[0])}. `, el('a', { href: '../previews/stats/index.html', textContent: 'See it day by day' })));
} catch {
  // (No numbers: the rest of the page doesn't need them.)
}

// ---------- The sky and the ring ----------

/** Screen points per pixel of the drawing. */
const PIXEL = 2;
const FPS = 12;
const steady = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

const sky = $('.stars');
const ring = $('.sign canvas');
ring.width = ring.height = 208 / PIXEL;
const [s, r] = [sky.getContext('2d'), ring.getContext('2d')];
let stars = [];
function fit() {
  const [w, h] = [Math.ceil(innerWidth / PIXEL), Math.ceil(innerHeight / PIXEL)];
  // (A phone's address bar sliding away only changes the height a little: the sky needn't change with it.)
  if (sky.width === w && Math.abs(sky.height - h) < 60 && stars.length) return;
  Object.assign(sky, { width: w, height: h });
  Object.assign(sky.style, { width: `${w * PIXEL}px`, height: `${h * PIXEL}px` });
  stars = Array.from({ length: Math.round((w * h) / 1500) }, (_, i) => ({ x: Math.floor(steady(i) * w), y: Math.floor(steady(i + 0.5) * h), light: 0.25 + 0.75 * steady(i + 0.25) ** 3, pace: 0.6 + steady(i + 0.75) * 1.6 }));
}
fit();
addEventListener('resize', fit);

let last = 0;
function draw(ms) {
  requestAnimationFrame(draw);
  if (ms - last < 1000 / FPS - 4) return;
  last = ms;
  const t = ms / 1000;
  s.clearRect(0, 0, sky.width, sky.height);
  s.fillStyle = '#dfeaff';
  for (const [i, star] of stars.entries()) {
    s.globalAlpha = star.light * (0.75 + 0.25 * Math.sin(t * star.pace + i));
    s.fillRect(star.x, star.y, 1, 1);
  }
  if (scrollY > 260) return;
  // The joined ring: a wave with peaks all the way round.
  const c = ring.width / 2;
  r.clearRect(0, 0, ring.width, ring.height);
  r.fillStyle = '#fff';
  for (let n = 0, steps = c * 6; n < steps; n++) {
    const a = (n / steps) * Math.PI * 2;
    const at = c * 0.86 * (1 + Math.sin(a * 24 + t * 2) * 0.04);
    for (const thick of [0, 1]) r.fillRect(Math.round(c + Math.cos(a) * (at + thick)), Math.round(c + Math.sin(a) * (at + thick)), 1, 1);
  }
}
requestAnimationFrame(draw);
