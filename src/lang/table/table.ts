// The localization page (localization.html): every text a player reads, in English and French side by side, with its note.
// It shows the language files and never changes them: edits stay in this browser until "Copy changes for
// Claude" is pasted into the chat, and Claude puts them in the files (tools/apply-texts.mjs).
// How texts are taken apart into boxes is in message.ts.

import '../../devtools/tuning.css';
import './table.css';
import englishFile from '../en.json?raw';
import frenchFile from '../fr.json?raw';
import madeFromFile from '../made-from/fr.json?raw';
import { emptied, longer, problem, read, same, write, type Shape } from './message';

type Language = 'en' | 'fr';
/** An edit: the new text as its boxes (so a half-typed bracket can't muddle them), and for French the English it was written for. */
interface Edit {
  shape: Shape;
  english?: string;
}

const english = JSON.parse(englishFile) as Record<string, { defaultMessage: string; description: string }>;
const french = JSON.parse(frenchFile) as Record<string, string>;
/** The English each French text was made from: if it's another one now, the French needs another look. */
const madeFrom = JSON.parse(madeFromFile) as Record<string, string>;

/** Headings for the first part of the names. */
const AREAS: Record<string, string> = {
  welcome: 'Welcome screen',
  search: 'Finding the signal',
  boot: 'Startup log',
  landing: 'Between expeditions',
  end: 'End of an expedition',
  building: 'Buildings',
  tech: 'Technologies',
  chip: 'Chips',
  wreck: 'Wrecks and ruins',
  common: 'Used in several places',
  lab: 'Lab window',
  chips: 'Chip slots',
  cortex: 'Cortex (fitting chips)',
  notice: 'Announcements',
  resource: 'Resources',
  resources: "Tooltips on the resources at the top",
  zoom: 'Zoom levels',
  camera: 'Camera buttons, in orbit',
  command: 'Command Center: its icon and arrow',
  orbiter: 'Orbiter: its window and upgrades',
  first: 'Things done for the first time',
  log: 'Expedition log',
  options: 'Options menu',
  controls: 'Options menu: the controls',
  file: 'Options menu: moving to another device',
  crash: 'When the game fails',
  temperature: 'Thermometer',
  clock: 'Clock',
  interface: 'Switch that hides the interface',
  menu: 'Menu button',
  save: 'Messages about saving',
  number: 'Short amounts',
  time: 'Times and dates',
  orbit: 'Statistics in far orbit',
  price: 'Prices and shortages',
  alert: 'Warnings',
  compass: 'Directions',
  place: 'Tips while choosing a place',
  ground: 'What the ground does',
  build: "Build buttons' tooltips",
  site: 'Choosing a landing site',
  card: 'Card of the chosen building',
  upgrade: 'What an upgrade changes',
  salvage: 'Card of a wreck or ruin',
};
/** From this much longer than the English, it may not fit. */
const MUCH_LONGER = 0.3;

const FILTERS = {
  all: 'All texts',
  missing: 'French missing',
  recheck: 'English changed since',
  long: 'Much longer than the English',
  wrong: 'Something wrong',
  edited: 'Edited by you',
};
type Filter = keyof typeof FILTERS;

// ---------- Edits, kept in this browser ----------

const STORE = 'plasmodia.texts.edits';
const edits = new Map<string, Edit>();
try {
  for (const [key, edit] of JSON.parse(localStorage.getItem(STORE) ?? '[]') as [string, Edit][]) edits.set(key, edit);
} catch {
  // (Nothing stored, or storage is blocked.)
}
function keep() {
  try {
    localStorage.setItem(STORE, JSON.stringify([...edits]));
  } catch {
    // (Blocked: they last until the page closes.)
  }
}

const saved = (language: Language, name: string) => (language === 'en' ? english[name].defaultMessage : (french[name] ?? ''));
/** A text's boxes in the files. Without any French yet: like the English ones, empty. */
const savedShape = (language: Language, name: string): Shape =>
  language === 'fr' && !french[name] ? emptied(currentShape('en', name)) : read(saved(language, name));
/** The same, as edited. */
function currentShape(language: Language, name: string): Shape {
  return edits.get(`${language}:${name}`)?.shape ?? savedShape(language, name);
}
/** The text as edited, for the file (as it was there, if only marked as still right). */
function current(language: Language, name: string) {
  const edit = edits.get(`${language}:${name}`);
  return !edit || same(edit.shape, savedShape(language, name)) ? saved(language, name) : write(edit.shape);
}

// (Edits already in the files, or for texts that are gone, are done with.)
for (const [key, edit] of edits) {
  const [language, name] = [key.slice(0, 2) as Language, key.slice(3)];
  const done = english[name] && current(language, name) === saved(language, name) && (language === 'en' || !french[name] || edit.english === madeFrom[name]);
  if (!english[name] || done) edits.delete(key);
}
keep();

/** Whether the English has changed since the French was made. */
function outdated(name: string) {
  if (!current('fr', name)) return false;
  return (edits.get(`fr:${name}`)?.english ?? madeFrom[name]) !== current('en', name);
}

const problemOf = (language: Language, name: string) =>
  problem(currentShape(language, name), language === 'en' ? savedShape('en', name) : currentShape('en', name));

function fits(filter: Filter, name: string): boolean {
  switch (filter) {
    case 'all': return true;
    case 'missing': return !current('fr', name);
    case 'recheck': return outdated(name);
    case 'long': return !!current('fr', name) && longer(currentShape('fr', name), currentShape('en', name)) >= MUCH_LONGER;
    case 'wrong': return !!(problemOf('en', name) ?? problemOf('fr', name));
    case 'edited': return edits.has(`en:${name}`) || edits.has(`fr:${name}`);
  }
}

// ---------- The page ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const e = document.createElement(tag);
  Object.assign(e as HTMLElement, props);
  e.append(...children);
  return e;
}

interface Row {
  name: string;
  tr: HTMLTableRowElement;
  refresh: () => void;
}

const names = Object.keys(english);

/** What a box is for, when there's one for each form of a plural. */
const FORM_LABELS: Record<Language, Record<string, string>> = {
  en: { one: 'For 1', other: 'For 0, 2, 3 ...' },
  fr: { one: 'For 0 and 1', other: 'For 2, 3 ...' },
};

/** One language's boxes for a text, with what's wrong and what it was. */
function cell(language: Language, name: string, changed: () => void) {
  const key = `${language}:${name}`;
  const td = el('td', { className: 'text' });
  td.dataset.language = language === 'en' ? 'English' : 'French';
  const boxes = el('div');
  const wrong = el('div', { className: 'wrong' });
  const recheck = el('div', { className: 'recheck' });
  const was = el('div', { className: 'was' });
  const undo = el('button', { type: 'button', textContent: 'Undo' });
  const still = el('button', { type: 'button', textContent: 'Still right' });
  td.append(boxes, wrong, recheck, was);

  let shape: Shape;
  const fill = () => {
    shape = structuredClone(currentShape(language, name));
    boxes.replaceChildren(
      ...shape.boxes.map((box) => {
        const area = el('textarea', { value: box.text, rows: 1, lang: language, spellcheck: true });
        area.setAttribute('aria-label', `${language === 'en' ? 'English' : 'French'}, ${name}${box.form && `, ${FORM_LABELS[language][box.form]}`}`);
        // (The box grows with its text: an invisible copy beside it sets the height, see table.css.)
        const grow = el('div', { className: 'grow' }, area);
        grow.dataset.text = box.text;
        area.oninput = () => {
          box.text = area.value;
          grow.dataset.text = area.value;
          if (same(shape, savedShape(language, name))) edits.delete(key);
          else edits.set(key, { shape: structuredClone(shape), ...(language === 'fr' && { english: current('en', name) }) });
          changed();
        };
        return el('label', {}, ...(box.form ? [el('span', { className: 'form', textContent: FORM_LABELS[language][box.form] })] : []), grow);
      }),
    );
  };
  undo.onclick = () => {
    edits.delete(key);
    fill();
    changed();
  };
  still.onclick = () => {
    edits.set(key, { shape: structuredClone(shape), english: current('en', name) });
    changed();
  };

  const refresh = () => {
    // (No French yet: its boxes follow the English ones.)
    if (language === 'fr' && !current('fr', name) && shape.boxes.length !== currentShape('en', name).boxes.length) fill();
    const edited = edits.has(key);
    td.classList.toggle('edited', edited);
    wrong.textContent = problemOf(language, name) ?? '';
    const before = language === 'fr' && outdated(name) ? (edits.get(key)?.english ?? madeFrom[name]) : null;
    recheck.replaceChildren(...(before === null ? [] : [`The English changed. It was: ${before ? read(before).boxes.map((b) => b.text).join(' / ') : '(not known)'} `, still]));
    const old = savedShape(language, name).boxes.map((b) => b.text).filter(Boolean).join(' / ');
    was.replaceChildren(...(edited ? [current(language, name) === saved(language, name) ? 'Marked as still right. ' : `Was: ${old || '(empty)'} `, undo] : []));
  };
  fill();
  return { td, refresh };
}

function row(name: string): Row {
  const tr = el('tr', { className: 'row' });
  const length = el('td', { className: 'length' });
  const changed = () => {
    keep();
    refresh();
    count();
  };
  const en = cell('en', name, changed);
  const fr = cell('fr', name, changed);
  tr.append(el('td', { className: 'what' }, el('div', { className: 'label', textContent: name }), el('div', { className: 'doc', textContent: english[name].description })), en.td, fr.td, length);
  const refresh = () => {
    en.refresh();
    fr.refresh();
    const text = current('fr', name);
    const more = text ? Math.round(longer(currentShape('fr', name), currentShape('en', name)) * 100) : null;
    length.textContent = more === null ? '' : `${more > 0 ? '+' : ''}${more}%`;
    length.title = more === null ? '' : 'How much longer the French is than the English';
    length.classList.toggle('long', more !== null && more >= MUCH_LONGER * 100);
  };
  refresh();
  return { name, tr, refresh };
}

const search = el('input', { type: 'search', className: 'search', placeholder: 'Search names, texts and notes' });
const filter = el('select', {}, ...Object.entries(FILTERS).map(([value, text]) => el('option', { value, textContent: text })));
filter.setAttribute('aria-label', 'Which texts to show');
const copy = el('button', { type: 'button', className: 'primary', textContent: 'Copy changes for Claude' });
const undoAll = el('button', { type: 'button', textContent: 'Undo all' });
const counter = el('span', { className: 'count' });
counter.setAttribute('role', 'status');
/** For copying by hand, when the browser won't let the page do it. */
const byHand = el('textarea', { className: 'by-hand', readOnly: true, hidden: true });
const nothing = el('p', { className: 'nothing', textContent: 'No texts like that.', hidden: true });
const sections: { body: HTMLTableSectionElement; rows: Row[] }[] = [];

function count() {
  const translated = names.filter((name) => current('fr', name)).length;
  const wrong = names.filter((name) => fits('wrong', name)).length;
  const recheck = names.filter(outdated).length;
  counter.textContent = [`${translated} of ${names.length} in French`, recheck && `${recheck} to check again`, wrong && `${wrong} wrong`, `${edits.size} edited`].filter(Boolean).join(' · ');
  copy.disabled = undoAll.disabled = edits.size === 0;
}

/** Shows what fits the search and the filter. (Not while typing in a text: it would vanish from under the cursor.) */
function show() {
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  let any = false;
  for (const section of sections) {
    let some = false;
    for (const { name, tr } of section.rows) {
      const all = [name, english[name].description, ...(['en', 'fr'] as const).flatMap((l) => currentShape(l, name).boxes.map((b) => b.text))].join('\n').toLowerCase();
      tr.hidden = !(fits(filter.value as Filter, name) && words.every((w) => all.includes(w)));
      some ||= !tr.hidden;
    }
    section.body.hidden = !some;
    any ||= some;
  }
  nothing.hidden = any;
}

/** The edits for the chat: words for Claude, then the changes as data (read by tools/apply-texts.mjs). */
function forClaude() {
  const left = [...edits.keys()].filter((key) => problemOf(key.slice(0, 2) as Language, key.slice(3)));
  const changes = [...edits].filter(([key]) => !left.includes(key)).map(([key, edit]) => {
    const [language, name] = [key.slice(0, 2) as Language, key.slice(3)];
    return { language, name, from: saved(language, name), to: current(language, name), ...(edit.english !== undefined && { english: edit.english }) };
  });
  // (English first: the French is checked against it.)
  changes.sort((a, b) => a.language.localeCompare(b.language));
  return { left: left.length, changes: changes.length, text: `Apply these text changes (from the localization page, build ${__BUILD__}) with tools/apply-texts.mjs:\n\n\`\`\`json\n${JSON.stringify(changes, null, 2)}\n\`\`\`\n` };
}

copy.onclick = async () => {
  const { left, changes, text } = forClaude();
  byHand.hidden = true;
  let said = `Copied ${changes}${left ? `, left out ${left} with something wrong` : ''}`;
  if (!changes) said = 'Nothing to copy: fix what is wrong first';
  else
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      said = 'Copy the text below by hand';
      byHand.value = text;
      byHand.hidden = false;
      byHand.select();
    }
  copy.textContent = said;
  setTimeout(() => (copy.textContent = 'Copy changes for Claude'), 3000);
};
undoAll.onclick = () => {
  if (!window.confirm(`Undo all ${edits.size} edits?`)) return;
  edits.clear();
  keep();
  window.location.reload();
};
search.oninput = filter.onchange = show;

const table = el('table', {}, el('thead', {}, el('tr', {}, ...['Name and note', 'English', 'French', 'Length'].map((textContent) => el('th', { textContent })))));
for (const area of new Set(names.map((name) => name.split('.')[0]))) {
  const mine = names.filter((name) => name.split('.')[0] === area).map(row);
  const body = el('tbody', {}, el('tr', { className: 'section' }, el('th', { colSpan: 4, textContent: AREAS[area] ?? area })), ...mine.map((r) => r.tr));
  sections.push({ body, rows: mine });
  table.append(body);
}
document.getElementById('localization')!.append(
  el(
    'header',
    {},
    el('h1', {}, el('a', { href: './lab/index.html', textContent: 'Research Lab' }), ` / Localization  ·  build v${__BUILD__}`),
    el('p', { textContent: 'Every text a player reads. Edit the English or the French, press Copy changes for Claude, and paste it into the chat. Keep anything in { } exactly as it is: the game puts a value there (# is the number). Edits are kept in this browser; nothing here changes the game directly.' }),
    el('div', { className: 'bar' }, search, filter, copy, undoAll, counter),
    byHand,
  ),
  el('div', { className: 'scroll' }, table, nothing),
);
count();
show();
