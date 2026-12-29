// The planet's Recovery Index, at the top right beside its temperature, and its tooltip with the four parts.

import { percent, plain } from './format'
import type { Hud } from './game/Game'
import { t } from './lang/text'
import { useTip } from './useTip'

const share = (n: number) => percent(plain(n.toFixed(1)))

export function Recovery({ recovery }: { recovery: Hud['recovery'] }) {
  const [tip, tipEvents] = useTip()
  return (
    <>
      <div className="recovery" {...tipEvents}>
        <img className="res-icon" src={recovery.icon} alt={t('recovery.title')} />
        <span>{share(recovery.index)}</span>
      </div>
      {tip && (
        <div className="temp-tip">
          <div className="title">{t('recovery.title')}</div>
          <div>{t('recovery.what')}</div>
          {recovery.parts.map((p) => (
            <div key={p.part} className="recovery-part">
              <span>{t(`recovery.${p.part}`)}</span>
              <span className="recovery-bar"><i style={{ width: `${p.share}%` }} /></span>
              <span>{share(p.share)}</span>
            </div>
          ))}
          <div className="dim">{t('recovery.kept')}</div>
        </div>
      )}
    </>
  )
}
