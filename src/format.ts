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

/** Short number: whole numbers below 1000 (12, 456), then 7.8K, 1.2M ... */
export function fmt(n: number): string {
  const units = ['', 'K', 'M', 'B', 'T']
  let i = 0
  while (Math.abs(n) >= 1000 && i < units.length - 1) {
    n /= 1000
    i++
  }
  const text = i === 0 || Math.abs(n) >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '')
  return text + units[i]
}

/**
 * A resource amount: whole numbers only (rounded down, so you never see more than you have),
 * with thousands separators, e.g. 1,234,567. From 10 million up: 12.3M, 4.56B ...
 */
export function whole(n: number): string {
  if (Math.abs(n) < 1e7) return Math.floor(n).toLocaleString('en-US')
  return fmt(n)
}
