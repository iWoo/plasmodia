// On the globe, the interface fades out when the player hasn't touched anything for a while
// (CONFIG.ui.idleHide), to admire the view. Moving the camera, a click, a tap or a key brings
// it back. (Just moving the mouse keeps a visible interface up, but doesn't bring back a hidden one.)

import { useEffect, useState } from 'react'
import { CONFIG } from './game/config'

/** Whether the interface is hidden for lack of input. `active`: whether to watch for that at all. */
export function useIdleUi(active: boolean): boolean {
  const [idle, setIdle] = useState(false)

  // Showing: counts the time since the last input.
  useEffect(() => {
    if (!active || idle) return
    let last = performance.now()
    const used = () => (last = performance.now())
    const events = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const
    for (const e of events) window.addEventListener(e, used, { capture: true, passive: true })
    const timer = setInterval(() => {
      if (performance.now() - last >= CONFIG.ui.idleHide.seconds * 1000) setIdle(true)
    }, 500)
    return () => {
      for (const e of events) window.removeEventListener(e, used, { capture: true })
      clearInterval(timer)
    }
  }, [active, idle])

  // Hidden: waits for something to bring it back.
  useEffect(() => {
    if (!idle) return
    if (!active) {
      setIdle(false)
      return
    }
    const wake = (e: Event) => {
      // (Just after this press, so the game still sees it as one on a hidden interface: Game.viewOnly.)
      setTimeout(() => setIdle(false))
      if (e instanceof PointerEvent && e.pointerType !== 'mouse') swallowTap()
    }
    const events = ['pointerdown', 'wheel', 'keydown'] as const
    for (const e of events) window.addEventListener(e, wake, { capture: true, passive: true })
    return () => {
      for (const e of events) window.removeEventListener(e, wake, { capture: true })
    }
  }, [active, idle])

  return active && idle
}

/** The tap that brings the interface back mustn't also press a button that appears under the finger. */
function swallowTap() {
  const done = (e: Event) => {
    // (Stops the browser turning the end of this touch into a click.)
    if (e.type === 'touchend' && e.cancelable) e.preventDefault()
    window.removeEventListener('touchend', done, { capture: true })
    window.removeEventListener('touchcancel', done, { capture: true })
  }
  window.addEventListener('touchend', done, { capture: true, passive: false })
  window.addEventListener('touchcancel', done, { capture: true })
}
