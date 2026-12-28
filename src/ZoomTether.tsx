import { useRef, useState } from 'react'
import { CONFIG } from './game/config'
import type { Hud } from './game/Game'
import { t } from './lang/text'

/** The pod has shown that it moves (once each time the page is opened). */
let nudged = false

/**
 * The zoom, on the right: a line from the orbiter (far orbit) down to the Command Center (closest), with a pod at the level
 * the view is at. Click or tap a level to zoom there, or press and drag the pod along the line (the zoom follows smoothly);
 * − and + go one level. The level's name shows for a moment after each change (ui.zoomTether).
 */
export function ZoomTether({ zoom, zoomTo, onWheel }: { zoom: Hud['zoom']; zoomTo: (level: number) => void; onWheel: (e: React.WheelEvent) => void }) {
  const { levels, current, icons } = zoom
  const last = levels.length - 1
  const line = useRef<HTMLDivElement>(null)
  /** The level last asked for while dragging (so each is only asked for once). */
  const asked = useRef(-1)
  /** While pressed: where the pod is held (levels from the top, also between two of them). */
  const [held, setHeld] = useState<number | null>(null)
  const [nudge, setNudge] = useState(!nudged)
  const stopNudge = () => {
    nudged = true
    setNudge(false)
  }

  const hold = (clientY: number) => {
    const r = line.current!.getBoundingClientRect()
    const at = Math.max(0, Math.min(last, ((clientY - r.top) / r.height) * levels.length - 0.5))
    setHeld(at)
    const level = Math.round(at)
    if (level === asked.current) return
    asked.current = level
    zoomTo(level)
  }
  const at = held ?? current
  const now = held === null ? current : Math.round(held)
  const { gap, nameSeconds } = CONFIG.ui.zoomTether

  return (
    <div
      className={`zoom-tether${held === null ? '' : ' held'}${nudge ? ' nudge' : ''}`}
      role="group"
      aria-label={t('zoom.list')}
      style={{ '--gap-wanted': `${gap / 16}rem`, '--levels': levels.length, '--name-seconds': `${nameSeconds}s`, '--glide': `${CONFIG.camera.zoomSeconds}s` } as React.CSSProperties}
      onWheel={onWheel}
    >
      <button className="zoom-end" aria-label={t('zoom.out')} disabled={current <= 0} onClick={() => zoomTo(current - 1)}>−</button>
      <div
        ref={line}
        className="zoom-line"
        style={{ height: `calc(var(--gap) * var(--levels))` }}
        onPointerDown={(e) => {
          // (Keeps getting the pointer's moves while dragging, even off the line.)
          e.currentTarget.setPointerCapture(e.pointerId)
          asked.current = -1
          stopNudge()
          hold(e.clientY)
        }}
        onPointerMove={(e) => {
          if (held !== null) hold(e.clientY)
        }}
        onPointerUp={() => setHeld(null)}
        onPointerCancel={() => setHeld(null)}
      >
        {levels.map((level, i) => (
          <div key={level.id} className="zoom-stop" style={{ top: `calc(var(--gap) * ${i + 0.5})` }}>
            {i === 0 ? <img src={icons.orbiter} alt="" draggable={false} /> : i === last ? <img className="zoom-command" src={icons.command} alt="" draggable={false} /> : <i />}
          </div>
        ))}
        {/* (Starts to fade again with each new level: the key makes it a new element.) */}
        <div key={levels[now]?.id} className="zoom-name" style={{ top: `calc(var(--gap) * ${now + 0.5})` }}>{levels[now]?.name}</div>
        <div className={`zoom-pod${now === 0 || now === last ? ' at-end' : ''}`} style={{ top: `calc(var(--gap) * ${at + 0.5})` }} onAnimationEnd={stopNudge} />
      </div>
      <button className="zoom-end" aria-label={t('zoom.in')} disabled={current >= last} onClick={() => zoomTo(current + 1)}>+</button>
    </div>
  )
}
