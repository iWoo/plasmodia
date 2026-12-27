// The boot console: while the planet loads in on the globe, cyan text types itself out like a
// computer console (connecting to the satellite, telemetry, the field station's buildings, real stats).
// The expeditions' numbers decode out of noise, like in the tally. When the load-in is done it folds to one line, greets the commander, and closes.
// Timings: CONFIG.bootConsole. Words: src/game/bootText.ts. It never takes clicks.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BootReport } from './game/Game'
import { CONFIG, PLANET_NAME } from './game/config'
import { BUILDING_NOTES, FIRST_WELCOME_MESSAGES, NO_STATION_SCAN, STATUS_LINES, WELCOME_MESSAGES } from './game/bootText'
import { fmt, longTime } from './format'
import { noiseAt } from './tally'
import type { Signal } from './game/sounds'

/** One line: its text, and for some a number that spins up to `to` (shown after the text). */
interface Line {
  text: string
  /** Statistics, instead of the text. */
  stats?: Piece[][]
  spin?: { to: number; decimals: number; unit: string }
  /** Something's wrong: shown in orange. */
  warn?: boolean
}

const HOW: Record<string, string> = { overrun: 'OVERRUN', ended: 'ENDED', update: 'UPDATED', lost: 'CC LOST' }

/** Part of a statistic: words, or data that decodes out of noise. */
type Piece = string | { data: string }
const data = (text: string): Piece => ({ data: text })
/** A long time: its numbers are data, its d, h and m aren't. */
const timeData = (seconds: number): Piece[] => longTime(seconds).split(/(\d+)/).filter(Boolean).map((p) => (/\d/.test(p) ? data(p) : p))

/** A line of statistics, `t` seconds after it appeared. Where it's too long for the console it wraps between them, never inside one. */
function Stats({ stats, t, row }: { stats: Piece[][]; t: number; row: number }) {
  const { wait, digit } = CONFIG.bootConsole.decode
  let n = 0
  const show = (p: Piece) =>
    typeof p === 'string' ? p : [...p.data].map((letter) => {
      const i = n++
      return letter === ' ' || t >= wait + i * digit ? letter : noiseAt(t, row, i)
    }).join('')
  return stats.map((pieces, i) => (
    <span key={i}>{i > 0 && ' '}<span className="boot-part">{pieces.map(show).join('')}{i < stats.length - 1 && ' /'}</span></span>
  ))
}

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
    last
      ? { text: '', stats: [['Last expedition: ', ...timeData(last.time)], [data(fmt(last.built)), ' built'], [data(fmt(last.gathered)), ' gathered'], [data(HOW[last.how] ?? 'ENDED')]] }
      : { text: 'Last expedition: no record' },
    { text: '', stats: [[`Restoration Program: ${PLANET_NAME}`], [data(String(r.total.expeditions)), ` expedition${r.total.expeditions === 1 ? '' : 's'}`]] },
    { text: '', stats: [['Program total: ', ...timeData(r.total.time)], [data(fmt(r.total.built)), ' built'], [data(fmt(r.total.gathered)), ' gathered']] },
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

/** Seconds between lines: they're spread over the planet's load-in. */
function gapFor(lines: number) {
  const rv = CONFIG.globe.reveal
  return Math.max(1, rv.blackSeconds + rv.paintSeconds + rv.clearSeconds - CONFIG.bootConsole.endEarly) / Math.max(1, lines)
}

/** `sound`: plays as each line appears, and with the welcome. */
export function BootConsole({ below, report, done, onClose, sound }: { below: number; report: () => BootReport | null; done: boolean; onClose: () => void; sound: (what: Signal) => void }) {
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
    let made = 0
    let heard = 0
    let welcomed = false
    let welcomes = WELCOME_MESSAGES
    let loadedAt: number | null = null
    let foldAt: number | null = null
    const id = setInterval(() => {
      const now = (performance.now() - start) / 1000
      setT(now)
      if (!made) {
        const r = report()
        if (r) {
          const all = script(r)
          made = all.length
          setLines(all)
          if (isFirst(r)) welcomes = FIRST_WELCOME_MESSAGES
        }
      }
      // (Several at once, after a hitch, make one sound.)
      const showing = Math.min(made, Math.floor(now / gapFor(made)) + 1)
      if (made && foldAt === null && showing > heard) {
        heard = showing
        sound('line')
      }
      if (doneNow.current) loadedAt ??= now
      if (foldAt === null && loadedAt !== null && now - loadedAt >= cfg.hold) {
        foldAt = now
        setFold({ at: now, text: pick(welcomes) })
      }
      if (foldAt !== null && !welcomed && now - foldAt >= cfg.fold) {
        welcomed = true
        sound('welcome')
      }
      if (foldAt !== null && now - foldAt > cfg.fold + cfg.welcome) closeNow.current()
    }, 50)
    return () => clearInterval(id)
  }, [report, cfg, sound])

  if (!lines) return null
  const gap = gapFor(lines.length)
  const shown = lines.map((l, i) => ({ l, at: i * gap })).filter((x) => x.at <= t)
  const text = (l: Line, at: number, i: number) => {
    if (l.stats) return <Stats stats={l.stats} t={t - at} row={Math.round(at / gap)} />
    if (!l.spin) return l.text
    const p = Math.min(1, (t - at) / Math.min(1.2, gap * 0.9))
    const v = spinning(l.spin.to, p, Math.floor(t * 20) + i)
    return `${l.text} ${v.toFixed(l.spin.decimals)}${l.spin.unit}`
  }
  const fading = fold !== null && t - fold.at > cfg.fold + cfg.welcome - 0.4

  return (
    <ConsoleView
      below={below}
      folded={fold?.text ?? null}
      fading={fading}
      lines={shown.slice(-cfg.shown).map(({ l, at }, i) => ({ key: at, text: text(l, at, i), warn: l.warn }))}
    />
  )
}

/** The console itself: its last lines (or, `folded`, one line on its own), with a blinking cursor at the end.
 * `below`: from the screen's middle down to the orbiter's lowest edge (screen points). */
export function ConsoleView({ below, folded, fading, lines }: { below: number; folded: string | null; fading: boolean; lines: { key: number; text: ReactNode; warn?: boolean }[] }) {
  const cfg = CONFIG.bootConsole
  // Over the planet's lower edge by a few lines (its size in far orbit), unless that's too near the orbiter.
  const planet = CONFIG.globe.radius * CONFIG.globe.far.scale * 100
  // (Upright phones: the orbiter nearly reaches the planet's edge, so all of it goes below the planet.)
  const narrow = `max(calc(${planet}vmin + ${cfg.narrow.gap}px), ${below + cfg.orbiterGap}px)`
  const down = `max(calc(${planet}vmin - ${cfg.overlap * 1.35}em), ${below + cfg.orbiterGap}px)`
  return (
    <div
      className={`boot-console${folded !== null ? ' folded' : ''}${fading ? ' fading' : ''}`}
      style={{ ['--boot-lines' as string]: cfg.shown, ['--boot-fold' as string]: `${cfg.fold}s`, ['--boot-down' as string]: down, ['--boot-down-narrow' as string]: narrow, ['--boot-lines-narrow' as string]: cfg.narrow.shown, ['--boot-width' as string]: `${cfg.width}rem` }}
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
