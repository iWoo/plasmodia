// Top right, under the resources: the Save and Options buttons, and the Options menu
// (expedition log, ending the expedition, erasing everything, export and import, interface size, frame rate, FPS meter, controls, backups).

import { useRef, useState } from 'react'
import type { Game, Hud } from './game/Game'
import { CONFIG, PLANET_NAME } from './game/config'
import { readSaveFile, saveFileName } from './game/saveFile'

/** The controls, listed in Options. */
const KEYS: [string, string][] = [
  ['Drag / WASD / arrows', 'Move the map'],
  ['Mouse wheel', 'Zoom'],
  ['1–5', 'Choose a building to place'],
  ['U', 'Upgrade the selected building'],
  ['L', 'Open the lab'],
  ['Esc / right-click', 'Cancel'],
  ['M', 'Sound on/off'],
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
  soundOn,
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
  openLook: () => void
  soundOn: boolean
  /** An expedition is going on (not between expeditions). */
  canEnd: boolean
}) {
  const [open, setOpen] = useState(false)

  return (
    // (Closed, with nothing to report: just the buttons, without a panel round it.)
    <div className={`panel save-panel${open || save.notice || save.failed ? '' : ' closed'}`}>
      {save.notice && <div className="problem">{save.notice}</div>}
      {save.failed && <div className="problem">Could not save: the browser's storage is full or blocked.</div>}
      <div className="save-line options-line">
        <button className="save-button" onClick={() => game?.save()} title="Save now (it also saves by itself)">
          {save.savedAgo === null ? 'Save' : `Save (Last: ${since(save.savedAgo)})`}
        </button>
        <button className={open ? 'active' : ''} onClick={() => setOpen(!open)}>Options</button>
      </div>
      {open && (
        <div className="backups">
          <div className="save-line">
            <button onClick={() => game?.openExpeditionLog()}>Expedition log</button>
            <button
              className="danger"
              disabled={!canEnd}
              onClick={() => {
                const sure = window.confirm(
                  `End this expedition? It will be recorded in the expedition log, and the next one will deploy to a new region of ${PLANET_NAME} with a new map. (This game is kept as the newest backup.)`,
                )
                if (sure) {
                  game?.endExpedition()
                  setOpen(false)
                }
              }}
            >
              End expedition
            </button>
            <button
              className="danger"
              onClick={() => {
                const sure = window.confirm(
                  "Erase all data and start from the very beginning? This deletes your planet, chips, orbiter upgrades, Telemetry, expedition log and every backup. It can't be undone. (Display and sound settings are kept.)",
                )
                if (sure) game?.eraseData()
              }}
            >
              Erase Data
            </button>
          </div>
          <div className="title options-head">Interface size</div>
          <div className="save-line">
            {CONFIG.uiScales.map((scale) => (
              <button key={scale} className={scale === uiScale ? 'active' : ''} onClick={() => setUiScale(scale)}>
                {Math.round(scale * 100)}%
              </button>
            ))}
          </div>
          <div className="title options-head">Frame rate limit</div>
          <div className="save-line">
            {[...CONFIG.frameCaps].sort((a, b) => a - b).map((fps) => (
              <button key={fps} className={fps === frameCap ? 'active' : ''} onClick={() => setFrameCap(fps)}>
                {fps}
              </button>
            ))}
            <label className="toggle">
              <input type="checkbox" checked={showFps} onChange={(e) => setShowFps(e.target.checked)} /> Show FPS
            </label>
            {game?.crtSupported !== false && (
              <label className="toggle" title="An old tube screen look: glow, scanlines, colour stripes, curved glass">
                <input type="checkbox" checked={crt} onChange={(e) => setCrt(e.target.checked)} /> CRT screen
              </label>
            )}
          </div>
          <div className="dim small">
            Lower uses less battery. {Math.min(...CONFIG.frameCaps)} saves the most: it goes up to {CONFIG.frameBoost.fps} while you touch or move the view, so it still feels smooth.
          </div>
          <div className="title options-head">Look settings</div>
          <div className="save-line">
            <button onClick={openLook}>Nebula, CRT, sun & lens…</button>
          </div>
          <div className="dim small">Try out how things look, live, and copy the changes to send to Claude.</div>
          {/* Only on very sharp screens (most phones), where drawing every pixel costs a lot. */}
          {window.devicePixelRatio > CONFIG.lighterSharpness && (
            <>
              <div className="title options-head">Sharpness</div>
              <div className="save-line">
                <button className={sharp ? 'active' : ''} onClick={() => setSharp(true)}>
                  Full ({Math.round(window.devicePixelRatio * 10) / 10}x)
                </button>
                <button className={!sharp ? 'active' : ''} onClick={() => setSharp(false)}>
                  Lighter ({CONFIG.lighterSharpness}x)
                </button>
              </div>
              <div className="dim small">Lighter is a little softer but uses much less memory and battery: try it on older phones.</div>
            </>
          )}
          <div className="title options-head">Controls</div>
          <dl className="keys help-mouse-block">
            {KEYS.map(([key, what]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{what}{key === 'M' ? (soundOn ? ' (now on)' : ' (now off)') : ''}</dd>
              </div>
            ))}
            <div>
              <dt>F</dt>
              <dd>Speed up time on/off (testing only)</dd>
            </div>
          </dl>
          <dl className="keys help-touch-block">
            {TOUCH.map(([key, what]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          <div className="title options-head">Backups</div>
          {save.backups.length === 0 ? (
            <div className="dim">No backups yet. One is made every 30 minutes.</div>
          ) : (
            save.backups.map((b) => (
              <div key={b.n} className="save-line">
                <span>Backup from {new Date(b.savedAt).toLocaleString()}</span>
                <button
                  onClick={() => {
                    if (window.confirm('Go back to this backup? Your current game will be kept as the newest backup.')) {
                      game?.restoreBackup(b.n)
                    }
                  }}
                >
                  Load
                </button>
              </div>
            ))
          )}
          <SaveFiles game={game} />
        </div>
      )}
    </div>
  )
}

/** Export and import: the game as a file, to move it to another device. */
function SaveFiles({ game }: { game: Game | null }) {
  const picker = useRef<HTMLInputElement>(null)
  /** How the last export or import went. */
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)

  const exportFile = async () => {
    setNote(null)
    const text = game?.exportGame()
    if (!text) return
    const file = new File([text], saveFileName(), { type: 'application/json' })
    // Phones: the share sheet (AirDrop, Files, messages ...), where the browser has it for files.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (e) {
        // (Closed without choosing anything.)
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    setNote({ text: `Exported as ${file.name}` })
  }

  const importFile = async (file: File) => {
    setNote(null)
    let read: ReturnType<typeof readSaveFile>
    try {
      // (A real one is well under 2 MB.)
      read = file.size > 20_000_000 ? "This isn't a Plasmodia save file." : readSaveFile(await file.text())
    } catch {
      read = 'The file could not be opened.'
    }
    if (typeof read === 'string') return setNote({ text: read, bad: true })
    const n = read.expeditions.length
    const about = `saved ${new Date(read.loaded.savedAt).toLocaleString()}, ${read.version}, ${n} finished expedition${n === 1 ? '' : 's'}`
    if (!window.confirm(`Play on from this file (${about})? It replaces the game on this device, which is kept as the newest backup. The expedition logs are joined.`)) return
    setNote(game?.importGame(read) ? { text: 'Imported.' } : { text: "Not imported: there's no room in the browser's storage to back up your current game.", bad: true })
  }

  return (
    <>
      <div className="title options-head">Move to another device</div>
      <div className="save-line">
        <button onClick={() => void exportFile()}>Export save</button>
        <button onClick={() => picker.current?.click()}>Import save…</button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            // (Cleared, so the same file can be picked again.)
            e.target.value = ''
            if (file) void importFile(file)
          }}
        />
      </div>
      {note && <div className={note.bad ? 'problem' : 'dim'} role="status">{note.text}</div>}
      <div className="dim small">The file is a copy: playing on here doesn't change it.</div>
    </>
  )
}

/** How long ago, in its largest unit only: 59s, 4m, 2h, 3d. */
function since(seconds: number) {
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`
  return `${Math.floor(seconds / 86400)}d`
}
