// The boot console: while the planet loads in on the globe, cyan text types itself out like a
// computer console (connecting to the satellite, telemetry, the field station's buildings, real stats).
// When the load-in is done it folds to one line, greets the commander, and closes.
// Timings: CONFIG.bootConsole. Words: src/game/bootText.ts. It never takes clicks.

import { useEffect, useRef, useState } from 'react'
import type { BootReport } from './game/Game'
import { CONFIG, PLANET_NAME } from './game/config'
import { BUILDING_NOTES, FIRST_WELCOME_MESSAGES, NO_STATION_SCAN, STATUS_LINES, WELCOME_MESSAGES } from './game/bootText'
import { fmt } from './format'

/** One line: its text, and for some a number that spins up to `to` (shown after the text). */
interface Line {
  text: string
  spin?: { to: number; decimals: number; unit: string }
  /** Something's wrong: shown in orange. */
  warn?: boolean
}

/** Long times as 2H 05M, short ones as 4M 05S. */
function duration(seconds: number) {
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}H ${String(m).padStart(2, '0')}M` : `${m}M ${String(s % 60).padStart(2, '0')}S`
}

const HOW: Record<string, string> = { overrun: 'OVERRUN', ended: 'ENDED', update: 'UPDATED', lost: 'CC LOST' }

/** Statistics on one line. Where it's too long for the console it wraps between them, never inside one. */
const stats = (...parts: string[]) => parts.map((p) => p.replace(/ /g, '\u00a0')).join(' / ')

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

/** A new player: no expedition yet, now or before. */
const isFirst = (r: BootReport) => !r.underway && r.total.expeditions === 0

/** The lines to type out, from the real numbers. */
function script(r: BootReport): Line[] {
  const notes = (r.underway ? [...r.kinds] : [])
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)
    .map((k) => ({ text: `${pick(BUILDING_NOTES[k])} ... OK` }))
  const last = r.lastExpedition
  return [
    { text: `Recovery OS ${r.version} - cold boot` },
    { text: 'Core memory check', spin: { to: 100, decimals: 0, unit: '%' } },
    { text: 'Loading orbital drivers ... OK' },
    { text: 'Acquiring satellite carrier ... locked' },
    { text: 'Handshake with Recovery Orbiter ... OK' },
    { text: 'Receiving sensor data', spin: { to: 100, decimals: 0, unit: '%' } },
    { text: 'Orbit stable / attitude nominal' },
    { text: r.underway ? `Surface scan: ${r.structures} structure${r.structures === 1 ? '' : 's'} online` : NO_STATION_SCAN },
    ...notes,
    { text: 'Ice coverage:', spin: { to: r.ice * 100, decimals: 1, unit: '%' } },
    { text: 'Land coverage:', spin: { to: r.land * 100, decimals: 1, unit: '%' } },
    { text: 'Water coverage:', spin: { to: r.water * 100, decimals: 1, unit: '%' } },
    { text: 'Downloading xenocontamination report', spin: { to: 100, decimals: 0, unit: '%' } },
    { text: 'Xenocontamination of surface:', spin: { to: r.slime * 100, decimals: 1, unit: '%' } },
    {
      text: last
        ? stats(`Last expedition: ${duration(last.time)}`, `${fmt(last.built)} built`, `${fmt(last.gathered)} gathered`, HOW[last.how] ?? 'ENDED')
        : 'Last expedition: no record',
    },
    { text: stats(`Restoration Program: ${PLANET_NAME}`, `${r.total.expeditions} expedition${r.total.expeditions === 1 ? '' : 's'}`) },
    {
      text: stats(`Program total: ${duration(r.total.time)} played`, `${fmt(r.total.built)} built`, `${fmt(r.total.gathered)} gathered`),
    },
    !r.underway
      ? { text: isFirst(r) ? STATUS_LINES.first : STATUS_LINES.noStation }
      : r.offline > 0
        ? { text: STATUS_LINES.offline(r.offline), warn: true }
        : r.slimeNear
          ? { text: STATUS_LINES.slime, warn: true }
          : { text: STATUS_LINES.well },
  ]
}

/** A jumpy number on its way to `to`, at `p` (0 to 1) of its spin; `seed` keeps each frame's jitter steady. */
function spinning(to: number, p: number, seed: number) {
  if (p >= 1) return to
  const noise = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1
  return Math.min(to, Math.max(0, to * (p + (noise - 0.5) * 0.3)))
}

export function BootConsole({ report, done, onClose }: { report: () => BootReport | null; done: boolean; onClose: () => void }) {
  const cfg = CONFIG.bootConsole
  const [t, setT] = useState(0)
  const [lines, setLines] = useState<Line[] | null>(null)
  // When it started folding (seconds since it opened), and the welcome it shows.
  const [fold, setFold] = useState<{ at: number; text: string } | null>(null)
  const doneNow = useRef(done)
  const closeNow = useRef(onClose)
  useEffect(() => {
    doneNow.current = done
    closeNow.current = onClose
  }, [done, onClose])

  useEffect(() => {
    const start = performance.now()
    let made = false
    let welcomes = WELCOME_MESSAGES
    let foldAt: number | null = null
    const id = setInterval(() => {
      const now = (performance.now() - start) / 1000
      setT(now)
      if (!made) {
        const r = report()
        if (r) {
          made = true
          setLines(script(r))
          if (isFirst(r)) welcomes = FIRST_WELCOME_MESSAGES
        }
      }
      if (foldAt === null && doneNow.current) {
        foldAt = now
        setFold({ at: now, text: pick(welcomes) })
      }
      if (foldAt !== null && now - foldAt > cfg.fold + cfg.welcome) closeNow.current()
    }, 50)
    return () => clearInterval(id)
  }, [report, cfg])

  if (!lines) return null
  // The lines are spread over the planet's load-in.
  const rv = CONFIG.globe.reveal
  const span = Math.max(1, rv.blackSeconds + rv.paintSeconds + rv.clearSeconds - cfg.endEarly)
  const gap = span / lines.length
  const shown = lines.map((l, i) => ({ l, at: i * gap })).filter((x) => x.at <= t)
  const text = (l: Line, at: number, i: number) => {
    if (!l.spin) return l.text
    const p = Math.min(1, (t - at) / Math.min(1.2, gap * 0.9))
    const v = spinning(l.spin.to, p, Math.floor(t * 20) + i)
    return `${l.text} ${v.toFixed(l.spin.decimals)}${l.spin.unit}`
  }
  const fading = fold !== null && t - fold.at > cfg.fold + cfg.welcome - 0.4

  return (
    <ConsoleView
      folded={fold?.text ?? null}
      fading={fading}
      lines={shown.slice(-cfg.shown).map(({ l, at }, i) => ({ key: at, text: text(l, at, i), warn: l.warn }))}
    />
  )
}

/** The console itself: its last lines (or, `folded`, one line on its own), with a blinking cursor at the end. */
export function ConsoleView({ folded, fading, lines }: { folded: string | null; fading: boolean; lines: { key: number; text: string; warn?: boolean }[] }) {
  const cfg = CONFIG.bootConsole
  return (
    <div
      className={`boot-console${folded !== null ? ' folded' : ''}${fading ? ' fading' : ''}`}
      style={{ ['--boot-lines' as string]: cfg.shown, ['--boot-fold' as string]: `${cfg.fold}s` }}
      aria-live="polite"
    >
      {folded !== null ? (
        <div className="boot-line">
          {folded}
          <span className="boot-cursor" />
        </div>
      ) : (
        lines.map((l, i) => (
          <div className={`boot-line${l.warn ? ' warn' : ''}`} key={l.key}>
            {l.text}
            {i === lines.length - 1 && <span className="boot-cursor" />}
          </div>
        ))
      )}
    </div>
  )
}
