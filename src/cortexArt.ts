// What's drawn in code for the Cortex (Cortex.tsx), as pixels, each two of the screen's: the circuit lines from
// the slots up to the building's picture, the bay behind the column, and the orbiter's window along the top.
// Colours: CONFIG.ui.cortex. (Tried out in previews/chip-rack/.)

import { CONFIG } from './game/config'

/** Slots in a row; the size of one, and from one to the next (screen pixels at 100% interface size). */
export const ACROSS = 5
export const CELL = 48
export const PITCH = 62
/** The lines' picture: its width, and the part over the first row of slots, with the building in it. */
const WIDE = 148
const HEADER = 46
const ROW = PITCH / 2
export const linesSize = (rows: number) => ({ width: WIDE, height: HEADER + rows * ROW })

type Point = [x: number, y: number]
/** The building's picture: its middle, and half its size. */
const ICON = { x: 74, y: 16, half: 17 }

/**
 * A slot's line, as corners from the slot to the building's picture. Lines run up the gaps between the columns, and the
 * slots beside a gap share one: the first column's to the picture's left side, the last's to its right, the rest from below.
 */
function cornersOf(slot: number): Point[] {
  const row = Math.floor(slot / ACROSS)
  const y = HEADER + row * ROW + 12
  const left = (slot % ACROSS) * ROW
  const right = left + CELL / 2
  const mid = (left + right) / 2
  // Which gap it uses: x is the line's place in it.
  const lane = mid < 25 ? 26 : mid > 123 ? 122 : mid < 50 ? 57 : mid > 98 ? 91 : row % 2 ? 60 : 88
  const start: Point[] = lane <= left ? [[left, y], [lane + 2, y], [lane, y - 2]] : [[right - 1, y], [lane - 2, y], [lane, y - 2]]
  if (lane === 26) return [...start, [26, ICON.y + 6], [32, ICON.y], [ICON.x - ICON.half, ICON.y]]
  if (lane === 122) return [...start, [122, ICON.y + 6], [116, ICON.y], [ICON.x + ICON.half, ICON.y]]
  const pin = { 57: 63, 60: 68, 88: 80, 91: 85 }[lane]!
  return [...start, [lane, HEADER - 4], [pin, HEADER - 4 - Math.abs(pin - lane)], [pin, ICON.y + ICON.half]]
}

const lines: Point[][] = []
/** Every pixel of a slot's line, from the slot up. */
function lineOf(slot: number): Point[] {
  if (lines[slot]) return lines[slot]
  const out: Point[] = []
  const corners = cornersOf(slot)
  for (let i = 1; i < corners.length; i++) {
    const [[x0, y0], [x1, y1]] = [corners[i - 1], corners[i]]
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1
    for (let k = i > 1 ? 1 : 0; k <= n; k++) out.push([Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n)])
  }
  return (lines[slot] = out)
}

/** A board's circuit lines: lit from the slots with a chip in them. */
export function drawLines(canvas: HTMLCanvasElement, fitted: boolean[]) {
  const g = canvas.getContext('2d')
  if (!g) return
  const c = CONFIG.ui.cortex
  g.clearRect(0, 0, canvas.width, canvas.height)
  // (First every line dark, then the ones in use lit over them.)
  for (const lit of [false, true])
    fitted.forEach((on, slot) => {
      if (lit && !on) return
      const line = lineOf(slot)
      g.fillStyle = lit ? c.litColor : c.lineColor
      for (const [x, y] of line) g.fillRect(x, y, 1, 1)
      // A solder point where it leaves the slot.
      g.fillStyle = lit ? c.sparkColor : c.solderColor
      g.fillRect(line[0][0] - 1, line[0][1] - 1, 2, 2)
    })
  // The building's socket. (Its picture is laid over it.)
  g.fillStyle = c.socketColor
  g.fillRect(ICON.x - 17, ICON.y - 16, 34, 33)
  g.strokeStyle = c.solderColor
  g.strokeRect(ICON.x - 16.5, ICON.y - 15.5, 33, 32)
}

/** Sparks running from the fitted chips up to the building, at this moment (milliseconds). `still`: none. */
export function drawSparks(canvas: HTMLCanvasElement, fitted: boolean[], now: number, still: boolean) {
  const g = canvas.getContext('2d')
  if (!g) return
  g.clearRect(0, 0, canvas.width, canvas.height)
  if (still) return
  const c = CONFIG.ui.cortex
  fitted.forEach((on, slot) => {
    if (!on) return
    const line = lineOf(slot)
    const at = Math.floor(now / 22 + slot * 61) % (line.length + 50)
    ;['#ffffff', c.sparkColor, c.litColor].forEach((color, k) => {
      const p = line[at - k]
      if (!p) return
      g.fillStyle = color
      g.fillRect(p[0], p[1], 1, 1)
    })
  })
}

/** The bay's wall behind the column: ribs, plates and lamps. */
export function drawBay(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')
  if (!g) return
  const { width: w, height: h } = canvas
  const { litColor } = CONFIG.ui.cortex
  const box = (color: string, x: number, y: number, wide: number, high: number) => {
    g.fillStyle = color
    g.fillRect(x, y, wide, high)
  }
  box('#0d131b', 0, 0, w, h)
  const mid = Math.floor(w / 2)
  for (let x = 8; x < mid; x += 34)
    for (const rib of [mid - x - 1, mid + x]) {
      box('#18212c', rib - 3, 0, 7, h)
      box('#263240', rib - 3, 0, 1, h)
      for (let y = 9; y < h; y += 26) {
        box('#080c11', rib - 17, y + 13, 14, 1)
        box('#34424f', rib, y, 1, 1)
      }
      // A lamp down every other rib.
      if ((x - 8) % 68) {
        box('#123640', rib - 1, 20, 3, h - 40)
        box(litColor, rib, 22, 1, h - 44)
      }
    }
  const shade = g.createLinearGradient(0, 0, w, 0)
  shade.addColorStop(0, '#05080c00')
  shade.addColorStop(0.5, '#05080cd0')
  shade.addColorStop(1, '#05080c00')
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)
}

/** The same "random" number for the same place, every time. */
const chance = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

/** The orbiter's window: stars, and the planet's edge turning slowly by below. */
export function drawWindow(canvas: HTMLCanvasElement, seconds: number) {
  const g = canvas.getContext('2d')
  if (!g) return
  const { width: w, height: h } = canvas
  g.fillStyle = '#020308'
  g.fillRect(0, 0, w, h)
  const span = w + 40
  for (let i = 0; i < (w * h) / 260; i++) {
    const x = (chance(i + 3) * span - (seconds / 2) * (0.5 + chance(i + 3.3)) + 1e6 * span) % span
    g.fillStyle = `rgba(210, 225, 255, ${0.25 + 0.6 * chance(i + 3.6)})`
    g.fillRect(Math.floor(x), Math.floor(chance(i + 3.1) * h), 1, 1)
  }
  // (A big circle whose top just reaches into the window.)
  const [cx, cy, r] = [w / 2, 215, 203]
  for (let y = 9; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [dx, dy] = [(x - cx) / r, (y - cy) / r]
      const far = Math.hypot(dx, dy)
      if (far > 1) {
        if (far < 1 + 3 / r) {
          g.fillStyle = '#3a90b040'
          g.fillRect(x, y, 1, 1)
        }
        continue
      }
      const a = (x + seconds * 2) / 13
      const land = Math.sin(a + Math.sin(y / 9) * 1.3) + Math.sin(a * 0.43 + y / 7) + 0.5 * Math.sin(a * 2.1 - y / 4)
      const light = Math.max(0.16, Math.min(1, 0.75 - dx * 0.6 - dy * 0.25)) * (1 - 0.35 * far ** 6)
      const tone = (v: number) => Math.round((v * light) / 6) * 6
      const [red, green, blue] = dy < -0.9 ? [206, 218, 224] : land > 0.55 ? [92, 62, 68] : land > 0.3 ? [70, 50, 58] : [38, 84, 102]
      g.fillStyle = `rgb(${tone(red)}, ${tone(green)}, ${tone(blue)})`
      g.fillRect(x, y, 1, 1)
    }
  // The frame between the panes.
  g.fillStyle = '#1a2430'
  for (let x = Math.floor(w / 2) % 58; x < w; x += 58) g.fillRect(x - 1, 0, 3, h)
}
