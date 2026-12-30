// What an exported file of this game holds (Options → Export / Import; engine/saveFile.ts makes the file):
// the save with the planet's land inside (not made again from a seed: a later version of the game might
// make another planet from it), and the expedition log. Display and sound settings stay behind: a
// phone and a computer need different ones.

import { packFile, unpackFile } from '../engine/saveFile';
import { VERSION, loadExpeditions, readExpeditions, type ExpeditionRecord } from './expeditionLog';
import { PLANET_VERSION, aboutNow, fromSaveText, toSaveText, type Loaded, type View } from './save';
import type { World } from './world';

/** The game's name in the file, and at the start of its file name. */
const FILE_GAME = 'plasmodia';

/** Why a file can't be used: another kind of file, damaged, or from a newer or older version. (In words: file.* in the language file.) */
export type FileProblem = 'other' | 'damaged' | 'newer' | 'older';

/** The game as the text of a file. */
export function makeSaveFile(w: World, view: View, lastBackupAt: number): string {
  return packFile(FILE_GAME, VERSION, { save: toSaveText(w, view, Date.now(), lastBackupAt, true), expeditions: JSON.stringify(loadExpeditions()) });
}

/**
 * An exported file's name: plasmodia_v420_2026-12-30_1305_S12-46.json (the build, the date and time, and the expedition's spin and time of
 * day, if there's one). The same in every language, and only characters every system takes. Only for people: importing doesn't look at it.
 */
export function saveFileName(w: World, at = new Date()): string {
  const { build, spin } = aboutNow(w);
  const two = (n: number) => String(n).padStart(2, '0');
  const date = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  return `${[FILE_GAME, `v${build}`, date, two(at.getHours()) + two(at.getMinutes()), ...(spin ? [`S${spin.day}-${Math.floor(spin.time)}`] : [])].join('_')}.json`;
}

export interface ImportedGame {
  loaded: Loaded;
  expeditions: ExpeditionRecord[];
  version: string;
}

/** Reads a file's text, changing nothing yet. Returns what's wrong with it if it can't be used. */
export function readSaveFile(text: string): ImportedGame | FileProblem {
  const file = unpackFile(text, FILE_GAME, ['save', 'expeditions']);
  if (typeof file === 'string') return file;
  const loaded = fromSaveText(file.parts.save);
  // (The file is whole, so a save that can't be read is one this version doesn't know.)
  if (!loaded || loaded.planetVersion > PLANET_VERSION) return 'newer';
  if (loaded.planetVersion < PLANET_VERSION) return 'older';
  return { loaded, expeditions: readExpeditions(file.parts.expeditions), version: file.version };
}
