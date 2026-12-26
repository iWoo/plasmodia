// The field station's resources, in the line along the top: how much is held, over a bar with the next
// income, over how much fits. A click switches all of them to how full they are, over the income. The
// pips under them count down to the next income.

import type { Hud } from './game/Game'
import { fmt } from './format'
import { Odometer } from './kit/Odometer'
import { useSavedSwitch } from './kit/useSaved'

export function Resources({ resources, pips }: { resources: Hud['resources']; pips: Hud['incomePips'] }) {
  const [percent, setPercent] = useSavedSwitch('resourcePercent', false)
  return (
    <>
      <div className="resources">
        {resources.map((r) => {
          const share = (n: number) => `${Math.min(100, (n / Math.max(1, r.cap)) * 100)}%`
          // What the next income will add (as far as it fits), or take away.
          const gain = Math.min(Math.max(0, r.cap - r.amount), Math.max(0, r.perCycle))
          const loss = Math.min(r.amount, Math.max(0, -r.perCycle))
          const text = percent ? `${Math.floor((r.amount / Math.max(1, r.cap)) * 100)}%` : fmt(r.amount)
          const full = r.amount > r.cap
            ? '\nOver the limit: some storage was lost or has stopped. You can still spend it all, but no more comes in until you are below the limit.'
            : r.amount === r.cap ? '\nFull: build storage to hold more.' : ''
          return (
            <button
              key={r.id}
              className={`res${r.amount >= r.cap ? ' full' : ''}`}
              title={`${r.name}: ${r.amount} of ${r.cap}, ${r.perCycle < 0 ? '−' : '+'}${Math.abs(r.perCycle)} every ${r.cycle} seconds after upkeep.${full}\nClick to switch between amounts and income.`}
              onClick={() => setPercent(!percent)}
            >
              <span className="res-held">
                <img className="res-icon" src={r.icon} alt={r.name} />
                {/* (data-text: the glow of a full one is a copy of the number, drawn behind it.) */}
                <span className="res-number" data-text={text}><Odometer value={r.amount} text={text} /></span>
              </span>
              <span className="res-bar">
                <i className="res-have" style={{ width: share(r.amount) }} />
                <i className="res-gain" style={{ left: share(r.amount), width: share(gain) }} />
                <i className="res-loss" style={{ left: share(Math.min(r.amount, r.cap) - loss), width: share(loss) }} />
              </span>
              <span className={`res-under${percent && r.perCycle < 0 ? ' falling' : ''}`}>
                {percent ? `${r.perCycle < 0 ? '−' : '+'}${fmt(Math.abs(r.perCycle))} /${r.cycle}s` : fmt(r.cap)}
              </span>
            </button>
          )
        })}
      </div>
      <span className="income-pips" aria-hidden="true">
        {Array.from({ length: pips.of }, (_, i) => <i key={i} className={i < pips.lit ? 'lit' : ''} />)}
      </span>
    </>
  )
}
