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

export function CommandPanel({ game }: { game: Game | null }) {
  const [tip, setTip] = useState(next)
  useEffect(() => {
    next = (tip + 1) % TIPS.length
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
      </div>
      <div className="command-tip">
        <span>{t('tip.line', { tip: TIPS[tip]() })}</span>
        <button onClick={() => setTip((tip + 1) % TIPS.length)}>{t('tip.next')}</button>
      </div>
    </div>
  )
}
