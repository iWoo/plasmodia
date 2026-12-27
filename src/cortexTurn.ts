// How the Cortex turns (Cortex.tsx): a heavy column on a spring. It goes a little past its place, then back. A
// finger can drag it, and a flick carries it on. Only numbers here: `moved` is called whenever it has turned.
// (Tried out in previews/chip-rack/.)

import { CONFIG } from './game/config'

export interface TurnEvents {
  /** It has turned: put the sides where they are now. */
  moved: () => void
  /** A side went past the front. */
  passed: () => void
  /** It reached its place. */
  snapped: () => void
}

/** The furthest a flick carries it on, in sides. */
const FLICK_MOST = 3

export class Turner {
  /** Which side is in front: 0, 1, 2 ... with parts of a turn between, and no end either way. */
  pos: number
  /** It's turning, or held by a finger. target: the side it's on its way to (null: held). */
  moving: { target: number | null } | null = null
  private count: number
  private events: TurnEvents
  private frame = 0
  private heard: number

  constructor(count: number, pos: number, events: TurnEvents) {
    this.count = count
    this.pos = this.heard = pos
    this.events = events
  }

  /** The side in front, 0 to count - 1. */
  get front() {
    return this.wrap(Math.round(this.pos))
  }
  private wrap(n: number) {
    return ((n % this.count) + this.count) % this.count
  }
  /** How far a side is from the front, the short way round (sides; before it: negative). */
  away(side: number) {
    return this.wrap(side - this.pos + this.count / 2) - this.count / 2
  }

  turnBy(sides: number) {
    this.goTo(Math.round(this.moving?.target ?? this.pos) + sides)
  }

  /** `speed`: sides a second it already has. */
  private goTo(target: number, speed = 0) {
    const { turnSeconds, overshoot } = CONFIG.ui.cortex
    cancelAnimationFrame(this.frame)
    const away = this.pos - target
    if (Math.abs(away) < 0.001 && !speed) {
      this.events.snapped()
      return this.stop(target)
    }
    const start = performance.now()
    // How far it goes past, as a share of the way there: the same few degrees however long the turn was.
    const past = Math.min(0.3, overshoot / Math.max(1, Math.abs(away)))
    const damping = past > 0.001 ? -Math.log(past) / Math.hypot(Math.PI, Math.log(past)) : 1
    const fast = 3.2 / turnSeconds / Math.max(0.4, damping) / Math.sqrt(Math.max(1, Math.abs(away)))
    const swing = fast * Math.sqrt(Math.max(1e-6, 1 - damping ** 2))
    const b = (speed + damping * fast * away) / swing
    let landed = false
    this.moving = { target }
    const step = (now: number) => {
      const s = Math.max(0, now - start) / 1000
      const left = Math.exp(-damping * fast * s)
      const offset = left * (away * Math.cos(swing * s) + b * Math.sin(swing * s))
      this.pos = target + offset
      // (The clunk: when it first reaches its place.)
      if (!landed && (Math.sign(offset) !== Math.sign(away) || Math.abs(offset) < 0.01)) {
        landed = true
        this.heard = target
        this.events.snapped()
      }
      if (landed && left * Math.hypot(away, b) < 0.002) return this.stop(target)
      this.turned()
      this.frame = requestAnimationFrame(step)
    }
    this.frame = requestAnimationFrame(step)
  }

  private stop(at: number) {
    this.moving = null
    this.pos = this.heard = this.wrap(at)
    this.events.moved()
  }

  private turned() {
    const side = Math.round(this.pos)
    if (side !== this.heard) {
      this.heard = side
      this.events.passed()
    }
    this.events.moved()
  }

  /** A press on it. `width`: how far a finger moves for one side (screen points). `dragged` is called at the end if it was turned. */
  grab(e: { pointerId: number; clientX: number; timeStamp: number }, width: number, dragged: () => void) {
    cancelAnimationFrame(this.frame)
    const from = this.pos
    const wasGoing = this.moving?.target
    let turned = false
    let last = { x: e.clientX, at: e.timeStamp }
    let speed = 0
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return
      const dx = m.clientX - e.clientX
      if (!turned && Math.abs(dx) < 6) return
      turned = true
      this.moving = { target: null }
      const seconds = Math.max(1, m.timeStamp - last.at) / 1000
      speed = 0.6 * speed - (0.4 * (m.clientX - last.x)) / width / seconds
      last = { x: m.clientX, at: m.timeStamp }
      this.pos = from - dx / width
      this.turned()
    }
    const end = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      if (!turned) {
        if (wasGoing != null) this.goTo(wasGoing)
        return
      }
      dragged()
      if (u.timeStamp - last.at > 80) speed = 0
      this.goTo(Math.round(this.pos + Math.max(-FLICK_MOST, Math.min(FLICK_MOST, speed * 0.26))), speed)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  destroy() {
    cancelAnimationFrame(this.frame)
  }
}
