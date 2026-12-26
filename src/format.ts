// Numbers and times as the screen shows them.

/** Seconds as minutes:seconds, e.g. 4:05. */
export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** A wait: 0:45, 12:05, or from an hour up 1:02:05. */
export function wait(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  if (s < 3600) return clock(s)
  const h = Math.floor(s / 3600)
  return `${h}:${clock(s % 3600).padStart(5, '0')}`
}

/** A wait that doesn't need to be to the second: 1h 20m, 8m, and seconds only from a minute down: 45s. */
export function roughTime(seconds: number) {
  if (seconds <= 60) return `${Math.ceil(seconds)}s`
  const m = Math.ceil(seconds / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}

/** A long time in days, hours and minutes: 00d 02h 05m. */
export function longTime(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60))
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(Math.floor(m / 1440))}d ${two(Math.floor(m / 60) % 24)}h ${two(m % 60)}m`
}

/** Under 1000 as it is, then thousands, millions ... with one decimal place up to 100: 950, 1K, 1.2K, 48.2K, 999K, 1M. */
function short(n: number, round: (n: number) => number) {
  const units = ['', 'K', 'M', 'B', 'T']
  let a = Math.abs(n)
  let i = 0
  let shown = round(a)
  while (shown >= 1000 && i < units.length - 1) {
    a /= 1000
    i++
    shown = a >= 100 ? round(a) : round(a * 10) / 10
  }
  return `${n < 0 && shown ? '-' : ''}${shown}${units[i]}`
}

// (Not thrown off by 1.2 being stored as 1.19999...)
const down = (n: number) => Math.floor(n + 1e-6)
const up = (n: number) => Math.ceil(n - 1e-6)

/** An amount, short. Rounded down, so it never shows more than there is. */
export const fmt = (n: number) => short(n, down)

/** What something costs, short. Rounded up, so having what it says is always enough. */
export const price = (n: number) => short(n, up)

/** Like fmt, but small ones keep one decimal place: 2.5, 950, 1.2K. */
export const figure = (n: number) => (Math.abs(n) < 1000 ? String(Math.round(n * 10) / 10) : fmt(n))
