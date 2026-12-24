// A whole game as one file, to move it to another device or keep it safe (Options → Export / Import).
//
// It holds the save with the planet's land inside (not made again from a seed: a later version of
// the game might make another planet from it), and the expedition log. Display and sound settings
// stay behind: a phone and a computer need different ones.

import { VERSION, loadExpeditions, readExpeditions, type ExpeditionRecord } from './expeditionLog';
import { PLANET_VERSION, fromSaveText, textId, toSaveText, type Loaded, type View } from './save';
import type { World } from './world';

const GAME = 'plasmodia';
/** Raise this when the file itself changes in a way older versions of the game can't read. */
const FORMAT = 1;

interface SaveFile {
  game: typeof GAME;
  format: number;
  /** The build it was made with, e.g. "v170". */
  version: string;
  /** The save, as text (save.ts), and the expedition log, as text. */
  save: string;
  expeditions: string;
  /** Worked out from the two texts, to tell whether any of it is damaged or missing. */
  check: string;
}

const checkOf = (save: string, expeditions: string) => textId(`${save}\n${expeditions}`);

/** The game as the text of a file. */
export function makeSaveFile(w: World, view: View, lastBackupAt: number): string {
  const save = toSaveText(w, view, Date.now(), lastBackupAt, true);
  const expeditions = JSON.stringify(loadExpeditions());
  const file: SaveFile = { game: GAME, format: FORMAT, version: VERSION, save, expeditions, check: checkOf(save, expeditions) };
  return JSON.stringify(file);
}

/** What the file is called, e.g. plasmodia-2026-12-24-1530.json. */
export function saveFileName(at = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${GAME}-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}.json`;
}

export interface ImportedGame {
  loaded: Loaded;
  expeditions: ExpeditionRecord[];
  version: string;
}

/** Reads a file's text, changing nothing yet. Returns what's wrong with it, in words, if it can't be used. */
export function readSaveFile(text: string): ImportedGame | string {
  let file: Partial<SaveFile> | null;
  try {
    file = JSON.parse(text);
  } catch {
    // (Not JSON at all, or cut short.)
    return text.startsWith(`{"game":"${GAME}"`) ? 'This file is damaged or incomplete. Try exporting it again.' : "This isn't a Plasmodia save file.";
  }
  if (!file || typeof file !== 'object' || file.game !== GAME) return "This isn't a Plasmodia save file.";
  const newer = 'This file is from a newer version of the game. Reload the page to update, then try again.';
  if (typeof file.format !== 'number' || file.format > FORMAT) return newer;
  const { save, expeditions } = file;
  if (typeof save !== 'string' || typeof expeditions !== 'string' || checkOf(save, expeditions) !== file.check) return 'This file is damaged or incomplete. Try exporting it again.';
  const loaded = fromSaveText(save);
  // (The file is whole, so a save that can't be read is one this version doesn't know.)
  if (!loaded || loaded.planetVersion > PLANET_VERSION) return newer;
  if (loaded.planetVersion < PLANET_VERSION) return 'This file is from an older version of the game, with a kind of planet that no longer exists.';
  return { loaded, expeditions: readExpeditions(expeditions), version: String(file.version ?? '') };
}
