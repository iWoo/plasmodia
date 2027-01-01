// Aboard the orbiter: its rooms (Telemetry, the Cortex and the Archive) side by side, with a bulkhead between them, and a bar along
// the top to go from one to the other or leave. Which room is open, and the trip up from the planet: Game.openShip.
// The move (picked on previews/orbiter-rooms/): CONFIG.ui.ship. To add a room: ROOMS in game/Game.ts, and here.

import { useLayoutEffect, useRef, useState } from 'react'
import { Archive } from './Archive'
import { Cortex } from './Cortex'
import { drawWindow } from './cortexArt'
import { Drawing } from './Drawing'
import { CONFIG } from './game/config'
import { ROOMS, type Game, type Hud, type Room } from './game/Game'
import { t } from './lang/text'
import { OrbiterWindow } from './OrbiterWindow'

/** The bulkhead's thickness (screen points; as in index.css). */
const WALL = 36

const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
/** How far along a move is (1: there) at `p` of its time: eased, and a little too far before it settles. */
const settle = (p: number) => ease(Math.min(1, p / 0.75)) + (p > 0.6 ? CONFIG.ui.ship.overshoot * Math.sin((Math.PI * (p - 0.6)) / 0.4) : 0)

export function ShipRooms({ room, hud, game }: { room: Room; hud: Hud; game: Game | null }) {
  /** The room last stood still in: until the move is over, both are there. */
  const [at, setAt] = useState(room)
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (at === room) return
    const inside = [...box.current!.children] as HTMLElement[]
    const part = (name: string) => inside.find((e) => e.dataset.part === name)!
    const [from, to, wall] = [part(at), part(room), part('wall')]
    const dir = Math.sign(ROOMS.indexOf(room) - ROOMS.indexOf(at))
    const width = box.current!.clientWidth
    const place = (p: number) => {
      const x = -dir * (width + WALL) * settle(p)
      from.style.transform = `translateX(${x}px)`
      to.style.transform = `translateX(${x + dir * (width + WALL)}px)`
      wall.style.transform = `translateX(${x + (dir > 0 ? width : -WALL)}px)`
    }
    place(0)
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.max(0, now - start) / 1000 / Math.max(0.01, CONFIG.ui.ship.moveSeconds)
      if (p >= 1) return setAt(room)
      place(p)
      id = requestAnimationFrame(step)
    }
    let id = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(id)
      for (const e of [from, to]) e.style.transform = ''
    }
  }, [at, room])

  return (
    <div className="ship">
      <div className={`ship-rooms${at === room ? '' : ' moving'}`} ref={box}>
        {ROOMS.filter((r) => r === room || r === at).map((r) => (
          <div key={r} className="ship-room" data-part={r}>
            {r === 'telemetry' ? <OrbiterWindow orbiter={hud.orbiter} game={game} /> : r === 'cortex' ? <Cortex chips={hud.chips} game={game} /> : <Archive game={game} />}
          </div>
        ))}
        {at !== room && <div className="ship-wall" data-part="wall" />}
      </div>
      <div className="ship-bar">
        <Drawing draw={drawWindow} every={250} />
        <div className="ship-words">
          <div>
            <b>{t('orbiter.name')}</b>
            <div className="ship-tabs">
              {hud.rooms.map((r) => (
                <button key={r} aria-pressed={r === room} onClick={() => game?.openShip(r)}>{t(`ship.room.${r}`)}</button>
              ))}
            </div>
          </div>
          <button onClick={() => game?.leaveShip()}>
            {t('common.close')}<span className="key"> (Esc)</span>
          </button>
        </div>
      </div>
    </div>
  )
}
