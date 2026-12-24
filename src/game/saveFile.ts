// What an exported file of this game holds (Options → Export / Import; engine/saveFile.ts makes the file):
// the save with the planet's land inside (not made again from a seed: a later version of the game might
// make another planet from it), and the expedition log. Display and sound settings stay behind: a
// phone and a computer need different ones.

import { packFile, unpackFile } from '../engine/saveFile';
import { VERSION, loadExpeditions, readExpeditions, type ExpeditionRecord } from './expeditionLog';
import { PLANET_VERSION, fromSaveText, toSaveText, type Loaded, type View } from './save';
import type { World } from './world';

/** The game's name in the file, and at the start of its file name. */
export const FILE_GAME = 'plasmodia';

const PROBLEMS = {
  other: "This isn't a Plasmodia save file.",
  damaged: 'This file is damaged or incomplete. Try exporting it again.',
  newer: 'This file is from a newer version of the game. Reload the page to update, then try again.',
  older: 'This file is from an older version of the game, with a kind of planet that no longer exists.',
};

/** The game as the text of a file. */
export function makeSaveFile(w: World, view: View, lastBackupAt: number): string {
  return packFile(FILE_GAME, VERSION, { save: toSaveText(w, view, Date.now(), lastBackupAt, true), expeditions: JSON.stringify(loadExpeditions()) });
}

export interface ImportedGame {
  loaded: Loaded;
  expeditions: ExpeditionRecord[];
  version: string;
}

/** Reads a file's text, changing nothing yet. Returns what's wrong with it, in words, if it can't be used. */
export function readSaveFile(text: string): ImportedGame | string {
  const file = unpackFile(text, FILE_GAME, ['save', 'expeditions']);
  if (typeof file === 'string') return PROBLEMS[file];
  const loaded = fromSaveText(file.parts.save);
  // (The file is whole, so a save that can't be read is one this version doesn't know.)
  if (!loaded || loaded.planetVersion > PLANET_VERSION) return PROBLEMS.newer;
  if (loaded.planetVersion < PLANET_VERSION) return PROBLEMS.older;
  return { loaded, expeditions: readExpeditions(file.parts.expeditions), version: file.version };
}
