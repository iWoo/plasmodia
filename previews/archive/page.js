// The Archive: recovery, resources and expeditions, in the ways to show them that can be chosen below the room.

import { el, makeChoices } from './choices.js';
import { RESOURCES, USES, readCopied, samplePlanet } from './data.js';
import { INK, frame, sheet, ticks } from './graph.js';

const $ = (what) => document.querySelector(what);
const PARTS = { air: ['Atmosphere', '#c98500'], soil: ['Soil', '#199e70'], water: ['Water', '#3987e5'], heat: ['Temperature', '#d95926'] };
const [MADE, USED] = ['#199e70', '#d95926'];
const HOW = { now: 'Under way', lost: 'Lost', ended: 'Ended', update: 'New version', overrun: 'Overrun' };

let data = samplePlanet();
/** What's open in the room, and the spin pointed at (a place in the rows; null: the last). */
const open = { tab: 'recovery', resource: 'energy', range: 'all', table: false, pair: [0, 1] };
let pointed = null;

const index = (r) => (r.air + r.soil + r.water + r.heat + r.life) / 5;
const percent = (v) => `${(v * 100).toFixed(1)}%`;
const short = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0)}k` : String(Math.round(n)));

// ---------- The choices ----------

let now = null;
makeChoices({
  title: 'Archive',
  folder: 'previews/archive',
  choices: {
    recovery: { title: 'Recovery as', first: 'lines', options: { lines: 'Lines on one graph', strips: 'A small graph for each part', stripes: 'Stripes that brighten' } },
    resources: { title: 'Resources as', first: 'mirror', options: { mirror: 'Bars: made up, used down', lines: 'Two lines' } },
    marks: { title: 'Drawn', first: 'pixel', options: { pixel: 'In large pixels', smooth: 'Smooth' } },
    borders: { title: 'Expeditions marked by', first: 'shade', options: { shade: 'Shading and numbers', lines: 'Dotted lines and numbers', none: 'Nothing' } },
    crt: { title: 'Old-TV look', first: 'on', options: { on: 'On', off: 'Off' } },
    name: { title: "The room's name (in French)", first: 'Archive', options: { Archive: 'Archive (Archives)', Records: 'Records (Registres)', Logbook: 'Logbook (Journal de bord)' } },
  },
  changed: (all) => {
    now = all;
    show();
  },
});

// ---------- The room ----------

const press = (text, on, does, extra = {}) => {
  const b = el('button', { type: 'button', onclick: does, ...extra }, ...(Array.isArray(text) ? text : [text]));
  b.setAttribute('aria-pressed', !!on);
  return b;
};
const go = (change) => () => {
  Object.assign(open, change);
  pointed = null;
  show();
};

/** The rows the graphs show, each with what was made and used since the one before it, for each spin. */
function rowsShown() {
  const last = data.rows.at(-1).spin;
  const all = data.rows.map((r, i) => {
    const before = data.rows[i - 1];
    const spins = before ? Math.max(0.01, r.spin - before.spin) : 1;
    const since = (what) => Object.fromEntries(Object.keys(RESOURCES).map((x) => [x, before ? Math.max(0, r[what][x] - before[what][x]) / Math.max(1, spins) : 0]));
    return { ...r, madeNow: since('made'), usedNow: since('used') };
  });
  return open.range === 'all' ? all : all.filter((r) => r.spin >= last - 50);
}
/** Where each expedition began: [spin, number]. */
const starts = () => data.rows.filter((r, i) => i === 0 || data.rows[i - 1].expedition !== r.expedition).map((r, i) => [i ? data.rows[data.rows.indexOf(r) - 1].spin : r.spin, r.expedition]);

function show() {
  if (!now) return;
  $('#whose').textContent = data.sample ? 'These numbers are made up; you can paste your own below.' : 'These are the numbers you pasted.';
  $('#room').classList.toggle('crt', now.crt === 'on');
  const range = [press('All spins', open.range === 'all', go({ range: 'all' })), press('Last 50', open.range === 'last', go({ range: 'last' })), press('Table', open.table, go({ table: !open.table }))];
  const tabs = el('div', { className: 'tabs' },
    press('Recovery', open.tab === 'recovery', go({ tab: 'recovery' })), press('Resources', open.tab === 'resources', go({ tab: 'resources' })), press('Expeditions', open.tab === 'expeditions', go({ tab: 'expeditions' })),
    el('span', { className: 'gap' }), ...(open.tab === 'expeditions' ? [] : range));
  const body = el('div', { className: 'body' });
  // (What's focused stays focused when the room is drawn again.)
  const focused = [...$('#room').querySelectorAll('button')].indexOf(document.activeElement);
  $('#room').replaceChildren(
    el('div', { className: 'bar' }, el('div', {}, press('Telemetry', false), press('Cortex', false), press(now.name, true)), press('Close', false)),
    el('div', { className: 'console' }, tabs, body));
  if (focused >= 0) $('#room').querySelectorAll('button')[focused]?.focus();
  ({ recovery: showRecovery, resources: showResources, expeditions: showExpeditions })[open.tab](body);
}

/** A graph that can be pointed at. draw(s, rows, picked row); read(row): what it says, as [name, value, colour]. */
function graph(body, rows, label, draw, read) {
  const reading = el('div', { className: 'reading' });
  const canvas = el('canvas');
  const box = el('div', { className: 'graph', tabIndex: 0, role: 'img', ariaLabel: label }, canvas);
  body.append(reading, box);
  let at = null;
  const paint = () => {
    if (!canvas.clientWidth) return;
    const r = rows[Math.min(rows.length - 1, pointed ?? rows.length - 1)];
    reading.replaceChildren(el('span', {}, 'Spin ', el('b', { textContent: Math.round(r.spin) }), ` · Expedition ${r.expedition}`),
      ...read(r).map(([name, value, color]) => el('span', {}, color ? el('i', { style: `background:${color}` }) : '', `${name} `, el('b', { textContent: value }))));
    at = draw(sheet(canvas, now.marks === 'pixel'), pointed === null ? null : r);
  };
  const point = (e) => {
    if (!at) return;
    const x = e.clientX - canvas.getBoundingClientRect().left;
    pointed = rows.reduce((best, r, i) => (Math.abs(at(r.spin) - x) < Math.abs(at(rows[best].spin) - x) ? i : best), 0);
    paint();
  };
  box.onpointermove = box.onpointerdown = point;
  box.onpointerleave = (e) => {
    // (After a touch it stays, or it couldn't be read.)
    if (e.pointerType !== 'mouse') return;
    pointed = null;
    paint();
  };
  box.onkeydown = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    pointed = Math.max(0, Math.min(rows.length - 1, (pointed ?? rows.length - 1) + by));
    paint();
  };
  new ResizeObserver(paint).observe(box);
}
const pointer = (s, x, at) => s.box(x, at.top, 1, at.bottom - at.top, INK.mark);

function table(body, heads, rows) {
  const line = (tag, cells) => el('tr', {}, ...cells.map((c) => el(tag, { textContent: c })));
  body.append(el('table', {}, el('thead', {}, line('th', heads)), el('tbody', {}, ...rows.map((r) => line('td', r)))));
}

// ---------- Recovery ----------

function showRecovery(body) {
  const rows = rowsShown();
  if (open.table) return table(body, ['Spin', 'Exp.', 'Index', ...Object.values(PARTS).map((p) => p[0])], [...rows].reverse().map((r) => [Math.round(r.spin), r.expedition, percent(index(r)), ...Object.keys(PARTS).map((p) => percent(r[p]))]));
  const span = [rows[0].spin, rows.at(-1).spin];
  const series = [['index', 'Recovery Index', '#ffffff', index], ...Object.entries(PARTS).map(([id, [name, color]]) => [id, name, color, (r) => r[id]])];
  const read = (r) => series.map(([, name, color, value]) => [name, percent(value(r)), now.recovery === 'stripes' ? null : color]);
  const draw = { lines: drawLines, strips: drawStrips, stripes: drawStripes }[now.recovery];
  graph(body, rows, 'How far each part of the planet has recovered, spin by spin', (s, r) => draw(s, rows, span, series, r), read);
  body.append(el('p', { className: 'under', textContent: 'Biomass joins once life can return. It already counts in the Recovery Index, which is why that stops at 80% for now.' }));
}

function drawLines(s, rows, span, series, picked) {
  // (Names at the ends of the lines if there's room; otherwise the reading above is the key.)
  const names = s.w > 560;
  const at = { left: 34, right: s.w - (names ? 108 : 10), top: 18, bottom: s.h - 20 };
  const y = (v) => at.bottom - v * (at.bottom - at.top);
  const x = frame(s, at, span, starts(), now.borders);
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    if (v) s.box(at.left, y(v), at.right - at.left, 1, INK.grid);
    s.words(`${v * 100}%`, at.left - 5, y(v), { align: 'right' });
  }
  for (const [id, , color, value] of [...series].reverse()) s.line(rows.map((r) => [x(r.spin), y(value(r))]), color, id === 'index' ? 4 : 2);
  if (names) {
    // Kept apart where lines end close together.
    const ends = series.map(([, name, color, value]) => ({ name, color, y: y(value(rows.at(-1))) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
    const over = ends.at(-1).y - at.bottom;
    if (over > 0) for (let i = ends.length - 1, most = at.bottom; i >= 0; i--, most -= 13) ends[i].y = Math.min(ends[i].y, most);
    for (const e of ends) {
      s.box(at.right + 5, e.y - 1, 6, 3, e.color);
      s.words(e.name === 'Recovery Index' ? 'Index' : e.name, at.right + 15, e.y, { color: '#c0cad6' });
    }
  }
  if (picked) pointer(s, x(picked.spin), at);
  return x;
}

function drawStrips(s, rows, span, series, picked) {
  const all = { left: 6, right: s.w - 6, top: 18, bottom: s.h - 20 };
  const x = frame(s, all, span, starts(), now.borders);
  const each = (all.bottom - all.top) / series.length;
  series.forEach(([, name, color, value], i) => {
    const [top, bottom] = [all.top + i * each + 6, all.top + (i + 1) * each];
    const y = (v) => bottom - v * (bottom - top);
    s.box(all.left, bottom, all.right - all.left, 1, INK.axis);
    s.box(all.left, top, all.right - all.left, 1, INK.grid);
    s.ctx.globalAlpha = 0.18;
    s.ctx.fillStyle = color;
    s.ctx.beginPath();
    s.ctx.moveTo(x(rows[0].spin), bottom);
    for (const r of rows) s.ctx.lineTo(x(r.spin), y(value(r)));
    s.ctx.lineTo(x(rows.at(-1).spin), bottom);
    s.ctx.fill();
    s.ctx.globalAlpha = 1;
    s.line(rows.map((r) => [x(r.spin), y(value(r))]), color, 2);
    s.words(name, all.left + 6, top + 10, { color: '#c0cad6' });
  });
  if (picked) pointer(s, x(picked.spin), all);
  return x;
}

/** Like the climate's "warming stripes": a stripe a spin, from nearly black to bright. */
function drawStripes(s, rows, span, series, picked) {
  const all = { left: 6, right: s.w - 6, top: 18, bottom: s.h - 38 };
  const x = frame(s, all, span, starts(), now.borders);
  const each = (all.bottom - all.top) / series.length;
  const shade = (v) => {
    const k = now.marks === 'pixel' ? Math.round(v * 10) / 10 : v;
    const [a, b] = k < 0.5 ? [[14, 30, 44], [28, 118, 140]] : [[28, 118, 140], [170, 250, 255]];
    const t = k < 0.5 ? k * 2 : k * 2 - 1;
    return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(' ')})`;
  };
  series.forEach(([, name, , value], i) => {
    const top = all.top + i * each + 16;
    const tall = each - 18;
    s.words(name, all.left, top - 7, { color: '#c0cad6' });
    s.words(percent(value(rows.at(-1))), all.right, top - 7, { align: 'right', color: '#ffffff' });
    rows.forEach((r, n) => {
      const left = x(r.spin);
      const right = n + 1 < rows.length ? x(rows[n + 1].spin) : all.right;
      if (right > left) s.box(left, top, right - left + 0.5, tall, shade(value(r)));
    });
  });
  s.words('0%', all.left, s.h - 8);
  for (let i = 0; i <= 10; i++) s.box(all.left + 22 + i * 10, s.h - 12, 10, 8, shade(i / 10));
  s.words('100%', all.left + 138, s.h - 8);
  if (picked) pointer(s, x(picked.spin), all);
  return x;
}

// ---------- Resources ----------

function showResources(body) {
  body.append(el('div', { className: 'tabs' }, ...Object.entries(RESOURCES).map(([id, name]) => press([el('img', { src: `./art/${id}.png`, alt: '' }), ` ${name}`], open.resource === id, go({ resource: id }), { className: 'resource' }))));
  const rows = rowsShown();
  const id = open.resource;
  if (open.table) return table(body, ['Spin', 'Exp.', 'Made', 'Used', 'Buildings'], [...rows].reverse().map((r) => [Math.round(r.spin), r.expedition, short(r.madeNow[id]), short(r.usedNow[id]), r.buildings]));
  const most = Math.max(1, ...rows.map((r) => Math.max(r.madeNow[id], r.usedNow[id])));
  const mirror = now.resources === 'mirror';
  graph(body, rows, `${RESOURCES[id]} made and used, spin by spin`, (s, picked) => {
    const at = { left: 40, right: s.w - 10, top: 18, bottom: s.h - 20 };
    const x = frame(s, at, [rows[0].spin, rows.at(-1).spin], starts(), now.borders);
    const zero = mirror ? (at.top + at.bottom) / 2 : at.bottom;
    const tall = zero - at.top;
    const y = (v) => zero - (v / most) * tall;
    for (const v of ticks(most, 3)) {
      for (const side of mirror && v ? [1, -1] : [1]) {
        s.box(at.left, y(v * side), at.right - at.left, 1, v ? INK.grid : INK.axis);
        s.words(short(v), at.left - 5, y(v * side), { align: 'right' });
      }
    }
    if (mirror) {
      const wide = (at.right - at.left) / Math.max(1, rows.length);
      const gap = wide > 5 ? 2 : 0;
      for (const r of rows) {
        const up = y(r.madeNow[id]);
        s.box(x(r.spin) - wide, up, wide - gap, zero - up, MADE);
        s.box(x(r.spin) - wide, zero + 2, wide - gap, (r.usedNow[id] / most) * tall, USED);
      }
    } else {
      s.line(rows.map((r) => [x(r.spin), y(r.madeNow[id])]), MADE);
      s.line(rows.map((r) => [x(r.spin), y(r.usedNow[id])]), USED);
    }
    if (picked) pointer(s, x(picked.spin), at);
    return x;
  }, (r) => [['Made', short(r.madeNow[id]), MADE], ['Used', short(r.usedNow[id]), USED], ['Buildings', String(r.buildings)]]);
  // What it went on, all expeditions that counted it.
  const total = Object.keys(USES).map((u) => [u, data.expeditions.reduce((sum, e) => sum + (e.used?.[u][id] ?? 0), 0)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  if (!total.length) return;
  const all = total.reduce((sum, [, n]) => sum + n, 0);
  body.append(el('p', { className: 'under', textContent: `What ${RESOURCES[id].toLowerCase()} was used for, all expeditions` }),
    el('div', { className: 'uses' }, ...total.flatMap(([u, n]) => [el('span', { textContent: USES[u] }), el('div', {}, el('i', { style: `width:${(n / total[0][1]) * 100}%` })), el('b', { textContent: `${short(n)} · ${Math.round((n / all) * 100)}%` })])));
}

// ---------- Expeditions ----------

function showExpeditions(body) {
  const list = data.expeditions;
  if (!list.length) return body.append(el('p', { className: 'under', textContent: 'No expeditions yet.' }));
  const sum = (e, what) => (e.made ? Object.keys(RESOURCES).reduce((n, r) => n + (what === 'made' ? e.made[r] : Object.keys(USES).reduce((m, u) => m + e.used[u][r], 0)), 0) : null);
  const gain = (e) => (e.made ? `+${((e.to - e.from) * 100).toFixed(1)}%` : '–');
  const rows = list.map((e, i) => {
    const pick = () => {
      // The one picked longest ago makes way.
      if (!open.pair.includes(i)) open.pair = [open.pair[1] ?? open.pair[0], i];
      show();
    };
    const tr = el('tr', { tabIndex: 0, className: open.pair.includes(i) ? 'on' : '', onclick: pick, onkeydown: (ev) => ev.key === 'Enter' && pick() },
      ...[`${e.number || '–'}`, HOW[e.how] ?? 'Ended', e.spins.toFixed(0), gain(e), e.built, e.tier].map((c) => el('td', { textContent: c })));
    return tr;
  });
  body.append(el('table', {}, el('thead', {}, el('tr', {}, ...['No.', 'How', 'Spins', 'Recovery', 'Built', 'Tier'].map((h) => el('th', { textContent: h })))), el('tbody', {}, ...rows)));
  const two = open.pair.filter((i) => list[i]).sort((a, b) => b - a).map((i) => list[i]);
  if (two.length < 2) return;
  const lines = [
    ['Recovered', (e) => (e.made ? e.to - e.from : null), (v) => `${(v * 100).toFixed(1)}%`],
    ['Recovered per 10 spins', (e) => (e.made && e.spins ? ((e.to - e.from) / e.spins) * 10 : null), (v) => `${(v * 100).toFixed(1)}%`],
    ['Spins', (e) => e.spins, (v) => v.toFixed(1)], ['Buildings built', (e) => e.built, String], ['Buildings lost', (e) => e.lost, String],
    ['Resources made', (e) => sum(e, 'made'), short], ['Resources used', (e) => sum(e, 'used'), short],
    ...Object.entries(USES).map(([u, name]) => [`· ${name}`, (e) => (e.made ? Object.keys(RESOURCES).reduce((n, r) => n + e.used[u][r], 0) : null), short]),
  ];
  body.append(el('p', { className: 'under', textContent: 'Two side by side: click two expeditions above.' }), el('div', { className: 'pair' }, el('span'), ...two.map((e) => el('span', { className: 'head', textContent: `No. ${e.number || '–'}${e.how === 'now' ? ' (now)' : ''}` })),
    ...lines.flatMap(([name, value, text]) => {
      const v = two.map(value);
      const most = Math.max(1e-9, ...v.map((n) => n ?? 0));
      return [el('span', { className: 'name', textContent: name }), ...v.map((n) => el('span', { className: 'cell' }, n === null ? 'Not counted' : text(n), el('i', { style: `width:${n ? (n / most) * 100 : 0}%` })))];
    })));
}

// ---------- Your own ----------

$('#mine').onclick = () => {
  try {
    data = readCopied($('#paste').value);
    open.pair = [0, 1];
    pointed = null;
    show();
    $('#said').textContent = `Showing yours: ${data.rows.length} rows, ${data.expeditions.length} expeditions.`;
  } catch (e) {
    $('#said').textContent = e.message;
  }
};
$('#sample').onclick = () => {
  data = samplePlanet();
  open.pair = [0, 1];
  pointed = null;
  $('#said').textContent = '';
  show();
};
