// The Status Report's blueprint: a plan of the card in a few blues, shown in its place until it's generated (StatusCard.tsx). A sample
// station, not the player's own. Its measurements are the card's (game/statusCard.ts); pixel size and colours: CONFIG.ui.statusCard.blueprint.

import { CONFIG } from './game/config'
import { CARD, type CardDesign } from './game/statusCard'

type Kind = 'command' | 'solar' | 'mine' | 'dome' | 'tank' | 'laser'
/** The sample station: what stands where, in sectors from the Command Center, each wired to the one before it in its row.
 * (None where the planet's box goes, at the bottom right.) */
const STATION: [Kind, number, number][][] = [
  [['solar', -3, 0], ['solar', -5, -1], ['dome', -6, 1]],
  [['mine', 2, -2], ['tank', 4, -1], ['laser', 6, -2]],
  [['dome', 0, -3], ['solar', 2, -4], ['laser', -2, -4]],
  [['tank', 0, 3], ['mine', -2, 4], ['solar', -4, 3]],
]
/** Pixels of the blueprint to a sector. */
const SECTOR = 11

export function drawBlueprint(canvas: HTMLCanvasElement, design: CardDesign) {
  const g = canvas.getContext('2d')
  if (!g) return
  const { pixel, colours } = CONFIG.ui.statusCard.blueprint
  const size = (v: number) => Math.round(v / pixel)
  const W = size(CARD.width)
  const H = size(CARD.height)
  const high = size(CARD.high)
  canvas.width = W
  canvas.height = H

  const fill = (x: number, y: number, w: number, h: number, colour: string) => {
    g.fillStyle = colour
    g.fillRect(x, y, w, h)
  }
  const frame = (x: number, y: number, w: number, h: number, colour: string) => {
    fill(x, y, w, 1, colour)
    fill(x, y + h - 1, w, 1, colour)
    fill(x, y, 1, h, colour)
    fill(x + w - 1, y, 1, h, colour)
  }
  const grid = (x: number, y: number, w: number, h: number) => {
    fill(x, y, w, h, colours.paper)
    for (let i = SECTOR; i < w; i += SECTOR) fill(x + i, y, 1, h, colours.grid)
    for (let j = SECTOR; j < h; j += SECTOR) fill(x, y + j, w, 1, colours.grid)
  }
  /** A round line, one pixel wide. squash: how wide it is (1: a circle). `part`: which of its pixels to draw, by their direction. */
  const ring = (cx: number, cy: number, r: number, colour: string, squash = 1, part: (x: number, y: number) => boolean = () => true) => {
    const steps = Math.ceil(r * 8)
    const done = new Set<string>()
    for (let n = 0; n < steps; n++) {
      const a = (n / steps) * 2 * Math.PI
      const [x, y] = [Math.cos(a), Math.sin(a)]
      const at = [Math.round(cx + x * r * squash), Math.round(cy + y * r)] as const
      if (!part(x, y) || done.has(at.join())) continue
      done.add(at.join())
      fill(at[0], at[1], 1, 1, colour)
    }
  }

  const building = (kind: Kind, x: number, y: number) => {
    const half = kind === 'command' ? 8 : 4
    fill(x - half, y - half, half * 2 + 1, half * 2 + 1, colours.paper)
    frame(x - half, y - half, half * 2 + 1, half * 2 + 1, colours.line)
    if (kind === 'command') {
      ring(x, y, 6, colours.bright)
      ring(x, y, 3, colours.line)
      fill(x, y, 1, 1, colours.bright)
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fill(x + dx * 7, y + dy * 7, 1, 1, colours.bright)
    } else if (kind === 'solar') {
      frame(x - 3, y - 2, 7, 5, colours.bright)
      fill(x, y - 2, 1, 5, colours.bright)
      fill(x - 3, y, 7, 1, colours.bright)
    } else if (kind === 'mine') {
      for (let n = 0; n <= 3; n++) for (const [dx, dy] of [[n, n - 3], [-n, n - 3], [n, 3 - n], [-n, 3 - n]]) fill(x + dx, y + dy, 1, 1, colours.bright)
      fill(x, y, 1, 1, colours.bright)
    } else if (kind === 'dome') {
      ring(x, y + 2, 3, colours.bright, 1, (_, dy) => dy <= 0.01)
      fill(x - 3, y + 2, 7, 1, colours.bright)
      fill(x, y, 1, 2, colours.line)
    } else if (kind === 'tank') {
      frame(x - 2, y - 3, 5, 7, colours.bright)
      fill(x - 1, y, 3, 1, colours.bright)
    } else {
      ring(x, y, 3, colours.bright)
      fill(x, y, 4, 1, colours.bright)
      fill(x, y, 1, 1, colours.bright)
    }
  }

  /** The station, wired up: across first, then down. */
  const station = (cx: number, cy: number) => {
    for (const row of STATION) {
      let [x, y] = [cx, cy]
      for (const [, tx, ty] of row) {
        const [x1, y1] = [cx + tx * SECTOR, cy + ty * SECTOR]
        for (let i = Math.min(x, x1); i <= Math.max(x, x1); i++) if (i % 3) fill(i, y, 1, 1, colours.line)
        for (let j = Math.min(y, y1); j <= Math.max(y, y1); j++) if (j % 3) fill(x1, j, 1, 1, colours.line)
        ;[x, y] = [x1, y1]
      }
    }
    building('command', cx, cy)
    for (const [kind, tx, ty] of STATION.flat()) building(kind, cx + tx * SECTOR, cy + ty * SECTOR)
  }

  /** The planet: its outline, lines of latitude and longitude, and its night side hatched. */
  const planet = (cx: number, cy: number, r: number) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue
        // (Lit from the left, as on the card.)
        const night = x > Math.sqrt(r * r - y * y) * 0.3
        fill(cx + x, cy + y, 1, 1, night && (x + y) % 3 === 0 ? colours.grid : colours.paper)
      }
    for (const share of [-0.67, -0.33, 0, 0.33, 0.67]) {
      const half = Math.floor(Math.sqrt(1 - share * share) * r)
      fill(cx - half, cy + Math.round(share * r), half * 2 + 1, 1, share ? colours.grid : colours.line)
    }
    for (const squash of [0.38, 0.75]) ring(cx, cy, r, colours.grid, squash)
    fill(cx, cy - r, 1, r * 2, colours.line)
    ring(cx, cy, r, colours.bright)
    // Its axis (there's no room for it in the corner).
    if (design !== 'planet') return
    fill(cx, cy - r - 4, 1, 4, colours.line)
    fill(cx, cy + r + 1, 1, 4, colours.line)
  }

  // ---------- The picture ----------
  grid(0, 0, W, high)
  const middle = { x: size(CARD.middle.x), y: size(CARD.middle.y) }
  const { box } = CARD
  if (design === 'planet') planet(middle.x, middle.y, size(CARD.planetRadius))
  else station(middle.x, middle.y)
  if (design === 'both') {
    const [x, y, side] = [size(box.x), size(box.y), size(box.size)]
    fill(x, y, side, side, colours.paper)
    planet(x + Math.floor(side / 2), y + Math.floor(side / 2), size(CARD.cornerRadius))
    frame(x, y, side, side, colours.bright)
  }

  // ---------- The words and numbers, as bars ----------
  const edge = size(CARD.edge)
  const wide = W - edge * 2
  fill(edge, 8, 54, 6, colours.line)
  fill(edge, 19, 32, 3, colours.grid)
  fill(0, high, W, H - high, colours.paper)
  fill(0, high, W, 1, colours.line)
  let y = high
  fill(edge, y + 7, 44, 4, colours.line)
  fill(W - edge - 22, y + 5, 22, 7, colours.bright)
  y += size(CARD.rows.index)
  const columns = (n: number, draw: (x: number, room: number, k: number) => void) => {
    for (let k = 0; k < n; k++) draw(edge + Math.round((k * wide) / n), Math.floor(wide / n), k)
  }
  columns(5, (x, room, k) => {
    frame(x, y, room - 3, 3, colours.line)
    fill(x, y, Math.round((room - 3) * [0.7, 0.5, 0.6, 0.35, 0.2][k]), 3, colours.bright)
    fill(x, y + 6, 16, 2, colours.grid)
  })
  y += size(CARD.rows.parts)
  columns(5, (x) => {
    fill(x, y + 7, 20, 2, colours.grid)
    fill(x, y + 13, 14, 4, colours.line)
  })
  y += size(CARD.rows.numbers)
  columns(4, (x) => {
    frame(x, y + 7, 6, 6, colours.line)
    fill(x + 8, y + 8, 18, 4, colours.line)
  })
  y += size(CARD.rows.gathered)
  fill(edge, y, wide, 1, colours.grid)
  for (const x of [edge, Math.round(W / 2) - 11, W - edge - 22]) fill(x, y + 5, 22, 2, colours.grid)
  frame(0, 0, W, H, colours.line)
}
