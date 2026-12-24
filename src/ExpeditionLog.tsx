// The expedition log: one row per finished expedition. Each number has a red bar showing how it compares
// with the best in its column; the best in each column is highlighted in yellow.

import type { Game, Hud } from './game/Game'
import type { ExpeditionRecord } from './game/expeditionLog'
import { clock, fmt } from './format'

/** The number columns: what they show and how to write the value. */
const COLUMNS: { label: string; title: string; value: (r: ExpeditionRecord) => number; text: (v: number) => string }[] = [
  { label: 'Time', title: 'How long the expedition was played', value: (r) => r.time, text: (v) => clock(Math.floor(v)) },
  { label: 'Built', title: 'Buildings placed', value: (r) => r.built, text: (v) => String(v) },
  { label: 'Lost', title: 'Buildings destroyed by slime', value: (r) => r.lost, text: (v) => String(v) },
  { label: 'Top tier', title: 'Highest tier any building reached', value: (r) => r.highestTier, text: (v) => String(v) },
  { label: 'Peak /s', title: 'Highest output per second, all resources together', value: (r) => r.peakRate, text: (v) => fmt(round(v)) },
  { label: 'Gathered', title: 'All resources made, added together', value: (r) => r.gathered, text: (v) => fmt(Math.floor(v)) },
  { label: 'Chips', title: 'Chips the lab made', value: (r) => r.chips, text: (v) => String(v) },
]

/** How an expedition ended, as shown in the table. */
const HOW: Record<ExpeditionRecord['how'], string> = { overrun: 'Overrun', ended: 'Ended', update: 'New version', lost: 'Command Center lost' }

export function ExpeditionLog({ log, game }: { log: Hud['expeditionLog']; game: Game | null }) {
  const best = COLUMNS.map((c) => Math.max(0, ...log.expeditions.map(c.value)))
  const ended = log.justEnded

  return (
    <div className="panel expedition-log">
      <div className="lab-head">
        <span className="title expedition-log-title">Expedition log</span>
        <button onClick={() => game?.closeExpeditionLog()}>{ended ? 'Start new expedition' : 'Close (Esc)'}</button>
      </div>
      {/* (Only a new version that needs a new planet opens this by itself; other expeditions end with the console.) */}
      {ended && (
        <div className="dim">
          This new version of the game makes a different kind of planet, so your expedition has ended (it's recorded
          below). A new one is ready; the old game is kept as a backup.
        </div>
      )}
      {log.expeditions.length === 0 ? (
        <div className="dim">No finished expeditions yet. One ends when the Command Center is lost, or with Options, End expedition.</div>
      ) : (
        <div className="expedition-log-scroll">
          <table>
            <thead>
              <tr>
                <th>Ended</th>
                <th>How</th>
                {COLUMNS.map((c) => (
                  <th key={c.label} title={c.title}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {log.expeditions.map((r) => (
                <tr key={r.endedAt} className={ended?.endedAt === r.endedAt ? 'latest' : ''}>
                  <td className="ended">
                    <span className="dim">{r.version}</span> · {date(r.endedAt)}
                  </td>
                  <td className={r.how === 'overrun' ? 'overrun' : 'dim'}>{HOW[r.how] ?? 'Ended'}</td>
                  {COLUMNS.map((c, i) => {
                    const v = c.value(r)
                    const isBest = best[i] > 0 && v === best[i]
                    const pct = best[i] > 0 ? (100 * v) / best[i] : 0
                    return (
                      <td key={c.label} className={isBest ? 'cell best' : 'cell'}>
                        {/* The bar: as wide as this value compared with the column's best. */}
                        <span className="cell-bar" style={{ width: `${pct}%` }} />
                        <span className="cell-text">{c.text(v)}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** 2026/12/21 16:16 */
function date(ms: number) {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

const round = (v: number) => Math.round(v * 100) / 100
