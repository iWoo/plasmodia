// The orbiter's window (click the ship in far orbit): the ship twice as large in the middle of
// the screen, each of its Command Centers' state beside it, and its upgrades round it like a
// wheel: each kind is a spoke, its upgrades strung along it. Rules: game/orbiter.ts. Numbers and
// words: CONFIG.orbiter. Looks: CONFIG.ui.orbiter. Drag anywhere (mouse or finger) to
// move the wheel around, or use the mouse wheel.
// Click or tap an upgrade to keep its details up (and use its button), or press and hold it to buy it.

import { useEffect, useRef, useState } from 'react'
import type { Game, OrbiterHud } from './game/Game'
import { CONFIG } from './game/config'
import { BUILD_CLOCK } from './game/render'
import { SPOKES, levelsOf, type Spoke } from './game/orbiter'
import { roughTime } from './format'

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
  const [holding, setHolding] = useState<(Pick & { touch: boolean }) | null>(null)
  const holdTimer = useRef(0)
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

  const letGo = () => {
    clearTimeout(holdTimer.current)
    setHolding(null)
  }
  // (Also when the window closes, or the player switches to another one.)
  useEffect(() => {
    window.addEventListener('blur', letGo)
    return () => {
      window.removeEventListener('blur', letGo)
      clearTimeout(holdTimer.current)
    }
  }, [])
  /** An upgrade is pressed: if it can be bought, its clock starts, and it's bought when that runs out. */
  const press = (e: React.PointerEvent, p: Pick, canBuy: boolean) => {
    if (!canBuy || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    clearTimeout(holdTimer.current)
    const touch = e.pointerType !== 'mouse'
    holdTimer.current = window.setTimeout(() => {
      setChosen(p)
      setHolding({ ...p, touch })
      holdTimer.current = window.setTimeout(() => {
        setHolding(null)
        game?.buyUpgrade(p.spoke)
      }, look.holdSeconds * 1000)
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
    def: CONFIG.orbiter.spokes[picked.spoke],
    level: levelsOf(picked.spoke)[picked.n],
    owned: picked.n < orbiter.levels[picked.spoke],
    next: picked.n === orbiter.levels[picked.spoke],
  }

  return (
    <div
      className="orbiter"
      style={{
        '--orbiter-dim': look.dim,
        '--orbiter-node': `${node}rem`,
        '--orbiter-ring': `${look.ring / 16}rem`,
        '--orbiter-hold': `${look.holdSeconds}s`,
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
                const state = n < have ? 'owned' : n > have ? 'locked' : orbiter.telemetry >= level.cost ? 'buy' : 'next'
                const isPicked = picked?.spoke === s.spoke && picked.n === n
                return (
                  <button
                    key={n}
                    className={`orbiter-node ${state}${isPicked ? ' picked' : ''}`}
                    style={at(s, step * n)}
                    aria-label={`${CONFIG.orbiter.spokes[s.spoke].name} ${n + 1}: ${level.effect}`}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && !drag.current && setPointed({ spoke: s.spoke, n })}
                    onPointerDown={(e) => press(e, { spoke: s.spoke, n }, orbiter.canBuy && state === 'buy')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setChosen({ spoke: s.spoke, n })
                    }}
                  >
                    <img src={orbiter.icons[s.spoke]} alt="" draggable={false} />
                    {holding?.spoke === s.spoke && holding.n === n && (
                      <>
                        <svg className="orbiter-clock" viewBox="0 0 100 100">
                          <circle className="left" cx="50" cy="50" r="25" pathLength="100" strokeWidth="50" stroke={BUILD_CLOCK.color} strokeOpacity={BUILD_CLOCK.alpha} />
                        </svg>
                        {/* Touch: a finger covers that one, so a ring round it as well. */}
                        {holding.touch && (
                          <svg className="orbiter-clock ring" viewBox={`0 0 ${look.ring} ${look.ring}`}>
                            {['back', 'left'].map((part) => (
                              <circle key={part} className={part} cx={look.ring / 2} cy={look.ring / 2} r={(look.ring - look.ringWidth) / 2} pathLength="100" strokeWidth={look.ringWidth} stroke={BUILD_CLOCK.color} />
                            ))}
                          </svg>
                        )}
                      </>
                    )}
                  </button>
                )
              })}
              <div
                className="orbiter-name"
                style={{ ...at(s, step * s.count - 0.25), transform: `translate(${50 * s.x - 50}%, ${50 * s.y - 50}%)` }}
              >
                {CONFIG.orbiter.spokes[s.spoke].name}
              </div>
            </div>
          ))}
          <canvas className="orbiter-ship" ref={ship} />
          {/* Each Command Center's state, above the top row and below the bottom one. They're numbered in the order they're used up, the last first. */}
          {CONFIG.globe.far.ship.slots.map(([x, y], i) => {
            const k = CONFIG.globe.far.ship.scale * SHIP_SCALE
            const seconds = orbiter.slots[i] ?? 0
            const number = CONFIG.rack.size - i
            const state = seconds > 0 ? roughTime(seconds) : 'Ready'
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
        <div>
          <div className="title">Orbiter</div>
          <div className="orbiter-held" title={CONFIG.orbiter.currency}>
            <img className="res-icon" src={orbiter.icon} alt="" />
            {orbiter.telemetry.toLocaleString('en-US')} {CONFIG.orbiter.currency}
          </div>
        </div>
        <button onClick={() => game?.toggleOrbiter(false)}>
          Close<span className="key"> (Esc)</span>
        </button>
      </div>

      <div className="panel orbiter-detail">
        {pick?.level ? (
          <>
            <div>
              <div className="title">{pick.def.name} {pick.n + 1}</div>
              <div>{pick.level.effect}</div>
              {pick.spoke === 'laser' && <div className="dim">Each shot uses {CONFIG.orbiter.laser.energy.toLocaleString('en-US')} energy.</div>}
            </div>
            {pick.owned ? (
              <div className="orbiter-have">Fitted</div>
            ) : !pick.next ? (
              <div className="dim">{pick.level.cost} {CONFIG.orbiter.currency}. Needs {pick.def.name} {pick.n} first.</div>
            ) : (
              <>
                <button disabled={!orbiter.canBuy || orbiter.telemetry < pick.level.cost} onClick={() => game?.buyUpgrade(pick.spoke)}>
                  Fit for <img className="res-icon" src={orbiter.icon} alt="" />{pick.level.cost}
                </button>
                {orbiter.canBuy && orbiter.telemetry >= pick.level.cost && <div className="dim">{holding ? 'Keep holding to fit it. Let go to cancel.' : 'Or press and hold the upgrade.'}</div>}
                {!orbiter.canBuy && <div className="dim">Upgrades are fitted between expeditions.</div>}
              </>
            )}
          </>
        ) : (
          <div>
            Upgrades are kept for good, on every planet. Each expedition pays {CONFIG.orbiter.currency} when it ends.
            {orbiter.earning !== null && <div className="dim">This expedition so far: +{orbiter.earning}. Upgrades are fitted between expeditions.</div>}
          </div>
        )}
      </div>
    </div>
  )
}
