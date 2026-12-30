// The Command Center's window: its console, where every brief message can be read again, then a tip, what to do next, the laser
// and the way to the orbiter's rooms. In a stalemate its advice takes the place of the first two (game/stalemate.ts).
// Tried out in previews/command-center/; its numbers are CONFIG.console.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { clock, fmt, price, spinText } from './format'
import { CONFIG, PLANET_NAME } from './game/config'
import { ROOMS, type Game, type Hud } from './game/Game'
import { groupOf, isWarning, MESSAGE_GROUPS, type LogEntry, type MessageGroup } from './game/messages'
import { DangerButton } from './kit/options'
import { rich } from './lang/rich'
import { t } from './lang/text'
import { consoleLine, consoleStamp } from './messageText'
import { amounts } from './names'

const TIPS = [
  () => t('tip.dawn'),
  () => t('tip.kept'),
  () => t('tip.climate'),
  () => t('tip.slot', { tier: CONFIG.chipSlots.tierFor2nd }),
  () => t('tip.slime'),
]
/** The tip to show the next time. */
let nextTip = 0
/** The kinds of messages the player has hidden (until the page is loaded again). */
let hiddenLast: MessageGroup[] = []

const NONE: readonly LogEntry[] = []

/** `recovery`: what to do next to restore the planet. `openProtocol`: shows the restoration protocol's checklist (none: it's in view already). */
export function CommandWindow({ game, sel, spin, recovery, crt, openProtocol }: {
  game: Game | null
  sel: NonNullable<Hud['selected']>
  spin: Hud['spin']
  recovery: string
  crt: boolean
  openProtocol?: () => void
}) {
  // (This one only once it's been seen happening.)
  const tips = game?.sawWither ? [...TIPS, () => t('tip.wither')] : TIPS
  const [at, setTip] = useState(nextTip)
  const tip = at % tips.length
  useEffect(() => {
    nextTip = tip + 1
  }, [tip])
  const { advice, laser, resonance } = sel
  // What else there is to say about it, now and then.
  const troubles = [
    sel.status === 'overgrown' && t('card.overgrown', { time: clock(sel.statusLeft) }),
    sel.status === 'consumed' && t('card.consumed', { time: clock(sel.statusLeft) }),
    sel.weather === 'hot' && t('card.hot'),
    sel.weather === 'cold' && t('card.cold', { pace: CONFIG.weather.harm.coldPace }),
  ].filter((line): line is string => !!line)
  const notes = [
    sel.stores.length > 0 && t('card.holds', { list: amounts(sel.stores.map((o) => ({ resource: o.resource, amount: `+${fmt(o.amount)}` }))) }),
    ...sel.terrain,
    sel.salvaging,
    sel.weather === 'rain' && t('card.rain'),
  ].filter((line): line is string => !!line)
  return (
    <div className="panel command-window">
      <div className="command-head">
        {sel.console && <img src={sel.console.icon} alt="" draggable={false} />}
        <div>
          <div className="title">{sel.name}</div>
          <div className="dim">
            {rich('card.hp', { hp: <span className={sel.hp < sel.maxHp ? 'hurt' : ''}>{sel.hp}</span>, most: sel.maxHp })}
            {spin && <span className="command-spin"> · {spinText(spin)}</span>}
          </div>
        </div>
        <button onClick={() => game?.closeCard()}>{t('common.close')}</button>
      </div>

      <Console log={game?.messages ?? NONE} crt={crt} stripes={sel.console?.stripes ?? ''} />

      <div className="command-parts">
        {(troubles.length > 0 || notes.length > 0) && (
          <div>
            {troubles.map((line) => <div key={line} className="problem">{line}</div>)}
            {notes.map((line) => <div key={line} className="dim">{line}</div>)}
          </div>
        )}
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
            <div className="command-tip">
              <span>{t('tip.line', { tip: tips[tip]() })}</span>
              <button onClick={() => setTip(tip + 1)}>{t('tip.next')}</button>
            </div>
            <div className="recovery-advice">{recovery}</div>
          </>
        )}
        {(laser || resonance) && (
          <div className="command-laser">
            {laser && (
              <button className={`climate-mode ${laser.on ? 'on' : 'off'}`} title={t(laser.on ? 'card.laser.pause' : 'card.laser.resume')} onClick={() => game?.switchLaser()}>
                {rich('card.laser.control', { mode: <span>{t(laser.on ? 'card.laser.on' : 'card.laser.paused')}</span> })}
              </button>
            )}
            {resonance && (
              <span className="dim">
                {resonance.next === null
                  ? t('card.resonance.full', { level: resonance.level, burned: fmt(resonance.burned), energy: price(resonance.energy) })
                  : t('card.resonance', { level: resonance.level, burned: fmt(resonance.burned), next: price(resonance.next), energy: price(resonance.energy) })}
              </span>
            )}
          </div>
        )}
        <div>
          <div className="dim">{t('command.aboard')}</div>
          <div className="command-rooms">
            {ROOMS.map((r) => (
              <button key={r} onClick={() => game?.openShip(r, { direct: true })}>
                {t(`ship.room.${r}`)}{r === 'cortex' && <span className="key"> (C)</span>}
              </button>
            ))}
            {openProtocol && <button className="command-protocol" onClick={openProtocol}>{t('command.protocol')}</button>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** The messages, the newest at the bottom, under a square for each kind that shows or hides it. */
function Console({ log, crt, stripes }: { log: readonly LogEntry[]; crt: boolean; stripes: string }) {
  const [hidden, setHidden] = useState(hiddenLast)
  const shown = useMemo(() => log.filter((e) => !hidden.includes(groupOf(e.what))), [log, hidden])
  /** Scrolled up to read: the last message there was then (null: it follows the newest). */
  const [left, setLeft] = useState<LogEntry | null>(null)
  const since = left ? shown.length - 1 - shown.indexOf(left) : 0
  // (-1: that one is gone from the list, so there's no telling.)
  const fresh = since === shown.length ? 0 : since
  const lines = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!left && lines.current) lines.current.scrollTop = lines.current.scrollHeight
  }, [shown, left])
  const scrolled = () => {
    const el = lines.current!
    const down = el.scrollHeight - el.clientHeight - el.scrollTop < 8
    setLeft(down ? null : left ?? shown.at(-1) ?? null)
  }
  const toggle = (g: MessageGroup) => {
    hiddenLast = hidden.includes(g) ? hidden.filter((h) => h !== g) : [...hidden, g]
    setHidden(hiddenLast)
    setLeft(null)
  }
  return (
    <>
      <div className="console-filters">
        {MESSAGE_GROUPS.map((g) => (
          <button key={g} aria-pressed={!hidden.includes(g)} onClick={() => toggle(g)}><i />{t(`console.group.${g}`)}</button>
        ))}
      </div>
      <div className={`console${crt ? ' crt' : ''}`}>
        <div className="console-lines" ref={lines} onScroll={scrolled} tabIndex={0} role="log" aria-label={t('console.title')}>
          {shown.length
            ? shown.map((e, i) => (
              <div key={i} className={isWarning(e.what) ? 'warn' : ''}><time>{consoleStamp(e)}</time><span>{consoleLine(e.what)}</span></div>
            ))
            : <span className="console-none">{t(log.length ? 'console.none' : 'console.empty')}</span>}
        </div>
        {crt && <div className="console-tube"><i style={{ backgroundImage: `url(${stripes})` }} /><b /></div>}
        {fresh > 0 && <button className="console-newer" onClick={() => setLeft(null)}>{t('console.newer', { count: fresh })}</button>}
      </div>
    </>
  )
}
