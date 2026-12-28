// The clock: the time of day at the Command Center, seen from the side with the sky wheeling over it.
// The sky is a wheel larger than the clock, turning round a point low behind the Command Center, so the
// horizon is hidden there: all day at noon, all night at midnight. The sun has a smaller circle of its
// own, just inside the clock's edge. Drawn pixel by pixel, so it matches the pixel art. Its looks:
// CONFIG.ui.clock. (The Command Center's lights are holes in its picture, with a strip of colour behind them.)

import { useLayoutEffect, useRef } from 'react'
import type { Hud } from './game/Game'
import { CONFIG } from './game/config'
import { shiftRgb } from './game/skySun'
import { plain, spinText } from './format'
import { t } from './lang/text'
import { useTip } from './useTip'

/** The clock's size in its own pixels: a circle this wide, with the Command Center standing on its lower part. */
const SIZE = 40
const MIDDLE = SIZE / 2
/** Stars on the night side: degrees from midnight, distance from the point the sky turns round, brightness. */
const STARS = [
  [2, 36, 0.95], [-14, 32, 0.5], [16, 31, 0.75], [-25, 35, 0.85], [28, 34, 0.6], [-4, 26.5, 0.6],
  [-31, 26, 0.7], [27, 24, 0.45], [-43, 32, 0.45], [42, 29, 0.9], [-49, 23, 0.9], [55, 35, 0.55],
  [-61, 31, 0.75], [62, 23, 0.5], [-72, 36, 0.6], [73, 32, 0.8], [-70, 22, 0.45], [10, 24, 0.5],
  [-9, 38, 0.5], [9, 28.5, 0.4], [-20, 29, 0.45], [36, 37, 0.5], [-35, 38, 0.55], [21, 37.5, 0.65],
].map(([deg, away, light]) => ({ x: away * Math.sin((deg * Math.PI) / 180), y: away * Math.cos((deg * Math.PI) / 180), light }))

type Rgb = [number, number, number]
const rgbOf = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const blend = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as Rgb
const clamp = (n: number) => Math.min(1, Math.max(0, n))

/** `time`: 0 noon, 0.25 sunset, 0.5 midnight, 0.75 sunrise. The sky turns counterclockwise, as the sun goes from right to left. */
function drawSky(g: CanvasRenderingContext2D, time: number) {
  const c = CONFIG.ui.clock
  const sun = shiftRgb(...rgbOf(c.sun), CONFIG.sun.hue)
  const day = blend([255, 255, 255], sun, c.sunInSky)
  const night = rgbOf(c.night)
  const turn = -time * Math.PI * 2
  const sin = Math.sin(turn)
  const cos = Math.cos(turn)
  const image = g.createImageData(SIZE, SIZE)
  /** A pixel, if it's inside the round window. */
  const put = (x: number, y: number, colour: Rgb) => {
    if (Math.hypot(x + 0.5 - MIDDLE, y + 0.5 - MIDDLE) <= MIDDLE) image.data.set([...colour, 255], (y * SIZE + x) * 4)
  }
  const reach = Math.max(0.5, c.dusk)
  const steps = Math.max(1, Math.round(c.duskSteps))
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const towardNoon = (x + 0.5 - MIDDLE) * sin - (y + 0.5 - c.pivot) * cos
      put(x, y, blend(day, night, Math.round(clamp((reach - towardNoon) / (reach * 2)) * steps) / steps))
    }
  }
  for (const s of STARS) {
    const x = Math.round(MIDDLE - 0.5 + s.x * cos - s.y * sin)
    const y = Math.round(c.pivot - 0.5 + s.x * sin + s.y * cos)
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue
    const i = (y * SIZE + x) * 4
    put(x, y, blend([image.data[i], image.data[i + 1], image.data[i + 2]], [255, 255, 255], s.light))
  }
  const sx = Math.round(MIDDLE - 0.5 + c.sunPath * sin)
  const sy = Math.round(MIDDLE - 0.5 - c.sunPath * cos)
  const r = Math.ceil(c.sunSize)
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.hypot(x, y) <= c.sunSize) put(sx + x, sy + y, sun)
  g.putImageData(image, 0, 0)
}

export function DayClock({ clock, spin }: { clock: NonNullable<Hud['clock']>; spin: Hud['spin'] }) {
  const [tip, tipEvents] = useTip()
  const canvas = useRef<HTMLCanvasElement>(null)
  const { time, icon } = clock
  useLayoutEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (g) drawSky(g, time)
  }, [time])
  const c = CONFIG.ui.clock
  const lamp = blend(rgbOf(c.lampNight), rgbOf(c.lampDay), clamp((Math.cos(time * Math.PI * 2) + 0.3) / 0.6))
  return (
    <>
      <div className="day-clock" {...tipEvents}>
        <span className="day-clock-sky"><canvas ref={canvas} width={SIZE} height={SIZE} /></span>
        <i className="day-clock-lamp" style={{ background: `rgb(${lamp})` }} />
        <img src={icon} alt={t('clock.name')} draggable={false} />
      </div>
      {tip && (
        <div className="temp-tip clock-tip">
          {spin && <div className="title">{spinText(spin)}</div>}
          <div>{t('clock.tip')}</div>
          <div>{t('clock.dayLength', { minutes: plain(Math.round((CONFIG.day.length / 60) * 10) / 10) })}</div>
        </div>
      )}
    </>
  )
}
