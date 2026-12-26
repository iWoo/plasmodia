// The game's data in this browser used to be stored under the name "my-game". This moves all of it
// (saves, backups, the planet's land, the expedition log, settings) to the game's own name, once.
// main.tsx imports it before anything else, so nothing looks for its data before it has moved.

import { GAME_ID } from '../engine/settings';

const OLD = 'my-game.';
const NEW = `${GAME_ID}.`;
/** Set once everything has moved: after that, "my-game" data at this address is some other game's. */
const MOVED = `${NEW}movedIn`;

/** Moves one thing. The old one only goes once the new one is stored. Returns false if it's still under its old name. */
function move(from: string, to: string): boolean {
  const text = localStorage.getItem(from);
  const there = localStorage.getItem(to);
  if (text === null) return true;
  if (there !== null) {
    // An earlier move was cut short. (If they differ, the game has been saved since: that one counts, and the old one is left alone.)
    if (there === text) localStorage.removeItem(from);
    return true;
  }
  try {
    localStorage.setItem(to, text);
  } catch {
    // Storage is too full to hold both for a moment: the old one makes room for the new one.
    localStorage.removeItem(from);
    try {
      localStorage.setItem(to, text);
    } catch {
      localStorage.setItem(from, text);
      return false;
    }
  }
  if (localStorage.getItem(to) !== text) return false;
  localStorage.removeItem(from);
  return true;
}

try {
  if (localStorage.getItem(MOVED) === null) {
    const moveAll = () => Object.keys(localStorage).filter((k) => k.startsWith(OLD)).map((k) => move(k, NEW + k.slice(OLD.length))).every(Boolean);
    let moved = moveAll();
    if (!moved) {
      // Not even room for the longer name: the spare copy of the planet's land goes (it's made again when the game saves).
      for (const k of Object.keys(localStorage)) if (/^(my-game|plasmodia)\.land\.\w+\.copy$/.test(k)) localStorage.removeItem(k);
      moved = moveAll();
    }
    if (moved) localStorage.setItem(MOVED, '1');
  }
} catch {
  // Storage blocked: there's nothing to move.
}
