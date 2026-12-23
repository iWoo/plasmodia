// The tuning page (http://localhost:5173/tuning.html while npm run dev is running).
// It lists every number (and colour) in src/game/config.ts. Edit them with the sliders or by typing,
// then press "Copy for Claude" and paste the text into the chat (or Export a file and attach
// it): Claude then puts the new numbers into config.ts.
// Nothing here changes the game directly.

import { CONFIG, RESOURCES, RESOURCE_NAMES, type Resource } from '../game/config';
import configSource from '../game/config.ts?raw';
import { readDocs } from './docs';
import './tuning.css';

interface Row {
  /** Where the number lives in CONFIG, e.g. "slime.startVents" or "buildings.solar.cost.metal". */
  path: string;
  /** Its value in config.ts right now (a colour is text like "#5a7a8a"). */
  prev: number | string;
  label: string;
  doc: string;
}

/** Settings that are a list of resource amounts: every resource gets a row, even if it's not used yet. */
const AMOUNT_KEYS = new Set(['produces', 'cost', 'upgradeCost', 'researchCost', 'startResources']);
/**
 * What kind of number a setting is, where its value alone can't tell (for its slider). Each
 * entry is a setting's name (the last word of its path, list numbers skipped: "brightness"
 * also covers "sky.layers.3.brightness.1"), or a whole path, where * stands for any one word.
 */
/** Shares, strengths and brightnesses: only between 0 and 1. */
const FRACTIONS = list(
  'masterVolume minCostFraction strength wakeChance shiftChance mountainShare lakeShare sparkleShare craterChance rockChance coldSnowAt',
  'terrain.stepShift.* terrain.detail cornerRound edgeShadow edgeLight nightStrength shadowDarkness northSun highlight highlightSize',
  'onFrom onTo onBelow radius nearSpeed layerSlowdown galaxyBrightness gasRange hotFrom twinkle maxShift dim meshAlpha fillAlpha standInFill laceMin',
  'sky.layers.*.brightness curvature bloom bloomThreshold bloomTint mask scanlines vignette blackLift softness noise flicker rollBand edgeShare',
);
/** Exceptions to FRACTIONS that can go above 1. */
const ABOVE_ONE = list('sun.lensFrost.strength sun.lensFrost.offScreen.strength');
/** Take decimals even when they're whole numbers now (otherwise a whole number is taken to be a count, in whole steps). */
const DECIMALS = list(
  'brightness secondsPerTile uphillCost maxLength glintSeconds cycleSeconds zoomSteps uiScale.* aberration bloomRadius',
  'maskSize overviewTilePx selectTilePx minTilePx pulseSeconds rippleFps basinDepth buildCostGrowth upgradeCostGrowth outputGrowth researchCostGrowth',
  'perMountain nextToWater perStepUp damagePerSecond downhillCost creepSeconds pull paintSeconds clearSeconds blackSeconds pulseSeconds decayPerSecond',
);
/** Can go below 0. */
const SIGNED = list('offsetX offsetY perStepUp');
const STORE_KEY = 'plasmodia.tuning.edits';

const docs = readDocs(configSource);
const edits = loadEdits();
const rows: Row[] = [];
const rowViews = new Map<string, { tr: HTMLTableRowElement; refresh: () => void }>();

// ---------- Turning CONFIG into sections and rows ----------

type Item = { kind: 'section' | 'group'; title: string; doc: string } | { kind: 'row'; row: Row };

function collect(): Item[] {
  const items: Item[] = [];
  const entries = Object.entries(CONFIG) as [string, unknown][];

  // Loose numbers at the top level go together under "General".
  items.push({ kind: 'section', title: 'General', doc: '' });
  for (const [key, value] of entries) {
    if (typeof value === 'number') items.push(rowItem(key, value, key));
  }
  for (const [key, value] of entries) {
    if (typeof value === 'number' || (!isObject(value) && !Array.isArray(value))) continue;
    items.push({ kind: 'section', title: humanize(key), doc: docs.get(key) ?? '' });
    walk(key, key, value, items);
  }
  return items;
}

function walk(key: string, path: string, value: unknown, items: Item[]) {
  if (typeof value === 'number') {
    items.push(rowItem(key, value, path));
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => {
      if (typeof v === 'number') items.push(rowItem(`${humanize(key)} #${i + 1}`, v, `${path}.${i}`, i === 0 ? docOf(path) : ''));
    });
  } else if (typeof value === 'string' && isColor(value)) {
    items.push(colorItem(key, value, path));
  } else if (isAmounts(key, value)) {
    RESOURCES.forEach((r, i) => {
      const v = (value as Partial<Record<Resource, number>>)[r] ?? 0;
      items.push(rowItem(`${humanize(key)}: ${RESOURCE_NAMES[r]}`, v, `${path}.${r}`, i === 0 ? docOf(path) : ''));
    });
  } else if (isObject(value)) {
    const children = Object.entries(value);
    const hasNumbers = children.some(([, v]) => typeof v !== 'string');
    // Objects under a section (a building, a chip) get their own heading.
    if (path.includes('.') && hasNumbers) {
      const name = typeof value.name === 'string' ? value.name : humanize(key);
      items.push({ kind: 'group', title: name, doc: docs.get(path) ?? '' });
    }
    for (const [k, v] of children) walk(k, `${path}.${k}`, v, items);
  }
  // Text (names, art names) isn't tuning, so it's left out.
}

/** A colour written as #rrggbb (the colour picker only takes those). */
function isColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

function colorItem(key: string, prev: string, path: string): Item {
  const row: Row = { path, prev: prev.toLowerCase(), label: humanize(key), doc: docOf(path) };
  rows.push(row);
  return { kind: 'row', row };
}

function rowItem(key: string, prev: number, path: string, doc?: string): Item {
  const row: Row = { path, prev, label: humanize(key), doc: doc ?? docOf(path) };
  rows.push(row);
  return { kind: 'row', row };
}

function docOf(path: string): string {
  const last = path.split('.').pop()!;
  return docs.get(path) ?? docs.get('*.' + last) ?? '';
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isAmounts(key: string, v: unknown): boolean {
  return AMOUNT_KEYS.has(key) && isObject(v) && Object.keys(v).every((k) => (RESOURCES as string[]).includes(k));
}

/** "startVents" -> "Start vents". Labels that are already readable are kept. */
function humanize(key: string): string {
  if (/[ #:]/.test(key)) return key;
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---------- Slider ranges ----------

/** A set of names and paths (see FRACTIONS), from lines of them separated by spaces. */
function list(...lines: string[]): string[] {
  return lines.join(' ').split(/\s+/).filter(Boolean);
}

/** Whether a setting is in one of those lists. */
function inList(entries: string[], path: string): boolean {
  const parts = path.split('.');
  // Its name: the last word that isn't a list number.
  const name = [...parts].reverse().find((w) => !/^\d+$/.test(w)) ?? '';
  return entries.some((e) => {
    if (!e.includes('.')) return e === name;
    const want = e.split('.');
    // A path matches from its start, as far as the entry goes (so list numbers after it still match).
    return want.length <= parts.length && want.every((w, i) => w === '*' || w === parts[i]);
  });
}

/**
 * A slider's range and step, picked from what kind of number it is and its value now:
 * - whole numbers (counts, tiles, art pixels): whole steps (bigger for big numbers);
 * - decimals: steps of about 1-5% of the value now (0.05 -> 0.001, 0.4 -> 0.01, 2.5 -> 0.1),
 *   finer if the value has more decimals than that;
 * - shares and strengths (FRACTIONS) go from 0 to 1; anything else up to about 4 times its value;
 * - SIGNED ones (and anything below 0 now) go as far below 0 as above.
 */
function sliderRange(row: Row & { prev: number }): { min: number; max: number; step: number } {
  const p = Math.abs(row.prev);
  const fraction = inList(FRACTIONS, row.path) && !inList(ABOVE_ONE, row.path);
  const whole = !fraction && Number.isInteger(row.prev) && !inList(DECIMALS, row.path);
  const signed = row.prev < 0 || inList(SIGNED, row.path);
  let max: number;
  let step: number;
  if (whole) {
    step = p >= 10000 ? 100 : p >= 1000 ? 10 : p >= 200 ? 5 : 1;
    max = p === 0 ? 10 : niceCeil(Math.max(p * 4, p + 10));
  } else {
    step = p === 0 ? 0.01 : Math.max(0.0001, Math.min(10 ** (Math.floor(Math.log10(p / 2)) - 1), 10 ** -decimals(p)));
    max = fraction ? 1 : p === 0 ? 1 : niceCeil(p * 4);
  }
  return { min: signed ? -max : 0, max, step };
}

/** How many digits after the decimal point (0.07 -> 2, 1.6 -> 1, 3 -> 0). */
function decimals(n: number): number {
  const text = fmt(n);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Rounds to the slider's step, without leftovers like 0.07999999. */
function snap(v: number, step: number): number {
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return Number((Math.round(v / step) * step).toFixed(d));
}

/** Rounds up to 1, 2 or 5 times a power of ten (e.g. 1020 -> 2000). */
function niceCeil(n: number): number {
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

// ---------- Saving edits between visits ----------

function loadEdits(): Map<string, number | string> {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, number | string>;
    return new Map(Object.entries(data).filter(([, v]) => (typeof v === 'number' && isFinite(v)) || isColor(v)));
  } catch {
    return new Map();
  }
}

function storeEdits() {
  localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(edits)));
}

function valueOf(row: Row): number | string {
  return edits.get(row.path) ?? row.prev;
}

function changedRows(): Row[] {
  return rows.filter((r) => valueOf(r) !== r.prev);
}

// ---------- Building the page ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function fmt(n: number | string): string {
  return typeof n === 'string' ? n : String(Math.round(n * 1e6) / 1e6);
}

function changeText(row: Row): string {
  const v = valueOf(row);
  if (v === row.prev) return '';
  if (typeof v === 'string' || typeof row.prev === 'string') return 'changed';
  if (row.prev === 0) return 'new';
  const pct = ((v - row.prev) / Math.abs(row.prev)) * 100;
  return `${pct > 0 ? '+' : ''}${Math.abs(pct) < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

/** A colour setting: a colour picker, and the colour as text (which can be typed). */
function makeColorRow(row: Row & { prev: string }): HTMLTableRowElement {
  const picker = el('input', { type: 'color' });
  const box = el('input', { type: 'text', className: 'value', spellcheck: false });
  const change = el('span', { className: 'change' });
  const reset = el('button', { className: 'reset', textContent: '↺', title: 'Back to the previous value' });
  const swatch = el('span', { className: 'swatch' });
  swatch.style.background = row.prev;
  const tr = el(
    'tr',
    { className: 'row' },
    el('td', { className: 'name' }, el('div', { className: 'label', textContent: row.label }), el('div', { className: 'path', textContent: row.path }), row.doc ? el('div', { className: 'doc', textContent: row.doc }) : ''),
    el('td', { className: 'prev' }, swatch, ' ' + row.prev),
    el('td', { className: 'slider' }, picker),
    el('td', {}, box),
    el('td', { className: 'diff' }, change, reset),
  );
  const refresh = () => {
    const v = String(valueOf(row));
    picker.value = v;
    if (document.activeElement !== box) box.value = v;
    change.textContent = changeText(row);
    tr.classList.toggle('changed', v !== row.prev);
    box.classList.remove('bad');
    updateCount();
  };
  const set = (v: string) => {
    v = v.toLowerCase();
    if (v === row.prev) edits.delete(row.path);
    else edits.set(row.path, v);
    storeEdits();
    refresh();
  };
  picker.addEventListener('input', () => set(picker.value));
  box.addEventListener('input', () => {
    const v = box.value.trim();
    if (isColor(v)) set(v);
    else box.classList.add('bad');
  });
  box.addEventListener('blur', refresh);
  reset.addEventListener('click', () => set(row.prev));
  rowViews.set(row.path, { tr, refresh });
  return tr;
}

function makeRow(row: Row): HTMLTableRowElement {
  if (typeof row.prev === 'string') return makeColorRow(row as Row & { prev: string });
  const range = sliderRange(row as Row & { prev: number });
  const slider = el('input', { type: 'range', min: String(range.min), max: String(range.max), step: String(range.step) });
  const box = el('input', { type: 'number', step: 'any', className: 'value' });
  const change = el('span', { className: 'change' });
  const reset = el('button', { className: 'reset', textContent: '↺', title: 'Back to the previous value' });
  const tr = el(
    'tr',
    { className: 'row' },
    el('td', { className: 'name' }, el('div', { className: 'label', textContent: row.label }), el('div', { className: 'path', textContent: row.path }), row.doc ? el('div', { className: 'doc', textContent: row.doc }) : ''),
    el('td', { className: 'prev', textContent: fmt(row.prev) }),
    el('td', { className: 'slider' }, slider),
    el('td', {}, box),
    el('td', { className: 'diff' }, change, reset),
  );

  const refresh = () => {
    const v = valueOf(row) as number;
    // Let the slider reach a typed value that's past its end.
    if (v > Number(slider.max)) slider.max = String(niceCeil(v));
    slider.value = String(v);
    if (document.activeElement !== box) box.value = fmt(v);
    change.textContent = changeText(row);
    tr.classList.toggle('changed', v !== row.prev);
    box.classList.remove('bad');
    updateCount();
  };

  const set = (v: number) => {
    if (v === row.prev) edits.delete(row.path);
    else edits.set(row.path, v);
    storeEdits();
    refresh();
  };

  slider.addEventListener('input', () => set(snap(Number(slider.value), Number(slider.step))));
  box.addEventListener('input', () => {
    const v = box.valueAsNumber;
    if (box.value === '' || !isFinite(v) || v < 0) box.classList.add('bad');
    else set(v);
  });
  box.addEventListener('blur', refresh);
  reset.addEventListener('click', () => set(row.prev as number));

  rowViews.set(row.path, { tr, refresh });
  return tr;
}

const countEl = el('span', { className: 'count' });
function updateCount() {
  const n = changedRows().length;
  countEl.textContent = n === 0 ? 'No changes' : `${n} change${n === 1 ? '' : 's'}`;
}

function exportFile() {
  const changes = changedRows().map((r) => ({ setting: r.path, from: r.prev, to: valueOf(r) }));
  const file = {
    kind: 'plasmodia-tuning',
    formatVersion: 1,
    gameBuild: __BUILD__,
    exportedAt: new Date().toISOString(),
    note: 'Tuning for src/game/config.ts. "changes" lists the edited settings ("from" is what config.ts had when this was exported). "settings" has every number. A resource amount of 0 means the building does not use or make it.',
    changes,
    settings: Object.fromEntries(rows.map((r) => [r.path, valueOf(r)])),
  };
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const link = el('a', {
    href: URL.createObjectURL(new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' })),
    download: `plasmodia-tuning-${stamp}.json`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The changed settings as a short message to paste into the chat with Claude. */
function promptText(): string {
  const changed = changedRows();
  return [
    `Apply these tuning changes to src/game/config.ts (from the tuning page, build v${__BUILD__}; "was" is what config.ts had):`,
    ...changed.map((r) => `- ${r.path}: ${fmt(valueOf(r))} (was ${fmt(r.prev)})`),
  ].join('\n');
}

async function copyPrompt(button: HTMLButtonElement) {
  if (!changedRows().length) {
    flash(button, 'Nothing changed');
    return;
  }
  const text = promptText();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older browsers, or no permission: copy through a hidden text box instead.
    const area = el('textarea', { value: text });
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  flash(button, 'Copied!');
}

/** Shows a word on a button for a moment. */
function flash(button: HTMLButtonElement, text: string) {
  const old = button.textContent;
  button.textContent = text;
  setTimeout(() => (button.textContent = old), 1500);
}

function filterRows(text: string) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const showChangedOnly = changedOnly.checked;
  for (const tbody of document.querySelectorAll('tbody')) {
    let any = false;
    for (const tr of tbody.querySelectorAll<HTMLTableRowElement>('tr.row')) {
      const hay = tr.textContent!.toLowerCase();
      const show = words.every((w) => hay.includes(w)) && (!showChangedOnly || tr.classList.contains('changed'));
      tr.hidden = !show;
      any ||= show;
    }
    tbody.hidden = !any;
    // A building or chip heading is hidden when none of its rows are showing.
    for (const group of tbody.querySelectorAll<HTMLTableRowElement>('tr.group')) {
      let next = group.nextElementSibling as HTMLTableRowElement | null;
      let visible = false;
      while (next && next.classList.contains('row')) {
        visible ||= !next.hidden;
        next = next.nextElementSibling as HTMLTableRowElement | null;
      }
      group.hidden = !visible;
    }
  }
}

const search = el('input', { type: 'search', placeholder: 'Search settings…', className: 'search' });
const changedOnly = el('input', { type: 'checkbox' });

function build() {
  const items = collect();
  const table = el('table');
  table.append(
    el('thead', {}, el('tr', {}, ...['Setting', 'Previous', 'Slider', 'New value', 'Change'].map((t) => el('th', { textContent: t })))),
  );
  let tbody = el('tbody');
  for (const item of items) {
    if (item.kind === 'row') {
      tbody.append(makeRow(item.row));
    } else if (item.kind === 'section') {
      tbody = el('tbody');
      table.append(tbody);
      tbody.append(el('tr', { className: 'section' }, el('th', { colSpan: 5 }, item.title, item.doc ? el('span', { className: 'doc', textContent: '  ' + item.doc }) : '')));
    } else {
      tbody.append(el('tr', { className: 'group' }, el('th', { colSpan: 5 }, item.title, item.doc ? el('span', { className: 'doc', textContent: '  ' + item.doc }) : '')));
    }
  }

  const exportBtn = el('button', { textContent: 'Export file' });
  exportBtn.addEventListener('click', exportFile);
  const copyBtn = el('button', { className: 'primary', textContent: 'Copy for Claude', title: 'Copies the changed settings as a short message to paste into the chat' });
  copyBtn.addEventListener('click', () => void copyPrompt(copyBtn));
  const resetAll = el('button', { textContent: 'Reset all' });
  resetAll.addEventListener('click', () => {
    if (edits.size && confirm('Put every setting back to its previous value?')) {
      edits.clear();
      storeEdits();
      rowViews.forEach((v) => v.refresh());
    }
  });
  search.addEventListener('input', () => filterRows(search.value));
  changedOnly.addEventListener('change', () => filterRows(search.value));

  const header = el(
    'header',
    {},
    el('h1', { textContent: `Plasmodia tuning  ·  build v${__BUILD__}` }),
    el(
      'p',
      {},
      'Change any number with its slider or by typing (you can type past the slider’s end), and any colour with its colour box. "Previous" is what the game uses now. ',
      'Your edits are kept in this browser. To put them into the game: press "Copy for Claude" and paste into the chat (or export a file and attach it).',
    ),
    el('div', { className: 'bar' }, search, el('label', {}, changedOnly, ' Changed only'), countEl, resetAll, exportBtn, copyBtn),
  );
  // On a narrow window the table scrolls sideways instead of being cut off.
  document.getElementById('tuning')!.append(header, el('div', { className: 'scroll' }, table));

  // Edits for settings that no longer exist are dropped.
  for (const path of [...edits.keys()]) if (!rowViews.has(path)) edits.delete(path);
  storeEdits();
  rowViews.forEach((v) => v.refresh());
}

build();
