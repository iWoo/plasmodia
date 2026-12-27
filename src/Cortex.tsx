// The Cortex: the orbiter's column for fitting chips (opened by selecting the Command Center, the lab's "Install or
// modify chips" button, an announcement, or C). It has a side for every building type that takes chips.
//
// Turning it: slide, flick or tap the small buildings under it, swipe the column itself, or use the arrows (cortexTurn.ts).
// Fitting chips works with a mouse or a finger:
//   drag a chip from the store onto a slot (or from a slot to another slot, or off the board to take it out)
//   or tap a chip in the store, then tap a slot
//   double-tap (or double-click) a fitted chip to take it out
// The line at the bottom says what's in a slot, or how a dark slot opens.
//
// Everything that moves is moved directly (through refs), so React only redraws when something really changes.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ACROSS, CELL, PITCH, drawBay, drawLines, drawSparks, drawWindow, linesSize } from './cortexArt'
import { Turner } from './cortexTurn'
import { percent } from './format'
import type { ChipView, ChipsHud, Game } from './game/Game'
import type { BuildingType } from './game/config'
import { CHIP_TOTALS } from './game/world'
import { t } from './lang/text'
import { buildingName, chipEffect, chipName, lockText } from './names'

type Side = ChipsHud['slots'][number]
interface Drag {
  chip: ChipView
  /** The slot it comes from (null: the store). */
  from: { type: BuildingType; slot: number } | null
}
/** What the line at the bottom is about. */
type About = { slot: number } | { chip: number } | null

/** Whether the store is a column (phones held sideways: index.css) instead of a row. */
const isColumn = (strip: HTMLElement) => getComputedStyle(strip).flexDirection === 'column'

/** How far (screen points) a press must move to become a drag. */
const DRAG_DISTANCE = 8
/** Two taps closer together than this (milliseconds) are a double-tap. */
const DOUBLE_TAP_MS = 400
/** A board's width and the space above it, and its height over the first row of slots (as in index.css). */
const BOARD = 320
const ABOVE = 22
const HEAD = 207

export function Cortex({ chips, game }: { chips: ChipsHud; game: Game | null }) {
  const sides = chips.slots
  const count = sides.length
  const [front, setFront] = useState(() => Math.max(0, sides.findIndex((s) => s.type === chips.at)))
  const [picked, setPicked] = useState<number | null>(null)
  const [about, setAbout] = useState<About>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const pickedChip = chips.store.find((c) => c.id === picked)
  const side = sides[front]

  // ---------- Turning ----------

  const turner = useRef<Turner | null>(null)
  const column = useRef<HTMLDivElement>(null)
  const small = useRef<HTMLDivElement>(null)
  // (Where it stands when the window opens; later the turner knows.)
  const [opening] = useState(front)
  useLayoutEffect(() => {
    const step = 360 / count
    const depth = BOARD / 2 / Math.tan(Math.PI / count)
    let shown = opening
    const place = () => {
      const turn = turner.current!
      ;[...column.current!.children].forEach((board, i) => {
        const el = board as HTMLElement
        const away = turn.away(i)
        const degrees = away * step
        const hidden = Math.abs(degrees) > 84
        el.style.visibility = hidden ? 'hidden' : ''
        el.inert = i !== turn.front || !!turn.moving
        if (hidden) return
        el.style.transform = `translateZ(calc(var(--px) * ${-depth})) rotateY(${degrees}deg) translateZ(calc(var(--px) * ${depth}))`
        // What its chips add up to shows only in front. (Going a little too far doesn't hide it.)
        el.style.setProperty('--near', String(Math.min(1, Math.max(0, (0.5 - Math.abs(away)) * 5))))
        // Lit from the front: sides darken as they turn away.
        el.style.setProperty('--shade', String(Math.min(0.8, Math.abs(degrees) / 75)))
      })
      ;[...small.current!.children].forEach((button, i) => {
        const el = button as HTMLElement
        const away = turn.away(i)
        el.style.transform = `translateX(${away * 100}%)`
        el.style.opacity = String(Math.max(0, 1 - 0.32 * Math.abs(away)))
        el.style.visibility = Math.abs(away) > 2.9 ? 'hidden' : ''
      })
      if (turn.front === shown) return
      shown = turn.front
      setFront(shown)
      setAbout(null)
    }
    const turn = (turner.current = new Turner(count, opening, { moved: place, passed: () => game?.cortexSound('turn'), snapped: () => game?.cortexSound('snap') }))
    place()
    return () => turn.destroy()
  }, [count, game, opening])
  // (It opens again where it was left.)
  const type = side.type
  useEffect(() => {
    if (game) game.chipsAt = type
  }, [game, type])

  // A drag just ended: the click the browser may send straight after it means nothing.
  const justDropped = useRef(false)
  const ignoreClick = useCallback(() => {
    justDropped.current = true
    setTimeout(() => (justDropped.current = false), 0)
  }, [])
  /** `sides`: how many of them fit across the thing that's dragged. */
  const grab = (e: React.PointerEvent<HTMLElement>, width: number) => {
    if (e.button === 0) turner.current?.grab(e, width, ignoreClick)
  }
  const turnBy = (by: number) => {
    if (by && !justDropped.current) turner.current?.turnBy(by)
  }

  // ---------- Fitting chips ----------

  const ghost = useRef<HTMLDivElement | null>(null)
  const finger = useRef('')
  const strip = useRef<HTMLDivElement>(null)
  const startDrag = (e: React.PointerEvent, chip: ChipView, from: Drag['from']) => {
    if (e.button !== 0) return
    // (Not the column's: it would turn.)
    e.stopPropagation()
    const id = e.pointerId
    const start = { x: e.clientX, y: e.clientY }
    let moving = false
    let scrolling: number | null = null
    let target: number | null = null
    const slotAt = (m: PointerEvent) => {
      const slot = document.elementFromPoint(m.clientX, m.clientY)?.closest<HTMLElement>('[data-slot]')?.dataset.slot
      return slot === undefined ? null : Number(slot)
    }
    const follow = (m: PointerEvent) => {
      finger.current = `${m.clientX}px ${m.clientY}px`
      if (ghost.current) ghost.current.style.translate = finger.current
    }
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return
      if (scrolling !== null) {
        if (isColumn(strip.current!)) strip.current!.scrollTop = scrolling - (m.clientY - start.y)
        else strip.current!.scrollLeft = scrolling - (m.clientX - start.x)
        return
      }
      if (!moving) {
        const [dx, dy] = [Math.abs(m.clientX - start.x), Math.abs(m.clientY - start.y)]
        if (Math.hypot(dx, dy) < DRAG_DISTANCE) return
        // The mouse, moving along the store, scrolls it. (Fingers do that by themselves: touch-action.)
        if (!from) {
          const column = isColumn(strip.current!)
          if (column ? dy > dx * 1.5 : dx > dy * 1.5) {
            scrolling = column ? strip.current!.scrollTop : strip.current!.scrollLeft
            return
          }
        }
        moving = true
        setPicked(null)
        setDrag({ chip, from })
      }
      follow(m)
      const now = slotAt(m)
      if (now !== target) setOver((target = now))
    }
    const end = (u: PointerEvent) => {
      if (u.pointerId !== id) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      if (scrolling !== null) return ignoreClick()
      if (!moving) return
      ignoreClick()
      setDrag(null)
      setOver(null)
      if (u.type !== 'pointerup' || !game) return
      const at = slotAt(u)
      if (from && at === from.slot) return
      if (at === null) {
        // Dropped away from the slots: taken out.
        if (from) game.unsocket(from.type, from.slot)
      } else if (game.fitChip(chip.id, from, type, at)) setAbout({ slot: at })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  // The last tap on a slot, to spot double-taps.
  const lastTap = useRef({ key: '', time: 0 })
  const tapSlot = (at: Side, slot: number) => {
    if (justDropped.current) return
    const { chip, locked } = at.slots[slot]
    const key = `${at.type}:${slot}`
    const now = performance.now()
    const double = lastTap.current.key === key && now - lastTap.current.time < DOUBLE_TAP_MS
    lastTap.current = { key, time: double ? 0 : now }
    setAbout({ slot })
    if (pickedChip && !locked) {
      game?.fitChip(pickedChip.id, null, at.type, slot)
      setPicked(null)
    } else if (chip && double) game?.unsocket(at.type, slot)
  }
  const tapStore = (chip: ChipView) => {
    if (justDropped.current) return
    setPicked(chip.id === picked ? null : chip.id)
    setAbout(chip.id === picked ? null : { chip: chip.id })
  }

  return (
    <div className="panel lab cortex">
      <div className="cortex-top">
        <Drawing draw={drawWindow} every={250} />
        <div className="cortex-words">
          <div>
            <b>{t('cortex.ship')}</b>
            <span className="title">{t('chips.title')}</span>
          </div>
          <button onClick={() => game?.toggleChips(false)}>
            {t('common.close')}<span className="key"> (C)</span>
          </button>
        </div>
      </div>

      <div className="cortex-stage" style={{ '--tall': HEAD + rowsOf(side) * PITCH + ABOVE * 2 } as React.CSSProperties} onPointerDown={(e) => grab(e, column.current!.children[front].clientWidth * 0.75)}>
        <Drawing draw={drawBay} />
        <div className="cortex-column" ref={column}>
          {sides.map((s, i) => (
            <Board
              key={s.type}
              side={s}
              front={i === front}
              still={() => !!turner.current?.moving}
              fitting={!!pickedChip || !!drag}
              over={i === front ? over : null}
              onTap={(slot) => tapSlot(s, slot)}
              onPoint={(slot) => !pickedChip && setAbout(slot === null ? null : { slot })}
              onDrag={(e, chip, slot) => startDrag(e, chip, { type: s.type, slot })}
            />
          ))}
        </div>
        <div className="cortex-dark" />
      </div>

      <Store store={chips.store} picked={picked} strip={strip} onTap={tapStore} onDrag={(e, chip) => startDrag(e, chip, null)} />

      <div className="cortex-turn">
        <button aria-label={t('cortex.previous')} onClick={() => turnBy(-1)}>◀</button>
        <div
          className="cortex-small"
          role="group"
          aria-label={t('cortex.buildings')}
          onPointerDown={(e) => grab(e, small.current!.children[0].clientWidth)}
          onWheel={(e) => !turner.current?.moving && turnBy(Math.sign(e.deltaY || e.deltaX))}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') turnBy(-1)
            if (e.key === 'ArrowRight') turnBy(1)
          }}
        >
          <div ref={small}>
            {sides.map((s, i) => (
              <button key={s.type} title={buildingName(s.type)} aria-label={buildingName(s.type)} aria-pressed={i === front} onClick={() => turnBy(Math.round(turner.current?.away(i) ?? 0))}>
                {s.icon && <img src={s.icon} alt="" draggable={false} />}
              </button>
            ))}
          </div>
          <i />
        </div>
        <button aria-label={t('cortex.next')} onClick={() => turnBy(1)}>▶</button>
      </div>

      <div className="cortex-says" role="status">
        <Says about={about} side={side} store={chips.store} picked={pickedChip} />
      </div>

      {/* The chip following the finger or mouse. It's drawn straight onto the page: inside this window it
          would be placed relative to the window, not the screen. */}
      {drag &&
        createPortal(
          <div
            className="drag-ghost cortex-ghost"
            ref={(el) => {
              ghost.current = el
              if (el) el.style.translate = finger.current
            }}
          >
            <img className="chip-icon" src={drag.chip.icon} alt="" draggable={false} />
          </div>,
          document.body,
        )}
    </div>
  )
}

const rowsOf = (side: Side) => Math.ceil(side.slots.length / ACROSS)

/** One side of the column: what its chips add up to, the building, and its slots, with circuit lines between them. */
function Board({ side, front, still, fitting, over, onTap, onPoint, onDrag }: {
  side: Side
  front: boolean
  /** Whether it's turning just now (then there are no sparks). */
  still: () => boolean
  /** A chip is picked or dragged: the open slots light up. */
  fitting: boolean
  over: number | null
  onTap: (slot: number) => void
  onPoint: (slot: number | null) => void
  onDrag: (e: React.PointerEvent, chip: ChipView, slot: number) => void
}) {
  const lines = useRef<HTMLCanvasElement>(null)
  const sparks = useRef<HTMLCanvasElement>(null)
  const size = linesSize(rowsOf(side))
  // (As text, so the lines are only drawn again when a chip comes or goes.)
  const fitted = side.slots.map((s) => (s.chip ? '1' : '0')).join('')
  useEffect(() => {
    drawLines(lines.current!, [...fitted].map((c) => c === '1'))
  }, [fitted])
  const turning = useRef(still)
  useEffect(() => {
    turning.current = still
  })
  useEffect(() => {
    if (!front || !fitted.includes('1')) return
    const canvas = sparks.current!
    const on = [...fitted].map((c) => c === '1')
    const id = setInterval(() => drawSparks(canvas, on, performance.now(), turning.current()), 40)
    return () => {
      clearInterval(id)
      drawSparks(canvas, on, 0, true)
    }
  }, [front, fitted])
  const totals = CHIP_TOTALS.filter((k) => side.totals[k])
  const canvas = { ...size, style: { width: `calc(var(--px) * ${size.width * 2})`, height: `calc(var(--px) * ${size.height * 2})` } }
  return (
    <div className="cortex-board">
      <div className="cortex-tally">
        <b>{t('cortex.total.title')}</b>
        {totals.length ? (
          <div>
            {totals.map((k) => {
              const v = side.totals[k]
              return (
                <span key={k}>
                  {t(`cortex.total.${k}`)}
                  <em className={v > 0 === (k !== 'upkeep') ? 'good' : 'bad'}>{`${v > 0 ? '+' : '−'}${percent(Math.round(Math.abs(v) * 100))}`}</em>
                </span>
              )
            })}
          </div>
        ) : t('cortex.total.none')}
      </div>
      <h3>{buildingName(side.type)}</h3>
      <canvas ref={lines} {...canvas} />
      <canvas ref={sparks} {...canvas} />
      {side.icon && <img className="cortex-icon" src={side.icon} alt="" draggable={false} />}
      <div className="cortex-slots">
        {side.slots.map((s, i) => (
          <button
            key={i}
            data-slot={front && !s.locked ? i : undefined}
            aria-label={s.locked ? t('chips.locked') : s.chip ? chipName(s.chip.kind) : t('chips.empty')}
            className={`cortex-slot${s.locked ? ' locked' : ''}${s.chip ? ' fitted' : ''}${fitting ? (s.locked ? ' nofit' : ' fits') : ''}${over === i ? ' over' : ''}`}
            style={{ left: `calc(var(--px) * ${(i % ACROSS) * PITCH})`, top: `calc(var(--px) * ${Math.floor(i / ACROSS) * PITCH})`, width: `calc(var(--px) * ${CELL})`, height: `calc(var(--px) * ${CELL})` }}
            onPointerDown={(e) => s.chip && onDrag(e, s.chip, i)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && !e.buttons && onPoint(i)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && !e.buttons && onPoint(null)}
            onClick={() => onTap(i)}
          >
            {s.chip ? s.chip.icon && <img src={s.chip.icon} alt="" draggable={false} /> : s.locked ? <span className="slot-lock" /> : null}
            {/* How far a chip that charges up is toward its next step, or a locked slot toward opening. */}
            <ChipClock share={s.chip ? s.chip.charge : s.progress} />
          </button>
        ))}
      </div>
      <div className="cortex-shade" />
    </div>
  )
}

/** The chips that aren't fitted: one row (or column), however many. An arrow shows at each end while there's more that way. */
function Store({ store, picked, strip, onTap, onDrag }: { store: ChipView[]; picked: number | null; strip: React.RefObject<HTMLDivElement | null>; onTap: (chip: ChipView) => void; onDrag: (e: React.PointerEvent, chip: ChipView) => void }) {
  const [more, setMore] = useState({ before: false, after: false })
  const look = useCallback(() => {
    const el = strip.current
    if (!el) return
    const [at, end] = isColumn(el) ? [el.scrollTop, el.scrollHeight - el.clientHeight] : [el.scrollLeft, el.scrollWidth - el.clientWidth]
    const before = at > 2
    const after = at < end - 2
    setMore((was) => (was.before === before && was.after === after ? was : { before, after }))
  }, [strip])
  useLayoutEffect(look, [look, store.length])
  useEffect(() => {
    window.addEventListener('resize', look)
    return () => window.removeEventListener('resize', look)
  }, [look])
  const scroll = (way: number) => {
    const el = strip.current
    if (el) el.scrollBy({ [isColumn(el) ? 'top' : 'left']: way * (isColumn(el) ? el.clientHeight : el.clientWidth) * 0.7, behavior: 'smooth' })
  }
  return (
    <>
      <div className="cortex-store-name dim">{t('cortex.store', { count: store.length })}</div>
      <div className="cortex-store">
        {store.length === 0 ? (
          <div className="dim cortex-none">{t('chips.none')}</div>
        ) : (
          <div
            ref={strip}
            className={`cortex-strip${more.before ? ' more-before' : ''}${more.after ? ' more-after' : ''}`}
            onScroll={look}
            onWheel={(e) => {
              if (!isColumn(e.currentTarget) && Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
            }}
          >
            {store.map((c) => (
              <button key={c.id} className={c.id === picked ? 'active' : ''} aria-label={chipName(c.kind)} onPointerDown={(e) => onDrag(e, c)} onClick={() => onTap(c)}>
                {c.icon && <img src={c.icon} alt="" draggable={false} />}
              </button>
            ))}
          </div>
        )}
        {more.before && <button className="before" aria-label={t('cortex.earlier')} onClick={() => scroll(-1)}><span>‹</span></button>}
        {more.after && <button className="after" aria-label={t('cortex.more')} onClick={() => scroll(1)}><span>›</span></button>}
      </div>
    </>
  )
}

/** The line at the bottom. */
function Says({ about, side, store, picked }: { about: About; side: Side; store: ChipView[]; picked: ChipView | undefined }) {
  const say = (title: string, text: string) => <><b>{title}</b><br />{text}</>
  if (about && 'chip' in about) {
    const chip = store.find((c) => c.id === about.chip)
    if (chip) return <>{say(chipName(chip.kind), chipEffect(chip.kind, chip.strength))}</>
  } else if (about) {
    const s = side.slots[about.slot]
    if (s?.locked) return say(t('chips.locked'), lockText(s.locked, side.type, s.made))
    if (s?.chip) return say(chipName(s.chip.kind), chipEffect(s.chip.kind, s.chip.strength, s.chip.learned))
    if (s) return say(t('chips.empty'), t('chips.emptyHint'))
  }
  return picked ? t('chips.tapSlot', { chip: chipName(picked.kind) }) : t('chips.howTo')
}

/** A canvas as big as what it's in (two screen points a pixel), drawn again when that changes, or every so often (milliseconds). */
function Drawing({ draw, every }: { draw: (canvas: HTMLCanvasElement, seconds: number) => void; every?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const again = () => draw(canvas, performance.now() / 1000)
    const size = new ResizeObserver(() => {
      canvas.width = Math.ceil(canvas.clientWidth / 2)
      canvas.height = Math.ceil(canvas.clientHeight / 2)
      again()
    })
    size.observe(canvas)
    const id = every ? setInterval(again, every) : 0
    return () => {
      size.disconnect()
      clearInterval(id)
    }
  }, [draw, every])
  return <canvas ref={ref} />
}

/** A pie that fills clockwise from the top (nothing at 0). */
function ChipClock({ share }: { share: number | null }) {
  return share ? <span className="chip-clock" style={{ '--share': `${share * 100}%` } as React.CSSProperties} /> : null
}
