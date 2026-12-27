// The words of the Options menu's ready-made parts (options.tsx), in English. A game with other
// languages gives its own, by wrapping its menu in <OptionWords value={...}>.

import { createContext } from 'react'

const ENGLISH = {
  options: 'Options',
  /** Whole percents: 45%. */
  percent: (n: number) => `${n}%`,
  /** How long ago, in its largest unit only: 59s, 4m, 2h, 3d. */
  ago: (seconds: number) =>
    seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${Math.floor(seconds / 60)}m` : seconds < 86400 ? `${Math.floor(seconds / 3600)}h` : `${Math.floor(seconds / 86400)}d`,
  dateTime: (ms: number) => new Date(ms).toLocaleString(),
  save: 'Save',
  /** `ago`: such as 4m. */
  saveLast: (ago: string) => `Save (Last: ${ago})`,
  saveTip: 'Save now (it also saves by itself)',
  saveFailed: "Could not save: the browser's storage is full or blocked.",
  mute: 'Mute',
  unmute: 'Unmute',
  muted: 'Muted',
  /** For screen readers. `name`: which sound. */
  muteOf: (name: string) => `Mute ${name.toLowerCase()}`,
  size: 'Interface size',
  frameRate: 'Frame rate limit',
  frameRateNote: (lowest: number, boost: number) => `Lower uses less battery. ${lowest} saves the most: it goes up to ${boost} while you touch or move the view, so it still feels smooth.`,
  showFps: 'Show FPS',
  sharpness: 'Sharpness',
  sharpnessNote: 'Lighter is a little softer but uses much less memory and battery: try it on older phones.',
  sharpnessFull: (times: number) => `Full (${times}x)`,
  sharpnessLighter: (times: number) => `Lighter (${times}x)`,
  controls: 'Controls',
  backups: 'Backups',
  noBackups: (minutes: number) => `No backups yet. One is made every ${minutes} minutes.`,
  backupFrom: (when: string) => `Backup from ${when}`,
  load: 'Load',
  loadQuestion: 'Go back to this backup? Your current game will be kept as the newest backup.',
  move: 'Move to another device',
  exportSave: 'Export save',
  importSave: 'Import save…',
  moveNote: "The file is a copy: playing on here doesn't change it.",
  exported: (file: string) => `Exported as ${file}`,
  imported: 'Imported.',
  notImported: "Not imported: there's no room in the browser's storage to back up your current game.",
  cantOpen: 'The file could not be opened.',
}

export type OptionWordList = typeof ENGLISH
export const OptionWords = createContext<OptionWordList>(ENGLISH)
