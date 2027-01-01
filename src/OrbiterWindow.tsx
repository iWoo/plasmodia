// Telemetry, a room of the orbiter (ShipRooms.tsx; click the ship in far orbit): the ship twice as large in
// the middle of the screen, each of its Command Centers' state beside it, and its upgrades round it like a
// wheel: each kind is a spoke, its upgrades strung along it. Rules: game/orbiter.ts. Numbers:
// CONFIG.orbiter. Words: names.ts. Looks: CONFIG.ui.orbiter. Drag anywhere (mouse or finger) to
// move the wheel around, or use the mouse wheel.
// Click or tap an upgrade to keep its details up (and use its button), or press and hold it to
// invest Telemetry in it bit by bit. A clock shows it being paid; what's paid stays, marked on
// the upgrade's circle.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Game, OrbiterHud } from './game/Game'
import { CONFIG } from './game/config'
import { BUILD_CLOCK } from './game/render'
import { PAID_FOR, SPOKES, levelsOf, type Spoke } from './game/orbiter'
import { roughTime, fmt, price } from './format'
import { rich } from './lang/rich'
import { t } from './lang/text'
import { spokeName, upgradeEffect, waitText } from './names'

/** How many times its size in orbit the ship is shown. */
const SHIP_SCALE = 2
/** From the ship's middle to the first upgrades: past its corners and the text by its slots (pixels, plus rem). */
const INNER_PX = 118
const INNER_REM = 1
/** A press that moves further than this (pixels) is a drag, not a click. */
const DRAG_FROM = 6
/** ...but while the clock runs it takes this much: a finger never holds quite still. */
const DRAG_FROM_HELD = 20
/** A press this long (milliseconds) starts the clock, so that a quick click doesn't flash it. */
const HOLD_AFTER = 200

type Pick = { spoke: Spoke; n: number }

export function OrbiterWindow({ orbiter, game }: { orbiter: OrbiterHud; game: Game | null }) {
  const ship = useRef<HTMLCanvasElement>(null)
  const wheel = useRef<HTMLDivElement>(null)
  // How far the wheel has been moved (pixels), and the drag going on: which finger, where it was last, and whether it has moved enough.
  const moved = useRef({ x: 0, y: 0 })
  const drag = useRef<{ id: number; x: number; y: number; moving: boolean } | null>(null)
  /** The press that just ended was a drag: the click that follows it doesn't count. */
  const wasDrag = useRef(false)
  // The upgrade clicked, whose details stay up; without one, the last one pointed at.
  const [chosen, setChosen] = useState<Pick | null>(null)
  const [pointed, setPointed] = useState<Pick | null>(null)
  const picked = chosen ?? pointed
  /** The upgrade being held down, with its clock running. */
  const [holding, setHolding] = useState<Pick | null>(null)
  const holdTimer = useRef(0)
  /** Its button, and the next frame of its clock. */
  const held = useRef<{ button: HTMLElement; frame: number } | null>(null)
  const look = CONFIG.ui.orbiter
  const node = look.node / 16
  const step = look.step / 16

  // The ship is drawn by the game's own code, again every so often (its Command Centers are printed bit by bit).
  useEffect(() => {
    const draw = () => ship.current && game?.drawOrbiter(ship.current, SHIP_SCALE)
    draw()
    const id = setInterval(draw, 250)
    return () => clearInterval(id)
  }, [game])

  /** Stops the clock where whole Telemetry has been paid. */
  const stopPaying = useCallback(() => {
    if (!held.current) return
    cancelAnimationFrame(held.current.frame)
    held.current.button.style.removeProperty('--held')
    held.current = null
  }, [])
  const letGo = useCallback(() => {
    clearTimeout(holdTimer.current)
    stopPaying()
    setHolding(null)
  }, [stopPaying])
  // (Also when the window closes, or the player switches to another one.)
  useEffect(() => {
    window.addEventListener('blur', letGo)
    return () => {
      window.removeEventListener('blur', letGo)
      clearTimeout(holdTimer.current)
      stopPaying()
    }
  }, [letGo, stopPaying])
  /**
   * An upgrade is pressed: if anything can be invested in it, that's paid bit by bit while it's held, its
   * whole price in holdSeconds, until it's fitted or the Telemetry runs out.
   */
  const press = (e: React.PointerEvent<HTMLElement>, p: Pick, canPay: boolean) => {
    if (!canPay || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    clearTimeout(holdTimer.current)
    const button = e.currentTarget
    const { cost } = levelsOf(p.spoke)[p.n]
    const paid = orbiter.paid[p.spoke]
    const most = Math.min(orbiter.telemetry, cost - paid)
    holdTimer.current = window.setTimeout(() => {
      setChosen(p)
      setHolding(p)
      const start = performance.now()
      let sent = 0
      let tenths = Math.floor((paid / cost) * 10)
      const tick = (now: number) => {
        const pays = Math.min(most, (Math.max(0, now - start) / 1000 / look.holdSeconds) * cost)
        const whole = Math.floor(pays)
        if (whole > sent) game?.investUpgrade(p.spoke, whole - sent)
        sent = whole
        // (Reaching 100% has its own sound.)
        const step = Math.floor(((paid + pays) / cost) * 10 + 1e-6)
        if (step > tenths && step < 10) game?.investTone(step)
        tenths = step
        if (pays >= most) return letGo()
        button.style.setProperty('--held', `${((paid + pays) / cost) * 100}`)
        held.current = { button, frame: requestAnimationFrame(tick) }
      }
      held.current = { button, frame: requestAnimationFrame(tick) }
    }, HOLD_AFTER)
  }

  // The spokes: at equal angles, clockwise from the top.
  const spokes = SPOKES.map((spoke, i) => {
    const a = (i / SPOKES.length) * Math.PI * 2 - Math.PI / 2
    return { spoke, x: Math.cos(a), y: Math.sin(a), turn: (a * 180) / Math.PI, count: levelsOf(spoke).length }
  })
  /** A spot along a spoke: `rem` past where its first upgrade is. */
  const at = (s: { x: number; y: number }, rem: number) => ({
    left: `calc(50% + ${s.x * INNER_PX}px + ${s.x * (INNER_REM + rem)}rem)`,
    top: `calc(50% + ${s.y * INNER_PX}px + ${s.y * (INNER_REM + rem)}rem)`,
  })
  const reach = (axis: 'x' | 'y') => Math.max(...spokes.map((s) => Math.abs(s[axis]) * (INNER_REM + step * s.count)))

  /** Moves the wheel, no further than brings its outermost upgrades to the middle of the screen. */
  const move = (dx: number, dy: number) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const within = (v: number, axis: 'x' | 'y') => {
      const most = INNER_PX + reach(axis) * rem
      return Math.min(most, Math.max(-most, v))
    }
    const m = moved.current
    m.x = within(m.x + dx, 'x')
    m.y = within(m.y + dy, 'y')
    if (wheel.current) wheel.current.style.translate = `${m.x}px ${m.y}px`
  }
  const down = (e: React.PointerEvent) => {
    if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false }
    wasDrag.current = false
  }
  const dragTo = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moving) {
      if (Math.hypot(dx, dy) < (holding ? DRAG_FROM_HELD : DRAG_FROM)) return
      letGo()
      d.moving = wasDrag.current = true
      // (Keeps following it over the panels and past the window's edge.)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    d.x = e.clientX
    d.y = e.clientY
    move(dx, dy)
  }
  const up = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    letGo()
  }

  const pick = picked && {
    ...picked,
    level: levelsOf(picked.spoke)[picked.n],
    owned: picked.n < orbiter.levels[picked.spoke],
    next: picked.n === orbiter.levels[picked.spoke],
    waits: orbiter.waits[picked.spoke],
    paid: orbiter.paid[picked.spoke],
    left: (levelsOf(picked.spoke)[picked.n]?.cost ?? 0) - orbiter.paid[picked.spoke],
  }

  return (
    <div
      className="orbiter"
      style={{
        '--orbiter-node': `${node}rem`,
        '--orbiter-ring': `${look.ring / 16}rem`,
        '--orbiter-spoke': look.spokeColor,
        '--orbiter-owned': look.ownedColor,
        '--orbiter-buy': look.buyColor,
      } as React.CSSProperties}
    >
      <div
        className="orbiter-area"
        onPointerDown={down}
        onPointerMove={dragTo}
        onPointerUp={up}
        onPointerCancel={up}
        // (Let go outside the window before it counted as a drag: nothing is held any more.)
        onPointerLeave={(e) => !drag.current?.moving && up(e)}
        onWheel={(e) => move(-e.deltaX, -e.deltaY)}
        onClickCapture={(e) => {
          if (wasDrag.current && e.detail > 0) e.stopPropagation()
          wasDrag.current = false
        }}
        // Clicking beside the upgrades lets go of the one chosen.
        onClick={() => (setChosen(null), setPointed(null))}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="orbiter-wheel" ref={wheel}>
          {spokes.map((s) => (
            <div key={s.spoke}>
              <div
                className="orbiter-spoke"
                style={{ ...at(s, 0), width: `${step * (s.count - 1)}rem`, transform: `rotate(${s.turn}deg)` }}
              />
              {levelsOf(s.spoke).map((level, n) => {
                const have = orbiter.levels[s.spoke]
                const state = n < have ? 'owned' : n > have || orbiter.waits[s.spoke] ? 'locked' : orbiter.telemetry >= level.cost - orbiter.paid[s.spoke] ? 'buy' : 'next'
                const paid = n === have ? (orbiter.paid[s.spoke] / level.cost) * 100 : 0
                const isHeld = holding?.spoke === s.spoke && holding.n === n
                const isPicked = picked?.spoke === s.spoke && picked.n === n
                return (
                  <button
                    key={n}
                    className={`orbiter-node ${state}${isPicked ? ' picked' : ''}`}
                    style={{ ...at(s, step * n), '--paid': paid } as React.CSSProperties}
                    aria-label={`${spokeName(s.spoke)} ${n + 1}: ${upgradeEffect(s.spoke, n)}`}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && !drag.current && setPointed({ spoke: s.spoke, n })}
                    onPointerDown={(e) => press(e, { spoke: s.spoke, n }, orbiter.canBuy && n === have && !orbiter.waits[s.spoke] && orbiter.telemetry > 0)}
                    onClick={(e) => {
                      e.stopPropagation()
                      setChosen({ spoke: s.spoke, n })
                    }}
                  >
                    <img src={orbiter.icons[s.spoke]} alt="" draggable={false} />
                    {/* What's paid, on its own circle: this stays. */}
                    {(isHeld || paid > 0) && (
                      <svg className="orbiter-clock paid" viewBox={`0 0 ${look.node} ${look.node}`}>
                        <circle className="done" cx={look.node / 2} cy={look.node / 2} r={look.node / 2 - 1.5} pathLength="100" strokeWidth="3" stroke={look.paidColor} />
                      </svg>
                    )}
                    {/* While it's held: a clock over it, and (as a finger covers that one) a big ring round it. */}
                    {isHeld && (
                      <svg className="orbiter-clock" viewBox="0 0 100 100">
                        <circle className="done" cx="50" cy="50" r="25" pathLength="100" strokeWidth="50" stroke={BUILD_CLOCK.color} strokeOpacity={BUILD_CLOCK.alpha} />
                      </svg>
                    )}
                    {isHeld && (
                      <svg className="orbiter-clock ring" viewBox={`0 0 ${look.ring} ${look.ring}`}>
                        {['back', 'done'].map((part) => (
                          <circle key={part} className={part} cx={look.ring / 2} cy={look.ring / 2} r={(look.ring - look.ringWidth) / 2} pathLength="100" strokeWidth={look.ringWidth} stroke={BUILD_CLOCK.color} />
                        ))}
                      </svg>
                    )}
                  </button>
                )
              })}
              <div
                className="orbiter-name"
                style={{ ...at(s, step * s.count - 0.25), transform: `translate(${50 * s.x - 50}%, ${50 * s.y - 50}%)` }}
              >
                {spokeName(s.spoke)}
              </div>
            </div>
          ))}
          <canvas className="orbiter-ship" ref={ship} />
          {/* Each Command Center's state, above the top row and below the bottom one. They're numbered in the order they're used up, the last first. */}
          {CONFIG.globe.far.ship.slots.map(([x, y], i) => {
            const k = CONFIG.globe.far.ship.scale * SHIP_SCALE
            const seconds = orbiter.slots[i] ?? 0
            const number = CONFIG.rack.size - i
            const state = seconds > 0 ? roughTime(seconds) : t('orbiter.ready')
            return (
              <div
                key={i}
                className={`orbiter-slot${seconds > 0 ? ' printing' : ''}`}
                style={{ left: `calc(50% + ${x * k}px)`, top: `calc(50% ${y < 0 ? '-' : '+'} ${25 * k}px)`, transform: `translate(-50%, ${y < 0 ? -100 : 0}%)` }}
              >
                {/* (The state is always the line nearest the ship.) */}
                {y < 0 ? <>{number}:<br />{state}</> : <>{state}<br />{number}</>}
              </div>
            )
          })}
        </div>
      </div>

      <div className="panel orbiter-head">
        <div className="orbiter-held" title={t('common.telemetry')}>
          <img className="res-icon" src={orbiter.icon} alt="" />
          {fmt(orbiter.telemetry)} {t('common.telemetry')}
        </div>
      </div>

      <div className="panel orbiter-detail">
        {pick?.level ? (
          <>
            <div>
              <div className="title">{spokeName(pick.spoke)} {pick.n + 1}</div>
              <div>{upgradeEffect(pick.spoke, pick.n)}</div>
              {pick.level.seals && <div>{t('orbiter.laser.seals', { shots: CONFIG.resonance.sealShots })}</div>}
              {pick.spoke === 'laser' && <ShotEnergy orbiter={orbiter} n={pick.n} />}
            </div>
            {pick.owned ? (
              <div className="orbiter-have">{t('orbiter.fitted')}</div>
            ) : !pick.next ? (
              <div className="dim">{t('orbiter.needs', { cost: pick.level.cost, telemetry: t('common.telemetry'), upgrade: `${spokeName(pick.spoke)} ${pick.n}` })}</div>
            ) : pick.waits ? (
              <div className="dim">{pick.level.cost} {t('common.telemetry')} · {waitText(pick.waits)}</div>
            ) : (
              <>
                {pick.paid > 0 && <div style={{ color: look.paidColor }}>{t('orbiter.invested', { paid: pick.paid, cost: pick.level.cost, telemetry: t('common.telemetry') })}</div>}
                <div className="orbiter-pay">
                  <button disabled={!orbiter.canBuy || orbiter.telemetry < pick.left} onClick={() => game?.investUpgrade(pick.spoke, pick.left)}>
                    {rich('orbiter.fit', { price: <><img className="res-icon" src={orbiter.icon} alt="" />{pick.left}</> })}
                  </button>
                  {/* Can't pay the rest at once: put in everything held. */}
                  {orbiter.canBuy && orbiter.telemetry > 0 && orbiter.telemetry < pick.left && (
                    <button onClick={() => game?.investUpgrade(pick.spoke, orbiter.telemetry)}>
                      {rich('orbiter.investAll', { price: <><img className="res-icon" src={orbiter.icon} alt="" />{orbiter.telemetry}</> })}
                    </button>
                  )}
                </div>
                {orbiter.canBuy && orbiter.telemetry > 0 && <div className="dim">{t(holding ? 'orbiter.holding' : 'orbiter.hold')}</div>}
                {!orbiter.canBuy && <div className="dim">{t('orbiter.between')}</div>}
              </>
            )}
          </>
        ) : (
          <div>
            {t('orbiter.about', { telemetry: t('common.telemetry') })}
            {orbiter.earning && (
              <div className="dim">
                {t('orbiter.soFar', { amount: orbiter.earning.total })}
                <div className="orbiter-earning">
                  {PAID_FOR.map((p) => <span key={p}>{t(`award.${p}`, { amount: orbiter.earning!.parts[p] })}</span>)}
                  {orbiter.earning.firsts.length > 0 && <span>{t('award.firsts', { amount: orbiter.earning.firsts.reduce((n, f) => n + CONFIG.orbiter.firsts[f].pays, 0) })}</span>}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** Under an upgrade of the laser: the energy a shot takes now and with it, with Resonance counted, and what the drones' shots take. */
function ShotEnergy({ orbiter, n }: { orbiter: OrbiterHud; n: number }) {
  const has = orbiter.levels.laser
  const after = price(orbiter.shotEnergy[n])
  return (
    <div className="dim">
      <div>{has > 0 && n >= has ? t('orbiter.laser.change', { before: price(orbiter.shotEnergy[has - 1]), after }) : t('orbiter.laser.uses', { energy: after })}</div>
      {orbiter.resonates && <div>{t('orbiter.laser.resonance')}</div>}
      {n > 0 && <div>{t('orbiter.laser.drones', { energy: price(orbiter.droneEnergy) })}</div>}
    </div>
  )
}
