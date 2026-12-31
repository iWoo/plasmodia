// The manual's settings, in folders like a file directory: only where a list is long, and never more than three deep. Most of it follows
// from how the config is nested; a game adds a few folders of its own and says which settings are only about looks (FolderRules).
// What's in a folder is made when it's first opened.

import type { Row } from './settings';
import { coverBar } from './spoilers';

export interface FolderRules {
  /** Things that belong together, by path, such as the storage buildings. */
  groups: { title: string; paths: string[] }[];
  /** How one big thing is split: `match` looks at the path inside it ("cost.energy"). What's left goes under `rest`. */
  parts: { title: string; match: RegExp }[];
  rest: string;
  /** Settings that only change how things look, by whole path: always a folder of their own, last. */
  looks: RegExp;
}

/** A list with more settings than this is split, if it falls into groups. */
const LONG = 12;
/** A group with fewer than this stays in the list above it. */
const SMALL = 4;
const DEEPEST = 3;

export interface Thing { path: string; title: string; doc: string }
interface Folder {
  title: string;
  doc: string;
  /** The thing in the config it's about ('': several). */
  path: string;
  /** The thing it's a part of, whose heading its table leaves out. */
  of?: string;
  /** Everything in it, in folders too. */
  rows: Row[];
  /** Shown as a table above the folders. */
  loose: Row[];
  folders: Folder[];
}

/** What the folders need from the page they're on. */
export interface FolderSource {
  rules: FolderRules;
  /** The biggest thing under `inside` ('': anywhere) that a setting is part of. */
  thingOf: (row: Row, inside: string) => Thing | undefined;
  /** A table of these settings, without the headings of `inside` and what it's in. */
  table: (rows: Row[], inside: string, open: boolean) => HTMLElement;
  isSpoiler: (path: string) => boolean;
  safely: (text: string) => HTMLElement | string;
  changed: (rows: Row[]) => number;
  onChange: (then: () => void) => void;
  matches: (row: Row, words: string[]) => boolean;
  filter: (table: HTMLElement, words: string[]) => void;
}

const sum = (folders: Folder[]) => folders.flatMap((f) => f.rows);
const inside = (path: string, thing: string) => path === thing || path.startsWith(`${thing}.`);

/** Works out the folders for these settings. */
function arrange(from: FolderSource, folder: Folder, depth: number): Folder {
  const { rows, path } = folder;
  const { groups, parts, rest, looks } = from.rules;
  if (rows.length <= LONG || depth >= DEEPEST) return folder;
  const next = (title: string, list: Row[], at = '', doc = '') => ({ title, doc, path: at, rows: list, loose: list, folders: [] }) as Folder;
  const onlyLooks = rows.every((r) => looks.test(r.path));

  // The things in it, and what's left over.
  const things = new Map<string, Folder>();
  const loose: Row[] = [];
  for (const row of rows) {
    const thing = from.thingOf(row, path);
    if (!thing) loose.push(row);
    else if (things.has(thing.path)) things.get(thing.path)!.rows.push(row);
    else things.set(thing.path, next(thing.title, [row], thing.path, thing.doc));
  }
  // (One thing's own settings go by what they're for; a list of things, by thing.)
  const big = [...things.values()].filter((f) => f.rows.length >= SMALL);
  const apart = onlyLooks ? [] : rows.filter((r) => looks.test(r.path));
  let folders: Folder[];
  let left: Row[];
  if (path && parts.some((p) => rows.some((r) => p.match.test(r.path.slice(path.length + 1))))) {
    const lists = new Map<string, Row[]>();
    for (const row of rows) {
      if (apart.includes(row)) continue;
      const title = parts.find((p) => p.match.test(row.path.slice(path.length + 1)))?.title ?? rest;
      lists.set(title, [...(lists.get(title) ?? []), row]);
    }
    folders = [...parts.map((p) => p.title), rest].filter((t) => lists.has(t)).map((t) => ({ ...next(t, lists.get(t)!), of: path }));
    left = [];
  } else {
    folders = big.filter((f) => onlyLooks || !f.rows.every((r) => apart.includes(r)));
    const placed = new Set([...sum(folders), ...apart]);
    left = rows.filter((r) => !placed.has(r));
    // (One small thing among many loose ones: it stays with them.)
    if (folders.length === 1 && folders[0].rows.length <= LONG && left.length > LONG) [left, folders] = [rows.filter((r) => !apart.includes(r)), []];
    // The game's own groups, if there's more than one thing in them and enough beside them.
    const gathered = groups.map((g) => ({ ...next(g.title, []), folders: folders.filter((f) => g.paths.includes(f.path)) })).filter((g) => g.folders.length > 1);
    const inGroup = new Set(gathered.flatMap((g) => g.folders));
    if (gathered.length > 1 || folders.length > inGroup.size + 1) {
      folders = [...gathered.map((g) => ({ ...g, rows: sum(g.folders), loose: [] })), ...folders.filter((f) => !inGroup.has(f))];
    }
  }
  const placed = new Set(sum(folders));
  const last = apart.filter((r) => !placed.has(r));
  if (last.length) folders.push({ ...next('Looks', last), of: path });
  // (Never a folder in a folder by itself.)
  if (!folders.length || (folders.length === 1 && !left.length)) return folder;
  return { ...folder, loose: left, folders: folders.map((f) => (f.folders.length ? { ...f, folders: f.folders.map((g) => arrange(from, g, depth + 2)) } : arrange(from, f, depth + 1))) };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...kids);
  return e;
}

export interface FolderView {
  /** The folder, and before it the bar that covers it if it's a spoiler. */
  parts: HTMLElement[];
  size: number;
  /** Opens everything down to a setting or thing, and gives the last folder on the way. */
  reveal: (path: string) => HTMLElement;
  /** Shows only what matches, opened up. No words: as it was before. Gives how many match. */
  search: (words: string[]) => number;
}

function view(from: FolderSource, folder: Folder, open: boolean, top: boolean): FolderView {
  const { rows, path } = folder;
  const covered = !open && !!path && from.isSpoiler(path);
  const badge = el('span', 'changed-count');
  const box = el('details', top ? '' : 'folder', el('summary', '', el('span', 'folder-name', folder.title), ` (${rows.length}) `, badge, folder.doc && !top ? el('span', 'doc', open || covered ? folder.doc : from.safely(folder.doc)) : ''));
  let table: HTMLElement | null = null;
  let kids: FolderView[] | null = null;
  const fill = () => {
    if (kids) return kids;
    if (folder.loose.length) box.append((table = from.table(folder.loose, path || (folder.of ?? ''), open || covered)));
    kids = folder.folders.map((f) => view(from, f, open || covered, false));
    box.append(...kids.flatMap((k) => k.parts));
    return kids;
  };
  box.addEventListener('toggle', () => box.open && fill());
  const count = () => {
    const n = from.changed(rows);
    badge.textContent = n ? `${n} changed` : '';
  };
  from.onChange(count);
  count();
  const parts: HTMLElement[] = [box];
  if (covered) parts.unshift(coverBar(`${rows.length} setting${rows.length === 1 ? '' : 's'}`, [box]));

  let before: boolean | null = null;
  return {
    parts,
    size: rows.length,
    reveal(to) {
      const all = fill();
      box.open = true;
      const n = folder.folders.findIndex((f) => f.rows.some((r) => inside(r.path, to)));
      // (Not further than the thing itself.)
      return n < 0 || path === to ? box : all[n].reveal(to);
    },
    search(words) {
      const found = words.length ? rows.filter((r) => from.matches(r, words)).length : rows.length;
      for (const p of parts) p.hidden = !found;
      if (words.length && found) {
        before ??= box.open;
        for (const k of fill()) k.search(words);
        box.open = true;
        if (table) from.filter(table, words);
      } else if (!words.length && kids) {
        for (const k of kids) k.search(words);
        if (table) from.filter(table, words);
      }
      if (!words.length && before !== null) {
        box.open = before;
        before = null;
      }
      return found;
    },
  };
}

/** All of a subject's settings, under one "Settings" to open. `open`: they're inside a cover already. */
export function settingsFolder(from: FolderSource, rows: Row[], open: boolean): FolderView {
  return view(from, arrange(from, { title: 'Settings', doc: '', path: '', rows, loose: rows, folders: [] }, 0), open, true);
}
