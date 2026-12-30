// The words of the Options menu's ready-made parts (kit/options.tsx), in the chosen language.

import type { OptionWordList } from './kit/optionWords'
import { readAbout } from './game/save'
import { dateTime, percent, plain, since } from './format'
import { stamp } from './messageText'
import { t } from './lang/text'

/** A line in the list of backups: v420 : 2026-12-30, 13:05  [S12 · 46.2] (less for older ones, which don't say). */
export function backupLine(b: { savedAt: number; about?: unknown }): string {
  const when = dateTime(b.savedAt)
  const about = readAbout(b.about)
  if (!about) return when
  if (!about.spin) return t('options.backupBetween', { build: about.build, when })
  // (Kept in one piece, if the line has to break.)
  const spin = stamp(about.spin.day, about.spin.time).replace(/ /g, '\u00a0')
  return t('options.backup', { build: about.build, when, spin })
}

export const optionWords = (): OptionWordList => ({
  options: t('options.title'),
  percent,
  ago: since,
  dateTime,
  save: t('options.save'),
  saveLast: (ago) => t('options.saveLast', { ago }),
  saveTip: t('options.saveTip'),
  saveFailed: t('save.failed'),
  mute: t('options.mute'),
  unmute: t('options.unmute'),
  muted: t('options.muted'),
  muteOf: (name) => t('options.muteOf', { name: name.toLowerCase() }),
  size: t('options.size'),
  frameRate: t('options.frameRate'),
  frameRateNote: (lowest, boost) => t('options.frameRateNote', { lowest, boost }),
  showFps: t('options.showFps'),
  sharpness: t('options.sharpness'),
  sharpnessNote: t('options.sharpnessNote'),
  sharpnessFull: (times) => t('options.sharpnessFull', { times: plain(times) }),
  sharpnessLighter: (times) => t('options.sharpnessLighter', { times: plain(times) }),
  controls: t('controls.title'),
  backups: t('options.backups'),
  noBackups: (minutes) => t('options.noBackups', { minutes }),
  backupFrom: (when) => when,
  load: t('options.load'),
  loadQuestion: t('options.loadQuestion'),
  move: t('file.title'),
  exportSave: t('file.export'),
  importSave: t('file.import'),
  moveNote: t('file.note'),
  exported: (file) => t('file.exported', { file }),
  imported: t('file.imported'),
  notImported: t('file.notImported'),
  cantOpen: t('file.cantOpen'),
})
