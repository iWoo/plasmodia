// A warning in one line: what, how much or how far, and a triangle that keeps pointing from it toward its spot
// (like the arrows at the screen's edge). Click it to go there.

import { useLayoutEffect, useRef } from 'react'
import { t } from './lang/text'

export function Warning({ kind, calm, title, text, hint, toward, onClick, onWheel }: {
  kind: string
  /** Not a danger (rain): no sign, no triangle. */
  calm?: boolean
  title: string
  text: React.ReactNode
  /** What clicking it does (left out: goes to its spot). */
  hint?: string
  /** From the middle of the screen to its spot (screen points). */
  toward?: { x: number; y: number }
  onClick: () => void
  onWheel: (e: React.WheelEvent) => void
}) {
  const box = useRef<HTMLButtonElement>(null)
  const triangle = useRef<SVGSVGElement>(null)
  // (Every time: the box moves too, when others come and go above it.)
  useLayoutEffect(() => {
    const b = box.current?.getBoundingClientRect()
    if (!b || !toward || !triangle.current) return
    const y = window.innerHeight / 2 + toward.y - (b.top + b.height / 2)
    const x = window.innerWidth / 2 + toward.x - (b.left + b.width / 2)
    triangle.current.style.transform = `rotate(${Math.round((Math.atan2(y, x) * 180) / Math.PI)}deg)`
  })
  return (
    <button ref={box} className={`panel warning ${kind}`} title={hint ?? t('alert.goThere')} onClick={onClick} onWheel={onWheel}>
      <span><span className="warning-title">{calm ? '' : '⚠ '}{title}</span> · {text}</span>
      {!calm && toward && (
        <svg ref={triangle} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M15 8 L5 2 L7 8 L5 14 Z" />
        </svg>
      )}
    </button>
  )
}
