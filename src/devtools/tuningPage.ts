// The tuning page: lists every number (and colour) in a game's config file. Edit them with the
// sliders or by typing, then press "Copy for Claude" and paste the text into the chat (or Export a file
// and attach it): Claude then puts the new numbers into the file. Nothing here changes the game directly.
// Each game has a small page that calls tuningPage with its own config.

import { readDocs, sharedDoc } from './docs';
import { settingsFolder, type FolderRules, type Thing } from './folders';
import { changesMessage, fmt, humanize, isColor, isObject, niceCeil, sliderRange, snap, type Row, type SliderHints } from './settings';
import { coverBar, isSpoiler, safely, setSpoilers, spoilerSwitch, type SpoilerRules } from './spoilers';
import './tuning.css';

export interface TuningOptions {
  /** The game's name, for the title, the exported file, and where edits are kept. */
  name: string;
  /** The game's CONFIG, the text of the file it's in (import it with ?raw), and the file's path. */
  config: object;
  source: string;
  file: string;
  build: string;
  /** A link before the title, back to where the page is listed. */
  home?: { name: string; href: string };
  hints: SliderHints;
  /** Headings for things whose name isn't in the config: by path, such as "buildings.mine". */
  titles?: (path: string) => string | undefined;
  /** Descriptions for settings and headings, by path, in place of the config's own comments. */
  describe?: (path: string) => string | undefined;
  /** Where the things described by an interface in the config's file are, such as { BuildingDef: 'buildings' }: they share its comments. */
  kinds?: Record<string, string>;
  /** Settings that are a list of amounts (like a price): these names (`keys`) get a row for every kind there is (id -> name), even if it's not used yet. */
  amounts?: { keys: string[]; names: Record<string, string> };
  /** How the manual puts long lists of settings in folders. */
  folders?: FolderRules;
  /** Test switches, by path: labelled, and left out of the copied and exported changes. */
  previewOnly?: string[];
  /** What to cover until someone chooses to see it. */
  spoilers?: SpoilerRules;
  /** Where a setting's mechanics are described (manualPage.ts), by path: a link beside its heading. */
  manual?: (path: string) => { name: string; href: string } | undefined;
}

let options: TuningOptions;
let docs: Map<string, string>;
let edits: Map<string, number | string>;
const slug = () => options.name.toLowerCase();
const storeKey = () => `${slug()}.tuning.edits`;
const rows: Row[] = [];
/** Every place a setting is shown: the manual can show one under several subjects. */
const rowViews = new Map<string, (() => void)[]>();
function addView(path: string, refresh: () => void) {
  const views = rowViews.get(path);
  if (views) views.push(refresh);
  else rowViews.set(path, [refresh]);
}
const refreshRow = (path: string) => rowViews.get(path)?.forEach((refresh) => refresh());
function refreshAll() {
  for (const path of rowViews.keys()) refreshRow(path);
  updateCount();
}

// ---------- Turning CONFIG into sections and rows ----------

type Heading = { kind: 'section' | 'group'; title: string; doc: string; path: string };
type Item = Heading | { kind: 'row'; row: Row };

function collect(): Item[] {
  const items: Item[] = [];
  const entries = Object.entries(options.config) as [string, unknown][];

  // Loose numbers at the top level go together under "General".
  items.push({ kind: 'section', title: 'General', doc: '', path: '' });
  for (const [key, value] of entries) {
    if (typeof value === 'number') items.push(rowItem(key, value, key));
  }
  for (const [key, value] of entries) {
    if (typeof value === 'number' || (!isObject(value) && !Array.isArray(value))) continue;
    items.push({ kind: 'section', title: humanize(key), doc: docs.get(key) ?? '', path: key });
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
    Object.entries(options.amounts!.names).forEach(([r, name], i) => {
      const v = (value as Partial<Record<string, number>>)[r] ?? 0;
      items.push(rowItem(`${humanize(key)}: ${name}`, v, `${path}.${r}`, i === 0 ? docOf(path) : ''));
    });
  } else if (isObject(value)) {
    const children = Object.entries(value);
    const hasNumbers = children.some(([, v]) => typeof v !== 'string');
    // Objects under a section (a building, a chip) get their own heading.
    if (path.includes('.') && hasNumbers) {
      const name = options.titles?.(path) ?? (typeof value.name === 'string' ? value.name : humanize(key));
      items.push({ kind: 'group', title: name, doc: options.describe?.(path) ?? docs.get(path) ?? '', path });
    }
    for (const [k, v] of children) walk(k, `${path}.${k}`, v, items);
  }
  // Text (names, art names) isn't tuning, so it's left out.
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
  return options.describe?.(path) ?? docs.get(path) ?? sharedDoc(docs, options.kinds ?? {}, path) ?? '';
}

function isAmounts(key: string, v: unknown): boolean {
  const a = options.amounts;
  return !!a && a.keys.includes(key) && isObject(v) && Object.keys(v).every((k) => k in a.names);
}

// ---------- Saving edits between visits ----------

function loadEdits(): Map<string, number | string> {
  try {
    const data = JSON.parse(localStorage.getItem(storeKey()) ?? '{}') as Record<string, number | string>;
    return new Map(Object.entries(data).filter(([, v]) => (typeof v === 'number' && isFinite(v)) || isColor(v)));
  } catch {
    return new Map();
  }
}

function storeEdits() {
  localStorage.setItem(storeKey(), JSON.stringify(Object.fromEntries(edits)));
}

function valueOf(row: Row): number | string {
  return edits.get(row.path) ?? row.prev;
}

const isPreviewOnly = (row: Row) => !!options.previewOnly?.includes(row.path);

function changedRows(): Row[] {
  return rows.filter((r) => valueOf(r) !== r.prev);
}

// ---------- Building the page ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function changeText(row: Row): string {
  const v = valueOf(row);
  if (v === row.prev) return '';
  if (typeof v === 'string' || typeof row.prev === 'string') return 'changed';
  if (row.prev === 0) return 'new';
  const pct = ((v - row.prev) / Math.abs(row.prev)) * 100;
  return `${pct > 0 ? '+' : ''}${Math.abs(pct) < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

/** A setting's name, and a note if it's only a test switch. */
function labelOf(row: Row) {
  return el('div', { className: 'label', textContent: row.label }, ...(isPreviewOnly(row) ? [el('span', { className: 'preview-only', textContent: 'Preview only', title: 'For trying things out: never copied or exported' })] : []));
}

/** A colour setting: a colour picker, and the colour as text (which can be typed). */
function makeColorRow(row: Row & { prev: string }, text: typeof safely): HTMLTableRowElement {
  const picker = el('input', { type: 'color' });
  const box = el('input', { type: 'text', className: 'value', spellcheck: false });
  const change = el('span', { className: 'change' });
  const reset = el('button', { className: 'reset', textContent: '↺', title: 'Back to the previous value' });
  const swatch = el('span', { className: 'swatch' });
  swatch.style.background = row.prev;
  const tr = el(
    'tr',
    { className: 'row' },
    el('td', { className: 'name' }, labelOf(row), el('div', { className: 'path', textContent: row.path }), row.doc ? el('div', { className: 'doc' }, text(row.doc)) : ''),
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
  };
  const set = (v: string) => {
    v = v.toLowerCase();
    if (v === row.prev) edits.delete(row.path);
    else edits.set(row.path, v);
    storeEdits();
    refreshRow(row.path);
    updateCount();
  };
  picker.addEventListener('input', () => set(picker.value));
  box.addEventListener('input', () => {
    const v = box.value.trim();
    if (isColor(v)) set(v);
    else box.classList.add('bad');
  });
  box.addEventListener('blur', refresh);
  reset.addEventListener('click', () => set(row.prev));
  addView(row.path, refresh);
  return tr;
}

function makeRow(row: Row, text: typeof safely): HTMLTableRowElement {
  if (typeof row.prev === 'string') return makeColorRow(row as Row & { prev: string }, text);
  const range = sliderRange(row as Row & { prev: number }, options.hints);
  const slider = el('input', { type: 'range', min: String(range.min), max: String(range.max), step: String(range.step) });
  const box = el('input', { type: 'number', step: 'any', className: 'value' });
  const change = el('span', { className: 'change' });
  const reset = el('button', { className: 'reset', textContent: '↺', title: 'Back to the previous value' });
  const tr = el(
    'tr',
    { className: 'row' },
    el('td', { className: 'name' }, labelOf(row), el('div', { className: 'path', textContent: row.path }), row.doc ? el('div', { className: 'doc' }, text(row.doc)) : ''),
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
  };

  const set = (v: number) => {
    if (v === row.prev) edits.delete(row.path);
    else edits.set(row.path, v);
    storeEdits();
    refreshRow(row.path);
    updateCount();
  };

  slider.addEventListener('input', () => set(snap(Number(slider.value), Number(slider.step))));
  box.addEventListener('input', () => {
    const v = box.valueAsNumber;
    if (box.value === '' || !isFinite(v) || v < 0) box.classList.add('bad');
    else set(v);
  });
  box.addEventListener('blur', refresh);
  reset.addEventListener('click', () => set(row.prev as number));

  addView(row.path, refresh);
  return tr;
}

const countEl = el('span', { className: 'count' });
/** Told whenever the number of changes may be different. */
const countToo: (() => void)[] = [];
function updateCount() {
  const n = changedRows().length;
  countEl.textContent = n === 0 ? 'No changes' : `${n} change${n === 1 ? '' : 's'}`;
  for (const then of countToo) then();
}

function exportFile() {
  const changes = changedRows().filter((r) => !isPreviewOnly(r)).map((r) => ({ setting: r.path, from: r.prev, to: valueOf(r) }));
  const file = {
    kind: `${slug()}-tuning`,
    formatVersion: 1,
    gameBuild: options.build,
    exportedAt: new Date().toISOString(),
    note: `Tuning for ${options.file}. "changes" lists the edited settings ("from" is what config.ts had when this was exported). "settings" has every number. A resource amount of 0 means the building does not use or make it.`,
    changes,
    settings: Object.fromEntries(rows.map((r) => [r.path, isPreviewOnly(r) ? r.prev : valueOf(r)])),
  };
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const link = el('a', {
    href: URL.createObjectURL(new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' })),
    download: `${slug()}-tuning-${stamp}.json`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The changed settings as a short message to paste into the chat with Claude. */
function promptText(): string {
  return changesMessage(
    `Apply these tuning changes to ${options.file} (from the tuning page, build v${options.build}; "was" is what config.ts had):`,
    changedRows().map((r) => ({ path: r.path, from: r.prev, to: valueOf(r) })),
    options.previewOnly,
  );
}

async function copyPrompt(button: HTMLButtonElement) {
  if (!changedRows().length) {
    flash(button, 'Nothing changed');
    return;
  }
  const text = promptText();
  if (!text) {
    flash(button, 'Only previews changed');
    return;
  }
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
    showRows(tbody, (tr) => {
      const hay = tr.textContent!.toLowerCase();
      return words.every((w) => hay.includes(w)) && (!showChangedOnly || tr.classList.contains('changed'));
    });
  }
}

/** Shows only some of the settings in a part of a table, with the headings that still have any. */
function showRows(tbody: HTMLElement, wanted: (tr: HTMLTableRowElement) => boolean) {
  let any = false;
  for (const tr of tbody.querySelectorAll<HTMLTableRowElement>('tr.row')) {
    const show = wanted(tr);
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
  // (Found, but still covered: its bar shows.)
  for (const at of tbody.querySelectorAll<HTMLTableRowElement>('tr.cover-row')) at.hidden = !hidings.get(at)?.some((tr) => tr.classList.contains('row') && !tr.hidden);
}

const search = el('input', { type: 'search', placeholder: 'Search settings…', className: 'search' });
const changedOnly = el('input', { type: 'checkbox' });

/** A spoiler's rows, under the row for its bar. */
interface Hiding {
  path: string;
  trs: HTMLTableRowElement[];
  at: HTMLTableRowElement;
}
const hidings = new WeakMap<HTMLTableRowElement, HTMLTableRowElement[]>();
function endCover({ at, trs }: Hiding): null {
  const n = trs.filter((tr) => tr.classList.contains('row')).length;
  at.append(el('td', { colSpan: 5 }, coverBar(`${n} setting${n === 1 ? '' : 's'}`, trs)));
  hidings.set(at, trs);
  return null;
}

/** The table of these settings, with their headings. */
function tableOf(items: Item[], open = false): HTMLTableElement {
  const text = open ? (s: string) => s : safely;
  const heading = (item: Heading) => {
    const to = item.path ? options.manual?.(item.path) : undefined;
    // (Not where it's the same place as for the heading above it.)
    const above = item.path.includes('.') && options.manual?.(item.path.replace(/\.[^.]+$/, ''));
    const link = above && above.href === to?.href ? undefined : to;
    return el(
      'tr',
      { className: item.kind },
      el('th', { colSpan: 5 }, item.title, link ? el('a', { className: 'manual-link', href: `${link.href}/${item.path}`, textContent: link.name }) : '', item.doc ? el('span', { className: 'doc' }, '  ', text(item.doc)) : ''),
    );
  };
  const table = el('table');
  table.append(
    el('thead', {}, el('tr', {}, ...['Setting', 'Previous', 'Slider', 'New value', 'Change'].map((t) => el('th', { textContent: t })))),
  );
  let tbody = el('tbody');
  let hiding: Hiding | null = null;
  for (const item of items) {
    if (item.kind === 'section') {
      tbody = el('tbody');
      table.append(tbody);
    }
    const tr = item.kind === 'row' ? makeRow(item.row, text) : heading(item);
    // A spoiler: one bar for all of a heading's settings (or for a setting by itself).
    const path = item.kind === 'row' ? item.row.path : item.path;
    if (hiding && !path.startsWith(`${hiding.path}.`)) hiding = endCover(hiding);
    if (!open && !hiding && isSpoiler(path)) {
      hiding = { path, trs: [], at: el('tr', { className: 'cover-row' }) };
      tbody.append(hiding.at);
    }
    hiding?.trs.push(tr);
    tbody.append(tr);
    // (Without a section's heading above them.)
    if (!tbody.parentNode) table.append(tbody);
  }
  if (hiding) endCover(hiding);
  return table;
}

function copyButton() {
  const button = el('button', { className: 'primary', textContent: 'Copy for Claude', title: 'Copies the changed settings as a short message to paste into the chat' });
  button.addEventListener('click', () => void copyPrompt(button));
  return button;
}

function build() {
  const table = tableOf(collect());
  const exportBtn = el('button', { textContent: 'Export file' });
  exportBtn.addEventListener('click', exportFile);
  const copyBtn = copyButton();
  const resetAll = el('button', { textContent: 'Reset all' });
  resetAll.addEventListener('click', () => {
    if (edits.size && confirm('Put every setting back to its previous value?')) {
      edits.clear();
      storeEdits();
      refreshAll();
    }
  });
  search.addEventListener('input', () => filterRows(search.value));
  changedOnly.addEventListener('change', () => filterRows(search.value));

  const header = el(
    'header',
    {},
    el('h1', {}, ...(options.home ? [el('a', { href: options.home.href, textContent: options.home.name }), ' / '] : []), `${options.name} tuning  ·  build v${options.build}`),
    el(
      'p',
      {},
      'Change any number with its slider or by typing (you can type past the slider’s end), and any colour with its colour box. "Previous" is what the game uses now. ',
      'Your edits are kept in this browser. To put them into the game: press "Copy for Claude" and paste into the chat (or export a file and attach it).',
    ),
    el('div', { className: 'bar' }, search, el('label', {}, changedOnly, ' Changed only'), spoilerSwitch(), countEl, resetAll, exportBtn, copyBtn),
  );
  // On a narrow window the table scrolls sideways instead of being cut off.
  document.getElementById('tuning')!.append(header, el('div', { className: 'scroll' }, table));
  dropOldEdits();
  refreshAll();
}

/** Edits for settings that no longer exist are dropped. */
function dropOldEdits() {
  const paths = new Set(rows.map((r) => r.path));
  for (const path of [...edits.keys()]) if (!paths.has(path)) edits.delete(path);
  storeEdits();
}

function start(o: TuningOptions) {
  options = o;
  setSpoilers(slug(), o.spoilers);
  docs = readDocs(o.source);
  edits = loadEdits();
  // The tuning page and the manual share their edits: read again after a change in another tab, or on coming back to this page.
  const again = () => {
    edits = loadEdits();
    refreshAll();
  };
  window.addEventListener('storage', (e) => e.key === storeKey() && again());
  window.addEventListener('pageshow', (e) => e.persisted && again());
}

/** The biggest thing with a heading of its own under `inside` that a setting is part of. (Its description only if all of it is wanted.) */
function thingOf(headings: Heading[], row: Row, inside: string, wanted: (path: string) => boolean): Thing | undefined {
  const h = headings.find((h) => h.kind === 'group' && row.path.startsWith(`${h.path}.`) && (!inside || h.path.startsWith(`${inside}.`)));
  return h && { ...h, doc: wanted(h.path) ? h.doc : '' };
}

/** A table of some settings, with their headings but not that of the folder they're in. */
function folderTable(items: Item[], some: Row[], inside: string, open: boolean, wanted: (path: string) => boolean): HTMLElement {
  const list = new Set(some);
  const kept: Item[] = [];
  // (A heading waits until there's a setting to go under it. Its notes are left out where only a part of it is shown.)
  let section: Heading | null = null;
  let group: Heading | null = null;
  for (const item of items) {
    if (item.kind === 'row') {
      // (A setting after a group's, but not in it.)
      if (group && !item.row.path.startsWith(`${group.path}.`)) group = null;
      if (!list.has(item.row)) continue;
      for (const h of [section, group]) if (h && h.path !== inside && !inside.startsWith(`${h.path}.`) && !(inside && !h.path)) kept.push(wanted(h.path) ? h : { ...h, doc: '' });
      section = group = null;
      kept.push(item);
    } else if (item.kind === 'section') [section, group] = [item, null];
    else group = item;
  }
  const box = el('div', { className: 'scroll' }, tableOf(kept, open));
  for (const row of some) refreshRow(row.path);
  return box;
}

/** For the manual (manualPage.ts): the settings a few at a time, with the same edits as the tuning page. */
export function settingsParts(o: TuningOptions) {
  start(o);
  const items = collect();
  const headings = items.filter((i) => i.kind !== 'row');
  // What the search looks through.
  const hay = new Map(rows.map((r) => [r, [r.label, r.path, r.doc, ...headings.filter((h) => h.path && r.path.startsWith(`${h.path}.`)).flatMap((h) => [h.title, h.doc])].join(' ').toLowerCase()]));
  const matches = (row: Row, words: string[]) => words.every((w) => hay.get(row)!.includes(w));
  const source = {
    rules: o.folders ?? { groups: [], parts: [], rest: '', looks: /^$/ },
    isSpoiler,
    safely,
    matches,
    changed: (list: Row[]) => list.filter((r) => valueOf(r) !== r.prev).length,
    onChange: (then: () => void) => void countToo.push(then),
    filter: (table: HTMLElement, words: string[]) => {
      const found = new Set(rows.filter((r) => matches(r, words)).map((r) => r.path));
      for (const tbody of table.querySelectorAll('tbody')) showRows(tbody, (tr) => found.has(tr.querySelector('.path')!.textContent!));
    },
  };
  dropOldEdits();
  updateCount();
  return {
    count: countEl,
    copy: copyButton(),
    /** The settings `wanted` picks by path, in folders. `open`: they're inside a cover already. Null: there are none. */
    folder(wanted: (path: string) => boolean, open = false) {
      const list = rows.filter((r) => wanted(r.path));
      return list.length ? settingsFolder({ ...source, table: (some, inside, open) => folderTable(items, some, inside, open, wanted), thingOf: (row, inside) => thingOf(headings, row, inside, wanted) }, list, open) : null;
    },
    /** How many of the settings `wanted` picks have all these words in their name, path, description or headings. */
    matching: (wanted: (path: string) => boolean, words: string[]) => rows.filter((r) => wanted(r.path) && matches(r, words)).length,
  };
}

/** Builds the page inside the element with id "tuning". */
export function tuningPage(o: TuningOptions) {
  start(o);
  build();
}
