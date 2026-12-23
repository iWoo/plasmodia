// The run log: one row per finished run. Each number has a red bar showing how it compares
// with the best in its column; the best in each column is highlighted in yellow.

import type { Game, Hud } from './game/Game'
import type { RunRecord } from './game/runlog'
import { clock, fmt } from './format'

/** The number columns: what they show and how to write the value. */
const COLUMNS: { label: string; title: string; value: (r: RunRecord) => number; text: (v: number) => string }[] = [
  { label: 'Time', title: 'How long the run was played', value: (r) => r.time, text: (v) => clock(Math.floor(v)) },
  { label: 'Built', title: 'Buildings placed', value: (r) => r.built, text: (v) => String(v) },
  { label: 'Lost', title: 'Buildings destroyed by slime', value: (r) => r.lost, text: (v) => String(v) },
  { label: 'Top tier', title: 'Highest tier any building reached', value: (r) => r.highestTier, text: (v) => String(v) },
  { label: 'Peak /s', title: 'Highest output per second, all resources together', value: (r) => r.peakRate, text: (v) => fmt(round(v)) },
  { label: 'Gathered', title: 'All resources made, added together', value: (r) => r.gathered, text: (v) => fmt(Math.floor(v)) },
  { label: 'Chips', title: 'Chips the lab made', value: (r) => r.chips, text: (v) => String(v) },
]

/** How a run ended, as shown in the table. */
const HOW: Record<RunRecord['how'], string> = { overrun: 'Overrun', ended: 'Ended', update: 'New version', lost: 'Command Center lost' }

export function RunLog({ log, game }: { log: Hud['runLog']; game: Game | null }) {
  const best = COLUMNS.map((c) => Math.max(0, ...log.runs.map(c.value)))
  const ended = log.justEnded

  return (
    <div className="panel runlog">
      <div className="lab-head">
        <span className="title runlog-title">Run log</span>
        <button onClick={() => game?.closeRunLog()}>{ended ? (ended.how === 'lost' ? 'Carry on' : 'Start new colony') : 'Close (Esc)'}</button>
      </div>
      {ended && (
        <div className={ended.how === 'overrun' || ended.how === 'lost' ? 'problem' : 'dim'}>
          {ended.how === 'lost' ? (
            <>
              Your Command Center was lost, and the run is recorded below. A new Command Center has
              landed elsewhere on this planet. The old colony's buildings are ruins now: Salvagers can
              strip their metal. Resources start again, and so do the slime and the geothermal vents,
              but everything the lab worked out is kept.
            </>
          ) : ended.how === 'overrun'
            ? 'Your colony was overrun: slime destroyed every building. The run is recorded below.'
            : ended.how === 'update'
              ? 'This new version of the game makes a different kind of planet, so your colony ended as a run (recorded below).'
              : 'Run ended and recorded below.'}
          {ended.how !== 'lost' && ' A new colony is ready; the old game is kept as a backup.'}
        </div>
      )}
      {log.runs.length === 0 ? (
        <div className="dim">No finished runs yet. A run ends when the Command Center is lost, or with Options, End run.</div>
      ) : (
        <div className="runlog-scroll">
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
              {log.runs.map((r) => (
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
