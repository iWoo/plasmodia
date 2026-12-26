import type { PriceLine, ShortLine, ShortageLine, UpkeepLine } from './game/Game'
import { CONFIG, RESOURCE_NAMES } from './game/config'
import { figure, fmt, price as cost, roughTime, wait } from './format'

/** A price as resource icons and whole numbers, with the resources the field station is short of in red. */
export function Price({ price }: { price: PriceLine[] }) {
  return (
    <span className="price">
      {price.map((p) => (
        <span
          key={p.resource}
          className={p.overCap ? 'short over-cap' : p.enough ? '' : 'short'}
          title={p.overCap ? `${RESOURCE_NAMES[p.resource]}: more than you can hold. Build storage first.` : RESOURCE_NAMES[p.resource]}
        >
          <img className="res-icon" src={p.icon} alt={RESOURCE_NAMES[p.resource]} />
          {cost(p.amount)}
        </span>
      ))}
    </span>
  )
}

/** What a building uses up per income cycle: icons and amounts. */
export function Upkeep({ lines, cycle }: { lines: UpkeepLine[]; cycle: number }) {
  return (
    <span className="upkeep-lines">
      {lines.map((l) => (
        <span key={l.resource} title={RESOURCE_NAMES[l.resource]}>
          <img className="res-icon" src={l.icon} alt={RESOURCE_NAMES[l.resource]} />
          {figure(l.amount)}
        </span>
      ))}
      /{cycle}s
    </span>
  )
}

/** Before building or upgrading: a resource whose income wouldn't cover the upkeep any more. */
export function ShortageNote({ shortage: s }: { shortage: ShortageLine | null }) {
  if (!s) return null
  const change = s.perCycle < 0 ? ` (${fmt(s.perCycle)} /${CONFIG.income.cycleSeconds}s)` : ', as nights use more than is made'
  return <div className="shortage">⚠ {RESOURCE_NAMES[s.resource]} would run out in about {roughTime(s.seconds)}{change}</div>
}

/** Each resource there isn't enough of: how much there is and has to be, and how long until there is. */
export function ShortLines({ lines }: { lines: ShortLine[] }) {
  return lines.map((l) => (
    <div className="place-short-line" key={l.resource}>
      <div className="place-short-amount">
        <img src={l.icon} alt={RESOURCE_NAMES[l.resource]} />
        {fmt(l.have)} / {cost(l.need)}
      </div>
      <div className="place-short-bar">
        <div style={{ width: `${Math.min(100, (l.have / Math.max(1, l.need)) * 100)}%` }} />
      </div>
      <div className="place-short-time">{l.overCap ? 'needs more storage' : l.seconds === null ? 'no income' : wait(l.seconds)}</div>
    </div>
  ))
}
