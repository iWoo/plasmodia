// Far orbit: the current run's, the last run's and all runs' statistics, written round the
// planet: the current run curved above it, the others level at its sides, following its edge. Look: CONFIG.ui.orbitStats (Look settings, Interface).

import type { Hud } from './game/Game'
import { CONFIG } from './game/config'
import { fmt, wait } from './format'

type Orbit = NonNullable<Hud['orbit']>
/** A line: a heading, or labels with their values. */
type Line = string | [label: string, value: string][]

/** Wide enough for one monospace letter, times the text size. */
const LETTER = 0.6
const SPACE = '\u00a0'

function runLines(title: string, r: Orbit['last']): Line[] {
  if (!r) return [title, [['None yet', '']]]
  return [
    title,
    [['Time', wait(Math.floor(r.time))], ['Built', String(r.built)]],
    [['Lost', String(r.lost)], ['Gathered', fmt(r.gathered)]],
    [['Chips', String(r.chips)]],
  ]
}

function allLines(r: Orbit['all']): Line[] {
  return [
    'All runs',
    [['Runs', String(r.runs)], ['Time', wait(Math.floor(r.time))]],
    [['Built', String(r.built)], ['Lost', String(r.lost)]],
    [['Gathered', fmt(r.gathered)]],
  ]
}

const lettersIn = (l: Line) => (typeof l === 'string' ? l.length : l.reduce((n, [a, b]) => n + a.length + b.length + 1, 0) + (l.length - 1) * 3)

/** An arc over the top of the planet, for a line of text to follow. */
function arc(x: number, y: number, r: number) {
  return `M ${x - r} ${y} A ${r} ${r} 0 0 1 ${x + r} ${y}`
}

/** A line's words: headings and values bold, labels in the zoom list's blue. */
function LineText({ line }: { line: Line }) {
  if (typeof line === 'string') return <tspan className="orbit-title">{line}</tspan>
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

export function OrbitStats({ orbit, uiScale }: { orbit: Orbit; uiScale: number }) {
  const cfg = CONFIG.ui.orbitStats
  const current = runLines('Current run', orbit.current)
  const last = runLines('Last run', orbit.last)
  const all = allLines(orbit.all)

  // Upright phones have no room beside the planet: the last run and all runs go side by side below it.
  const tall = orbit.y > orbit.x
  // Short screens: the sides are a little lower, clear of the resources.
  const short = !tall && orbit.y < 250
  const start = orbit.r + cfg.gap * uiScale
  const widest = (lines: Line[]) => Math.max(...lines.map(lettersIn)) * LETTER
  // As big as asked for, but no more of the circle than this (radians), nor of half an upright phone.
  const font = Math.min(cfg.font * uiScale, (start * 2.6) / widest(current), tall ? (orbit.x - 16) / widest([...last, ...all]) : Infinity)
  const step = font * cfg.lineHeight
  const side = { orbit, font, step, reach: orbit.r + cfg.sideGap * uiScale, down: short ? step * 1.5 : 0 }

  return (
    <svg className="orbit-stats" style={{ fontSize: `${font}px` }}>
      {/* Above: on curves, from the planet outward (so the last line first). */}
      {[...current].reverse().map((line, i) => (
        <g key={i}>
          <path id={`orbit-line-${i}`} d={arc(orbit.x, orbit.y, start + i * step + font * 0.2)} fill="none" />
          <text textAnchor="middle">
            <textPath href={`#orbit-line-${i}`} startOffset="50%">
              <LineText line={line} />
            </textPath>
          </text>
        </g>
      ))}
      {tall ? (
        [last, all].map((lines, side) =>
          lines.map((line, i) => (
            <text key={`${side}-${i}`} x={orbit.x * (side ? 1.5 : 0.5)} y={orbit.y + start + font + i * step} textAnchor="middle">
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
