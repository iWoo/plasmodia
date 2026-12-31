// A Thermal Siphon's shots, on its card: what each takes, and a line that fills until the next one.

import { Fragment } from 'react'
import type { ShotView } from './game/Game'
import { rich } from './lang/rich'
import { t } from './lang/text'
import { resourceName } from './names'

export function Shot({ shot: { costs, build, waits, timer } }: { shot: ShotView }) {
  const list = (
    <>
      {costs.map((c, i) => (
        <Fragment key={c.resource}>
          {i > 0 && ' / '}
          <img className="res-icon" src={c.icon} alt={resourceName(c.resource)} title={resourceName(c.resource)} />
          <span className={c.tooMuch ? 'shot-short' : ''}>{c.amount}{c.tooMuch && '*'}</span>
        </Fragment>
      ))}
    </>
  )
  return (
    <>
      <div className="shot-costs">{rich('card.siphon.shot', { costs: list })}</div>
      {build && <div className="shot-short">*{t('card.siphon.build')}</div>}
      {waits && <div className="dim">{t('card.siphon.waits', { resource: resourceName(waits) })}</div>}
      {timer && (
        <div className={`shot-timer${timer.firing ? ' firing' : ''}`} title={t('card.siphon.next', { seconds: timer.seconds })}>
          <i style={{ width: `${timer.share * 100}%` }} />
        </div>
      )}
    </>
  )
}
