// A drawer along the top of the screen: one line when closed, with a menu button at its left
// end; open, it reaches down over part of the screen (CSS variable --drawer-height) and scrolls by itself.
// Opens with the button or a swipe or drag down on the line; closes with the button, a swipe up on the
// line, or a tap outside. The bottom of the line is put in the CSS variable --top-bar, so other
// panels can start below it.

import { useCallback, useRef, type ReactNode } from 'react'

/** How far (CSS pixels) a finger must slide to count as a swipe: down, and up (the line is at the screen's edge, so there's little room). */
const SWIPE_DOWN = 24
const SWIPE_UP = 12

export function Drawer({ open, setOpen, line, note, onBar, words = { open: 'Open the menu', close: 'Close the menu' }, children }: {
  open: boolean
  setOpen: (open: boolean) => void
  /** What's in the line, after the menu button. */
  line: ReactNode
  /** Something to say under the line while it's closed (e.g. saving failed). */
  note?: ReactNode
  /** Told where the line ends, in CSS pixels from the top of the screen (0: the drawer is gone). */
  onBar?: (bottom: number) => void
  /** What the button does, for screen readers, in the game's language. */
  words?: { open: string; close: string }
  children: ReactNode
}) {
  const watch = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const tell = (bottom: number) => {
      document.documentElement.style.setProperty('--top-bar', `${bottom}px`)
      onBar?.(bottom)
    }
    const watcher = new ResizeObserver(() => tell(el.getBoundingClientRect().bottom))
    watcher.observe(el)
    return () => {
      watcher.disconnect()
      tell(0)
    }
  }, [onBar])
  // (A swipe that ends on a button doesn't press it too.)
  const swiped = useRef(false)
  /** A press on the line: followed over the whole page, as a mouse soon leaves the line. */
  const press = (e: React.PointerEvent) => {
    const { clientX: x, clientY: y, pointerId } = e
    swiped.current = false
    const move = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return
      const down = m.clientY - y
      if ((down > 0 ? down < SWIPE_DOWN : -down < SWIPE_UP) || Math.abs(down) < Math.abs(m.clientX - x)) return
      end()
      swiped.current = true
      setOpen(down > 0)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  return (
    <>
      {open && <div className="drawer-outside" onClick={() => setOpen(false)} />}
      <div className={`drawer${open ? ' open' : ''}`}>
        <div
          className="drawer-line"
          ref={watch}
          onPointerDown={press}
          onClickCapture={(e) => swiped.current && e.stopPropagation()}
        >
          <button className="drawer-button" aria-label={open ? words.close : words.open} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span /><span /><span />
          </button>
          {line}
        </div>
        {open ? <div className="drawer-inside">{children}</div> : note && <div className="drawer-note">{note}</div>}
      </div>
    </>
  )
}
