// One of the game's screens in a frame of its own, and putting the chosen type on it.
//
// Every bit of text is measured as the game has it (size, line height, letter spacing, weight, colour). A look then changes those
// numbers, so each text keeps its place in the game's own order of sizes. Which role a text has is decided by ROLE_OF.

import { FONTS } from './fonts.js';
import { SCREENS } from './screens.js';

export const SIZES = { computer: [1280, 800], phone: [390, 664] };
const FONT = Object.fromEntries(FONTS.map((f) => [f.id, f]));
/** How tall small letters are in the fixed-width fonts most devices have: what "even out" matches. */
const USUAL_X = 0.53;
const SYSTEM = 'ui-monospace, Consolas, monospace';

const ROLE_OF = [
  ['number', '.res-held, .res-under, .price, .cost > .dim, .orbit-value, .landing-count, .orbiter-held, .command-hp > span, .upgrade-numbers, .upkeep-lines, .recovery > span, .temperature, .temp, .build-key, .protocol-head > .dim, .protocol-line > .dim, .protocol-build, .protocol-tab .dim, .cortex-tally em, .orbiter-slot, .orbiter-pay, .cc-tiles, input[type=range] + *'],
  ['title', '.welcome-title, .welcome-hail, .title, h3, .options-head, .protocol-head, .protocol-stage, .orbit-title, .announcement-title, .orbiter-name, .ship-words b, .cortex-tally b, .cortex-says b'],
  ['console', '.boot-console, .console-lines, .welcome-signal, .welcome-times, .welcome-press'],
];
/** Parts that can be made bigger or bolder by themselves. */
export const PARTS = {
  planet: ["The planet's name", '.welcome-title'],
  scores: ['Scores round the planet', '.orbit-stats'],
  resources: ['Resources along the top', '.resources'],
  heads: ['Headings in windows', '.title, h3, .options-head, .protocol-head, .protocol-stage, .announcement-title'],
  tabs: ['Tabs and buttons', 'button:not(.chip-button):not(.res)'],
  notes: ['Dim notes and small print', '.dim, .protocol-note, .recovery-advice, .protocol-build, .orbiter-name, .orbiter-slot, .landing-hint, .cortex-says'],
};
const PARAGRAPHS = '.protocol-advice p, .protocol-note, .protocol-found, .recovery-advice, .chip-button .dim, .boot-line, .console-lines > div, .options-group > .dim, .selected-info > div, .upgrade-changes > div, .command-parts > div > .dim, .lab > .dim, .lab > .row ~ .dim, .cortex-says, .orbiter-detail > div > div';

export const roleOf = (el) => ROLE_OF.find(([, where]) => el.closest(where))?.[0] ?? 'ui';
const partOf = (el) => Object.entries(PARTS).find(([, [, where]]) => el.closest(where))?.[0];
const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());

/** The role whose font a role really uses ("same as the interface"). */
export const fontOf = (look, role) => (look.roles[role].font === 'same' ? look.roles.ui.font : look.roles[role].font);
/** The weight there is a file for that's nearest to the one wanted (between two: the bolder). */
export function weightIn(id, wanted) {
  const all = FONT[id] ? Object.keys(FONT[id].weights).map(Number) : [400, 700];
  return all.reduce((best, w) => (Math.abs(w - wanted) <= Math.abs(best - wanted) ? w : best));
}

export function makeScreen(name, lang, size) {
  const [w, h] = SIZES[size];
  const { html, vars, body } = SCREENS[`${name}-${lang}-${size}`];
  const box = document.createElement('div');
  box.className = 'screen';
  const frame = document.createElement('iframe');
  Object.assign(frame, { title: `${name} (${lang}, ${size})`, tabIndex: -1 });
  Object.assign(frame.style, { width: `${w}px`, height: `${h}px` });
  box.append(frame);
  const back = name === 'orbit' ? `#000 0 0 / ${w}px ${h}px no-repeat url(./art/orbit-${size}.webp)` : ['welcome', 'title', 'boot', 'cortex', 'telemetry'].includes(name) ? '#000' : 'linear-gradient(#0006, #0006), 0 0 / 64px url(./art/soil.png)';
  const own = `body { background: ${back} !important; } body * { animation: none !important; transition: none !important; } ${name === 'title' ? '.welcome-title { visibility: visible !important; }' : '.welcome-title { display: none !important; }'} .cut { outline: 2px solid #ff4fd8 !important; outline-offset: 1px; }`;
  const ready = new Promise((done) => {
    frame.onload = async () => {
      // (The pictures and fonts first: they decide where the words go.)
      await frame.contentDocument.fonts.ready;
      done();
    };
  });
  const quotes = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  // (Buttons and switches in it can be pressed, but do nothing.)
  frame.srcdoc = `<!doctype html><html lang="${lang}" style="${quotes(vars)}"><head><base href="${document.baseURI}"><link rel="stylesheet" href="./game-${size}.css"><link rel="stylesheet" href="./fonts.css"><style>${own}</style></head><body class="${body}"><div id="root">${html}</div></body></html>`;

  let texts = null;
  /** Measures every text as the game has it. */
  function measure() {
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    texts = [];
    for (const el of doc.querySelectorAll('#root *')) {
      if (!hasText(el) || el.closest('style, title')) continue;
      const s = view.getComputedStyle(el);
      const px = parseFloat(s.fontSize);
      texts.push({ el, px, role: roleOf(el), part: partOf(el), line: s.lineHeight === 'normal' ? 1.17 : parseFloat(s.lineHeight) / px, letter: s.letterSpacing === 'normal' ? 0 : parseFloat(s.letterSpacing) / px, bold: Number(s.fontWeight) >= 600, caps: s.textTransform, color: el.namespaceURI.endsWith('svg') ? s.fill : s.color, svg: el.namespaceURI.endsWith('svg'), wide: el.offsetWidth ?? 0, cut: cuts(el) });
    }
    for (const el of doc.querySelectorAll(PARAGRAPHS)) el.dataset.space = parseFloat(view.getComputedStyle(el).marginBottom) || 0;
    const lines = doc.querySelector('.console-lines');
    if (lines) lines.scrollTop = lines.scrollHeight;
  }

  /** Whether a text reaches outside the button, window or screen it's in (by a few pixels at least). */
  function cuts(el) {
    const doc = frame.contentDocument;
    const r = doc.createRange();
    r.selectNodeContents(el);
    const t = r.getBoundingClientRect();
    if (!t.width) return false;
    const within = el.closest('button, .panel, .drawer, .boot-console, .cortex-tally');
    const b = within?.getBoundingClientRect() ?? { left: 0, right: w };
    if (t.right > Math.min(b.right, w) + 2 || t.left < Math.max(b.left, 0) - 2) return true;
    return !!within?.matches('button') && t.bottom > b.bottom + 3;
  }

  /** Puts a look on it, and says which texts no longer fit (null: as the game is now). */
  async function dress(look, showCuts) {
    await ready;
    if (!texts) measure();
    const doc = frame.contentDocument;
    if (look) {
      const wanted = new Set(texts.flatMap(({ role, bold }) => {
        const id = fontOf(look, role);
        return FONT[id] ? [`${weightIn(id, weightFor(look, role, bold))} 16px '${FONT[id].name}'`] : [];
      }));
      await Promise.all([...wanted].map((f) => doc.fonts.load(f)));
    }
    for (const x of texts) {
      const { style } = x.el;
      x.el.classList.remove('cut');
      if (!look) {
        for (const p of ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'font-variant-numeric', 'color', 'fill']) style.removeProperty(p);
        if (x.role === 'title' && x.el.matches('.welcome-title')) style.fontSize = `${x.px}px`;
        continue;
      }
      const r = look.roles[x.role];
      const part = look.parts[x.part] ?? { size: 100, weight: 0 };
      const id = fontOf(look, x.role);
      const f = FONT[id];
      const even = look.even && f ? USUAL_X / f.x : 1;
      const px = x.px * even * (r.size / 100) * (part.size / 100);
      const set = (p, v) => style.setProperty(p, v, 'important');
      set('font-family', f ? `'${f.name}', ${SYSTEM}` : SYSTEM);
      set('font-size', `${px}px`);
      set('font-weight', weightIn(id, weightFor(look, x.role, x.bold) + part.weight));
      // (Of the size without evening out, so a font with small letters doesn't push the lines apart.)
      set('line-height', `${x.px * (r.size / 100) * (part.size / 100) * x.line * (r.line / 100)}px`);
      set('letter-spacing', `${x.letter + r.letter / 100}em`);
      set('text-transform', r.caps === 'as' ? x.caps : r.caps === 'all' ? 'uppercase' : 'none');
      if (look.steady && x.role === 'number') set('font-variant-numeric', 'tabular-nums');
      else style.removeProperty('font-variant-numeric');
      set(x.svg ? 'fill' : 'color', r.bright === 100 ? x.color : `color-mix(in srgb, ${x.color} ${r.bright > 100 ? 200 - r.bright : r.bright}%, ${r.bright > 100 ? 'white' : 'black'})`);
      // The planet's name always fills the same width (the game works its size out the same way).
      if (x.el.matches('.welcome-title')) {
        set('line-height', 'normal');
        set('font-size', `${(px * x.wide * (r.size / 100) * (part.size / 100)) / x.el.offsetWidth}px`);
      }
    }
    for (const el of doc.querySelectorAll('[data-space]')) {
      if (!look) el.style.removeProperty('margin-bottom');
      else el.style.setProperty('margin-bottom', `${Number(el.dataset.space) + look.roles[roleOf(el)].para}px`, 'important');
    }
    chevrons(doc);
    const lines = doc.querySelector('.console-lines');
    if (lines) lines.scrollTop = lines.scrollHeight;
    const all = look ? texts.filter((x) => !x.cut && cuts(x.el)) : [];
    // (A text inside another one that's cut off is the same one.)
    const out = all.filter((x) => !all.some((y) => y !== x && y.el.contains(x.el)));
    if (showCuts) for (const x of out) x.el.classList.add('cut');
    return out.map((x) => x.el.textContent.trim());
  }

  /** The marks beside the last expedition's scores stay beside them, however wide the letters are. */
  function chevrons(doc) {
    const svg = doc.querySelector('.orbit-stats');
    if (!svg) return;
    const rows = [...svg.querySelectorAll(':scope > text')].map((e) => e.getBBox());
    for (const mark of svg.querySelectorAll(':scope > path')) {
      const [, , y, scale] = /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)/.exec(mark.getAttribute('transform'));
      const at = Number(y) + 4 * scale;
      // (The left column's rows are the ones before the program's: of two at the same height, the one further left.)
      const row = rows.filter((b) => at > b.y && at < b.y + b.height).sort((a, b) => a.x - b.x)[0];
      if (row) mark.setAttribute('transform', `translate(${row.x - 12 * scale} ${y}) scale(${scale})`);
    }
  }

  /** Shows it as wide as `wide` points (never larger than life). Gives the scale. */
  function fit(wide) {
    const scale = Math.min(1, wide / w);
    frame.style.transform = `scale(${scale})`;
    Object.assign(box.style, { width: `${w * scale}px`, height: `${h * scale}px` });
    return scale;
  }
  return { box, dress, fit };
}

/** The weight a role's text gets. Titles: as chosen, and the ones that are light in the game now (such as the planet's name) lighter. Elsewhere: as chosen, and bold words bolder. */
export const weightFor = (look, role, bold) => look.roles[role].weight + (role === 'title' ? (bold ? 0 : -200) : bold ? 300 : 0);
