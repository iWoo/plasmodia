// This game's Options menu, in the drawer along the top. The menu itself and the sections most
// games need are kit/options.tsx; here are their order, and this game's own choices and words.

import type { Game, Hud } from './game/Game'
import { CONFIG, PLANET_NAME } from './game/config'
import { LanguageChoice } from './LanguageChoice'
import { StageJump } from './StageJump'
import { FILE_GAME, readSaveFile } from './game/saveFile'
import { Backups, Controls, DangerButton, FrameRateLimit, InterfaceSize, MoveSave, OptionsMenu, OptionsSection, Sharpness, Switch, Volume } from './kit/options'

/** The controls, listed in Options. */
const KEYS: [string, string][] = [
  ['Drag / WASD / arrows', 'Move the map'],
  ['Mouse wheel', 'Zoom'],
  ['1–5', 'Choose a building to place'],
  ['U', 'Upgrade the selected building'],
  ['L', 'Open the lab'],
  ['Esc / right-click', 'Cancel'],
  ['M', 'Mute or unmute all sound'],
  ['F', 'Speed up time on/off (testing only)'],
]
const TOUCH: [string, string][] = [
  ['Drag', 'Move the map'],
  ['Pinch', 'Zoom'],
  ['Tap', 'Build or select'],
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
    <OptionsMenu save={save} onSave={() => game?.save()} inDrawer={leave}>
      {(close) => (
        <>
          <OptionsSection title="Expeditions">
            <button
              onClick={() => {
                game?.openExpeditionLog()
                leave()
              }}
            >
              Expedition log
            </button>
            <DangerButton
              disabled={!canEnd}
              question={`End this expedition? It will be recorded in the expedition log, and the next one will deploy to a new region of ${PLANET_NAME} with a new map. (This game is kept as the newest backup.)`}
              onSure={() => {
                game?.endExpedition()
                close()
              }}
            >
              End expedition
            </DangerButton>
          </OptionsSection>
          <InterfaceSize scales={CONFIG.uiScales} scale={uiScale} setScale={setUiScale} />
          <OptionsSection title="Sound" note="To play your own music on a phone, mute the game's music. On an iPhone, the silent switch mutes the game.">
            <Volume name="Sound effects" level={sound.effects} set={(change) => game?.setSound('effects', change)} done={() => game?.trySound()} />
            <Volume name="Music" level={sound.music} set={(change) => game?.setSound('music', change)} />
          </OptionsSection>
          <FrameRateLimit caps={CONFIG.frameCaps} cap={frameCap} setCap={setFrameCap} boost={CONFIG.frameBoost.fps} showFps={showFps} setShowFps={setShowFps}>
            {game?.crtSupported !== false && (
              <Switch on={crt} set={setCrt} title="An old tube screen look: glow, scanlines, colour stripes, curved glass">CRT screen</Switch>
            )}
          </FrameRateLimit>
          {openLook && (
            <OptionsSection title="Look settings" note="Try out how things look, live, and copy the changes to send to Claude.">
              <button
                onClick={() => {
                  openLook()
                  leave()
                }}
              >
                Nebula, CRT, sun & lens…
              </button>
            </OptionsSection>
          )}
          <Sharpness lighter={CONFIG.lighterSharpness} full={sharp} setFull={setSharp} />
          <Controls keys={KEYS} touch={TOUCH} />
          <Backups backups={save.backups} minutes={CONFIG.save.backupEveryMinutes} restore={(n) => game?.restoreBackup(n)} />
          <MoveSave name={FILE_GAME} make={() => game?.exportGame() ?? null} read={(text) => readGame(text, game)} />
          {import.meta.env.DEV && <LanguageChoice save={() => game?.save()} />}
          {import.meta.env.DEV && <StageJump save={() => game?.save()} />}
          <OptionsSection title="Start over">
            <DangerButton
              question="Erase all data and start from the very beginning? This deletes your planet, chips, orbiter upgrades, Telemetry, expedition log and every backup. It can't be undone. (Display and sound settings are kept.)"
              onSure={() => game?.eraseData()}
            >
              Erase Data
            </DangerButton>
          </OptionsSection>
        </>
      )}
    </OptionsMenu>
  )
}

/** Reads an imported file, for MoveSave. */
function readGame(text: string, game: Game | null) {
  const read = readSaveFile(text)
  if (typeof read === 'string') return read
  const n = read.expeditions.length
  const about = `saved ${new Date(read.loaded.savedAt).toLocaleString()}, ${read.version}, ${n} finished expedition${n === 1 ? '' : 's'}`
  return {
    question: `Play on from this file (${about})? It replaces the game on this device, which is kept as the newest backup. The expedition logs are joined.`,
    play: () => !!game?.importGame(read),
  }
}
