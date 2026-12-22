// Top left: when the game last saved, and the Options menu (run log, ending the run, backups).

import { useState } from 'react'
import type { Game, Hud } from './game/Game'

export function OptionsPanel({ save, game }: { save: Hud['save']; game: Game | null }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="panel save-panel">
      {save.notice && <div className="problem">{save.notice}</div>}
      {save.failed && <div className="problem">Could not save: the browser's storage is full or blocked.</div>}
      <div className="save-line">
        <span className="dim">{save.savedAgo === null ? 'Not saved yet' : `Saved ${ago(save.savedAgo)}`}</span>
        <button onClick={() => game?.save()}>Save now</button>
        <button className={open ? 'active' : ''} onClick={() => setOpen(!open)}>Options</button>
      </div>
      {open && (
        <div className="backups">
          <div className="save-line">
            <button onClick={() => game?.openRunLog()}>Run log</button>
            <button
              className="danger"
              onClick={() => {
                const sure = window.confirm(
                  'End this run? It will be recorded in the run log and a new colony will start. (This game is kept as the newest backup.)',
                )
                if (sure) {
                  game?.endRun('ended')
                  setOpen(false)
                }
              }}
            >
              End run
            </button>
          </div>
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
        </div>
      )}
    </div>
  )
}

/** 5 → "5 s ago", 125 → "2 min ago". */
function ago(seconds: number) {
  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds} s ago`
  return `${Math.floor(seconds / 60)} min ago`
}
