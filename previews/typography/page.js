// Typography: four roles, each with its own typeface and spacing, shown on copies of the game's screens. (screen.js puts the type on.)

import { FONTS } from './fonts.js';
import { PARTS, SIZES, fontOf, makeScreen, weightFor, weightIn } from './screen.js';

const SCREEN_NAMES = {
  welcome: 'Welcome: signals merging', title: 'Title', boot: 'Startup log', command: 'Command Center', lab: 'Research Laboratory', cortex: 'Cortex',
  orbit: 'Far orbit, scores', protocol: 'Protocol, stalemate', goals: 'Protocol, goals', card: 'Building card', telemetry: 'Telemetry', options: 'Options',
};
const ROLES = {
  title: ['Titles', "The planet's name, window titles, headings", 'Plasmodia'],
  ui: ['Interface', 'Buttons, descriptions, tips', 'Restore a first lake'],
  console: ['Console', 'Startup log, Command Center log, the signal', 'S21 · 70.1 CHIP FINISHED'],
  number: ['Numbers', 'Resources, costs, scores, times', '18.4K 9.6K 6.2K'],
};
const KINDS = { sans: 'Clean sans serif', tech: 'Science fiction, technical', narrow: 'Condensed', mono: 'Fixed-width', pixel: 'Pixel (short text only)' };
// (Pixel fonts tire the eyes in long text: only for titles and consoles. Numbers need digits of one width.)
const KINDS_FOR = { title: ['sans', 'tech', 'narrow', 'mono', 'pixel'], ui: ['sans', 'tech', 'narrow', 'mono'], console: ['mono', 'pixel'], number: ['mono', 'narrow', 'sans', 'tech'] };
const CAPS = { as: 'As now', all: 'All capitals', none: 'No capitals added' };
const SLIDERS = {
  size: ['Size', 70, 150, 1, '%'], weight: ['Weight', 300, 700, 100, ''], bright: ['Brightness', 60, 160, 5, '%'],
  line: ['Line spacing', 80, 150, 1, '%'], letter: ['Letter spacing', -6, 20, 0.5, '%'], para: ['Space after paragraphs', 0, 16, 1, ' px'],
};
const PLAIN = { size: 100, weight: 400, bright: 100, line: 100, letter: 0, para: 0, caps: 'as' };
// name, what it's like, then the font of each role: titles, interface, console, numbers (and any other setting).
const PAIRINGS = {
  plex: ['Research station', 'One calm family with a fixed-width sibling.', 'ibm-plex-sans', 'ibm-plex-sans', 'ibm-plex-mono', 'ibm-plex-mono'],
  plexNarrow: ['Research station, condensed', 'The same, with more words to a line.', 'ibm-plex-sans-condensed', 'ibm-plex-sans-condensed', 'ibm-plex-mono', 'ibm-plex-mono'],
  signal: ['Clean signal', 'Modern and neutral.', 'space-grotesk', 'inter', 'jetbrains-mono', 'jetbrains-mono'],
  cockpit: ['Cockpit', 'Drawn for the screens of Airbus cockpits.', 'b612', 'b612', 'b612-mono', 'b612-mono'],
  field: ['Field instrument', 'Cut corners, plain text.', 'chakra-petch', 'barlow', 'share-tech-mono', 'jetbrains-mono'],
  deep: ['Deep space', 'Wide titles over narrow text.', 'michroma', 'saira-semi-condensed', 'geist-mono', 'geist-mono'],
  compact: ['Compact', 'The most words to a line: made for phones and French.', 'saira-condensed', 'barlow-semi-condensed', 'iosevka', 'iosevka'],
  orbital: ['Orbital', 'Rounded and technical.', 'oxanium', 'exo-2', 'sometype-mono', 'sometype-mono'],
  terminal: ['Terminal', 'Fixed-width all through, like the game now, with one look on every device.', 'ibm-plex-mono', 'ibm-plex-mono', 'ibm-plex-mono', 'ibm-plex-mono'],
  retro: ['Old terminal', 'A pixel font, only in the consoles.', 'share-tech', 'share-tech', 'vt323', 'share-tech-mono'],
};
const FONT = Object.fromEntries(FONTS.map((f) => [f.id, f]));
const nameOf = (id) => (id === 'same' ? 'Same as the interface' : id === 'device' ? "The device's own fixed-width font (as now)" : FONT[id].name);

const lookFrom = (fonts) => ({
  roles: Object.fromEntries(Object.keys(ROLES).map((r, i) => [r, { ...PLAIN, font: fonts[i], ...(r === 'title' && { weight: 600 }) }])),
  parts: Object.fromEntries(Object.keys(PARTS).map((p) => [p, { size: 100, weight: 0 }])),
  even: true,
  steady: true,
});
const FIRST = lookFrom(PAIRINGS.plex.slice(2));
const copyOf = (v) => JSON.parse(JSON.stringify(v));

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// ---------- What's chosen (remembered when the page reloads) ----------

const KEY = 'preview.previews/typography';
let look = copyOf(FIRST);
let kept = null; // the look kept to compare with
const view = { screen: 'command', lang: 'en', size: innerWidth < 700 ? 'phone' : 'computer', beside: 'off', cuts: true, role: 'title' };
/** Only what this page still knows: it may have changed since. */
function tidy(saved) {
  const out = copyOf(FIRST);
  for (const r of Object.keys(ROLES)) {
    const s = saved?.roles?.[r] ?? {};
    if (s.font === 'device' || (s.font === 'same' && r !== 'ui') || KINDS_FOR[r].includes(FONT[s.font]?.kind)) out.roles[r].font = s.font;
    for (const [k, [, min, max]] of Object.entries(SLIDERS)) if (s[k] >= min && s[k] <= max) out.roles[r][k] = s[k];
    if (CAPS[s.caps]) out.roles[r].caps = s.caps;
  }
  for (const p of Object.keys(PARTS)) for (const k of ['size', 'weight']) if (Number.isFinite(saved?.parts?.[p]?.[k])) out.parts[p][k] = saved.parts[p][k];
  for (const k of ['even', 'steady']) if (typeof saved?.[k] === 'boolean') out[k] = saved[k];
  return out;
}
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) {
    look = tidy(saved.look);
    if (saved.kept) kept = tidy(saved.kept);
    if (SCREEN_NAMES[saved.view?.screen] || saved.view?.screen === 'all') view.screen = saved.view.screen;
    if (['en', 'fr'].includes(saved.view?.lang)) view.lang = saved.view.lang;
    if (SIZES[saved.view?.size]) view.size = saved.view.size;
    if (['off', 'now', 'kept'].includes(saved.view?.beside) && (saved.view.beside !== 'kept' || kept)) view.beside = saved.view.beside;
  }
} catch {
  // (Nothing remembered, or not allowed to: start with the first choices.)
}
const remember = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ look, kept, view }));
  } catch {
    // (Not remembered: everything else still works.)
  }
};

// ---------- The screens ----------

const stage = document.getElementById('stage');
const notes = document.getElementById('notes');
let shown = []; // { screen, which: 'look' | 'now' | 'kept', name, wrap, seen }
const lookFor = (which) => (which === 'now' ? null : which === 'kept' ? kept : look);

/** (The many screens at once are only made when they scroll into view.) */
const watcher = new IntersectionObserver((all) => {
  for (const a of all) if (a.isIntersecting) start(shown.find((s) => s.wrap === a.target));
}, { rootMargin: '300px' });
function start(s) {
  if (!s || s.screen) return;
  s.screen = makeScreen(s.name, view.lang, view.size);
  s.place.replaceWith(s.screen.box);
  size(s);
  dress(s);
}
async function dress(s) {
  if (!s.screen) return;
  const turn = (s.turn = (s.turn ?? 0) + 1);
  const out = await s.screen.dress(lookFor(s.which), view.cuts && s.which === 'look');
  if (s.turn !== turn) return;
  s.out = out;
  tell();
}
function size(s) {
  const scale = s.screen.fit(s.wrap.clientWidth);
  s.scale.textContent = scale < 0.995 ? ` · shown at ${Math.round(scale * 100)}% of its real size` : ' · real size';
}
function build() {
  watcher.disconnect();
  const names = view.screen === 'all' ? Object.keys(SCREEN_NAMES) : [view.screen];
  const sides = view.beside === 'off' ? ['look'] : [view.beside, 'look'];
  stage.className = `${view.screen === 'all' ? 'all' : ''} ${view.size}${sides.length > 1 ? ' two' : ''}`;
  shown = names.flatMap((name) => sides.map((which) => {
    const place = el('div', { className: 'screen place' });
    const [w, h] = SIZES[view.size];
    place.style.aspectRatio = `${w} / ${h}`;
    const scale = el('span');
    const says = { look: 'Your choices', now: 'The game now', kept: 'The look you kept' }[which];
    const title = view.screen === 'all' ? el('button', { type: 'button', textContent: SCREEN_NAMES[name], onclick: () => change({ screen: name }) }) : SCREEN_NAMES[name];
    const wrap = el('figure', {}, el('figcaption', {}, title, sides.length > 1 ? ` · ${says}` : '', scale), place);
    return { name, which, place, wrap, scale, out: [] };
  }));
  stage.replaceChildren(...shown.map((s) => s.wrap));
  for (const s of shown) watcher.observe(s.wrap);
}
new ResizeObserver(() => shown.forEach((s) => s.screen && size(s))).observe(stage);

/** What no longer fits, in words. */
function tell() {
  const out = shown.flatMap((s) => (s.which === 'look' ? s.out.map((text) => [s.name, text]) : []));
  notes.className = out.length ? 'warn' : '';
  notes.textContent = out.length
    ? `${out.length} ${out.length === 1 ? "text doesn't" : "texts don't"} fit (outlined in pink): ${out.slice(0, 6).map(([name, text]) => `“${text.slice(0, 40)}”${view.screen === 'all' ? ` (${SCREEN_NAMES[name]})` : ''}`).join(', ')}${out.length > 6 ? '…' : ''}`
    : `Everything fits ${view.screen === 'all' ? 'on the screens looked at so far' : 'on this screen'}.`;
}

const refresh = [];
function change(of) {
  const rebuild = ['screen', 'lang', 'size', 'beside'].some((k) => k in of);
  Object.assign(view, of);
  if (rebuild) build();
  show();
}
let asked = 0;
function show() {
  for (const f of refresh) f();
  remember();
  // (While a slider is dragged: once a frame is enough.)
  cancelAnimationFrame(asked);
  asked = requestAnimationFrame(() => shown.forEach(dress));
}
const setRole = (role, of) => {
  Object.assign(look.roles[role], of);
  show();
};

// ---------- Controls ----------

function pickOne(options, now, set) {
  return Object.entries(options).map(([id, name]) => {
    const b = el('button', { type: 'button', textContent: name, onclick: () => set(id) });
    refresh.push(() => {
      b.classList.toggle('picked', now() === id);
      b.setAttribute('aria-pressed', now() === id);
    });
    return b;
  });
}
function slider(title, [min, max, step, unit], now, set, first) {
  const input = el('input', { type: 'range', min, max, step, ariaLabel: title });
  const value = el('output');
  input.oninput = () => set(Number(input.value));
  const back = el('button', { type: 'button', className: 'back', textContent: '↺', title: 'Back to the start', ariaLabel: `${title}: back to the start`, onclick: () => set(first()) });
  refresh.push(() => {
    input.value = now();
    value.textContent = `${now()}${unit}`;
    back.style.visibility = now() === first() ? 'hidden' : '';
  });
  return el('div', { className: 'slide' }, el('span', { textContent: title }), input, value, back);
}
function tick(title, now, set) {
  const box = el('input', { type: 'checkbox', onchange: () => set(box.checked) });
  refresh.push(() => (box.checked = now()));
  return el('label', { className: 'tick' }, box, ` ${title}`);
}

const screenList = el('select', { ariaLabel: 'Screen', onchange: (e) => change({ screen: e.target.value }) }, ...Object.entries({ all: 'All screens', ...SCREEN_NAMES }).map(([value, text]) => el('option', { value, textContent: text })));
refresh.push(() => (screenList.value = view.screen));
const step = (by) => {
  const names = Object.keys(SCREEN_NAMES);
  const at = names.indexOf(view.screen);
  change({ screen: names[(at + by + names.length + (at < 0 && by < 0 ? 1 : 0)) % names.length] });
};
const beside = el('span', { className: 'group' }, ...pickOne({ off: 'One look', now: 'Beside the game now', kept: 'Beside the look kept' }, () => view.beside, (v) => change({ beside: v })));
refresh.push(() => {
  beside.lastChild.disabled = !kept;
  beside.lastChild.title = kept ? '' : 'First press "Keep this look to compare"';
});
document.getElementById('bar').append(
  el('span', { className: 'group' }, el('button', { type: 'button', textContent: '‹', ariaLabel: 'Previous screen', onclick: () => step(-1) }), screenList, el('button', { type: 'button', textContent: '›', ariaLabel: 'Next screen', onclick: () => step(1) })),
  el('span', { className: 'group' }, ...pickOne({ en: 'English', fr: 'Français' }, () => view.lang, (v) => change({ lang: v }))),
  el('span', { className: 'group' }, ...pickOne({ computer: 'Computer', phone: 'iPhone 13' }, () => view.size, (v) => change({ size: v }))),
  beside,
);

/** A line in a role's typeface, as it's set now. */
function dressed(e, role, px = 16) {
  refresh.push(() => {
    const r = look.roles[role];
    const id = fontOf(look, role);
    const f = FONT[id];
    Object.assign(e.style, {
      fontFamily: f ? `'${f.name}', monospace` : 'ui-monospace, Consolas, monospace', fontWeight: weightIn(id, weightFor(look, role, role === 'title')),
      fontSize: `${px * (look.even && f ? 0.53 / f.x : 1) * (r.size / 100)}px`, letterSpacing: `${r.letter / 100}em`, fontVariantNumeric: look.steady && role === 'number' ? 'tabular-nums' : '',
      textTransform: r.caps === 'all' ? 'uppercase' : 'none',
    });
  });
  return e;
}

function pairings() {
  const same = (p) => Object.keys(ROLES).every((r, i) => look.roles[r].font === PAIRINGS[p][i + 2]);
  const cards = Object.entries(PAIRINGS).map(([id, [name, about, title, ui]]) => {
    const b = el('button', { type: 'button', className: 'pairing', onclick: () => {
      Object.keys(ROLES).forEach((r, i) => (look.roles[r].font = PAIRINGS[id][i + 2]));
      show();
    } }, el('b', { textContent: name, style: `font-family: '${FONT[title].name}'` }), el('span', { textContent: about, style: `font-family: '${FONT[ui].name}'` }), el('small', { textContent: [...new Set(PAIRINGS[id].slice(2))].map(nameOf).join(' + ') }));
    refresh.push(() => {
      b.classList.toggle('picked', same(id));
      b.setAttribute('aria-pressed', same(id));
    });
    return b;
  });
  const now = el('button', { type: 'button', className: 'pairing', onclick: () => {
    for (const r of Object.keys(ROLES)) look.roles[r].font = 'device';
    show();
  } }, el('b', { textContent: 'As the game is now', style: 'font-family: ui-monospace, Consolas, monospace' }), el('span', { textContent: 'Whatever fixed-width font each device has.' }));
  refresh.push(() => now.classList.toggle('picked', Object.keys(ROLES).every((r) => look.roles[r].font === 'device')));
  return el('div', { className: 'pairings' }, ...cards, now);
}

function rolePanel(role) {
  const [name, about, sample] = ROLES[role];
  const fonts = el('div', { className: 'fonts' });
  const option = (id) => {
    const f = FONT[id];
    const b = el('button', { type: 'button', onclick: () => setRole(role, { font: id }) }, el('span', { textContent: nameOf(id), style: `font-family: ${f ? `'${f.name}'` : id === 'device' ? 'ui-monospace, Consolas, monospace' : 'inherit'}` }), el('small', { textContent: f ? `${sample}` : '', style: f ? `font-family: '${f.name}'` : '' }));
    refresh.push(() => {
      b.classList.toggle('picked', look.roles[role].font === id);
      b.setAttribute('aria-pressed', look.roles[role].font === id);
    });
    return b;
  };
  if (role !== 'ui') fonts.append(option('same'));
  fonts.append(option('device'));
  for (const kind of KINDS_FOR[role]) fonts.append(el('h4', { textContent: KINDS[kind] }), ...FONTS.filter((f) => f.kind === kind).map((f) => option(f.id)));
  const only = el('p', { className: 'dim' });
  refresh.push(() => {
    const f = FONT[fontOf(look, role)];
    const all = f && Object.keys(f.weights);
    only.textContent = f ? `${f.name} here has ${all.length === 1 ? 'one weight only' : `weights ${all.join(', ')}`}${role === 'title' ? ". Titles that are light in the game now, such as the planet's name, are 200 lighter" : '. Bold words are 300 heavier than the rest'}.` : '';
  });
  const panel = el('div', { className: 'role' }, el('p', { className: 'dim', textContent: about }), fonts,
    ...Object.entries(SLIDERS).map(([k, [title, ...of]]) => slider(title, of, () => look.roles[role][k], (v) => setRole(role, { [k]: v }), () => FIRST.roles[role][k])),
    el('div', { className: 'slide wide' }, el('span', { textContent: 'Capitals' }), el('span', { className: 'group' }, ...pickOne(CAPS, () => look.roles[role].caps, (v) => setRole(role, { caps: v })))), only);
  refresh.push(() => (panel.hidden = view.role !== role));
  return panel;
}

/** Letters that are easily mixed up, the French accents, and figures in a column, for each role. */
function specimens() {
  return el('div', { className: 'specimens' }, ...Object.entries(ROLES).map(([role, [name]]) =>
    el('div', {}, el('small', { textContent: name }), dressed(el('div', { textContent: '0O 1lI| 5S 8B 2Z rn m' }), role), dressed(el('div', { textContent: 'àâçéèêëîïôœùûü ÀÇÉÈÊÎÔŒÙ' }), role),
      role === 'number' ? dressed(el('div', { className: 'column', textContent: '11,111\n18,420\n 9,650\n88,888' }), role) : dressed(el('div', { textContent: 'Température : 16 °C · Forêt' }), role))));
}

function parts() {
  return Object.entries(PARTS).flatMap(([id, [name]]) => [
    slider(`${name}: size`, [70, 150, 1, '%'], () => look.parts[id].size, (v) => ((look.parts[id].size = v), show()), () => 100),
    slider(`${name}: weight`, [-200, 300, 100, ''], () => look.parts[id].weight, (v) => ((look.parts[id].weight = v), show()), () => 0),
  ]);
}

/** The files a look needs, and how big they are together. */
function files(l) {
  const all = new Map();
  for (const role of Object.keys(ROLES)) {
    const f = FONT[fontOf(l, role)];
    if (!f) continue;
    for (const bold of [false, true]) {
      const w = weightIn(f.id, weightFor(l, role, bold));
      all.set(`${f.name} ${w}`, f.weights[w]);
    }
  }
  return all;
}

// ---------- The message for Claude ----------

function message() {
  const said = (now, first, text = (v) => v) => `${text(now)}${now === first ? '' : ` (suggested: ${text(first)})`}`;
  const lines = ['Typography (previews/typography), my choices:'];
  for (const [role, [name]] of Object.entries(ROLES)) {
    const [r, f] = [look.roles[role], FIRST.roles[role]];
    lines.push('', `${name}:`, `- Typeface: ${said(r.font, f.font, nameOf)}`);
    for (const [k, [title, , , , unit]] of Object.entries(SLIDERS)) lines.push(`- ${title}: ${said(r[k], f[k], (v) => `${v}${unit}`)}`);
    lines.push(`- Capitals: ${said(r.caps, f.caps, (v) => CAPS[v])}`);
  }
  const changed = Object.entries(PARTS).filter(([id]) => look.parts[id].size !== 100 || look.parts[id].weight);
  lines.push('', 'Single parts:', ...(changed.length ? changed.map(([id, [name]]) => `- ${name}: size ${look.parts[id].size}%, weight ${look.parts[id].weight > 0 ? '+' : ''}${look.parts[id].weight}`) : ['- None changed']));
  const all = files(look);
  lines.push('', 'For all:', `- Even out sizes (small letters equally tall in every typeface): ${look.even ? 'Yes' : 'No (suggested: Yes)'}`, `- Digits of one width: ${look.steady ? 'Yes' : 'No (suggested: Yes)'}`, `- To download: ${[...all.values()].reduce((a, b) => a + b, 0)} KB (${[...all.keys()].join(', ') || 'nothing'})`);
  return lines.join('\n');
}

const text = el('pre');
const COPY = 'Copy my choices for Claude';
const copy = el('button', { type: 'button', className: 'main', textContent: COPY });
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(message());
    copy.textContent = 'Copied: paste it to Claude';
  } catch {
    // (Not allowed to copy: the text is selected, ready to copy by hand.)
    getSelection().selectAllChildren(text);
    copy.textContent = 'Select and copy the text below';
  }
  setTimeout(() => (copy.textContent = COPY), 2500);
};
const keep = el('button', { type: 'button', textContent: 'Keep this look to compare', onclick: () => {
  kept = copyOf(look);
  change({ beside: 'kept' });
} });
const reset = el('button', { type: 'button', textContent: "Back to Claude's suggestions", onclick: () => {
  look = copyOf(FIRST);
  show();
} });
const weightLine = el('p', { className: 'dim' });
refresh.push(() => {
  const all = files(look);
  text.textContent = message();
  weightLine.textContent = all.size ? `To download once: ${[...all.values()].reduce((a, b) => a + b, 0)} KB, in ${all.size} ${all.size === 1 ? 'file' : 'files'}.` : 'Nothing to download.';
});

document.getElementById('controls').append(
  el('h2', { textContent: 'Pairings' }), pairings(),
  el('h2', { textContent: 'Roles' }), el('div', { className: 'tabs' }, ...pickOne(Object.fromEntries(Object.entries(ROLES).map(([id, [name]]) => [id, name])), () => view.role, (v) => change({ role: v }))),
  ...Object.keys(ROLES).map(rolePanel),
  el('h2', { textContent: 'For all' }),
  tick('Even out sizes: small letters equally tall in every typeface', () => look.even, (v) => ((look.even = v), show())),
  tick('Digits of one width, so figures line up and counters stay still', () => look.steady, (v) => ((look.steady = v), show())),
  tick("Outline texts that don't fit any more", () => view.cuts, (v) => change({ cuts: v })),
  weightLine,
  el('details', {}, el('summary', { textContent: 'Single parts: bigger, smaller, bolder or lighter' }), el('p', { className: 'dim', textContent: 'On top of the role. For a typeface that looks small, thin or dim in one place only.' }), ...parts()),
  el('h2', { textContent: 'Letters to tell apart' }), specimens(),
  el('h2', { textContent: 'Your choices' }), el('div', { className: 'group' }, copy, keep, reset), text,
  el('p', { className: 'dim', textContent: 'All typefaces are free to use in a game (SIL Open Font License). The marks ✓ ▾ ▴ come from the device: none of these typefaces has them.' }),
);
build();
show();
