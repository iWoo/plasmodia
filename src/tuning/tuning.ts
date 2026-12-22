// The tuning page (http://localhost:5173/tuning.html while npm run dev is running).
// It lists every number in src/game/config.ts. Edit them with the sliders or by typing,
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
  /** Its value in config.ts right now. */
  prev: number;
  label: string;
  doc: string;
}

/** Settings that are a list of resource amounts: every resource gets a row, even if it's not used yet. */
const AMOUNT_KEYS = new Set(['produces', 'cost', 'upgradeCost', 'researchCost', 'startResources']);
/** Settings that only make sense between 0 and 1 (for the slider's range). */
const FRACTIONS = new Set(['masterVolume', 'minCostFraction', 'strength']);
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

/**
 * A slider's range and step, picked from the setting's current value so each step is a
 * sensible amount: 0.01 for shares and fractions (0.07 -> 0.08), as fine as the value's own
 * decimals for numbers like 1.15, whole numbers for counts, and bigger steps for big numbers.
 */
function sliderRange(row: Row): { min: number; max: number; step: number } {
  const last = row.path.split('.').pop()!;
  const p = Math.abs(row.prev);
  // Between 0 and 1 (shares, strengths, volumes): steps of 0.01, finer only if the value needs it.
  if (FRACTIONS.has(last) || (p > 0 && p < 1)) return { min: 0, max: 1, step: Math.max(0.001, Math.min(0.01, 10 ** -decimals(p))) };
  if (p === 0) return { min: 0, max: 100, step: 1 };
  if (Number.isInteger(row.prev)) {
    const step = p >= 10000 ? 100 : p >= 1000 ? 10 : p >= 200 ? 5 : 1;
    return { min: 0, max: niceCeil(Math.max(p * 4, p + 10)), step };
  }
  // Numbers with decimals above 1 (growth rates like 1.15, speeds like 2.5): as fine as their own decimals.
  return { min: 0, max: niceCeil(p * 4), step: 10 ** -Math.min(3, decimals(p)) };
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

function loadEdits(): Map<string, number> {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, number>;
    return new Map(Object.entries(data).filter(([, v]) => typeof v === 'number' && isFinite(v)));
  } catch {
    return new Map();
  }
}

function storeEdits() {
  localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(edits)));
}

function valueOf(row: Row): number {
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

function fmt(n: number): string {
  return String(Math.round(n * 1e6) / 1e6);
}

function changeText(row: Row): string {
  const v = valueOf(row);
  if (v === row.prev) return '';
  if (row.prev === 0) return 'new';
  const pct = ((v - row.prev) / Math.abs(row.prev)) * 100;
  return `${pct > 0 ? '+' : ''}${Math.abs(pct) < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

function makeRow(row: Row): HTMLTableRowElement {
  const range = sliderRange(row);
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
    const v = valueOf(row);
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
  reset.addEventListener('click', () => set(row.prev));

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
      'Change any number with its slider or by typing (you can type past the slider’s end). "Previous" is what the game uses now. ',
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
