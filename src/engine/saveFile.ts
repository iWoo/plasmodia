// A game as one file, to move it to another device or keep it safe. The file holds a few named
// texts (the save, and whatever else the game keeps), and a check code that shows if it's damaged.

import { textId } from './pack';

/** Raise this when the file itself changes in a way older versions can't read. */
const FORMAT = 1;

const checkOf = (texts: string[]) => textId(texts.join('\n'));

/** The text of a file. `game`: the game's name; `version`: the build it was made with; `parts`: its texts, by name. */
export function packFile(game: string, version: string, parts: Record<string, string>): string {
  return JSON.stringify({ game, format: FORMAT, version, ...parts, check: checkOf(Object.values(parts)) });
}

/**
 * Reads a file's text back: the texts named in `names` (the same ones, in the same order, as it was
 * made with). Or what's wrong with it: 'other' (not a file of this game), 'damaged', or 'newer' (from a
 * later version).
 */
export function unpackFile<K extends string>(text: string, game: string, names: readonly K[]): { version: string; parts: Record<K, string> } | 'other' | 'damaged' | 'newer' {
  let file: Record<string, unknown> | null;
  try {
    file = JSON.parse(text);
  } catch {
    // (Not JSON at all, or cut short.)
    return text.startsWith(`{"game":"${game}"`) ? 'damaged' : 'other';
  }
  if (!file || typeof file !== 'object' || file.game !== game) return 'other';
  if (typeof file.format !== 'number' || file.format > FORMAT) return 'newer';
  const texts = names.map((n) => file[n]);
  if (!texts.every((t) => typeof t === 'string') || checkOf(texts) !== file.check) return 'damaged';
  return { version: String(file.version ?? ''), parts: Object.fromEntries(names.map((n, i) => [n, texts[i]])) as Record<K, string> };
}

/** A file name with the date and time, e.g. my-game-2026-12-24-1530.json. */
export function fileName(game: string, at = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${game}-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}.json`;
}

/**
 * Hands the player a file: on phones, the share sheet (AirDrop, Files, messages ...) where the browser has
 * it for files; otherwise a download. Call it straight from a click. Returns how it went.
 */
export async function giveFile(content: BlobPart, name: string, type = 'application/json'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([content], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      // (Closed without choosing anything.)
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
