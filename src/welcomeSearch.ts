// The welcome screen's search, before its rings: several weak signals flicker around the screen, and one is a
// bit stronger. Tapping that one opens it into the rings. Any tap also lets the browser play sound, wrong ones
// too, which is why it's here: phones don't count a drag or a long hold. Tried out in previews/welcome-rings/.

import { CONFIG } from './game/config'
import type { Signal } from './game/sounds'

/** Screen points per pixel of the drawing (as the rings). */
const PIXEL = 2
/** The size of the invisible button on each signal, in screen points (as .welcome-search button in index.css). */
const TOUCH = 56
/** How strong the weak ones are (0 to 1). */
const WEAK = [0.12, 0.36]
/** Seconds: a wrong one fading, the right one gliding to the middle, and a message staying up. */
const FADE = 0.5
const GLIDE = 0.6
const READ = 3

const SEVERAL = 'Several signals. Tap the strongest.'
const ONE = 'Signal detected. Tap to receive.'
const EMPTY = 'Only static there.'
const FOUND = 'Carrier found. Tuning in.'
/** What a wrong one turns out to be. */
const FALSE = [
  'Pulsar. Regular, but natural.',
  'Solar wind. No carrier.',
  'Echo of our own hail.',
  'Reflection off orbital debris.',
  'Old beacon. Its sender is long gone.',
  'Lightning in the upper atmosphere.',
  'Background radiation. Keep listening.',
  '... Ship warranty? A spam beacon.',
]

const steady = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
const between = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)
const shuffled = <T>(list: T[]) => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v)

interface Weak {
  real: boolean
  button: HTMLButtonElement
  seed: number
  power: number
  /** Seconds since it began to fade (-1: it hasn't). */
  fading: number
  x: number
  y: number
}

/** One signal: static, of which more lies on a ring the stronger it is. */
function drawSignal(g: CanvasRenderingContext2D, x: number, y: number, power: number, s: number, seed: number) {
  const tick = Math.floor(s * 12)
  const R = 5 + 8 * power
  for (let i = 0; i < 14 + 60 * power; i++) {
    const a = steady(i * 7 + tick * 13 + seed) * Math.PI * 2
    const r = steady(i * 5 + seed) < power ? R : R * 1.3 * Math.sqrt(steady(i * 11 + tick * 17 + seed))
    g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1)
  }
}

export interface Search {
  /** Draws it, `dt` seconds after the last time. */
  step: (ms: number, dt: number) => void
  stop: () => void
}

/**
 * Fills `root` (an empty layer over the welcome screen) with the search. `words`: what the signals keep clear of;
 * the messages go under the last of them. `onFound`: the real one has reached the middle.
 */
export function createSearch(root: HTMLElement, words: HTMLElement[], sound: (what: Signal) => void, onFound: () => void): Search {
  const look = CONFIG.ui.welcome
  const canvas = document.createElement('canvas')
  const says = Object.assign(document.createElement('div'), { className: 'welcome-says' })
  says.setAttribute('role', 'status')
  root.replaceChildren(canvas, says)
  const g = canvas.getContext('2d')!
  const messages = shuffled(FALSE)
  let found: Weak | null = null
  let foundFor = 0
  let readFor = 0
  let size = ''
  let stopped = false

  const count = Math.max(1, Math.round(look.signals))
  const signals = shuffled(Array.from({ length: count }, (_, i) => i === 0)).map((real, i): Weak => {
    const button = Object.assign(document.createElement('button'), { type: 'button' })
    button.setAttribute('aria-label', `${real && count > 1 ? 'Stronger signal' : 'Signal'} ${i + 1}`)
    const q: Weak = { real, button, seed: Math.floor(Math.random() * 900) + i * 1000, power: real ? between(WEAK[1], 1, look.standsOut) : between(WEAK[0], WEAK[1], Math.random()), fading: -1, x: 0, y: 0 }
    button.onclick = (e) => {
      e.stopPropagation()
      pick(q)
    }
    root.append(button)
    return q
  })

  const say = (text: string, seconds = 0) => {
    says.textContent = text
    readFor = seconds
  }
  const prompt = () => (signals.filter((q) => q.fading < 0).length > 1 ? SEVERAL : ONE)

  /** Random places, clear of the words, the edges and each other. */
  function place(w: number, h: number) {
    const edge = TOUCH / 2 + 6
    const pad = TOUCH / 2 - 4
    const taken = [...words, says].map((e) => {
      const range = document.createRange()
      range.selectNodeContents(e)
      return range.getBoundingClientRect()
    })
    const clear = (x: number, y: number) => taken.every((r) => x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad)
    const put: { x: number; y: number }[] = []
    for (const q of signals) {
      let best: { x: number; y: number; room: number } | null = null
      // (The first spot that's well apart; or else the roomiest of all those tried.)
      for (let n = 0; n < 300; n++) {
        const x = between(edge, w - edge, Math.random())
        const y = between(edge, h - edge, Math.random())
        if (!clear(x, y)) continue
        const room = Math.min(Infinity, ...put.map((o) => Math.hypot(o.x - x, o.y - y)))
        if (!best || room > best.room) best = { x, y, room }
        if (room > TOUCH * 1.8) break
      }
      q.x = best?.x ?? w / 2
      q.y = best?.y ?? h / 2
      put.push(q)
      Object.assign(q.button.style, { left: `${q.x}px`, top: `${q.y}px` })
    }
  }

  function pick(q: Weak) {
    if (found || q.fading >= 0) return
    q.button.remove()
    if (q.real) {
      found = q
      for (const o of signals) if (o !== q && o.fading < 0) o.fading = 0
      say(FOUND)
      navigator.vibrate?.(12)
      sound('found')
      return
    }
    q.fading = 0
    say(messages.pop() ?? FALSE[0], READ)
    sound('false')
  }
  root.onclick = () => {
    if (found) return
    say(EMPTY, READ / 2)
    sound('empty')
  }

  function stop() {
    stopped = true
    root.onclick = null
    root.replaceChildren()
  }

  function step(ms: number, dt: number) {
    const w = root.clientWidth
    const h = root.clientHeight
    if (stopped || !w) return
    const top = words[words.length - 1].getBoundingClientRect().bottom + 6
    // (Placed again when the screen changes, or the words on it have moved to fit.)
    const fits = `${w} ${h} ${Math.round(top)}`
    if (size !== fits) {
      size = fits
      says.style.top = `${top}px`
      Object.assign(canvas, { width: Math.ceil(w / PIXEL), height: Math.ceil(h / PIXEL) })
      Object.assign(canvas.style, { width: `${canvas.width * PIXEL}px`, height: `${canvas.height * PIXEL}px` })
      place(w, h)
    }
    if (readFor > 0) {
      readFor -= dt
      if (readFor <= 0 && !found) say(prompt())
    }
    if (found) foundFor += dt
    const way = smooth(Math.min(1, foundFor / GLIDE))
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = look.farColor
    const s = ms / 1000
    for (const q of signals) {
      if (q.fading >= 0) q.fading += dt
      const left = q.fading < 0 ? 1 : 1 - q.fading / FADE
      if (left <= 0) continue
      const mine = q === found
      const power = mine ? between(q.power, 1, way) : q.power
      // (Weak ones keep dropping out. The real one hardly does.)
      if (!mine && steady(Math.floor(s * 7) + q.seed) > 0.45 + 0.7 * power) continue
      g.globalAlpha = (0.3 + 0.7 * power) * left
      drawSignal(g, (mine ? between(q.x, w / 2, way) : q.x) / PIXEL, (mine ? between(q.y, h / 2, way) : q.y) / PIXEL, power, s, q.seed)
    }
    g.globalAlpha = 1
    if (found && foundFor >= GLIDE) {
      stop()
      onFound()
    }
  }

  say(prompt())
  return { step, stop }
}
