// Far orbit: the current run's, the last run's and all runs' statistics, written round the
// planet: curved above and below it, level at its sides, following its edge. Look: CONFIG.ui.orbitStats (Look settings, Interface).

import type { Hud } from './game/Game'
import { CONFIG } from './game/config'
import { fmt, wait } from './format'

type Orbit = NonNullable<Hud['orbit']>
/** A line: a heading, or labels with their values. */
type Line = string | [label: string, value: string][]

/**
 * Groups of lines, centred on an angle round the planet (degrees clockwise from the top). At the
 * top (0) and bottom (180) they're curved, each group outside the one before; anywhere else
 * they're level, one group under another.
 */
interface Sector {
  angle: number
  groups: Line[][]
}

/** Wide enough for one monospace letter, times the text size. */
const LETTER = 0.6
const SPACE = '\u00a0'

function runLines(title: string, r: Orbit['last']): Line[] {
  if (!r) return [title, [['None yet', '']]]
  return [
    title,
    [['Time', wait(Math.floor(r.time))], ['Built', String(r.built)]],
    [['Lost', String(r.lost)], ['Top tier', String(r.highestTier)]],
    [['Peak /s', fmt(r.peakRate)], ['Gathered', fmt(r.gathered)]],
    [['Chips', String(r.chips)]],
  ]
}

function allLines(r: Orbit['all']): Line[] {
  return [
    'All runs',
    [['Runs', String(r.runs)], ['Time', wait(Math.floor(r.time))]],
    [['Built', String(r.built)], ['Lost', String(r.lost)]],
    [['Best tier', String(r.highestTier)], ['Best /s', fmt(r.peakRate)]],
    [['Gathered', fmt(r.gathered)]],
  ]
}

const lettersIn = (l: Line) => (typeof l === 'string' ? l.length : l.reduce((n, [a, b]) => n + a.length + b.length + 1, 0) + (l.length - 1) * 3)

/** An arc round the planet for a line of text to follow, centred on an angle. `under`: for the bottom half, running the other way so the text is upright. */
function arc(x: number, y: number, r: number, angle: number, under: boolean) {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180
    return `${(x + r * Math.sin(a)).toFixed(1)} ${(y - r * Math.cos(a)).toFixed(1)}`
  }
  const reach = under ? -89 : 89
  return `M ${at(angle - reach)} A ${r} ${r} 0 0 ${under ? 0 : 1} ${at(angle + reach)}`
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

/** Level lines beside the planet, each starting (or ending, on the left) `reach` from its middle, so together they follow its edge. */
function sideLines(orbit: Orbit, angle: number, groups: Line[][], reach: number, font: number, step: number) {
  // (null: an empty line between groups.)
  const lines = groups.flatMap((g, i) => (i ? [null, ...g] : g))
  const left = angle < 0
  const middle = -reach * Math.cos((angle * Math.PI) / 180)
  return lines.map((line, i) => {
    if (!line) return null
    const dy = middle + (i - (lines.length - 1) / 2) * step
    const dx = Math.sqrt(Math.max(0, reach * reach - dy * dy))
    return (
      <text key={`${angle}-${i}`} x={orbit.x + (left ? -dx : dx)} y={orbit.y + dy + font * 0.35} textAnchor={left ? 'end' : 'start'}>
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

  // Upright phones have room above and below the planet; short screens, only at its sides.
  const tall = orbit.y > orbit.x
  const short = !tall && orbit.y < 250
  const sectors: Sector[] = tall
    ? [{ angle: 0, groups: [current] }, { angle: 180, groups: [last, all] }]
    : short
      ? // (The right side is kept low, clear of the resources.)
        [{ angle: -90, groups: [current, all] }, { angle: 110, groups: [last] }]
      : [{ angle: -60, groups: [current] }, { angle: 60, groups: [last] }, { angle: 180, groups: [all] }]
  /** The most of the circle a curved line may take up (radians). */
  const most = ((tall ? 150 : 112) * Math.PI) / 180

  const start = orbit.r + cfg.gap * uiScale
  const longest = Math.max(...[current, last, all].flat().map(lettersIn))
  const font = Math.min(cfg.font * uiScale, (start * most) / (longest * LETTER))
  const step = font * cfg.lineHeight

  return (
    <svg className="orbit-stats" style={{ fontSize: `${font}px` }}>
      {sectors.flatMap(({ angle, groups }, s) => {
        if (angle !== 0 && angle !== 180) return sideLines(orbit, angle, groups, orbit.r + cfg.sideGap * uiScale, font, step)
        const under = angle === 180
        // From the planet outward. (Below it that's reading order; above it, the last line comes first.)
        let r = start
        return groups.flatMap((lines, g) => {
          if (g) r += step
          return (under ? lines : [...lines].reverse()).map((line, i) => {
            const id = `orbit-line-${s}-${g}-${i}`
            const base = r + font * (under ? 0.8 : 0.2)
            r += step
            return (
              <g key={id}>
                <path id={id} d={arc(orbit.x, orbit.y, base, angle, under)} fill="none" />
                <text textAnchor="middle">
                  <textPath href={`#${id}`} startOffset="50%">
                    <LineText line={line} />
                  </textPath>
                </text>
              </g>
            )
          })
        })
      })}
    </svg>
  )
}
