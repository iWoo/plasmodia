// The welcome screen's search, before its rings: several weak signals glow around the screen, and one is a
// bit stronger. They appear once the stars have come to rest. Tapping that one opens it into the rings. Any tap also lets the browser play sound, wrong ones
// too, which is why it's here: phones don't count a drag or a long hold. Tried out in previews/welcome-rings/.

import { CONFIG } from './game/config'
import type { Signal } from './game/sounds'
import { t, type TextName } from './lang/text'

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
/** Seconds between one signal beginning to appear and the next. */
const APART = 0.3

/** What a wrong one turns out to be. */
const FALSE: TextName[] = [
  'search.false.pulsar',
  'search.false.solarWind',
  'search.false.echo',
  'search.false.debris',
  'search.false.beacon',
  'search.false.lightning',
  'search.false.background',
  'search.false.spam',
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

/** One soft round light, made once and then only copied. */
function makeGlow(color: string) {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 })
  const g = c.getContext('2d')!
  const light = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, strong] of [[0, 1], [0.25, 0.6], [0.55, 0.2], [1, 0]]) light.addColorStop(at, `rgba(0, 0, 0, ${strong})`)
  g.fillStyle = light
  g.fillRect(0, 0, 64, 64)
  // (Its colour, only where there's light.)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = color
  g.fillRect(0, 0, 64, 64)
  return c
}

/** One signal at (x, y), `shown` of it (0 to 1): a glow that swells and dims, specks that come and go, and a ripple at each swell. */
function drawSignal(g: CanvasRenderingContext2D, glow: HTMLCanvasElement, x: number, y: number, power: number, s: number, seed: number, shown: number) {
  const look = CONFIG.ui.welcome
  const R = 5 + 8 * power // (its ring, in pixels)
  // (Each at its own pace. The stronger it is, the less it dims.)
  const beat = s / (look.signalPulse * (0.85 + 0.3 * steady(seed))) + steady(seed + 3)
  const swell = 0.5 - 0.5 * Math.cos(beat * Math.PI * 2)
  const strong = (1 - look.signalDim * (1 - 0.5 * power) * (1 - swell)) * shown
  const wide = R * look.signalReach
  g.globalAlpha = look.signalGlow * (0.35 + 0.65 * power) * strong
  g.drawImage(glow, x - wide, y - wide, wide * 2, wide * 2)
  const full = (0.3 + 0.7 * power) * strong
  // (Static, of which more lies on a ring the stronger it is. Each speck fades out and comes back somewhere else in its own time, so some are always changing.)
  for (let i = 0; i < 14 + 60 * power; i++) {
    const life = s * look.signalSpecks + steady(i * 3 + seed + 1)
    const turn = Math.floor(life)
    const a = steady(i * 7 + turn * 13 + seed) * Math.PI * 2
    const r = steady(i * 5 + seed) < power ? R : R * 1.3 * Math.sqrt(steady(i * 11 + turn * 17 + seed))
    g.globalAlpha = full * Math.min(1, 1.5 * Math.sin((life - turn) * Math.PI))
    g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1)
  }
  const out = (beat + 0.5) % 1
  const r = R * (1 + 1.6 * out)
  g.globalAlpha = full * 0.7 * (1 - out) * Math.min(1, out * 5)
  const dots = Math.round(R * 2.6 * 3)
  for (let n = 0; n < dots; n++) {
    const a = (n / dots) * Math.PI * 2
    g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1)
  }
}

export interface Search {
  /** Draws it, `dt` seconds after the last time. */
  step: (ms: number, dt: number) => void
  /** How many signals could still be the one: those that have appeared and haven't been ruled out. */
  candidates: () => number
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
  let age = 0 // seconds since the welcome screen opened
  let drawnAt = 0
  const glow = makeGlow(look.farColor)
  /** When the nth one begins to appear. */
  const begins = (n: number) => look.warpSeconds + look.signalWait + n * APART

  const count = Math.max(1, Math.round(look.signals))
  const signals = shuffled(Array.from({ length: count }, (_, i) => i === 0)).map((real, i): Weak => {
    const button = Object.assign(document.createElement('button'), { type: 'button' })
    button.hidden = true
    button.setAttribute('aria-label', t(real && count > 1 ? 'search.strongest' : 'search.signal', { number: i + 1 }))
    // (For the tests, which work in any language.)
    if (real) button.dataset.real = ''
    const q: Weak = { real, button, seed: Math.floor(Math.random() * 900) + i * 1000, power: real ? between(WEAK[1], 1, look.standsOut) : between(WEAK[0], WEAK[1], Math.random()), fading: -1, x: 0, y: 0 }
    button.onclick = (e) => {
      e.stopPropagation()
      pick(q)
    }
    root.append(button)
    return q
  })

  const say = (name: TextName, seconds = 0) => {
    says.textContent = t(name)
    readFor = seconds
  }
  const prompt = (): TextName => (signals.filter((q) => q.fading < 0).length > 1 ? 'search.several' : 'search.one')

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
      say('search.found')
      navigator.vibrate?.(12)
      sound('found')
      return
    }
    q.fading = 0
    say(messages.pop() ?? FALSE[0], READ)
    sound('false')
  }
  root.onclick = () => {
    // (Before the first one, there's nothing to search for.)
    if (found || age < begins(0)) return
    say('search.empty', READ / 2)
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
      drawnAt = 0 // (a new size empties the picture: drawn again at once)
      says.style.top = `${top}px`
      Object.assign(canvas, { width: Math.ceil(w / PIXEL), height: Math.ceil(h / PIXEL) })
      Object.assign(canvas.style, { width: `${canvas.width * PIXEL}px`, height: `${canvas.height * PIXEL}px` })
      place(w, h)
    }
    if (readFor > 0) {
      readFor -= dt
      if (readFor <= 0 && !found) say(prompt())
    }
    age += dt
    // (No word about signals before there are any.)
    says.style.opacity = age < begins(0) ? '0' : ''
    if (found) foundFor += dt
    for (const q of signals) if (q.fading >= 0) q.fading += dt
    const finished = found !== null && foundFor >= GLIDE
    // (They change slowly: not every frame needs a new drawing, except on the way to the middle.)
    if (!found && ms - drawnAt < 1000 / look.signalFps - 4) return
    drawnAt = ms
    const way = smooth(Math.min(1, foundFor / GLIDE))
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = look.farColor
    const s = ms / 1000
    for (const [n, q] of signals.entries()) {
      const here = Math.min(1, Math.max(0, (age - begins(n)) / Math.max(0.01, look.signalFade)))
      // (Nothing to tap before there's something to see.)
      q.button.hidden = here < 0.15
      const left = smooth(here) * (q.fading < 0 ? 1 : 1 - q.fading / FADE)
      if (left <= 0) continue
      const mine = q === found
      const power = mine ? between(q.power, 1, way) : q.power
      drawSignal(g, glow, (mine ? between(q.x, w / 2, way) : q.x) / PIXEL, (mine ? between(q.y, h / 2, way) : q.y) / PIXEL, power, s, q.seed, left)
    }
    g.globalAlpha = 1
    if (finished) {
      stop()
      onFound()
    }
  }

  say(prompt())
  const candidates = () => signals.filter((q) => !q.button.hidden && q.fading < 0).length
  return { step, stop, candidates }
}
