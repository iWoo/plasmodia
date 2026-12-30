// The rings of the welcome screen (WelcomeScreen.tsx), also used when the connection is lost (ConnectionLost.tsx).
// Their look: CONFIG.ui.welcome.

import { CONFIG } from './game/config'

/** Screen points per pixel of the drawing. */
export const PIXEL = 2

const steady = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export const mix = (from: string, to: string, t: number) => {
  const b = rgb(to)
  return `rgb(${rgb(from).map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`
}

/** One ring: ragged dots, then (as `clean` goes to 1) a wave with peaks all the way round. */
export function ring(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, s: number, clean: number, seed: number) {
  const look = CONFIG.ui.welcome
  const steps = Math.ceil(r * 7)
  const tick = Math.floor(s * 24)
  for (let n = 0; n < steps; n++) {
    const a = (n / steps) * Math.PI * 2
    const loud = 0.3 + 0.7 * steady(Math.floor(n / 14) + tick * 13 + seed)
    const wild = (steady(Math.floor(n / 3) * 3 + tick * 977 + seed) * 2 - 1) * 0.2 * loud * look.jitter * (1 - clean)
    const at = r * (1 + wild + Math.sin(a * look.peaks + s * 2) * look.peakHeight * (0.35 + 0.65 * clean))
    for (const thick of [0, 1]) g.fillRect(Math.round(cx + Math.cos(a) * (at + thick)), Math.round(cy + Math.sin(a) * (at + thick)), 1, 1)
  }
}

/** How big the planet is in far orbit on a screen this size (its radius, in points): the rings are as big. */
export const ringRadius = (w: number, h: number) => Math.min(w, h) * CONFIG.globe.radius * CONFIG.globe.far.scale

/** Fits the rings' canvas round them, and gives their radius in its pixels (the peaks' outer edge, two pixels thick, lies on the planet's edge). */
export function fitRings(canvas: HTMLCanvasElement, R: number) {
  const { ringOffset, peakHeight } = CONFIG.ui.welcome
  const r = Math.max(8, (R + ringOffset) / PIXEL - 2) / (1 + peakHeight)
  const W = Math.ceil((R / PIXEL) * 2.6) * 2
  const H = Math.ceil((R / PIXEL) * 1.6) * 2
  if (canvas.width !== W * 2 || canvas.height !== H) {
    Object.assign(canvas, { width: W * 2, height: H })
    Object.assign(canvas.style, { width: `${W * 2 * PIXEL}px`, height: `${H * PIXEL}px` })
  }
  return { r, W, H }
}

/** Clears the rings behind the clocks in the middle, so they stay readable. */
export function clearBehind(g: CanvasRenderingContext2D, times: HTMLElement, W: number, H: number) {
  for (const e of times.children as unknown as HTMLElement[]) {
    const cw = Math.round(e.offsetWidth / PIXEL + 3)
    g.clearRect(Math.round(W - cw / 2), Math.round(H / 2 + (e.offsetTop - times.offsetHeight / 2) / PIXEL) - 1, cw, Math.round(e.offsetHeight / PIXEL) + 2)
  }
}

/** The space from the rings' middle to the words above and below them: clear of their jitter. */
export const wordsGap = (R: number, h: number) => R * 1.12 + (h < 450 ? 4 : 20)

/** The planet's time of day (0 noon, 0.5 midnight) in centispins: hundredths of a day, from midnight. 50.0 is noon. */
export const centispins = (time: number) => (((time + 0.5) % 1) * 100).toFixed(1)
