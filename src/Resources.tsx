// The field station's resources: names, amounts and rates in lined-up columns, or (inside .compact) just
// icons, and amounts on a bar of how full they are.

import type { Hud } from './game/Game'
import { fmt, whole } from './format'
import { Odometer } from './kit/Odometer'

/** `short`: from 10,000 up as 12.3K, to fit all four on a phone's top line. */
export function Resources({ resources, short, title, onClick }: { resources: Hud['resources']; short?: boolean; title?: string; onClick?: () => void }) {
  return (
    <div className="panel resources" title={title} onClick={onClick}>
      {resources.map((r) => {
        const amount = short && r.amount >= 10_000 ? fmt(r.amount) : whole(r.amount)
        return (
          // The row fills from left to right in the resource's colour as its income cycle goes by.
          <div key={r.id} className={`res res-${r.id}`} style={{ '--p': `${r.progress}%` } as React.CSSProperties}>
            <span className="res-name"><img className="res-icon" src={r.icon} alt={r.name} /><span className="res-label">{r.name}</span></span>
            <span className={`res-amount${r.amount >= r.cap ? ' full' : ''}`} title={r.amount > r.cap ? 'Over the limit: some storage was lost or has stopped. You can still spend it all, but no more comes in until you are below the limit.' : r.amount === r.cap ? 'Full: build storage to hold more' : `Holds up to ${whole(r.cap)}`}>
              {/* (Compact only: how full it is.) */}
              <span className="res-bar"><span style={{ width: `${Math.min(100, (r.amount / Math.max(1, r.cap)) * 100)}%` }} /></span>
              {/* (data-text: the glow of a full one is a copy of the number, drawn behind it.) */}
              <span className="res-number" data-text={amount}><Odometer value={r.amount} text={amount} /></span><span className="cap">/{whole(r.cap)}</span>
            </span>
            <span className={`rate${r.perCycle < 0 ? ' falling' : ''}`} title={`Paid every ${r.cycle} seconds, after upkeep`}>
              {r.perCycle < 0 ? '−' : '+'}{fmt(Math.abs(r.perCycle))} /{r.cycle}s
            </span>
          </div>
        )
      })}
    </div>
  )
}
