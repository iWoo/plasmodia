// Small settings remembered in this browser (localStorage).
// Storage can be blocked (private windows), so failures are ignored.

/** Each game has its own: it keeps games on the same address from mixing up their saved data. Changing it hides every save (see game/oldName.ts for how this one's were moved). */
export const GAME_ID = 'plasmodia';

export function loadSetting(key: string): string | null {
  try {
    return localStorage.getItem(`${GAME_ID}.${key}`);
  } catch {
    return null;
  }
}

export function saveSetting(key: string, value: string) {
  try {
    localStorage.setItem(`${GAME_ID}.${key}`, value);
  } catch {
    // Storage blocked: the setting still works for this visit.
  }
}
