// In the Command Center's card: a button to each room of the orbiter, and a tip. Each time it's opened, the next tip.
// In a stalemate its advice takes the tip's place (game/stalemate.ts).

import { useEffect, useState } from 'react'
import { CONFIG, PLANET_NAME } from './game/config'
import { ROOMS, type Advice, type Game } from './game/Game'
import { DangerButton } from './kit/options'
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

/** `recovery`: what to do next to restore the planet. `openProtocol`: shows the restoration protocol's checklist (none: it's in view already). */
export function CommandPanel({ game, advice, recovery, openProtocol }: { game: Game | null; advice: Advice | null; recovery: string; openProtocol?: () => void }) {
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
      {advice ? (
        <div className="command-advice">
          <div className="announcement-title">{advice.title}</div>
          {advice.lines.map((line) => <p key={line}>{line}</p>)}
          {advice.ends && (
            <div className="command-rooms">
              <DangerButton question={t('options.endQuestion', { planet: PLANET_NAME })} onSure={() => game?.endExpedition()}>{t('options.endExpedition')}</DangerButton>
              <button onClick={() => game?.declineAdvice()}>{t('advice.keepGoing')}</button>
            </div>
          )}
        </div>
      ) : (
        <>
        <div className="recovery-advice">{recovery}</div>
        <div className="command-tip">
          <span>{t('tip.line', { tip: tips[tip]() })}</span>
          <button onClick={() => setTip(tip + 1)}>{t('tip.next')}</button>
        </div>
        </>
      )}
    </div>
  )
}
