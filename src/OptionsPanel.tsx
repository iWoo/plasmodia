// This game's Options menu, in the drawer along the top. The menu itself and the sections most
// games need are kit/options.tsx; here are their order, and this game's own choices and words.

import { useState } from 'react'
import type { Game, Hud } from './game/Game'
import { CONFIG, PLANET_NAME } from './game/config'
import { ChipPictureChoice } from './ChipPictureChoice'
import { LanguageChoice } from './LanguageChoice'
import { StageJump } from './StageJump'
import { readSaveFile } from './game/saveFile'
import { Backups, Controls, DangerButton, FrameRateLimit, InterfaceSize, MoveSave, OptionsMenu, OptionsSection, Sharpness, Switch, Volume } from './kit/options'
import { OptionWords } from './kit/optionWords'
import { dateTime } from './format'
import { t } from './lang/text'
import { backupLine, optionWords } from './optionWords'

/** The controls, listed in Options: what to press, and what it does. */
const keys = (): [string, string][] => [
  [t('controls.move.key'), t('controls.move.does')],
  [t('controls.zoom.key'), t('controls.zoom.does')],
  ['1–5', t('controls.build.does')],
  ['U', t('controls.upgrade.does')],
  ['L', t('controls.lab.does')],
  [t('controls.cancel.key'), t('controls.cancel.does')],
  ['M', t('controls.mute.does')],
  ['F', t('controls.fast.does')],
]
const touch = (): [string, string][] => [
  [t('controls.touchMove.key'), t('controls.move.does')],
  [t('controls.touchZoom.key'), t('controls.zoom.does')],
  [t('controls.touchBuild.key'), t('controls.touchBuild.does')],
]

export function OptionsPanel({
  save,
  game,
  uiScale,
  setUiScale,
  frameCap,
  setFrameCap,
  showFps,
  setShowFps,
  crt,
  setCrt,
  sharp,
  setSharp,
  openLook,
  leave,
  sound,
  canEnd,
}: {
  save: Hud['save']
  game: Game | null
  uiScale: number
  setUiScale: (scale: number) => void
  frameCap: number
  setFrameCap: (fps: number) => void
  showFps: boolean
  setShowFps: (on: boolean) => void
  crt: boolean
  setCrt: (on: boolean) => void
  sharp: boolean
  setSharp: (full: boolean) => void
  /** Opens the Look settings (null: they have a tab of their own on the screen's edge). */
  openLook: (() => void) | null
  /** Closes the drawer it's in, for what opens a window of its own. */
  leave: () => void
  sound: Hud['sound']
  /** An expedition is going on (not between expeditions). */
  canEnd: boolean
}) {
  return (
    <OptionWords value={optionWords()}>
    <OptionsMenu save={save} onSave={() => game?.save()} inDrawer={leave}>
      {(close) => (
        <>
          <OptionsSection title={t('options.expeditions')}>
            <button
              onClick={() => {
                game?.openExpeditionLog()
                leave()
              }}
            >
              {t('log.title')}
            </button>
            <button
              title={t('options.statusCardTip')}
              onClick={() => {
                game?.openStatusCard()
                leave()
              }}
            >
              {t('status.title')}
            </button>
            <CopyHistory text={() => game?.historyText() ?? ''} />
            <DangerButton
              disabled={!canEnd}
              question={t('options.endQuestion', { planet: PLANET_NAME })}
              onSure={() => {
                game?.endExpedition()
                close()
              }}
            >
              {t('options.endExpedition')}
            </DangerButton>
          </OptionsSection>
          <InterfaceSize scales={CONFIG.uiScales} scale={uiScale} setScale={setUiScale} />
          <ChipPictureChoice game={game} />
          <OptionsSection title={t('options.sound')} note={t('options.soundNote')}>
            <Volume name={t('options.effects')} level={sound.effects} set={(change) => game?.setSound('effects', change)} done={() => game?.trySound()} />
            <Volume name={t('options.music')} level={sound.music} set={(change) => game?.setSound('music', change)} />
          </OptionsSection>
          <FrameRateLimit caps={CONFIG.frameCaps} cap={frameCap} setCap={setFrameCap} boost={CONFIG.frameBoost.fps} showFps={showFps} setShowFps={setShowFps}>
            <Switch on={crt} set={setCrt} title={t('options.crtTip')}>{t('options.crt')}</Switch>
          </FrameRateLimit>
          {openLook && (
            <OptionsSection title={t('options.look')} note={t('options.lookNote')}>
              <button
                onClick={() => {
                  openLook()
                  leave()
                }}
              >
                {t('options.lookOpen')}
              </button>
            </OptionsSection>
          )}
          <Sharpness lighter={CONFIG.lighterSharpness} full={sharp} setFull={setSharp} />
          <Controls keys={keys()} touch={touch()} />
          <Backups backups={save.backups} minutes={CONFIG.save.backupEveryMinutes} restore={(n) => game?.restoreBackup(n)} line={backupLine} />
          <MoveSave name={() => game?.exportName() ?? ''} make={() => game?.exportGame() ?? null} read={(text) => readGame(text, game)} />
          <LanguageChoice save={() => game?.save()} />
          {import.meta.env.DEV && <StageJump save={() => game?.save()} />}
          <OptionsSection title={t('options.startOver')}>
            <DangerButton
              question={t('options.eraseQuestion')}
              onSure={() => game?.eraseData()}
            >
              {t('options.erase')}
            </DangerButton>
          </OptionsSection>
        </>
      )}
    </OptionsMenu>
    </OptionWords>
  )
}

/** Copies the planet's history (history.ts) as text, to paste somewhere else. */
function CopyHistory({ text }: { text: () => string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const all = text()
    try {
      await navigator.clipboard.writeText(all)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // (Not allowed to copy: shown, to copy by hand.)
      window.prompt(t('options.copyHistory'), all)
    }
  }
  return (
    <button title={t('options.copyHistoryTip')} onClick={() => void copy()}>
      {copied ? t('options.historyCopied') : t('options.copyHistory')}
    </button>
  )
}

/** Reads an imported file, for MoveSave. */
function readGame(text: string, game: Game | null) {
  const read = readSaveFile(text)
  if (typeof read === 'string') return t(`file.${read}`)
  return {
    question: t('file.question', { when: dateTime(read.loaded.savedAt), version: read.version, count: read.expeditions.length }),
    play: () => !!game?.importGame(read),
  }
}
