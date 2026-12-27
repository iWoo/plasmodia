// The boot console: while the planet loads in on the globe, cyan text types itself out like a
// computer console (connecting to the satellite, telemetry, the field station's buildings, real stats).
// The expeditions' numbers decode out of noise, like in the tally. When the load-in is done it folds to one line, greets the commander, and closes.
// Timings: CONFIG.bootConsole. Words: src/lang/en.json (which ones: src/game/bootText.ts). It never takes clicks.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BootReport } from './game/Game'
import { CONFIG, PLANET_NAME } from './game/config'
import { BUILDING_NOTES, FIRST_WELCOMES, WELCOMES } from './game/bootText'
import { fmt, longTime } from './format'
import { t as words, type TextName } from './lang/text'
import { noiseAt } from './tally'
import type { Signal } from './game/sounds'

/** One line: its text, or statistics, or a text with a share in it that spins up to `to` (0 to 1). */
interface Line {
  text?: string
  stats?: Piece[][]
  spin?: { name: TextName; to: number }
  /** Something is found in order: a small sound. */
  check?: boolean
  /** Something's wrong: shown in orange. */
  warn?: boolean
}


/** Part of a statistic: words, or data that decodes out of noise. */
type Piece = string | { data: string }
/** Marks a value as data before it goes into a text, wherever the language puts it (two invisible characters around it)... */
const data = (text: string) => `\u0001${text}\u0002`
/** ... and this takes the finished text apart again. */
const pieces = (text: string): Piece[] =>
  text.split('\u0002').flatMap((p) => {
    const [plain, marked] = p.split('\u0001')
    return [...(plain ? [plain] : []), ...(marked ? [{ data: marked }] : [])]
  })
/** A long time: its numbers are data, its d, h and m aren't. */
const timeData = (seconds: number) => longTime(seconds).replace(/\d+/g, data)

/** A line of statistics, `t` seconds after it appeared. Where it's too long for the console it wraps between them, never inside one. */
function Stats({ stats, t, row }: { stats: Piece[][]; t: number; row: number }) {
  const { wait, digit } = CONFIG.bootConsole.decode
  let n = 0
  const show = (p: Piece) =>
    typeof p === 'string' ? p : [...p.data].map((letter) => {
      const i = n++
      return letter === ' ' || t >= wait + i * digit ? letter : noiseAt(t, row, i)
    }).join('')
  return stats.map((parts, i) => (
    <span key={i}>{i > 0 && ' '}<span className="boot-part">{parts.map(show).join('')}{i < stats.length - 1 && ' /'}</span></span>
  ))
}

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

/** A new player: no expedition yet, now or before. */
const isFirst = (r: BootReport) => !r.underway && r.total.expeditions === 0

/** How the last expedition ended (as it's stored in the expedition log). */
const HOW: Record<string, TextName> = { overrun: 'boot.how.overrun', ended: 'boot.how.ended', update: 'boot.how.update', lost: 'boot.how.lost' }

/** The lines to type out, from the real numbers. */
function script(r: BootReport): Line[] {
  const say = (name: TextName, values?: Record<string, string | number>): Line => ({ text: words(name, values) })
  const warn = (name: TextName, values?: Record<string, string | number>): Line => ({ ...say(name, values), warn: true })
  const check = (name: TextName): Line => ({ ...say(name), check: true })
  const spin = (name: TextName, to = 1): Line => ({ spin: { name, to } })
  const stat = (name: TextName, values: Record<string, string | number>) => pieces(words(name, values))
  const amounts = (s: { built: number; gathered: number }) => [stat('boot.built', { amount: data(fmt(s.built)) }), stat('boot.gathered', { amount: data(fmt(s.gathered)) })]
  const notes = (r.underway ? [...r.kinds] : [])
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)
    .map((k) => check(pick(BUILDING_NOTES[k])))
  const { lastExpedition: last, total } = r
  return [
    say('boot.version', { version: r.version }),
    spin('boot.memory'),
    check('boot.drivers'),
    check('boot.carrier'),
    check('boot.handshake'),
    spin('boot.sensors'),
    check('boot.orbit'),
    r.underway ? say('boot.scan', { count: r.structures }) : say('boot.noStation'),
    ...notes,
    spin('boot.ice', r.ice),
    spin('boot.land', r.land),
    spin('boot.water', r.water),
    spin('boot.slimeReport'),
    spin('boot.slime', r.slime),
    last ? { stats: [stat('boot.last', { time: timeData(last.time) }), ...amounts(last), pieces(data(words(HOW[last.how] ?? 'boot.how.ended')))] } : say('boot.noLast'),
    { stats: [stat('boot.program', { planet: PLANET_NAME }), stat('boot.expeditions', { count: total.expeditions, amount: data(String(total.expeditions)) })] },
    { stats: [stat('boot.total', { time: timeData(total.time) }), ...amounts(total)] },
    !r.underway
      ? say(isFirst(r) ? 'boot.status.first' : 'boot.status.noStation')
      : r.offline > 0
        ? warn('boot.status.offline', { count: r.offline })
        : r.slimeNear
          ? warn('boot.status.slime')
          : say('boot.status.well'),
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

/** Seconds a percentage counts up. */
const spinSeconds = (gap: number) => Math.min(1.2, gap * 0.9)

/** When each sound comes, in seconds: a line appearing, a check passing (or a percentage done), a number coming clear. */
function cuesOf(lines: Line[]): { at: number; what: Signal }[] {
  const gap = gapFor(lines.length)
  const { wait, digit } = CONFIG.bootConsole.decode
  return lines.flatMap((l, i): { at: number; what: Signal }[] => {
    const at = i * gap
    // (A number is clear with its last digit.)
    let n = 0
    const numbers = (l.stats ?? []).flat().filter((p) => typeof p !== 'string').map((p) => ({ at: at + wait + ((n += p.data.length) - 1) * digit, what: 'number' as const }))
    const passes = l.spin ? spinSeconds(gap) : l.check ? 0.12 : null
    return [{ at, what: 'line' }, ...(passes === null ? [] : [{ at: at + passes, what: 'check' as const }]), ...numbers]
  }).sort((a, b) => a.at - b.at)
}

/** `sound`: plays with the lines (cuesOf), and with the welcome. */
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
    let cues: { at: number; what: Signal }[] = []
    let welcomed = false
    let welcomes = WELCOMES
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
          cues = cuesOf(all)
          setLines(all)
          if (isFirst(r)) welcomes = FIRST_WELCOMES
        }
      }
      // (Several of a kind at once, after a hitch, make one sound.)
      const due = new Set<Signal>()
      while (cues.length && cues[0].at <= now) due.add(cues.shift()!.what)
      if (foldAt === null) due.forEach((what) => sound(what))
      if (doneNow.current) loadedAt ??= now
      if (foldAt === null && loadedAt !== null && now - loadedAt >= cfg.hold) {
        foldAt = now
        setFold({ at: now, text: words(pick(welcomes), { planet: PLANET_NAME }) })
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
    if (!l.spin) return l.text ?? ''
    const p = Math.min(1, (t - at) / spinSeconds(gap))
    const v = spinning(l.spin.to, p, Math.floor(t * 20) + i)
    return words(l.spin.name, { share: v })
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
