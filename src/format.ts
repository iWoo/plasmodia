// Numbers, times and dates as the screen shows them, the way the chosen language writes them.
// (Its units, such as K and h, are texts: number.* and time.* in src/lang/en.json.)

import { language, t } from './lang/text'

/** What a language does to numbers. Worked out once: numbers are written many times a second. */
interface Style {
  language: string
  /** 8.5 or 8,5. */
  point: string
  /** Around a percentage: 45% or 45 %. */
  percent: string[]
  /** Around a short amount: nothing, thousands, millions ... */
  units: string[][]
  /** For dates: the language as the player's device has it (British or American English), if it's the same one. */
  place: string
}
let style: Style | null = null
function styled(): Style {
  const now = language()
  if (style?.language === now) return style
  const around = (text: string) => text.split('0')
  const base = (l: string) => l.split('-')[0]
  return (style = {
    language: now,
    point: new Intl.NumberFormat(now).format(1.5).replace(/\d/g, ''),
    percent: around(new Intl.NumberFormat(now, { style: 'percent' }).format(0)),
    units: [['', ''], ...(['number.thousand', 'number.million', 'number.billion', 'number.trillion'] as const).map((unit) => around(t(unit, { number: '0' })))],
    place: (typeof navigator === 'undefined' ? [] : navigator.languages).find((l) => base(l) === base(now)) ?? now,
  })
}

/** A number as it is, with the language's decimal point: 8.5. (No separators between thousands.) */
export const plain = (n: number | string) => String(n).replace('.', styled().point)

/** The expedition's day and the time, in one line: Spin 12 · 46.2. */
export const spinText = ({ day, time }: { day: number; time: number }) => t('spin.now', { spin: day, time: plain(time.toFixed(1)) })

/** A share as percents, already multiplied by 100 (text: a number with decimals, from plain): 45%, 3.4%. */
export const percent = (n: number | string) => styled().percent.join(String(n))

/** A date and time, as the player's device writes them. */
export const dateTime = (ms: number) => new Date(ms).toLocaleString(styled().place)

/** The date alone, as the player's device writes it. */
export const dateOnly = (ms: number) => new Date(ms).toLocaleDateString(styled().place)

/** The time of day, as the player's device writes it: 16:16. */
export const timeOfDay = (when: Date) => when.toLocaleTimeString(styled().place, { hour: '2-digit', minute: '2-digit' })

/** How long ago, in its largest unit only: 59s, 4m, 2h, 3d. */
export function since(seconds: number) {
  if (seconds < 60) return t('time.seconds', { number: seconds })
  if (seconds < 3600) return t('time.minutes', { number: Math.floor(seconds / 60) })
  if (seconds < 86400) return t('time.hours', { number: Math.floor(seconds / 3600) })
  return t('time.days', { number: Math.floor(seconds / 86400) })
}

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
  if (seconds <= 60) return t('time.seconds', { number: Math.ceil(seconds) })
  const m = Math.ceil(seconds / 60)
  return m < 60 ? t('time.minutes', { number: m }) : t('time.hoursMinutes', { hours: Math.floor(m / 60), minutes: m % 60 })
}

/** A long time in days, hours and minutes: 00d 02h 05m. */
export function longTime(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60))
  const two = (n: number) => String(n).padStart(2, '0')
  return t('time.long', { days: two(Math.floor(m / 1440)), hours: two(Math.floor(m / 60) % 24), minutes: two(m % 60) })
}

/** Under 1000 as it is, then thousands, millions ... with one decimal place up to 100: 950, 1K, 1.2K, 48.2K, 999K, 1M. */
function short(n: number, round: (n: number) => number) {
  const { units } = styled()
  let a = Math.abs(n)
  let i = 0
  let shown = round(a)
  while (shown >= 1000 && i < units.length - 1) {
    a /= 1000
    i++
    shown = a >= 100 ? round(a) : round(a * 10) / 10
  }
  return `${n < 0 && shown ? '-' : ''}${units[i].join(plain(shown))}`
}

// (Not thrown off by 1.2 being stored as 1.19999...)
const down = (n: number) => Math.floor(n + 1e-6)
const up = (n: number) => Math.ceil(n - 1e-6)

/** An amount, short. Rounded down, so it never shows more than there is. */
export const fmt = (n: number) => short(n, down)

/** What something costs, short. Rounded up, so having what it says is always enough. */
export const price = (n: number) => short(n, up)

/** Like fmt, but small ones keep one decimal place: 2.5, 950, 1.2K. */
export const figure = (n: number) => (Math.abs(n) < 1000 ? plain(Math.round(n * 10) / 10) : fmt(n))
