// The Archive's graphs, drawn on a canvas in large pixels (the words stay sharp). Picked on previews/archive/.
// Drawn again only when what they show changes. Colours and sizes: CONFIG.ui.archive.

import { figure } from './format'
import { CONFIG } from './game/config'

/** A canvas to draw on, in screen points. unit: grows with the interface size (1 at 100%). */
export interface Sheet {
  w: number
  h: number
  unit: number
  box: (x: number, y: number, w: number, h: number, color: string) => void
  words: (text: string, x: number, y: number, color?: string, align?: CanvasTextAlign) => void
}
/** The part of the sheet a graph is in. */
interface Area { left: number; right: number; top: number; bottom: number }
/** Where a spin is, from the left. */
export type XOf = (spin: number) => number

/** The words' size at 100% interface size (.archive-graph canvas in index.css). */
const WORDS = 11

export function sheet(canvas: HTMLCanvasElement): Sheet {
  const look = CONFIG.ui.archive
  const [w, h] = [canvas.clientWidth, canvas.clientHeight]
  const sharp = Math.min(3, devicePixelRatio || 1)
  canvas.width = Math.round(w * sharp)
  canvas.height = Math.round(h * sharp)
  const ctx = canvas.getContext('2d')!
  ctx.scale(sharp, sharp)
  const { fontFamily, fontSize } = getComputedStyle(canvas)
  ctx.font = `${fontSize} ${fontFamily}`
  ctx.textBaseline = 'middle'
  const p = look.pixel
  const on = (v: number) => Math.round(v / p) * p
  return {
    w, h, unit: parseFloat(fontSize) / WORDS,
    box(x, y, bw, bh, color) {
      ctx.fillStyle = color
      ctx.fillRect(on(x), on(y), Math.max(p, on(x + bw) - on(x)), Math.max(p, on(y + bh) - on(y)))
    },
    words(text, x, y, color = look.words, align = 'left') {
      ctx.textAlign = align
      ctx.fillStyle = color
      ctx.fillText(text, x, y)
    },
  }
}

/** Round numbers up to about `most`, for the lines behind a graph. */
function ticks(most: number, count: number): number[] {
  const rough = Math.max(1e-6, most / count)
  const ten = 10 ** Math.floor(Math.log10(rough))
  const step = ten * [1, 2, 5, 10].find((k) => k * ten >= rough * 0.9999)!
  return Array.from({ length: Math.floor(most / step + 1e-9) + 1 }, (_, i) => i * step)
}

/** Every other expedition shaded, their numbers along the top, and the spins along the bottom. */
function frame(s: Sheet, area: Area, rows: { spin: number; expedition: number }[]): XOf {
  const look = CONFIG.ui.archive
  const [from, to] = [rows[0].spin, rows[rows.length - 1].spin]
  const x: XOf = (spin) => area.left + ((spin - from) / Math.max(1e-6, to - from)) * (area.right - area.left)
  rows.forEach((r, i) => {
    if (i && rows[i - 1].expedition === r.expedition) return
    // (It began where the one before it ended.)
    const a = x(i ? rows[i - 1].spin : r.spin)
    const next = rows.findIndex((o, n) => n > i && o.expedition !== r.expedition)
    const b = next < 0 ? area.right : x(rows[next - 1].spin)
    if (r.expedition % 2 === 0 && b > a) s.box(a, area.top, b - a, area.bottom - area.top, look.shade)
    if (b - a > 16 * s.unit) s.words(String(r.expedition), (a + b) / 2, area.top - 8 * s.unit, look.words, 'center')
  })
  const first = Math.ceil(from)
  for (const v of ticks(to - first, Math.max(2, Math.floor((area.right - area.left) / (80 * s.unit))))) {
    const at = x(first + v)
    // (Whole spins only, and none cut off at the edge.)
    if (Number.isInteger(v) && at <= area.right - 6 * s.unit) s.words(String(first + v), Math.max(at, 8 * s.unit), area.bottom + 10 * s.unit, look.words, 'center')
  }
  s.box(area.left, area.bottom, area.right - area.left, 1, look.axis)
  return x
}

const pointer = (s: Sheet, x: number, area: Area) => s.box(x - 1, area.top, 1, area.bottom - area.top, CONFIG.ui.archive.mark)

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** The colour of a share recovered: a few flat steps, from nearly black to bright. */
function shadeOf(v: number): string {
  const { stripes, steps } = CONFIG.ui.archive
  const at = (Math.round(Math.min(1, Math.max(0, v)) * steps) / steps) * (stripes.length - 1)
  const i = Math.min(stripes.length - 2, Math.floor(at))
  const [a, b] = [rgb(stripes[i]), rgb(stripes[i + 1])]
  return `rgb(${a.map((c, n) => Math.round(c + (b[n] - c) * (at - i))).join(' ')})`
}

/** Recovery like the climate's "warming stripes": a row for each part, a stripe a spin, brighter the more is recovered. `values`: one for each row. */
export function drawStripes(s: Sheet, rows: { spin: number; expedition: number }[], series: { name: string; values: number[]; now: string }[], legend: [string, string], picked: number | null): XOf {
  const look = CONFIG.ui.archive
  const u = s.unit
  const area = { left: 6 * u, right: s.w - 6 * u, top: 18 * u, bottom: s.h - 38 * u }
  const x = frame(s, area, rows)
  const each = (area.bottom - area.top) / series.length
  series.forEach(({ name, values, now }, i) => {
    const top = area.top + i * each + 16 * u
    s.words(name, area.left, top - 7 * u, look.names)
    s.words(now, area.right, top - 7 * u, look.bright, 'right')
    // (Neighbours of the same shade in one piece.)
    let from = 0
    for (let n = 1; n <= rows.length; n++) {
      if (n < rows.length && shadeOf(values[n]) === shadeOf(values[from])) continue
      const left = x(rows[from].spin)
      const right = n < rows.length ? x(rows[n].spin) : area.right
      if (right > left) s.box(left, top, right - left, each - 18 * u, shadeOf(values[from]))
      from = n
    }
  })
  // The key to the shades.
  const y = s.h - 8 * u
  s.words(legend[0], area.left, y)
  for (let i = 0; i <= look.steps; i++) s.box(area.left + (30 + i * 10) * u, y - 4 * u, 10 * u, 8 * u, shadeOf(i / look.steps))
  s.words(legend[1], area.left + (46 + look.steps * 10) * u, y)
  if (picked !== null) pointer(s, x(rows[picked].spin), area)
  return x
}

/** Made up, used down: a bar a spin. */
export function drawBars(s: Sheet, rows: { spin: number; expedition: number }[], made: number[], used: number[], picked: number | null): XOf {
  const look = CONFIG.ui.archive
  const u = s.unit
  const area = { left: 44 * u, right: s.w - 8 * u, top: 18 * u, bottom: s.h - 20 * u }
  const x = frame(s, area, rows)
  const most = Math.max(1, ...made, ...used)
  const zero = (area.top + area.bottom) / 2
  const tall = zero - area.top
  for (const v of ticks(most, 3))
    for (const side of v ? [1, -1] : [1]) {
      const y = zero - ((v * side) / most) * tall
      s.box(area.left, y, area.right - area.left, 1, v ? look.grid : look.axis)
      s.words(figure(v), area.left - 5 * u, y, look.words, 'right')
    }
  for (let i = 1; i < rows.length; i++) {
    const left = x(rows[i - 1].spin)
    const wide = x(rows[i].spin) - left
    const gap = wide > 5 ? look.pixel : 0
    if (made[i] > 0) s.box(left, zero - (made[i] / most) * tall, wide - gap, (made[i] / most) * tall, look.made)
    if (used[i] > 0) s.box(left, zero + look.pixel, wide - gap, (used[i] / most) * tall, look.used)
  }
  if (picked !== null) pointer(s, x(rows[picked].spin), area)
  return x
}

/** A circle in `of` parts, clockwise from the top, the first `full` of them filled. */
export function drawRing(canvas: HTMLCanvasElement, full: number, of: number) {
  const look = CONFIG.ui.archive.ring
  const c = canvas.getContext('2d')!
  const [w, h] = [canvas.width, canvas.height]
  const outer = Math.min(w, h) / 2
  const part = (2 * Math.PI) / of
  c.clearRect(0, 0, w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [dx, dy] = [x + 0.5 - w / 2, y + 0.5 - h / 2]
      const r = Math.hypot(dx, dy)
      if (r > outer || r < outer - look.width) continue
      const turn = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI)
      const into = turn % part
      if (of > 1 && r * Math.sin(Math.min(into, part - into, Math.PI / 2)) < look.gap / 2) continue
      c.fillStyle = turn < full * part ? look.full : look.empty
      c.fillRect(x, y, 1, 1)
    }
  }
}
