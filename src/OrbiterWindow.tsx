// The orbiter's window (click the ship in far orbit): the ship twice as large in the middle of
// the screen, each of its Command Centers' state beside it, and its upgrades round it like a
// wheel: each kind is a spoke, its upgrades strung along it. Rules: game/orbiter.ts. Numbers and
// words: CONFIG.orbiter. Looks: CONFIG.ui.orbiter. On small screens the wheel scrolls both ways.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Game, OrbiterHud } from './game/Game'
import { CONFIG } from './game/config'
import { SPOKES, levelsOf, type Spoke } from './game/orbiter'
import { roughTime } from './format'

/** How many times its size in orbit the ship is shown. */
const SHIP_SCALE = 2
/** From the ship's middle to the first upgrades: past its corners and the text by its slots (pixels, plus rem). */
const INNER_PX = 118
const INNER_REM = 1

export function OrbiterWindow({ orbiter, game }: { orbiter: OrbiterHud; game: Game | null }) {
  const ship = useRef<HTMLCanvasElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<{ spoke: Spoke; n: number } | null>(null)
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

  // Opens with the ship in the middle, however much of the wheel fits.
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }, [])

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
  // How far the wheel reaches each way from its middle, with room for the names and the panels.
  const reach = (axis: 'x' | 'y') => Math.max(...spokes.map((s) => Math.abs(s[axis]) * (INNER_REM + step * s.count)))
  const size = {
    width: `max(100%, calc(${INNER_PX * 2}px + ${2 * reach('x') + 6}rem))`,
    height: `max(100%, calc(${INNER_PX * 2}px + ${2 * reach('y') + 14}rem))`,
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
        '--orbiter-spoke': look.spokeColor,
        '--orbiter-owned': look.ownedColor,
        '--orbiter-buy': look.buyColor,
      } as React.CSSProperties}
    >
      <div className="orbiter-scroll" ref={scroll}>
        <div className="orbiter-wheel" style={size}>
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
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked({ spoke: s.spoke, n })}
                    onClick={() => setPicked({ spoke: s.spoke, n })}
                  >
                    <img src={orbiter.icons[s.spoke]} alt="" draggable={false} />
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
            return (
              <div
                key={i}
                className={`orbiter-slot${seconds > 0 ? ' printing' : ''}`}
                style={{ left: `calc(50% + ${x * k}px)`, top: `calc(50% ${y < 0 ? '-' : '+'} ${25 * k}px)`, transform: `translate(-50%, ${y < 0 ? -100 : 0}%)` }}
              >
                {CONFIG.rack.size - i}:<br />
                {seconds > 0 ? roughTime(seconds) : 'Ready'}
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
                {!orbiter.canBuy && <div className="dim">Upgrades are fitted between runs.</div>}
              </>
            )}
          </>
        ) : (
          <div>
            Upgrades are kept for good, on every planet. Each run pays {CONFIG.orbiter.currency} when it ends.
            {orbiter.earning !== null && <div className="dim">This run so far: +{orbiter.earning}. Upgrades are fitted between runs.</div>}
          </div>
        )}
      </div>
    </div>
  )
}
