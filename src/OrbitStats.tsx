// Far orbit: the current expedition's, the last expedition's and all expeditions' statistics, written round the
// planet in level text: the current expedition above it, the others at its sides. Look: CONFIG.ui.orbitStats (Look settings, Interface).
// After an expedition ends, its numbers are tallied with an animation, once (tally.ts, CONFIG.ui.tally).

import { useEffect, useState } from 'react'
import { loadSetting, saveSetting } from './engine/settings'
import type { Hud } from './game/Game'
import { CONFIG } from './game/config'
import { fmt, longTime, percent } from './format'
import { t as words, type TextName } from './lang/text'
import { BEATS, decoded, droneAt, noiseAt, part, settle, sparksAt, type Route, type Spot } from './tally'

type Orbit = NonNullable<Hud['orbit']>
type Stage = NonNullable<Hud['landing']>['stage'] | null

/** Part of a value in one colour. label: blue, as the labels; hot: orange (being confirmed or added to). */
interface Piece {
  text: string
  look: 'value' | 'label' | 'hot'
}
interface Stat {
  label: string
  value: Piece[]
}
/** A line: a heading, or labels with their values. */
type Line = string | Stat[]

/** Wide enough for one monospace letter, times the text size. */
const LETTER = 0.6
const SPACE = '\u00a0'

/** The numbers every section starts with. */
interface Numbers {
  time: number
  built: number
  lost: number
  gathered: number
  telemetry?: number | null
}
interface Field {
  key: keyof Numbers
  label: TextName
  text: (v: number) => string
}
const count = (v: number) => String(Math.round(v))
/** The lines of every section, in the same order, so they can be compared line by line. */
const ROWS: Field[][] = [
  [{ key: 'time', label: 'orbit.time', text: longTime }],
  [
    { key: 'built', label: 'orbit.built', text: count },
    { key: 'lost', label: 'orbit.lost', text: count },
  ],
  [{ key: 'gathered', label: 'orbit.gathered', text: fmt }],
  [{ key: 'telemetry', label: 'common.telemetry', text: fmt }],
]
/** The program's last line, below ROWS. */
const EXPEDITIONS_ROW = ROWS.length

/** A value as it's shown (a dash when it wasn't recorded). */
const textOf = (f: Field, v: number | null | undefined) => (v == null ? '-' : f.text(v))
/** The letters of a time (d, h and m) aren't data: they're always blue, like the labels. */
const isUnit = (f: Field, letter: string) => f.key === 'time' && /\p{L}/u.test(letter)

/** A value's pieces: `look` for its letters, apart from the letters of a time. `letterAt` can swap a letter (while it decodes). */
function pieces(f: Field, text: string, look: Piece['look'] = 'value', letterAt?: (i: number) => Piece | null): Piece[] {
  const out: Piece[] = []
  ;[...text].forEach((letter, i) => {
    const p: Piece = isUnit(f, letter) ? { text: letter, look: 'label' } : ((letter !== ' ' && letterAt?.(i)) || { text: letter, look })
    const last = out[out.length - 1]
    if (last?.look === p.look) last.text += p.text
    else out.push(p)
  })
  return out
}
const plain = (label: string, value: string): Stat => ({ label, value: value ? [{ text: value, look: 'value' }] : [] })
const rowsOf = (rows: Field[][], r: Numbers): Line[] => rows.map((row) => row.map((f) => ({ label: words(f.label), value: pieces(f, textOf(f, r[f.key])) })))

/** Between expeditions (r: null) there's nothing to count: it says so instead. */
function currentLines(r: Orbit['current'], expeditions: number): Line[] {
  if (!r) return [words('orbit.current'), [plain(words('orbit.noStation'), '')], [plain(words(expeditions ? 'orbit.awaitingNext' : 'orbit.awaitingFirst'), '')]]
  return [words('orbit.current'), ...rowsOf(ROWS.slice(0, 3), r), [plain(words('orbit.chips'), String(r.chips))]]
}

/** `t`: how far the tally is, in beats (null: it's over). Lines still to come are null. */
function lastLines(r: Orbit['last'], t: number | null): (Line | null)[] {
  if (!r) return [words('orbit.last'), [plain(words('orbit.none'), '')]]
  if (t === null) return [words('orbit.last'), ...rowsOf(ROWS, r)]
  const look = t >= BEATS.confirm && t < BEATS.strikeProgram ? 'hot' : 'value'
  return [
    words('orbit.last'),
    ...ROWS.map((row, n) =>
      t < BEATS.decode(n)
        ? null
        : row.map((f) => ({
            label: words(f.label),
            value: pieces(f, textOf(f, r[f.key]), look, (i) => (decoded(t, n, i) ? null : { text: noiseAt(t, n, i), look: 'label' })),
          })),
    ),
  ]
}

/** All expeditions together: the planet's Restoration Program. During the tally, the last one is still being added. */
function programLines(all: Orbit['all'], last: Orbit['last'], t: number | null): Line[] {
  const rows = ROWS.map((row, n) =>
    row.map((f): Stat => {
      const total = all[f.key]
      const end = textOf(f, total)
      if (t === null || !last || total == null) return { label: words(f.label), value: pieces(f, end) }
      const p = settle(part(t, BEATS.add(n), 0.5))
      const v = p >= 1 ? total : total - (last[f.key] ?? 0) * (1 - p)
      const hot = p > 0 && t < BEATS.add(n) + 0.8
      return { label: words(f.label), value: pieces(f, textOf(f, v).padStart(end.length, SPACE), hot ? 'hot' : 'value') }
    }),
  )
  return [words('orbit.program'), ...rows, [plain(words('orbit.expeditions'), String(all.expeditions))]]
}

/** How wide a line is, in letters (headings: with the space between their letters). */
const lettersIn = (l: Line) =>
  typeof l === 'string'
    ? l.length + ((l.length - 1) * CONFIG.ui.orbitStats.titleSpacing) / LETTER
    : l.reduce((n, s) => n + s.label.length + 1 + s.value.reduce((m, p) => m + p.text.length, 0), 0) + (l.length - 1) * 3

const LOOKS: Record<Piece['look'], string> = { value: 'orbit-value', label: 'orbit-unit', hot: 'orbit-value orbit-hot' }

/** A line's words: headings and values bold, labels in the zoom list's blue. */
function LineText({ line }: { line: Line }) {
  // (No space after the last letter: it would push the heading out of line with the text under it.)
  if (typeof line === 'string')
    return (
      <tspan className="orbit-title">
        <tspan style={{ letterSpacing: `${CONFIG.ui.orbitStats.titleSpacing}em` }}>{line.slice(0, -1)}</tspan>
        {line.slice(-1)}
      </tspan>
    )
  return line.map((s, n) => (
    <tspan key={s.label}>
      {n > 0 && SPACE.repeat(3)}
      {s.label}
      {SPACE}
      {s.value.map((p, i) => (
        <tspan key={i} className={LOOKS[p.look]}>{p.text}</tspan>
      ))}
    </tspan>
  ))
}

/** How wide one letter really is at a text size (the fonts differ a little from device to device). */
const widths = new Map<number, number>()
function letterWidth(font: number) {
  let w = widths.get(font)
  if (w === undefined) {
    const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
    if (ctx) ctx.font = `bold ${font}px monospace`
    w = ctx?.measureText('0').width || font * LETTER
    widths.set(font, w)
  }
  return w
}

/**
 * The tally's clock, in beats: 0 while it waits to start, null when there's nothing to tally (or
 * it's over). It plays once per expedition, and a click or tap anywhere skips to the end.
 */
function useTally(last: Orbit['last'], stage: Stage): number | null {
  const id = last ? String(last.endedAt) : null
  const [done, setDone] = useState(() => loadSetting('tallied'))
  const [t, setT] = useState(0)
  const pending = id !== null && done !== id && (stage === 'signal' || stage === 'leaving' || stage === 'waiting')
  const playing = pending && stage === 'waiting'
  useEffect(() => {
    if (!playing || id === null) return
    // (Noted at the start: closing the game or opening a window in the middle counts as seen.)
    saveSetting('tallied', id)
    const start = performance.now()
    let drawn = 0
    let frame = 0
    const finish = () => setDone(id)
    const step = (now: number) => {
      const beats = (Math.max(0, now - start) / 1000 / Math.max(0.1, CONFIG.ui.tally.seconds)) * BEATS.end
      if (beats >= BEATS.end) return finish()
      // (Half of a usual screen's frames are plenty, and lighter on phones.)
      if (now - drawn >= 1000 / 31) {
        drawn = now
        setT(beats)
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    window.addEventListener('pointerdown', finish, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', finish, true)
      setT(0)
    }
  }, [playing, id])
  return pending ? t : null
}

// ---------- Chevrons: better than the expedition before ----------

const CHEVRON = ['...#...', '..###..', '.##.##.', '##...##', '...#...', '..###..', '.##.##.', '##...##']
const CHEVRON_PATH = CHEVRON.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')

/** The colour of the chevron a number earns (null: it isn't better, or there's nothing to compare with). */
function chevronColor(now: number | null | undefined, before: number | null | undefined): string | null {
  const c = CONFIG.ui.tally.chevrons
  if (now == null || before == null || now <= before) return null
  if (now > before * (1 + c.goldAt)) return c.gold
  return now > before * (1 + c.silverAt) ? c.silver : c.bronze
}

function Chevron({ x, y, size, color, alpha }: { x: number; y: number; size: number; color: string; alpha: number }) {
  return <path d={CHEVRON_PATH} transform={`translate(${x} ${y}) scale(${size})`} fill={color} opacity={alpha} shapeRendering="crispEdges" />
}

/** What the chevrons' colours mean, ending at x. */
function Legend({ x, y, size, letter, alpha }: { x: number; y: number; size: number; letter: number; alpha: number }) {
  const c = CONFIG.ui.tally.chevrons
  const share = (n: number) => (n === 1 ? words('orbit.double') : `+${percent(Math.round(n * 100))}`)
  let at = x
  return ([[c.gold, share(c.goldAt)], [c.silver, share(c.silverAt)], [c.bronze, words('orbit.better')]] as const).map(([color, meaning]) => {
    const wordsAt = (at -= meaning.length * letter * 0.8)
    const iconAt = (at -= 10 * size)
    at -= 8 * size
    return (
      <g key={meaning} opacity={alpha * 0.7}>
        <Chevron x={iconAt} y={y - 8 * size} size={size} color={color} alpha={1} />
        <text x={wordsAt} y={y} style={{ fontSize: '0.8em' }}>{meaning}</text>
      </g>
    )
  })
}

// ---------- The tally's moving parts ----------

/** A number's digits turning like an odometer's wheels, from one number to the next. `left`: where its first letter starts. */
function Reels({ from, to, t, left, y, font, letter }: { from: string; to: string; t: number; left: number; y: number; font: number; letter: number }) {
  const start = BEATS.add(EXPEDITIONS_ROW)
  const old = from.padStart(to.length)
  const row = font * 1.4
  return (
    <>
      <clipPath id="orbit-reels">
        <rect x={left - 2} y={y - font} width={to.length * letter + 4} height={font * 1.3} />
      </clipPath>
      <g clipPath="url(#orbit-reels)">
        {[...to].map((digit, i) => {
          const p = settle(part(t, start, 0.8 + i * 0.13))
          const first = old[i] === ' ' ? 0 : Number(old[i])
          // At least one whole turn, so every wheel is seen to move.
          const at = first + (((Number(digit) - first + 10) % 10) + 10) * p
          const whole = Math.floor(at)
          const look = p < 1 || t < start + 1.1 ? LOOKS.hot : LOOKS.value
          const x = left + i * letter
          return (
            <g key={i}>
              <text x={x} y={y - (at - whole) * row}><tspan className={look}>{whole % 10}</tspan></text>
              <text x={x} y={y + (1 - at + whole) * row}><tspan className={look}>{(whole + 1) % 10}</tspan></text>
            </g>
          )
        })}
      </g>
    </>
  )
}

function Drone({ t, route, drone, size }: { t: number; route: Route; drone: Orbit['drone']; size: number }) {
  const px = CONFIG.ui.tally.droneScale * size
  const d = droneAt(t, route, size)
  const seconds = (t / BEATS.end) * CONFIG.ui.tally.seconds
  const strikes = [
    { at: BEATS.strikeLast, spot: route.last, dart: route.dartLast },
    { at: BEATS.strikeProgram, spot: route.program, dart: route.dartProgram },
  ]
  return (
    <>
      {strikes.flatMap((s, n) =>
        sparksAt(t - s.at, n + 1).map((k, i) => (
          <rect key={`${n}-${i}`} x={Math.round(s.spot.x + s.dart.x + k.x * px)} y={Math.round(s.spot.y + s.dart.y + k.y * px)} width={px} height={px} fill={k.color} opacity={k.alpha} />
        )),
      )}
      {d && (
        // (A window onto one frame of its picture: the frames are side by side.)
        <svg x={d.x - (drone.w * px * d.scale) / 2} y={d.y - (drone.h * px * d.scale) / 2} width={drone.w * px * d.scale} height={drone.h * px * d.scale} viewBox={`${(Math.floor(seconds * drone.fps) % drone.frames) * drone.w} 0 ${drone.w} ${drone.h}`} opacity={d.alpha}>
          <image href={drone.file} width={drone.w * drone.frames} height={drone.h} style={{ imageRendering: 'pixelated' }} />
        </svg>
      )}
    </>
  )
}

/**
 * `clear`: pixels below the planet's middle to keep free for the Deploy button (upright phones, where text goes there).
 * `stage`: how far things are between expeditions (null: one is under way). `ship`: where the orbiter is.
 */
export function OrbitStats({ orbit, uiScale, clear, stage, ship }: { orbit: Orbit; uiScale: number; clear: number; stage: Stage; ship: Spot | null }) {
  const cfg = CONFIG.ui.orbitStats
  const t = useTally(orbit.last, stage)
  const current = currentLines(orbit.current, orbit.all.expeditions)
  const last = lastLines(orbit.last, t)
  const all = programLines(orbit.all, orbit.last, t)
  // (Sizes and places come from the final text, so nothing shifts during the tally.)
  const lastFinal = lastLines(orbit.last, null) as Line[]
  const allFinal = programLines(orbit.all, orbit.last, null)

  // Upright phones have no room beside the planet: the last expedition and all expeditions go side by side below it.
  const tall = orbit.y > orbit.x
  // Short screens: the sides are a little lower, clear of the resources.
  const short = !tall && orbit.y < 250
  const start = orbit.r + cfg.gap * uiScale
  const widest = (lines: Line[]) => Math.max(...lines.map(lettersIn)) * LETTER
  // As big as asked for, but no wider than the screen, nor (side by side) than half an upright phone.
  const font = Math.min(cfg.font * uiScale, (orbit.x * 2 - 32) / widest(current), tall ? (orbit.x - 16) / widest([...lastFinal, ...allFinal]) : Infinity)
  const step = font * cfg.lineHeight
  const letter = letterWidth(font)
  const size = font / 12
  const down = short ? step * 1.5 : 0
  const reach = orbit.r + cfg.sideGap * uiScale

  /** Where line `i` of `n` goes. Beside the planet, each starts (or ends, on the left) `reach` from its middle, so together they follow its edge. */
  const place = (left: boolean, i: number, n: number): Spot & { anchor: 'middle' | 'start' | 'end' } => {
    if (tall) return { x: orbit.x * (left ? 0.5 : 1.5), y: orbit.y + Math.max(start, clear) + font + i * step, anchor: 'middle' }
    const dy = down + (i - (n - 1) / 2) * step
    const dx = Math.sqrt(Math.max(0, reach * reach - dy * dy))
    return { x: orbit.x + (left ? -dx : dx), y: orbit.y + dy + font * 0.35, anchor: left ? 'end' : 'start' }
  }
  /** Where a line's first letter starts. */
  const startOf = (at: ReturnType<typeof place>, line: Line) => at.x - lettersIn(line) * letter * (at.anchor === 'end' ? 1 : at.anchor === 'middle' ? 0.5 : 0)

  /** A section's lines, of `n` in all. */
  const lines = (list: (Line | null)[], left: boolean, n: number) =>
    list.map((line, i) => {
      if (!line) return null
      const at = place(left, i, n)
      return (
        <text key={`${left}-${i}`} x={at.x} y={at.y} textAnchor={at.anchor}>
          <LineText line={line} />
        </text>
      )
    })

  // The number of expeditions turns like an odometer when the new one is added.
  const n = allFinal.length
  const expeditionsAt = place(false, n - 1, n)
  const expeditionsStart = startOf(expeditionsAt, allFinal[n - 1])
  const label = words('orbit.expeditions')

  // Chevrons: each line's first number, against the expedition before.
  const { last: now, previous } = orbit
  const shown = t === null ? 1 : settle(part(t, BEATS.chevrons, 0.5))
  const chevrons = now && previous && shown > 0 ? ROWS.map((row) => chevronColor(now[row[0].key], previous[row[0].key])) : []
  const legendAt = place(true, lastFinal.length, lastFinal.length)
  const legendWide = (`+${percent(Math.round(CONFIG.ui.tally.chevrons.silverAt * 100))}${words('orbit.double')}${words('orbit.better')}`.length * 0.8 * letter + 46 * size) / 2

  // The drone hovers just inside each title (upright phones: just above it).
  const title = (left: boolean): Spot => {
    const at = place(left, 0, left ? lastFinal.length : n)
    return tall ? { x: at.x, y: at.y - font - 14 * uiScale } : { x: at.x + (left ? 22 : -22) * uiScale, y: at.y - font * 0.35 }
  }
  const dart = (left: boolean): Spot => (tall ? { x: 0, y: 8 * uiScale } : { x: (left ? -8 : 8) * uiScale, y: 4 * uiScale })
  const route: Route = { ship: ship ?? orbit, last: title(true), program: title(false), dartLast: dart(true), dartProgram: dart(false) }

  return (
    <svg className="orbit-stats" style={{ fontSize: `${font}px` }}>
      {/* Above, centred: the last line is nearest the planet. */}
      {current.map((line, i) => (
        <text key={i} x={orbit.x} y={orbit.y - start - font * 0.2 - (current.length - 1 - i) * step} textAnchor="middle">
          <LineText line={line} />
        </text>
      ))}
      {lines(last, true, last.length)}
      {lines(t === null ? all : all.slice(0, -1), false, n)}
      {t !== null && (
        <>
          <text x={expeditionsStart} y={expeditionsAt.y}>{label}</text>
          {t < BEATS.add(EXPEDITIONS_ROW) ? (
            <text x={expeditionsStart + (label.length + 1) * letter} y={expeditionsAt.y}>
              <tspan className="orbit-value">{String(orbit.all.expeditions - 1).padStart(String(orbit.all.expeditions).length, SPACE)}</tspan>
            </text>
          ) : (
            <Reels from={String(orbit.all.expeditions - 1)} to={String(orbit.all.expeditions)} t={t} left={expeditionsStart + (label.length + 1) * letter} y={expeditionsAt.y} font={font} letter={letter} />
          )}
        </>
      )}
      {chevrons.map((color, i) => {
        if (!color) return null
        const at = place(true, i + 1, lastFinal.length)
        return <Chevron key={i} x={startOf(at, lastFinal[i + 1]) - 12 * size} y={at.y - 8 * size} size={size} color={color} alpha={shown} />
      })}
      {chevrons.some(Boolean) && <Legend x={legendAt.x + (tall ? legendWide : 0)} y={legendAt.y} size={size} letter={letter} alpha={shown} />}
      {t !== null && <Drone t={t} route={route} drone={orbit.drone} size={uiScale} />}
    </svg>
  )
}
