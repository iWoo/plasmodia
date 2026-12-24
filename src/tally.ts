// The tally after an expedition ends (far orbit): when each thing happens, where the salvage
// drone is, and its sparks. OrbitStats.tsx draws it. Numbers: CONFIG.ui.tally.
//
// The drone leaves the orbiter and strikes beside the Last Expedition title; that section's
// numbers decode while it hovers. They turn orange (the confirm), it glides across and strikes
// beside the Restoration Program title, the totals climb, and it flies home.
//
// Times are in beats: CONFIG.ui.tally.seconds stretches the whole thing to its length.

import { CONFIG } from './game/config'

/** When each thing happens, in beats from the start. Rows are counted from 0 (Time) to 4 (Expeditions). */
export const BEATS = {
  arrive: 1,
  strikeLast: 1.15,
  decode: (row: number) => 1.25 + row * 0.45,
  chevrons: 3.15,
  confirm: 3.5,
  leave: 3.9,
  cross: 1.1,
  strikeProgram: 5.15,
  add: (row: number) => 5.25 + row * 0.2,
  homeward: 6.95,
  home: 1,
  end: 8,
}

/** How far along something is (0 to 1) that starts at `start` and lasts `length` beats. */
export const part = (t: number, start: number, length: number) => Math.max(0, Math.min(1, (t - start) / length))
/** Quick at first, settling gently. */
export const settle = (p: number) => 1 - (1 - p) ** 3
const smooth = (u: number) => u * u * (3 - 2 * u)

/** A steady "random" number (0 to 1) for a whole number, so a moment always looks the same. */
export function steady(n: number) {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

const NOISE = '#%&*+=/<>?0123456789'
/** The noise shown for letter `i` of row `row` before it's decoded. */
export const noiseAt = (t: number, row: number, i: number) => NOISE[Math.floor(steady(Math.floor(t * 24) * 31 + i * 7 + row * 101) * NOISE.length)]
/** Whether letter `i` of a value has been decoded. */
export const decoded = (t: number, row: number, i: number) => t >= BEATS.decode(row) + 0.35 + i * 0.09

export interface Spot {
  x: number
  y: number
}
/** Where the drone goes, and which way it darts to strike at each side (pixels). */
export interface Route {
  ship: Spot
  last: Spot
  program: Spot
  dartLast: Spot
  dartProgram: Spot
}

/** Where the drone is, its size (1 = full) and how solid it is; null while it's aboard. `size`: 1 at 100% interface size. */
export function droneAt(t: number, route: Route, size: number): (Spot & { scale: number; alpha: number }) | null {
  const cfg = CONFIG.ui.tally
  if (t <= 0 || t >= BEATS.homeward + BEATS.home) return null
  // From one spot to another, along an arc `lift` pixels high in the middle.
  const go = (a: Spot, b: Spot, u: number, lift: number) => {
    const e = smooth(u)
    return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * e) * lift * size }
  }
  let at: Spot
  let scale = 1
  let alpha = 1
  if (t < BEATS.leave) {
    const u = part(t, 0, BEATS.arrive)
    at = go(route.ship, route.last, u, cfg.arc / 2)
    scale = cfg.awayScale + (1 - cfg.awayScale) * smooth(u)
    alpha = part(u, 0, 0.15)
  } else if (t < BEATS.homeward) at = go(route.last, route.program, part(t, BEATS.leave, BEATS.cross), cfg.arc)
  else {
    const u = part(t, BEATS.homeward, BEATS.home)
    at = go(route.program, route.ship, u, cfg.arc / 2)
    scale = 1 - (1 - cfg.awayScale) * smooth(u)
    alpha = 1 - part(u, 0.85, 0.15)
  }
  let { x, y } = at
  // Hovering: a slight sway, all the way.
  x += Math.sin(t * 1.9) * cfg.sway * scale * size
  y += Math.sin(t * 2.7 + 1) * cfg.sway * scale * size
  // A strike: a quick dart at the title and back.
  for (const [hit, dart] of [[BEATS.strikeLast, route.dartLast], [BEATS.strikeProgram, route.dartProgram]] as const) {
    const k = t < hit ? smooth(part(t, hit - 0.15, 0.15)) : 1 - smooth(part(t, hit, 0.3))
    x += dart.x * k
    y += dart.y * k
  }
  return { x, y, scale, alpha }
}

/**
 * One burst of the salvage drones' sparks (CONFIG.drones.sparks), `t` beats after a strike:
 * where each is from it (art pixels), its colour and how solid it is.
 */
export function sparksAt(t: number, seed: number): (Spot & { color: string; alpha: number })[] {
  const cfg = CONFIG.drones.sparks
  if (t < 0 || t > cfg.life[1]) return []
  const pick = (range: readonly [number, number], n: number) => range[0] + steady(seed * 97 + n) * (range[1] - range[0])
  const out = []
  for (let k = 0; k < cfg.count[1]; k++) {
    const age = t / pick(cfg.life, k * 5)
    if (age >= 1) continue
    const a = steady(seed * 97 + k * 5 + 1) * Math.PI * 2
    const speed = pick(cfg.speed, k * 5 + 2)
    let x = 0
    let y = 0
    let z = 2
    let vx = Math.cos(a) * speed
    let vy = Math.sin(a) * speed * 0.7
    let vz = pick(cfg.rise, k * 5 + 3)
    // Followed from the strike to now, as the drones' own sparks move: arcing, falling and bouncing.
    for (let at = 0; at < t; at += 1 / 60) {
      vz -= cfg.gravity / 60
      z += vz / 60
      x += vx / 60
      y += vy / 60
      if (z < 0) {
        z = 0
        vz = -vz * cfg.bounce
        vx *= 0.6
        vy *= 0.6
      }
    }
    const color = cfg.colors[Math.min(cfg.colors.length - 1, Math.floor(Math.min(1, age / 0.7) * (cfg.colors.length - 1)))]
    out.push({ x, y: y - z, color, alpha: age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3 })
  }
  return out
}
