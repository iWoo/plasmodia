// Keeps a game's saves in this browser's storage (localStorage; see storage.ts), and gets them back in one piece.
// It only handles text: the game turns its world into text and back. Storage holds, after the game's id:
//   save             the latest save
//   backup.1         the newest backup ... backup.N the oldest (copies of earlier saves)
//   <any>.damaged    a copy of a save that couldn't be read, so it isn't lost when it's saved over
//   <shared>.<id>    big things that never change (like a map's land), written once: saves only name
//                    them. <shared>.<id>.copy is a second copy, in case the first is lost or damaged
//
// To use shared things, call them e.g. "land", and have each save's text (JSON) name its one as
// "landId":"..." within its first 400 characters. For the backups' dates, it needs a "savedAt" (ms);
// an "about" (anything) is handed over as it is, for the game to say more about each backup.

import { textId } from './pack';
import { storage } from './storage';

export interface SaveStoreOptions<T> {
  /** The game's id (settings.ts GAME_ID), so games at the same web address don't mix up their saves. */
  id: string;
  /** How many backups to keep. */
  backupsKept: () => number;
  /** Turns save text back into a game. Null if it can't be read (a backup is tried instead). */
  read: (text: string) => T | null;
  /** What the shared things are called (none: saves hold everything). */
  shared?: string;
}

export class SaveStore<T extends object> {
  /** The shared things already stored since the game opened, by what they were made from: their ids. */
  private ids = new WeakMap<object, string>();
  private options: SaveStoreOptions<T>;

  constructor(options: SaveStoreOptions<T>) {
    this.options = options;
  }

  // ---------- Names ----------

  private key(name: string) {
    return `${this.options.id}.${name}`;
  }
  /** The latest save, then the backups, newest first. */
  private names() {
    return [this.key('save'), ...Array.from({ length: this.options.backupsKept() }, (_, i) => this.key(`backup.${i + 1}`))];
  }
  private sharedKey(id: string) {
    return this.key(`${this.options.shared}.${id}`);
  }

  // ---------- Shared things ----------

  /**
   * Makes sure something that never changes is stored, and a second copy of it (if there's room).
   * `source`: the object it's made from (the same one isn't made into text again); `make`: its text.
   * Returns its id, for the save to name; null if it couldn't be stored (put it in the save instead).
   */
  storeShared(source: object, make: () => string): string | null {
    const known = this.ids.get(source);
    if (known && read(this.sharedKey(known)) !== null && read(`${this.sharedKey(known)}.copy`) !== null) return known;
    const text = make();
    const id = textId(text);
    const name = this.sharedKey(id);
    if (read(name) !== text && !write(name, text)) return null;
    if (read(`${name}.copy`) !== text) write(`${name}.copy`, text);
    this.ids.set(source, id);
    return id;
  }

  /** A shared thing's text, from whichever copy is good (the other is put right from it). Null if both are missing or damaged. */
  readShared(id: string): string | null {
    const names = [this.sharedKey(id), `${this.sharedKey(id)}.copy`];
    const texts = names.map(read);
    const good = texts.find((t) => t !== null && textId(t) === id) ?? null;
    if (good === null) return null;
    names.forEach((name, i) => {
      if (texts[i] !== good) write(name, good);
    });
    return good;
  }

  /** Which shared thing some save text names, without reading all of it. */
  private sharedIdIn(text: string | null) {
    return this.options.shared && text?.slice(0, 400).match(new RegExp(`"${this.options.shared}Id":"(\\w+)"`))?.[1];
  }

  /** Removes the shared things that no save names any more (`text`: save text about to be stored, which counts too). */
  private dropUnused(text = '') {
    if (!this.options.shared) return;
    try {
      const start = this.sharedKey('');
      const stored = Object.keys(storage()).filter((k) => k.startsWith(start));
      if (stored.length < 2) return;
      const idOf = (k: string) => k.slice(start.length).replace(/\.copy$/, '');
      const saved = this.names().flatMap((n) => [read(n), read(`${n}.damaged`)]);
      const used = new Set([text, ...saved].map((t) => this.sharedIdIn(t)));
      for (const k of stored) if (!used.has(idOf(k))) storage().removeItem(k);
    } catch {
      // Storage blocked: nothing to tidy.
    }
  }

  // ---------- Writing ----------

  /**
   * Writes the save. If a backup is due, the save being replaced is first copied into
   * backup.1 (the others move down one, and the oldest is dropped).
   * If storage is full, room is made for it (see below). Returns false if storage still refused (blocked).
   */
  write(text: string, backupDue: boolean): boolean {
    const latest = this.key('save');
    if (backupDue) this.backupStored(latest);
    if (write(latest, text)) {
      this.dropUnused();
      return true;
    }
    // Storage is full: the save matters most, so copies of damaged saves go first, then the oldest
    // backups, and last the second copy of its shared thing.
    this.dropUnused(text);
    const names = this.names();
    const id = this.sharedIdIn(text);
    const spare = [...names.map((n) => `${n}.damaged`), ...names.slice(1).reverse(), ...(id ? [`${this.sharedKey(id)}.copy`] : [])];
    for (const name of spare) {
      if (read(name) === null) continue;
      storage().removeItem(name);
      this.dropUnused(text);
      if (write(latest, text)) return true;
    }
    return false;
  }

  /** Puts save text into backup.1, moving the others down one and dropping the oldest. Returns false if it couldn't be stored. */
  pushBackup(text: string): boolean {
    const [, ...backups] = this.names();
    for (let n = backups.length - 1; n > 0; n--) {
      const newer = read(backups[n - 1]);
      if (newer) write(backups[n], newer);
    }
    return write(this.key('backup.1'), text);
  }

  /** Keeps a stored save (e.g. loadLatest's `from`) as the newest backup, as it is. */
  backupStored(name: string) {
    const text = read(name);
    if (text) this.pushBackup(text);
  }

  /** Erases the save, every backup, any copies of damaged ones, and the shared things. Returns false if storage is blocked. */
  erase(): boolean {
    try {
      for (const name of this.names()) {
        storage().removeItem(name);
        storage().removeItem(`${name}.damaged`);
      }
      if (this.options.shared) for (const k of Object.keys(storage())) if (k.startsWith(this.sharedKey(''))) storage().removeItem(k);
      return true;
    } catch {
      return false;
    }
  }

  // ---------- Reading ----------

  /** The latest save, or if that's missing or damaged, the newest backup that works. Null if there's nothing usable. */
  loadLatest(): (T & { from: string; damaged: string[] }) | null {
    const damaged: string[] = [];
    for (const name of this.names()) {
      const text = read(name);
      if (!text) continue;
      const loaded = this.options.read(text);
      if (loaded) return { ...loaded, from: name, damaged };
      damaged.push(name);
      // Keep a copy of a damaged save, so it isn't lost when the game saves over it.
      write(`${name}.damaged`, text);
    }
    return null;
  }

  /** The backups that exist, newest first: which one (1 = newest), when it was saved, and what it says about itself. */
  listBackups(): { n: number; savedAt: number; about?: unknown }[] {
    return this.names().slice(1).flatMap((name, i) => {
      const text = read(name);
      if (!text) return [];
      try {
        const { savedAt, about } = JSON.parse(text);
        return [{ n: i + 1, savedAt: Number(savedAt) || 0, about }];
      } catch {
        // Damaged: not offered.
        return [];
      }
    });
  }

  /** One backup's text, if it exists. */
  readBackup(n: number) {
    return read(this.key(`backup.${n}`));
  }
}

function read(name: string): string | null {
  try {
    return storage().getItem(name);
  } catch {
    return null;
  }
}

/** Returns false if storage is blocked or full. */
function write(name: string, text: string): boolean {
  try {
    storage().setItem(name, text);
    return true;
  } catch {
    return false;
  }
}
