// The popup that something takes more than the station can store. "Insufficient storage" looks just like the amounts that don't fit
// (red, a dashed line under it: .over-cap), so that players learn what that means, on touch screens too, where nothing has a tooltip.

import { Fragment } from 'react'
import type { Hud } from './game/Game'
import { rich } from './lang/rich'
import { t } from './lang/text'
import { buildingName, resourceName } from './names'
import { Warning } from './Warning'

export function StorageAlert({ alert: { what, type, costs, toward }, onClick, onWheel }: {
  alert: NonNullable<Hud['storageAlert']>
  onClick: () => void
  onWheel: (e: React.WheelEvent) => void
}) {
  const list = (
    <>
      {costs.map((c, i) => (
        <Fragment key={c.resource}>
          {i > 0 && ' / '}
          <img className="res-icon" src={c.icon} alt={resourceName(c.resource)} />
          <span className="over-cap">{c.amount}</span>
        </Fragment>
      ))}
    </>
  )
  return <Warning kind="storage" title={t('alert.storage.title')} text={rich(`alert.storage.${what}`, { building: buildingName(type), costs: list })} toward={toward} onClick={onClick} onWheel={onWheel} />
}
