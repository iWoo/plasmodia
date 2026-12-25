// A drawer along the top of a phone's screen: one line when closed, with a menu button at its left
// end; open, it reaches down over part of the screen (CSS variable --drawer-height) and scrolls by itself.
// Opens with the button or a swipe down on the line; closes with the button, a swipe up on the
// line, or a tap outside. The bottom of the line is put in the CSS variable --top-bar, so other
// panels can start below it.

import { useCallback, useRef, type ReactNode } from 'react'

/** How far (CSS pixels) a finger must slide to count as a swipe: down, and up (the line is at the screen's edge, so there's little room). */
const SWIPE_DOWN = 24
const SWIPE_UP = 12

export function Drawer({ open, setOpen, line, note, onBar, children }: {
  open: boolean
  setOpen: (open: boolean) => void
  /** What's in the line, after the menu button. */
  line: ReactNode
  /** Something to say under the line while it's closed (e.g. saving failed). */
  note?: ReactNode
  /** Told where the line ends, in CSS pixels from the top of the screen (0: the drawer is gone). */
  onBar?: (bottom: number) => void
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
  const from = useRef<{ x: number; y: number } | null>(null)
  // (A swipe that ends on a button doesn't press it too.)
  const swiped = useRef(false)
  const swipe = (e: React.PointerEvent) => {
    if (!from.current) return
    const down = e.clientY - from.current.y
    if ((down > 0 ? down < SWIPE_DOWN : -down < SWIPE_UP) || Math.abs(down) < Math.abs(e.clientX - from.current.x)) return
    from.current = null
    swiped.current = true
    setOpen(down > 0)
  }
  const letGo = () => (from.current = null)
  return (
    <>
      {open && <div className="drawer-outside" onClick={() => setOpen(false)} />}
      <div className={`drawer${open ? ' open' : ''}`}>
        <div
          className="drawer-line"
          ref={watch}
          onPointerDown={(e) => {
            from.current = { x: e.clientX, y: e.clientY }
            swiped.current = false
          }}
          onClickCapture={(e) => swiped.current && e.stopPropagation()}
          onPointerMove={swipe}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          <button className="drawer-button" aria-label={open ? 'Close the menu' : 'Open the menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span /><span /><span />
          </button>
          {line}
        </div>
        {open ? <div className="drawer-inside">{children}</div> : note && <div className="drawer-note">{note}</div>}
      </div>
    </>
  )
}
