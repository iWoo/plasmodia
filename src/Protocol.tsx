// The restoration protocol (game/protocol.ts): a checklist of a new player's first buildings, and the planet's first
// scans, at the top left while the map shows. Its title folds it away; once everything's done, folding it puts it away
// until it's opened again from the Command Center's window (CommandWindow.tsx).

import { useState } from 'react'
import type { Hud } from './game/Game'
import type { Scan } from './game/protocol'
import { t } from './lang/text'

export function Protocol({ protocol, open, setOpen }: { protocol: NonNullable<Hud['protocol']>; open: boolean; setOpen: (open: boolean) => void }) {
  const { steps, scans } = protocol
  /** The scan whose result shows: the one picked ('' for none), or the last to finish. */
  const [picked, setPicked] = useState<Scan | '' | null>(null)
  const done = steps.filter((s) => s.done).length + scans.filter((s) => s.share >= 1).length
  const all = steps.length + scans.length
  if (!open && done === all) return null
  const next = steps.find((s) => !s.done)
  const shown = picked ?? scans.filter((s) => s.share >= 1).at(-1)?.id
  return (
    <div className="panel protocol">
      <button className="protocol-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{t('protocol.title')}</span> <span className="dim">{done}/{all} {open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="protocol-list">
          {steps.map((s) => (
            <div key={s.id} className={s.done ? 'protocol-done' : ''}>
              <div className="protocol-line">
                <i>{s.done ? '✓' : ''}</i>
                <span>{t(`protocol.step.${s.id}`)}</span>
                {!s.done && s.most > 1 && <span className="dim">{s.count}/{s.most}</span>}
              </div>
              {s === next && <div className="protocol-note">{t(`protocol.why.${s.id}`)}</div>}
            </div>
          ))}
          <div className="protocol-scans">{t('protocol.scans')}</div>
          {scans.map((s) => s.share < 1 ? (
            <div key={s.id} className="protocol-line">
              <i />
              <span>{t(`protocol.scan.${s.id}`)}</span>
              <span className="protocol-bar"><span style={{ width: `${s.share * 100}%` }} /></span>
            </div>
          ) : (
            <div key={s.id}>
              <button className="protocol-line" aria-expanded={shown === s.id} onClick={() => setPicked(shown === s.id ? '' : s.id)}>
                <i>✓</i>
                <span>{t(`protocol.scan.${s.id}`)}</span>
                <span className={s.id === 'bio' ? 'protocol-flag' : 'dim'}>{t(s.id === 'bio' ? 'protocol.flagged' : 'protocol.poor')} {shown === s.id ? '▴' : '▾'}</span>
              </button>
              {shown === s.id && <div className="protocol-note">{t(`protocol.result.${s.id}`)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
