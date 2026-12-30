// This build is too old to go on with safely (newBuild.ts): told as a lost connection. The game has been saved and stands
// still behind it, dark and glitching (Game.holdForUpdate). It restarts by itself after a countdown, or once the button has
// been held. The welcome screen's layout and rings (its styles too); its numbers: CONFIG.newBuild.critical.
// Tried out in previews/welcome-rings/ ("Connection lost").

import { useEffect, useRef } from 'react'
import { plain, timeOfDay } from './format'
import { CONFIG } from './game/config'
import { language, t } from './lang/text'
import { noiseAt } from './tally'
import { PIXEL, centispins, clamp01, clearBehind, fitRings, mix, ring, ringRadius, smooth, wordsGap } from './welcomeRing'

interface Props {
  /** Why the update can't wait, in one sentence for each language. */
  why: Record<string, string>
  /** It has restarted for this before, and got an old build again: no countdown this time. */
  tried: boolean
  /** The time of day at the field station (0 noon, 0.5 midnight), standing still. */
  time: number
  restart: () => void
}

export function ConnectionLost({ why, tried, time, restart }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const now = useRef(restart)
  useEffect(() => {
    now.current = restart
  })

  useEffect(() => {
    const root = rootRef.current!
    const find = <E extends HTMLElement>(what: string) => root.querySelector<E>(what)!
    const canvas = find<HTMLCanvasElement>('.welcome-rings')
    const g = canvas.getContext('2d')!
    const [hail, foot, times, says, chance, button] = ['.welcome-hail', '.welcome-foot', '.welcome-times', '.welcome-signal', '.lost-chance', 'button'].map((what) => find(what))
    const look = CONFIG.ui.welcome
    const reason = why[language()] || why.en || ''
    const veryHigh = t('update.chance')
    let holding = false
    let aligned = 0
    let done = false
    let id = 0
    const opened = performance.now()
    let before = opened
    button.focus({ preventScroll: true })

    const put = (e: HTMLElement, text: string) => {
      if (e.textContent !== text) e.textContent = text
    }
    const frame = (ms: number) => {
      id = requestAnimationFrame(frame)
      const dt = Math.min(0.1, (ms - before) / 1000)
      before = ms
      const s = (ms - opened) / 1000
      const w = root.clientWidth
      const h = root.clientHeight
      if (!w || !h) return
      root.classList.toggle('welcome-small', Math.min(w, h) < 500)
      root.classList.toggle('welcome-short', h < 450)
      if (!done) aligned = clamp01(aligned + (holding ? 1 : -look.driftBack) * (dt / look.returningSeconds))
      const R = ringRadius(w, h)
      const { r, W, H } = fitRings(canvas, R)
      const d = R * look.apart * (1 - aligned)
      g.clearRect(0, 0, canvas.width, H)
      g.fillStyle = aligned >= 1 ? '#ffffff' : mix(look.farColor, look.nearColor, aligned)
      ring(g, W - d / PIXEL, H / 2, r, ms / 1000, smooth(aligned), 0)
      ring(g, W + d / PIXEL, H / 2, r, ms / 1000, smooth(aligned), aligned < 1 ? 5000 : 0)
      clearBehind(g, times, W, H)

      // The chances come clear out of noise, letter by letter, as in the startup log.
      const { wait, digit } = CONFIG.bootConsole.decode
      put(chance, [...veryHigh].map((letter, i) => (letter === ' ' || s >= 1 + wait + i * digit ? letter : noiseAt(s, 0, i))).join(''))
      put(times.children[0].lastElementChild as HTMLElement, timeOfDay(new Date()))
      const left = Math.max(0, Math.ceil(CONFIG.newBuild.critical.countdown - s))
      put(says, `${reason}\n${tried ? t('update.notYet') : t('update.restarting', { seconds: left })}`)
      const gap = wordsGap(R, h)
      hail.style.bottom = `${h / 2 + gap}px`
      foot.style.top = `${h / 2 + gap}px`
      button.style.setProperty('--held', `${aligned * 100}%`)
      button.classList.toggle('ready', aligned >= 1)
      if (done || (aligned < 1 && (tried || left > 0))) return
      done = true
      // (A moment to see the rings join.)
      setTimeout(() => now.current(), 250)
    }
    id = requestAnimationFrame(frame)

    const letGo = () => (holding = false)
    button.onpointerdown = (e) => {
      if (e.button) return
      button.setPointerCapture(e.pointerId)
      holding = true
    }
    button.onpointerup = button.onpointercancel = letGo
    button.onkeydown = (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      holding = true
    }
    button.onkeyup = letGo
    root.oncontextmenu = (e) => e.preventDefault()
    // (No keys for the game behind it.)
    const mine = (e: KeyboardEvent) => {
      if (!root.contains(e.target as Node)) e.stopPropagation()
    }
    window.addEventListener('keydown', mine, true)
    window.addEventListener('blur', letGo)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', mine, true)
      window.removeEventListener('blur', letGo)
    }
  }, [why, tried])

  const local = t('welcome.onHold', { time: plain(centispins(time)) })
  // (Its place in the sentence is up to the language.)
  const [before, after] = t('update.saved', { chance: '\u0001' }).split('\u0001')
  return (
    <div className="welcome lost" ref={rootRef} role="alertdialog" aria-label={t('update.lost')} style={{ background: `rgb(0 0 0 / ${CONFIG.newBuild.critical.dark})` }}>
      <canvas className="welcome-rings" />
      <div className="welcome-hail">
        <div><span>{t('welcome.program')}</span></div>
        <div>{t('update.lost')}</div>
        <div>{before}<em className="lost-chance" />{after}</div>
      </div>
      <div className="welcome-times">
        <div>{t('welcome.stationTime')}<b /></div>
        <div>{t('welcome.spin')}<b>{t('welcome.dayLength', { minutes: plain(Math.round((CONFIG.day.length / 60) * 10) / 10) })}</b></div>
        <div>{t('welcome.localTime')}<b><span className="attention" data-text={local}>{local}</span></b></div>
      </div>
      <div className="welcome-foot">
        <div className="welcome-signal" />
        <div className="welcome-press"><button type="button">{t('update.hold')}</button></div>
      </div>
    </div>
  )
}
