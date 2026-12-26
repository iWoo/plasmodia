// A tooltip that shows while its owner is pointed at with a mouse, or for a while after a tap.

import { useEffect, useState } from 'react'

/** On touch screens, a tooltip opened by a tap closes by itself after this long. */
const TOUCH_TIP_MS = 8000

/** Whether it shows, and what to put on the element it belongs to. */
export function useTip() {
  const [tip, setTip] = useState<'mouse' | 'touch' | null>(null)
  useEffect(() => {
    if (tip !== 'touch') return
    const close = () => setTip(null)
    const timer = setTimeout(close, TOUCH_TIP_MS)
    window.addEventListener('pointerdown', close, { capture: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', close, { capture: true })
    }
  }, [tip])
  const events = {
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') setTip('mouse') },
    onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') setTip(null) },
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType !== 'mouse') setTip('touch') },
  }
  return [tip !== null, events] as const
}
