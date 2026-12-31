import type { PriceLine, ShortLine, ShortageLine, UpgradeChange, UpkeepLine } from './game/Game'
import { CONFIG } from './game/config'
import { figure, fmt, price as cost, roughTime, wait } from './format'
import { t } from './lang/text'
import { resourceName } from './names'

/** A price as resource icons and whole numbers, with the resources the field station is short of in red. With `short` (what's missing): a line under each, as long as the share of it that's there. */
export function Price({ price, short }: { price: PriceLine[]; short?: ShortLine[] }) {
  const share = (p: PriceLine) => {
    const l = short?.find((s) => s.resource === p.resource)
    return l ? Math.min(100, (l.have / Math.max(1, l.need)) * 100) : 100
  }
  return (
    <span className="price">
      {price.map((p) => (
        <span
          key={p.resource}
          className={p.overCap ? 'short over-cap' : p.enough ? '' : 'short'}
          title={p.overCap ? t('price.overCap', { resource: resourceName(p.resource) }) : resourceName(p.resource)}
        >
          <img className="res-icon" src={p.icon} alt={resourceName(p.resource)} />
          {cost(p.amount)}
          {!!short?.length && <i className="price-bar"><i style={{ width: `${share(p)}%` }} /></i>}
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
        <span key={l.resource} className={l.overCap ? 'over-cap' : ''} title={l.overCap ? t('price.overCap', { resource: resourceName(l.resource) }) : resourceName(l.resource)}>
          <img className="res-icon" src={l.icon} alt={resourceName(l.resource)} />
          {figure(l.amount)}
        </span>
      ))}
      {t('time.every', { seconds: cycle })}
    </span>
  )
}

/** What an upgrade changes: a line for the income and one for the upkeep, as icons and differences, then anything else by name. */
export function UpgradeChanges({ changes, cycle }: { changes: UpgradeChange[]; cycle: number }) {
  const difference = (c: UpgradeChange) => <span className={c.better ? 'gain' : 'loss'}>{c.change}</span>
  return (
    <>
      {(['income', 'upkeep'] as const).map((kind) => {
        const these = changes.filter((c) => c.kind === kind)
        return these.length > 0 && (
          <div key={kind} className="upkeep-lines">
            {these.map((c) => (
              <span key={c.icon} title={c.name}>
                <img className="res-icon" src={c.icon} alt={c.name} />
                {difference(c)}
              </span>
            ))}
            <span className="dim">{t('time.every', { seconds: cycle })}</span>
          </div>
        )
      })}
      {changes.filter((c) => c.kind === 'other').map((c) => <div key={c.name}>{c.name}: {difference(c)}</div>)}
    </>
  )
}

/** Before building or upgrading: a resource whose income wouldn't cover the upkeep any more. */
export function ShortageNote({ shortage: s }: { shortage: ShortageLine | null }) {
  if (!s) return null
  const values = { resource: resourceName(s.resource), time: roughTime(s.seconds) }
  return <div className="shortage">⚠ {s.perCycle < 0 ? t('price.runsOut', { ...values, amount: fmt(s.perCycle), seconds: CONFIG.income.cycleSeconds }) : t('price.runsOutAtNight', values)}</div>
}

/** In short, beside a price: how long until there's enough of everything that's on its way (the slowest one), and what won't come by waiting. */
export function ShortNotes({ lines }: { lines: ShortLine[] }) {
  const coming = lines.filter((l) => !l.overCap && l.seconds !== null).sort((a, b) => b.seconds! - a.seconds!).slice(0, 1)
  const stuck = lines.filter((l) => l.overCap || l.seconds === null)
  if (!lines.length) return null
  return (
    <div className="short-notes">
      {[...coming, ...stuck].map((l) => (
        <div key={l.resource}>
          <img className="res-icon" src={l.icon} alt={resourceName(l.resource)} />
          <span className={l.overCap ? 'over-cap' : ''}>{shortWait(l)}</span>
        </div>
      ))}
    </div>
  )
}

const shortWait = (l: ShortLine) => (l.overCap ? t('price.needsStorage') : l.seconds === null ? t('price.noIncome') : wait(l.seconds))

/** Each resource there isn't enough of: how much there is and has to be, and how long until there is. */
export function ShortLines({ lines }: { lines: ShortLine[] }) {
  return lines.map((l) => (
    <div className="place-short-line" key={l.resource}>
      <div className="place-short-amount">
        <img src={l.icon} alt={resourceName(l.resource)} />
        {fmt(l.have)} / {cost(l.need)}
      </div>
      <div className="place-short-bar">
        <div style={{ width: `${Math.min(100, (l.have / Math.max(1, l.need)) * 100)}%` }} />
      </div>
      <div className="place-short-time"><span className={l.overCap ? 'over-cap' : ''}>{shortWait(l)}</span></div>
    </div>
  ))
}
