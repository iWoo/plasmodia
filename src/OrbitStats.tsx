// Far orbit: the current expedition's, the last expedition's and all expeditions' statistics, written round the
// planet in level text: the current expedition above it, the others at its sides. Look: CONFIG.ui.orbitStats (Look settings, Interface).

import type { Hud } from './game/Game'
import { CONFIG } from './game/config'
import { fmt, longTime } from './format'

type Orbit = NonNullable<Hud['orbit']>
/** A line: a heading, or labels with their values. */
type Line = string | [label: string, value: string][]

/** Wide enough for one monospace letter, times the text size. */
const LETTER = 0.6
const SPACE = '\u00a0'

/** What every section starts with, in the same order, so they can be compared line by line. */
function commonLines(r: { time: number; built: number; lost: number; gathered: number }): Line[] {
  return [
    [['Time', longTime(r.time)]],
    [['Built', String(r.built)], ['Lost', String(r.lost)]],
    [['Gathered', fmt(r.gathered)]],
  ]
}

/** Telemetry paid (a dash for expeditions from before it was recorded). */
const telemetryLine = (paid: number | null | undefined): Line => [[CONFIG.orbiter.currency, paid == null ? '-' : fmt(paid)]]

/** Between expeditions (r: null) there's nothing to count: it says so instead. */
function currentLines(r: Orbit['current'], expeditions: number): Line[] {
  if (!r) return ['CURRENT EXPEDITION', [['No active field station', '']], [[`Awaiting the ${expeditions ? 'next' : 'first'} Command Center`, '']]]
  return ['CURRENT EXPEDITION', ...commonLines(r), [['Chips', String(r.chips)]]]
}

function lastLines(r: Orbit['last']): Line[] {
  if (!r) return ['LAST EXPEDITION', [['None yet', '']]]
  return ['LAST EXPEDITION', ...commonLines(r), telemetryLine(r.telemetry)]
}

/** All expeditions together: the planet's Restoration Program. */
function allLines(r: Orbit['all']): Line[] {
  return ['RESTORATION PROGRAM', ...commonLines(r), telemetryLine(r.telemetry), [['Expeditions', String(r.expeditions)]]]
}

/** How wide a line is, in letters (headings: with the space between their letters). */
const lettersIn = (l: Line) => (typeof l === 'string' ? l.length + ((l.length - 1) * CONFIG.ui.orbitStats.titleSpacing) / LETTER : l.reduce((n, [a, b]) => n + a.length + b.length + 1, 0) + (l.length - 1) * 3)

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
  return line.map(([label, value], n) => (
    <tspan key={label}>
      {n > 0 && SPACE.repeat(3)}
      {label}
      {SPACE}
      <tspan className="orbit-value">{value}</tspan>
    </tspan>
  ))
}

/** Level lines beside the planet, each starting (or ending, on the left) `reach` from its middle, so together they follow its edge. `down`: how far below the middle they're centred. */
function SideLines({ orbit, lines, left, reach, down, font, step }: { orbit: Orbit; lines: Line[]; left: boolean; reach: number; down: number; font: number; step: number }) {
  return lines.map((line, i) => {
    const dy = down + (i - (lines.length - 1) / 2) * step
    const dx = Math.sqrt(Math.max(0, reach * reach - dy * dy))
    return (
      <text key={i} x={orbit.x + (left ? -dx : dx)} y={orbit.y + dy + font * 0.35} textAnchor={left ? 'end' : 'start'}>
        <LineText line={line} />
      </text>
    )
  })
}

/** `clear`: pixels below the planet's middle to keep free for the Deploy button (upright phones, where text goes there). */
export function OrbitStats({ orbit, uiScale, clear }: { orbit: Orbit; uiScale: number; clear: number }) {
  const cfg = CONFIG.ui.orbitStats
  const current = currentLines(orbit.current, orbit.all.expeditions)
  const last = lastLines(orbit.last)
  const all = allLines(orbit.all)

  // Upright phones have no room beside the planet: the last expedition and all expeditions go side by side below it.
  const tall = orbit.y > orbit.x
  // Short screens: the sides are a little lower, clear of the resources.
  const short = !tall && orbit.y < 250
  const start = orbit.r + cfg.gap * uiScale
  const widest = (lines: Line[]) => Math.max(...lines.map(lettersIn)) * LETTER
  // As big as asked for, but no wider than the screen, nor (side by side) than half an upright phone.
  const font = Math.min(cfg.font * uiScale, (orbit.x * 2 - 32) / widest(current), tall ? (orbit.x - 16) / widest([...last, ...all]) : Infinity)
  const step = font * cfg.lineHeight
  const side = { orbit, font, step, reach: orbit.r + cfg.sideGap * uiScale, down: short ? step * 1.5 : 0 }

  return (
    <svg className="orbit-stats" style={{ fontSize: `${font}px` }}>
      {/* Above, centred: the last line is nearest the planet. */}
      {current.map((line, i) => (
        <text key={i} x={orbit.x} y={orbit.y - start - font * 0.2 - (current.length - 1 - i) * step} textAnchor="middle">
          <LineText line={line} />
        </text>
      ))}
      {tall ? (
        [last, all].map((lines, side) =>
          lines.map((line, i) => (
            <text key={`${side}-${i}`} x={orbit.x * (side ? 1.5 : 0.5)} y={orbit.y + Math.max(start, clear) + font + i * step} textAnchor="middle">
              <LineText line={line} />
            </text>
          )),
        )
      ) : (
        <>
          <SideLines {...side} lines={last} left />
          <SideLines {...side} lines={all} left={false} />
        </>
      )}
    </svg>
  )
}
