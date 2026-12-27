// The words of the Options menu's ready-made parts (kit/options.tsx), in the chosen language.

import type { OptionWordList } from './kit/optionWords'
import { dateTime, percent, plain, since } from './format'
import { t } from './lang/text'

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
  backupFrom: (when) => t('options.backupFrom', { when }),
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
