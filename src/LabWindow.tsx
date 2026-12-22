// The Research Lab's window: make chips, and fit them into building types' slots.
//
// Fitting chips works with a mouse or a finger:
//   drag a chip from the store onto a slot (or from a slot back to the store, or to another slot)
//   or tap a chip in the store, then tap a slot
//   double-tap (or double-click) a fitted chip to take it out

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BuildingType } from './game/config'
import type { ChipView, Game, LabHud } from './game/Game'
import { clock } from './format'
import { Price } from './Price'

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

export function LabWindow({ lab, game }: { lab: LabHud; game: Game | null }) {
  // The chip picked in the store, waiting to be put in a slot.
  const [picked, setPicked] = useState<number | null>(null)
  const pickedChip = lab.store.find((c) => c.id === picked)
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

  const tapSlot = (type: BuildingType, slot: number, chip: ChipView | null) => {
    if (justDropped.current) return
    const key = `${type}:${slot}`
    const now = performance.now()
    const double = lastTap.current.key === key && now - lastTap.current.time < DOUBLE_TAP_MS
    lastTap.current = { key, time: double ? 0 : now }
    if (pickedChip) {
      game?.socket(pickedChip.id, type, slot)
      setPicked(null)
    } else if (chip && double) {
      game?.unsocket(type, slot)
    }
  }

  return (
    <div className="panel lab">
      <div className="lab-head">
        <span className="title">Research Laboratory</span>
        <button onClick={() => game?.toggleLab(false)}>
          Close<span className="key"> (L)</span>
        </button>
      </div>
      {!lab.works && <div className="problem">The lab is overgrown by slime: research has stopped.</div>}

      <h3>Research</h3>
      {lab.research ? (
        <div className="researching">
          <ChipIcon icon={lab.research.icon} />
          <div>
            {lab.research.tech ? 'Researching' : 'Making a'} {lab.research.name}: {clock(lab.research.left)} left
            <div className="bar">
              <div style={{ width: `${100 * (1 - lab.research.left / lab.research.total)}%` }} />
            </div>
          </div>
        </div>
      ) : (
        <div className="dim">Pick a chip to make. The lab makes one at a time.</div>
      )}
      <div className="row">
        {lab.options.map((o) => (
          <button
            key={o.kind}
            className="chip-button"
            disabled={!o.affordable || !!lab.research || !lab.works}
            onClick={() => game?.research(o.kind)}
          >
            <ChipIcon icon={o.icon} />
            <div>
              <div className="title">{o.name}</div>
              <div className="dim">{o.effect}</div>
              <div className="dim">{clock(o.time)}</div>
              <Price price={o.price} />
            </div>
          </button>
        ))}
      </div>

      {lab.techs.length > 0 && (
        <>
          <h3>Technologies</h3>
          <div className="dim">Researched once, to unlock something new.</div>
          <div className="row">
            {lab.techs.map((t) => (
              <button
                key={t.kind}
                className="chip-button"
                disabled={!t.affordable || !!lab.research || !lab.works}
                onClick={() => game?.researchTech(t.kind)}
              >
                <ChipIcon icon={t.icon} />
                <div>
                  <div className="title">{t.name}</div>
                  <div className="dim">{t.effect}</div>
                  <div className="dim">{clock(t.time)}</div>
                  <Price price={t.price} />
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <h3>Chips in store</h3>
      {/* The store is also where a fitted chip can be dragged back to. */}
      <div data-drop="store" className={`store ${over === 'store' && drag?.source.from === 'slot' ? 'drop-here' : ''}`}>
        {lab.store.length === 0 ? (
          <div className="dim">None yet.</div>
        ) : (
          <div className="row">
            {lab.store.map((c) => (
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
                  <div className="title">{c.name}</div>
                  <div className="dim">{c.effect}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <h3>Building chip slots</h3>
      <div className="dim">
        {pickedChip
          ? `Tap a slot to fit the ${pickedChip.name}. It affects every building of that type.`
          : 'Drag a chip onto a slot, or tap a chip and then a slot. Double-tap a fitted chip (or drag it back to the store) to take it out.'}
      </div>
      <div className="slots">
        {lab.slots.map((t) => (
          <div key={t.type} className="slot-row">
            <span className="slot-name">{t.name}</span>
            {t.slots.map((c, i) => {
              const target = `slot:${t.type}:${i}`
              return (
                <button
                  key={i}
                  data-drop={target}
                  className={`slot ${c ? 'draggable' : ''} ${over === target ? 'drop-here' : ''}`}
                  onPointerDown={(e) => c && startDrag(e, { from: 'slot', type: t.type, slot: i }, c)}
                  onClick={() => tapSlot(t.type, i, c)}
                >
                  {c ? <SlotChip chip={c} /> : <span className="dim">Empty slot</span>}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="dim small">More slots will unlock through achievements.</div>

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

function SlotChip({ chip }: { chip: ChipView }) {
  return (
    <span className="slot-chip">
      <ChipIcon icon={chip.icon} small />
      {chip.name}: {chip.effect}
    </span>
  )
}

function ChipIcon({ icon, small = false }: { icon: string; small?: boolean }) {
  return icon ? <img className={small ? 'chip-icon small' : 'chip-icon'} src={icon} alt="" draggable={false} /> : null
}
