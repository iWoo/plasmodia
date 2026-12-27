// The chips window (opened by selecting the Command Center, the lab's "Install or modify
// chips" button, or C): fit the lab's chips into building types' slots.
//
// Fitting chips works with a mouse or a finger:
//   drag a chip from the store onto a slot (or from a slot back to the store, or to another slot)
//   or tap a chip in the store, then tap a slot
//   double-tap (or double-click) a fitted chip to take it out
// Pointing at a slot (or tapping it once) shows what's in it, or how a dark slot opens.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BuildingType } from './game/config'
import type { ChipView, ChipsHud, Game } from './game/Game'
import { t } from './lang/text'
import { buildingName, chipEffect, chipName, lockText } from './names'

/** Where a chip is dragged from. */
type Source = { from: 'store' } | { from: 'slot'; type: BuildingType; slot: number }

interface Drag {
  source: Source
  chip: ChipView
  /** Where the press started, and where the finger or mouse is now (CSS pixels). */
  startX: number
  startY: number
  x: number
  y: number
  /** It has moved far enough to be a drag rather than a tap. */
  moving: boolean
  /** The drop target under it: "store", "slot:mine:0", or null. */
  over: string | null
}

/** How far (CSS pixels) a press must move to become a drag. */
const DRAG_DISTANCE = 8
/** Two taps closer together than this (milliseconds) are a double-tap. */
const DOUBLE_TAP_MS = 400

export function ChipsWindow({ chips, game }: { chips: ChipsHud; game: Game | null }) {
  // The chip picked in the store, waiting to be put in a slot.
  const [picked, setPicked] = useState<number | null>(null)
  const pickedChip = chips.store.find((c) => c.id === picked)
  const [drag, setDragState] = useState<Drag | null>(null)
  // The same drag, readable straight away inside event handlers.
  const dragRef = useRef<Drag | null>(null)
  const setDrag = (d: Drag | null) => {
    dragRef.current = d
    setDragState(d)
  }
  // A drag just ended: ignore the click the browser may send straight after it.
  const justDropped = useRef(false)
  // The last tap on a slot, to spot double-taps.
  const lastTap = useRef({ key: '', time: 0 })
  // The slot whose tooltip shows (pointed at, or tapped once), and where (CSS pixels, its middle-top).
  const [tip, setTip] = useState<{ key: string; x: number; y: number } | null>(null)
  const showTip = (key: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    setTip({ key, x: r.left + r.width / 2, y: r.top })
  }
  const startDrag = (e: React.PointerEvent, source: Source, chip: ChipView) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    setDrag({ source, chip, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moving: false, over: null })
  }

  // While a press is held, follow it over the whole page and drop where it's let go.
  const dragging = drag !== null
  useEffect(() => {
    if (!dragging) return
    const move = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      const moving = d.moving || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_DISTANCE
      const target = moving ? document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]') : null
      setDrag({ ...d, x: e.clientX, y: e.clientY, moving, over: target?.dataset.drop ?? null })
    }
    const up = () => {
      const d = dragRef.current
      if (d?.moving) {
        drop(game, d)
        justDropped.current = true
        setTimeout(() => (justDropped.current = false), 0)
        setPicked(null)
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [dragging, game])

  const over = drag?.moving ? drag.over : null

  const tapSlot = (e: React.MouseEvent<HTMLElement>, type: BuildingType, slot: number, chip: ChipView | null, locked: boolean) => {
    if (justDropped.current) return
    const key = `${type}:${slot}`
    const now = performance.now()
    const double = lastTap.current.key === key && now - lastTap.current.time < DOUBLE_TAP_MS
    lastTap.current = { key, time: double ? 0 : now }
    if (pickedChip && !locked) {
      game?.socket(pickedChip.id, type, slot)
      setPicked(null)
    } else if (chip && double) {
      game?.unsocket(type, slot)
      setTip(null)
    } else if (tip?.key === key) setTip(null)
    else showTip(key, e.currentTarget)
  }

  // The tooltip's words.
  const tipText = (() => {
    if (!tip) return null
    const [type, n] = tip.key.split(':')
    const s = chips.slots.find((row) => row.type === type)?.slots[Number(n)]
    if (!s) return null
    if (s.locked) return { title: t('chips.locked'), text: lockText(s.locked, type as BuildingType, s.made) }
    if (s.chip) return { title: chipName(s.chip.kind), text: effectOf(s.chip) }
    return { title: t('chips.empty'), text: pickedChip ? t('chips.tapToFit', { chip: chipName(pickedChip.kind) }) : t('chips.emptyHint') }
  })()

  return (
    <div className="panel lab chips-window">
      <div className="lab-head">
        <span className="title">{t('chips.title')}</span>
        <button onClick={() => game?.toggleChips(false)}>
          {t('common.close')}<span className="key"> (C)</span>
        </button>
      </div>

      <h3>{t('chips.store')}</h3>
      {/* The store is also where a fitted chip can be dragged back to. */}
      <div data-drop="store" className={`store ${over === 'store' && drag?.source.from === 'slot' ? 'drop-here' : ''}`}>
        {chips.store.length === 0 ? (
          <div className="dim">{t('chips.none')}</div>
        ) : (
          <div className="row">
            {chips.store.map((c) => (
              <button
                key={c.id}
                className={`chip-button draggable ${c.id === picked ? 'active' : ''}`}
                onPointerDown={(e) => startDrag(e, { from: 'store' }, c)}
                onClick={() => {
                  if (!justDropped.current) setPicked(c.id === picked ? null : c.id)
                }}
              >
                <ChipIcon icon={c.icon} />
                <div>
                  <div className="title">{chipName(c.kind)}</div>
                  <div className="dim">{effectOf(c)}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <h3>{t('chips.slots')}</h3>
      <div className="dim">
        {pickedChip
          ? t('chips.tapSlot', { chip: chipName(pickedChip.kind) })
          : t('chips.howTo')}
      </div>
      <div className="slots">
        {chips.slots.map((row) => (
          <div key={row.type} className="slot-row">
            <span className="slot-name">
              {row.icon && <img className="slot-type-icon" src={row.icon} alt="" draggable={false} />}
              {buildingName(row.type)}
            </span>
            <div className="slot-line">
              {row.slots.map((s, i) => {
                const key = `${row.type}:${i}`
                const target = `slot:${row.type}:${i}`
                const locked = !!s.locked
                return (
                  <button
                    key={i}
                    data-drop={locked ? undefined : target}
                    aria-label={locked ? t('chips.locked') : s.chip ? chipName(s.chip.kind) : t('chips.empty')}
                    className={`slot square ${locked ? 'locked' : ''} ${s.chip ? 'draggable' : ''} ${over === target ? 'drop-here' : ''} ${tip?.key === key ? 'tipped' : ''}`}
                    onPointerDown={(e) => s.chip && startDrag(e, { from: 'slot', type: row.type, slot: i }, s.chip)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && showTip(key, e.currentTarget)}
                    onPointerLeave={(e) => e.pointerType === 'mouse' && tip?.key === key && setTip(null)}
                    onClick={(e) => tapSlot(e, row.type, i, s.chip, locked)}
                  >
                    {s.chip ? <ChipIcon icon={s.chip.icon} /> : locked ? <span className="slot-lock" /> : null}
                    {/* How far a chip that charges up is toward its next step, or a locked slot toward opening. */}
                    <ChipClock share={s.chip ? s.chip.charge : s.progress} />
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* The slot's tooltip, drawn straight onto the page (so the window doesn't clip it). */}
      {tip &&
        tipText &&
        createPortal(
          <div key={tip.key} ref={keepOnScreen} className="slot-tip" style={{ left: tip.x, top: tip.y }}>
            <div className="title">{tipText.title}</div>
            <div>{tipText.text}</div>
          </div>,
          document.body,
        )}

      {/* The chip following the finger or mouse while dragging. It's drawn straight onto the page:
          inside this window it would be placed relative to the window, not the screen. */}
      {drag?.moving &&
        createPortal(
          <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
            <ChipIcon icon={drag.chip.icon} />
          </div>,
          document.body,
        )}
    </div>
  )
}

/** Moves a tooltip sideways if it would run off the screen's edge. */
function keepOnScreen(tip: HTMLElement | null) {
  if (!tip) return
  tip.style.marginLeft = ''
  const { left, right } = tip.getBoundingClientRect()
  const gap = 8
  const move = Math.max(gap - left, Math.min(0, document.documentElement.clientWidth - gap - right))
  if (move) tip.style.marginLeft = `${move}px`
}

/** What a chip does where it is. */
const effectOf = (chip: ChipView) => chipEffect(chip.kind, chip.strength, chip.learned)

/** Carries out a finished drag, depending on where it started and where it was let go. */
function drop(game: Game | null, d: Drag) {
  if (!game || !d.over) return
  const [kind, type, slot] = d.over.split(':')
  if (kind === 'store') {
    if (d.source.from === 'slot') game.unsocket(d.source.type, d.source.slot)
    return
  }
  const to = { type: type as BuildingType, slot: Number(slot) }
  if (d.source.from === 'slot') {
    if (d.source.type === to.type && d.source.slot === to.slot) return
    // Slot to slot: take it out (into the store), then fit it in the new slot.
    game.unsocket(d.source.type, d.source.slot)
  }
  game.socket(d.chip.id, to.type, to.slot)
}

/** A pie that fills clockwise from the top (nothing at 0). */
function ChipClock({ share }: { share: number | null }) {
  return share ? <span className="chip-clock" style={{ '--share': `${share * 100}%` } as React.CSSProperties} /> : null
}

function ChipIcon({ icon }: { icon: string }) {
  return icon ? <img className="chip-icon" src={icon} alt="" draggable={false} /> : null
}
