// The expedition log: one row per finished expedition. Each number has a red bar showing how it compares
// with the best in its column; the best in each column is highlighted in yellow.

import type { Game, Hud } from './game/Game'
import type { ExpeditionRecord } from './game/expeditionLog'
import { clock, fmt } from './format'
import { t } from './lang/text'

/** The number columns: what they show and how to write the value. (Their headings: log.time.label and so on.) */
const COLUMNS: { id: 'time' | 'built' | 'lost' | 'tier' | 'peak' | 'gathered' | 'chips'; value: (r: ExpeditionRecord) => number; text: (v: number) => string }[] = [
  { id: 'time', value: (r) => r.time, text: (v) => clock(Math.floor(v)) },
  { id: 'built', value: (r) => r.built, text: (v) => String(v) },
  { id: 'lost', value: (r) => r.lost, text: (v) => String(v) },
  { id: 'tier', value: (r) => r.highestTier, text: (v) => String(v) },
  { id: 'peak', value: (r) => r.peakRate, text: (v) => fmt(round(v)) },
  { id: 'gathered', value: (r) => r.gathered, text: (v) => fmt(Math.floor(v)) },
  { id: 'chips', value: (r) => r.chips, text: (v) => String(v) },
]

/** The ways an expedition can end that have words (anything else, from an old log: just "ended"). */
const HOW: ExpeditionRecord['how'][] = ['overrun', 'ended', 'update', 'lost']

export function ExpeditionLog({ log, game }: { log: Hud['expeditionLog']; game: Game | null }) {
  const best = COLUMNS.map((c) => Math.max(0, ...log.expeditions.map(c.value)))
  const ended = log.justEnded

  return (
    <div className="panel expedition-log">
      <div className="lab-head">
        <span className="title expedition-log-title">{t('log.title')}</span>
        <button onClick={() => game?.closeExpeditionLog()}>{ended ? t('log.startNew') : `${t('common.close')} (Esc)`}</button>
      </div>
      {/* (Only a new version that needs a new planet opens this by itself; other expeditions end with the console.) */}
      {ended && (
        <div className="dim">
          {t('log.newVersion')}
        </div>
      )}
      {log.expeditions.length === 0 ? (
        <div className="dim">{t('log.none')}</div>
      ) : (
        <div className="expedition-log-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('log.when')}</th>
                <th>{t('log.how')}</th>
                {COLUMNS.map((c) => (
                  <th key={c.id} title={t(`log.${c.id}.about`)}>{t(`log.${c.id}.label`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {log.expeditions.map((r) => (
                <tr key={r.endedAt} className={ended?.endedAt === r.endedAt ? 'latest' : ''}>
                  <td className="ended">
                    <span className="dim">{r.version}</span> · {date(r.endedAt)}
                  </td>
                  <td className={r.how === 'overrun' ? 'overrun' : 'dim'}>{t(`log.ended.${HOW.includes(r.how) ? r.how : 'ended'}`)}</td>
                  {COLUMNS.map((c, i) => {
                    const v = c.value(r)
                    const isBest = best[i] > 0 && v === best[i]
                    const pct = best[i] > 0 ? (100 * v) / best[i] : 0
                    return (
                      <td key={c.id} className={isBest ? 'cell best' : 'cell'}>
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
  return t('time.date', { year: String(d.getFullYear()), month: two(d.getMonth() + 1), day: two(d.getDate()), time: `${two(d.getHours())}:${two(d.getMinutes())}` })
}

const round = (v: number) => Math.round(v * 100) / 100
