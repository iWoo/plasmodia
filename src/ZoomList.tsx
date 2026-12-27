import { useRef } from 'react'
import type { Game } from './game/Game'
import { t } from './lang/text'

/**
 * The zoom levels down the left side (Far orbit, Orbit = the globe, then pixels per tile), the one the
 * view is at in bold white. Click or tap one to zoom there; press and drag up or down the list
 * to scrub through them (the zoom follows smoothly).
 */
export function ZoomList({ game, labels, current }: { game: Game | null; labels: string[]; current: number }) {
  const list = useRef<HTMLOListElement>(null)
  /** The step last asked for while scrubbing (so each step is only asked for once). */
  const asked = useRef(-1)

  /** The step under the pointer: by height down the list, so moving past its ends picks the end step. */
  const stepAt = (clientY: number) => {
    const r = list.current!.getBoundingClientRect()
    return Math.max(0, Math.min(labels.length - 1, Math.floor(((clientY - r.top) / r.height) * labels.length)))
  }
  const go = (clientY: number) => {
    const step = stepAt(clientY)
    if (step === asked.current) return
    asked.current = step
    game?.zoomTo(step)
  }

  return (
    <ol
      ref={list}
      className="zoom-list"
      aria-label={t('zoom.list')}
      onPointerDown={(e) => {
        // (Keeps getting the pointer's moves while dragging, even off the list.)
        e.currentTarget.setPointerCapture(e.pointerId)
        asked.current = -1
        go(e.clientY)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) go(e.clientY)
      }}
      onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
    >
      {labels.map((label, i) => (
        <li key={label} className={i === current ? 'current' : undefined}>{label}</li>
      ))}
    </ol>
  )
}
