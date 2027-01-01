// The Command Center's window: its console, where every brief message can be read again, then a tip, the laser and the way
// to the orbiter's rooms. (What to do next, and its advice in a stalemate, are in the restoration protocol: Protocol.tsx.)
// Tried out in previews/command-center/; its numbers are CONFIG.console.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { clock, fmt, plain, price, spinText } from './format'
import { CONFIG } from './game/config'
import { ROOMS, type Game, type Hud } from './game/Game'
import { groupOf, isWarning, MESSAGE_GROUPS, type LogEntry, type MessageGroup } from './game/messages'
import { rich } from './lang/rich'
import { t } from './lang/text'
import { consoleLine, consoleStamp } from './messageText'
import { amounts, resourceName } from './names'

const TIPS: (() => React.ReactNode)[] = [
  () => t('tip.dawn'),
  () => t('tip.kept'),
  () => t('tip.climate'),
  () => t('tip.slot', { needed: price(CONFIG.chipSlots.resourcesFor2nd), tier: CONFIG.chipSlots.tierFor3rd }),
  () => t('tip.slime'),
  () => t('tip.price'),
  () => rich('tip.storage', { sign: <span className="over-cap">{t('alert.storage.title')}</span> }),
]
/** The tip to show the next time. */
let nextTip = 0
/** The kinds of messages the player has hidden (until the page is loaded again). */
let hiddenLast: MessageGroup[] = []

const NONE: readonly LogEntry[] = []

/** `orbiterIcon`: beside the way to its rooms, the same as on the zoom line. */
export function CommandWindow({ game, sel, spin, crt, setCrt, orbiterIcon }: {
  game: Game | null
  sel: NonNullable<Hud['selected']>
  spin: Hud['spin']
  crt: boolean
  setCrt: (on: boolean) => void
  orbiterIcon?: string
}) {
  /** The console shows its settings instead of the messages. */
  const [settings, setSettings] = useState(false)
  // (This one only once it's been seen happening.)
  const tips = game?.sawWither ? [...TIPS, () => t('tip.wither')] : TIPS
  const [at, setTip] = useState(nextTip)
  const tip = at % tips.length
  useEffect(() => {
    nextTip = tip + 1
  }, [tip])
  const { laser, resonance } = sel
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
            <span className="command-hp">{rich('card.hp', { hp: <span className={sel.hp < sel.maxHp ? 'hurt' : ''}>{sel.hp}</span>, most: sel.maxHp })}</span>
            {spin && <span className="command-spin"><i> · </i>{spinText(spin)}</span>}
          </div>
        </div>
        <button
          className="command-settings"
          aria-pressed={settings}
          aria-label={t('console.settings')}
          title={t('console.settings')}
          onClick={(e) => {
            setSettings(!settings)
            // (Not left selected: the space bar would press it again.)
            e.currentTarget.blur()
          }}
        >
          {sel.console && <img src={sel.console.settings} alt="" draggable={false} />}
        </button>
        <button onClick={() => game?.closeCard()}>{t('common.close')}</button>
      </div>

      <Console log={game?.messages ?? NONE} crt={crt} setCrt={setCrt} stripes={sel.console?.stripes ?? ''} settings={settings} />

      <div className="command-parts">
        {(troubles.length > 0 || notes.length > 0) && (
          <div>
            {troubles.map((line) => <div key={line} className="problem">{line}</div>)}
            {notes.map((line) => <div key={line} className="dim">{line}</div>)}
          </div>
        )}
        <div className="command-tip">
          <span>{rich('tip.line', { tip: <>{tips[tip]()}</> })}</span>
          <button onClick={() => setTip(tip + 1)}>{t('tip.next')}</button>
        </div>
        {(laser || resonance) && (
          <div className="command-laser">
            {laser && (
              <button className={`climate-mode ${laser.on ? 'on' : 'off'}`} title={t(laser.on ? 'card.laser.pause' : 'card.laser.resume')} onClick={() => game?.switchLaser()}>
                {rich('card.laser.control', { mode: <span>{t(laser.on ? 'card.laser.on' : 'card.laser.paused')}</span> })}
              </button>
            )}
            {laser?.needs && (
              <span className="laser-needs">
                {rich('card.laser.storage', { energy: <><img className="res-icon" src={laser.needs.icon} alt={resourceName('energy')} /><span className="over-cap">{plain(laser.needs.energy)}</span></> })}
              </span>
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
        <div className="command-orbiter">
          {orbiterIcon && <img src={orbiterIcon} alt={t('command.aboard')} title={t('command.aboard')} draggable={false} />}
          {ROOMS.map((r) => (
            <button key={r} onClick={() => game?.openShip(r, { direct: true })}>
              {t(`ship.room.${r}`)}{r === 'cortex' && <span className="key"> (C)</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * The messages, the newest at the bottom. With `settings` they slide away to the left, and in come a square for each
 * kind of message, that shows or hides it, and the one for the tube screen look.
 */
function Console({ log, crt, setCrt, stripes, settings }: { log: readonly LogEntry[]; crt: boolean; setCrt: (on: boolean) => void; stripes: string; settings: boolean }) {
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
    <div className={`console${crt ? ' crt' : ''}`}>
      {/* (inert: the page that's out of sight can't be pressed or reached with the keyboard.) */}
      <div className={`console-pages${settings ? ' settings' : ''}`}>
        <div className="console-lines" ref={lines} onScroll={scrolled} tabIndex={0} role="log" aria-label={t('console.title')} inert={settings}>
          {shown.length
            ? shown.map((e, i) => (
              <div key={i} className={isWarning(e.what) ? 'warn' : ''}><time>{consoleStamp(e)}</time><span>{consoleLine(e.what)}</span></div>
            ))
            : <span className="console-none">{t(log.length ? 'console.none' : 'console.empty')}</span>}
        </div>
        <div className="console-settings" inert={!settings}>
          <div>
            {MESSAGE_GROUPS.map((g) => (
              <button key={g} aria-pressed={!hidden.includes(g)} onClick={() => toggle(g)}><i />{t(`console.group.${g}`)}</button>
            ))}
          </div>
          <div>
            <button aria-pressed={crt} title={t('options.crtTip')} onClick={() => setCrt(!crt)}><i />{t('options.crt')}</button>
          </div>
        </div>
      </div>
      {crt && <div className="console-tube"><i style={{ backgroundImage: `url(${stripes})` }} /><b /></div>}
      {fresh > 0 && !settings && <button className="console-newer" onClick={() => setLeft(null)}>{t('console.newer', { count: fresh })}</button>}
    </div>
  )
}
