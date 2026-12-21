// Numbers and times as the screen shows them.

/** Seconds as minutes:seconds, e.g. 4:05. */
export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** Short number: 12.3, 456, 7.8K, 1.2M ... */
export function fmt(n: number): string {
  const units = ['', 'K', 'M', 'B', 'T']
  let i = 0
  while (Math.abs(n) >= 1000 && i < units.length - 1) {
    n /= 1000
    i++
  }
  const text = Math.abs(n) >= 100 || (i === 0 && Number.isInteger(n)) ? Math.round(n).toString() : n.toFixed(Math.abs(n) >= 10 ? 1 : 2).replace(/\.?0+$/, '')
  return text + units[i]
}
