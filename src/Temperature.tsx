// The planet's average temperature under the resources (click: Thermal View on or off), its
// tooltip with the colour scale, and the temperature beside the cursor in Thermal View.

import { useEffect, useRef, useState } from 'react'
import type { Game, Hud } from './game/Game'
import { CONFIG } from './game/config'
import { thermalColour } from './game/thermal'

/** On touch screens, the tooltip opened by a tap closes by itself after this long. */
const TOUCH_TIP_MS = 8000
/** How often the temperature beside a still cursor is read again (the planet turns under it). */
const LOCAL_EVERY_MS = 250

/** A temperature as text: whole degrees, with a minus sign below freezing. */
function degrees(d: number) {
  const r = Math.round(d)
  return `${r < 0 ? '−' : ''}${Math.abs(r)}°`
}

export function Temperature({ reading, toggle }: { reading: Hud['temperature']; toggle: () => void }) {
  // Shown while pointed at with a mouse, or for a while after a tap.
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

  return (
    <>
      <div
        className={`panel temperature${reading.thermal ? ' on' : ''}`}
        onClick={toggle}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setTip('mouse')}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setTip(null)}
        onPointerDown={(e) => e.pointerType !== 'mouse' && setTip('touch')}
      >
        <img className="res-icon" src={reading.icon} alt="Planet average temperature" />
        <span>{degrees(reading.planet)}</span>
      </div>
      {tip && <TemperatureTip thermal={reading.thermal} />}
    </>
  )
}

function TemperatureTip({ thermal }: { thermal: boolean }) {
  const tiles = (2 * CONFIG.ui.temperature.around + 1) ** 2
  const { gradient, labels } = scale()
  return (
    <div className="temp-tip">
      <div className="title">Planet average temperature</div>
      <div>
        Click to {thermal ? 'hide' : 'show'} Thermal View: the planet coloured by temperature.
        <span className="help-mouse-block"> While it's on, hover over the planet to see the local temperature (the average of the {tiles} tiles around the cursor).</span>
      </div>
      <div>
        <div className="temp-scale" style={{ background: gradient }} />
        <div className="temp-labels">
          {labels.map((l) => <span key={l.degrees} style={{ left: `${l.at * 100}%` }}>{degrees(l.degrees)}</span>)}
        </div>
      </div>
      <div className="dim">Ice grows below 0° and melts above it.</div>
    </div>
  )
}

/** Thermal View's colours from coldest to hottest as a smooth CSS gradient, and the temperatures to write under it. */
function scale() {
  const a = CONFIG.thermal.anchors
  const from = a.coldest.degrees
  const span = Math.max(1, a.hottest.degrees - from)
  const steps = 40
  const stops = Array.from({ length: steps + 1 }, (_, i) => `rgb(${thermalColour(from + (span * i) / steps).join(' ')})`)
  // The most important first; one that would crowd those already there is left out.
  const labels: { degrees: number; at: number }[] = []
  for (const { degrees } of [a.coldest, a.hottest, a.freezing, a.hot, a.warm, a.mild]) {
    const at = (degrees - from) / span
    if (labels.every((l) => Math.abs(l.at - at) > 0.11)) labels.push({ degrees, at })
  }
  labels.sort((x, y) => x.at - y.at)
  return { gradient: `linear-gradient(90deg, ${stops.join(', ')})`, labels }
}

/** In Thermal View: the temperature around the mouse, floating just left of it (right of it at the screen's left edge). Mouse only. */
export function LocalTemperature({ game }: { game: Game | null }) {
  const box = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  useEffect(() => {
    // (Nothing to show until the mouse moves: where it is isn't known before that.)
    let moved = false
    const read = () => {
      if (!moved) return
      const t = game?.localTemperature() ?? null
      setText(t === null ? '' : degrees(t))
    }
    // ('mousemove', not 'pointermove': by then the game knows the mouse's new place.)
    const move = (e: MouseEvent) => {
      moved = true
      const el = box.current
      if (el) {
        const right = e.clientX < el.offsetWidth + 20
        el.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(${right ? '1rem' : 'calc(-100% - 0.75rem)'}, -50%)`
      }
      read()
    }
    window.addEventListener('mousemove', move)
    const timer = setInterval(read, LOCAL_EVERY_MS)
    return () => {
      window.removeEventListener('mousemove', move)
      clearInterval(timer)
    }
  }, [game])
  // (Always there, so it's already at the mouse when there's something to show.)
  return <div ref={box} className="local-temp" style={{ visibility: text ? undefined : 'hidden' }}>{text}</div>
}
