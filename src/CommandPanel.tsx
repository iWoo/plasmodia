// In the Command Center's card: a button to each room of the orbiter, and a tip. Each time it's opened, the next tip.

import { useEffect, useState } from 'react'
import { CONFIG } from './game/config'
import { ROOMS, type Game } from './game/Game'
import { t } from './lang/text'

const TIPS = [
  () => t('tip.dawn'),
  () => t('tip.hour'),
  () => t('tip.kept'),
  () => t('tip.climate'),
  () => t('tip.slot', { tier: CONFIG.chipSlots.tierFor2nd }),
  () => t('tip.slime'),
]
/** The tip to show the next time. */
let next = 0

/** `openProtocol`: shows the restoration protocol's checklist (none: it's in view already). */
export function CommandPanel({ game, openProtocol }: { game: Game | null; openProtocol?: () => void }) {
  // (This one only once it's been seen happening.)
  const tips = game?.sawWither ? [...TIPS, () => t('tip.wither')] : TIPS
  const [at, setTip] = useState(next)
  const tip = at % tips.length
  useEffect(() => {
    next = tip + 1
  }, [tip])
  return (
    <div className="command-panel">
      <div className="dim">{t('command.aboard')}</div>
      <div className="command-rooms">
        {ROOMS.map((r) => (
          <button key={r} onClick={() => game?.openShip(r)}>
            {t(`ship.room.${r}`)}{r === 'cortex' && <span className="key"> (C)</span>}
          </button>
        ))}
        {openProtocol && <button className="command-protocol" onClick={openProtocol}>{t('command.protocol')}</button>}
      </div>
      <div className="command-tip">
        <span>{t('tip.line', { tip: tips[tip]() })}</span>
        <button onClick={() => setTip(tip + 1)}>{t('tip.next')}</button>
      </div>
    </div>
  )
}
