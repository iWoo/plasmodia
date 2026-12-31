// A newer build of the game is out (newBuild.ts), told as trouble with the connection. The game has been saved. The welcome screen's layout, rings and sound (its styles too).
// - Critical: this build is too old to go on with safely. A warning first, then the connection is lost: the game stands
//   still, dark and glitching (Game.holdForUpdate), and it restarts by itself after a countdown, or once the button has been held.
// - Otherwise it's the player's choice (they clicked the announcement): the game goes on behind it, the rings waver, nearly in line, and there's a
//   button to go on.
// Its numbers: CONFIG.newBuild. Tried out in previews/welcome-rings/ ("Connection lost", "Out of sync").

import { useEffect, useRef, useState } from 'react'
import { plain, timeOfDay } from './format'
import { CONFIG } from './game/config'
import { consoleLine } from './messageText'
import { language, t } from './lang/text'
import { noiseAt } from './tally'
import { PIXEL, centispins, clamp01, clearBehind, fitRings, mix, ring, ringRadius, smooth, wordsGap } from './welcomeRing'

interface Props {
  /**
   * This build can't go on (null: it can). `why`: one sentence for each language. `tried`: it has restarted for this before,
   * and got an old build again: no countdown this time.
   */
  critical: { why: Record<string, string>; tried: boolean } | null
  /** The time of day at the field station now (0 noon, 0.5 midnight). */
  time: () => number
  /** Every frame: how well the rings line up (0 to 1), for their sound, or null (silent). */
  modem: (aligned: number | null) => void
  restart: () => void
  /** Goes on with this build (not critical). */
  resume: () => void
}

export function ConnectionLost(props: Props) {
  const { critical } = props
  const rootRef = useRef<HTMLDivElement>(null)
  const now = useRef(props)
  useEffect(() => {
    now.current = props
  })

  useEffect(() => {
    const root = rootRef.current!
    const find = <E extends HTMLElement>(what: string) => root.querySelector<E>(what)!
    const canvas = find<HTMLCanvasElement>('.welcome-rings')
    const g = canvas.getContext('2d')!
    const [hail, foot, times, says, button] = ['.welcome-hail', '.welcome-foot', '.welcome-times', '.welcome-signal mark', 'button.restart'].map((what) => find(what))
    const local = find('.attention')
    const chance = root.querySelector<HTMLElement>('.lost-chance')
    const look = CONFIG.ui.welcome
    const { countdown, warnSeconds } = CONFIG.newBuild.critical
    const { low, high, driftSeconds } = CONFIG.newBuild.optional
    const reason = critical ? critical.why[language()] || critical.why.en || '' : ''
    const tried = !!critical?.tried
    const veryHigh = t('update.chance')
    let holding = false
    // How far the button has got (0 to 1), and how well the rings line up while it isn't held.
    let held = 0
    let rest = critical ? 0 : (low + high) / 2
    let toward = rest
    let turnAt = 0
    let done = false
    let id = 0
    const opened = performance.now()
    let before = opened
    find(critical ? 'button.restart' : 'button.continue').focus({ preventScroll: true })

    const put = (e: HTMLElement, text: string) => {
      if (e.textContent !== text) e.textContent = text
    }
    const frame = (ms: number) => {
      id = requestAnimationFrame(frame)
      const dt = Math.min(0.1, Math.max(0, (ms - before) / 1000))
      before = ms
      // (Seconds since the screen came up, after the warning.)
      const s = (ms - opened) / 1000 - (critical ? warnSeconds : 0)
      root.classList.toggle('warned', !!critical && s < 0)
      const w = root.clientWidth
      const h = root.clientHeight
      if (!w || !h) return
      root.classList.toggle('welcome-small', Math.min(w, h) < 500)
      root.classList.toggle('welcome-short', h < 450)
      if (!critical) {
        // The signal wavers: now and then it heads for somewhere new.
        if (s >= turnAt) {
          toward = low + Math.random() * (high - low)
          turnAt = s + driftSeconds * (0.5 + Math.random())
        }
        rest += (toward - rest) * Math.min(1, dt * 3)
      }
      if (!done) held = clamp01(held + (holding && s >= 0 ? 1 : -look.driftBack) * (dt / look.returningSeconds))
      const aligned = rest + (1 - rest) * held
      // (Restarted for nothing: the static doesn't go on for ever.)
      now.current.modem(tried && !holding && s > countdown ? null : aligned)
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
      if (chance) put(chance, [...veryHigh].map((letter, i) => (letter === ' ' || s >= 1 + wait + i * digit ? letter : noiseAt(s, 0, i))).join(''))
      put(times.children[0].lastElementChild as HTMLElement, timeOfDay(new Date()))
      if (!critical) {
        // (The game goes on, and so does its clock.)
        const reading = plain(centispins(now.current.time()))
        put(local, reading)
        local.dataset.text = reading
      }
      const left = Math.min(countdown, Math.max(0, Math.ceil(countdown - s)))
      put(says, critical ? `${reason}\n${tried ? t('update.notYet') : t('update.restarting', { seconds: left })}` : t('update.signal', { share: Math.floor(aligned * 100) / 100 }))
      const gap = wordsGap(R, h)
      hail.style.bottom = `${h / 2 + gap}px`
      foot.style.top = `${h / 2 + gap}px`
      button.style.setProperty('--held', `${held * 100}%`)
      button.classList.toggle('ready', held >= 1)
      if (done || (held < 1 && (!critical || tried || left > 0))) return
      done = true
      // (A moment to see the rings join.)
      setTimeout(() => now.current.restart(), 250)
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
      if (!critical && e.key === 'Escape') now.current.resume()
      if (e.key === 'Escape' || !root.contains(e.target as Node)) e.stopPropagation()
    }
    window.addEventListener('keydown', mine, true)
    window.addEventListener('blur', letGo)
    return () => {
      cancelAnimationFrame(id)
      now.current.modem(null)
      window.removeEventListener('keydown', mine, true)
      window.removeEventListener('blur', letGo)
    }
  }, [critical])

  // (Its place in the sentence is up to the language.)
  const [before, after] = t('update.saved', { chance: '\u0001' }).split('\u0001')
  return (
    <div className={`welcome lost${critical ? ' warned' : ' optional'}`} ref={rootRef} role="alertdialog" aria-label={t(critical ? 'update.lost' : 'update.desync')} style={{ backgroundColor: `rgb(0 0 0 / ${CONFIG.newBuild[critical ? 'critical' : 'optional'].dark})` }}>
      {critical && <LostWarning />}
      <canvas className="welcome-rings" />
      <div className="welcome-hail">
        <div><mark><span>{t('welcome.program')}</span></mark></div>
        <div><mark>{t(critical ? 'update.lost' : 'update.desync')}</mark></div>
        <div><mark>{critical ? <>{before}<em className="lost-chance" />{after}</> : t('update.choice')}</mark></div>
      </div>
      <div className="welcome-times">
        <div>{t('welcome.stationTime')}<b /></div>
        <div>{t('welcome.spin')}<b>{t('welcome.dayLength', { minutes: plain(Math.round((CONFIG.day.length / 60) * 10) / 10) })}</b></div>
        <div>{t('welcome.localTime')}<b><LocalTime time={props.time} onHold={!!critical} /></b></div>
      </div>
      <div className="welcome-foot">
        <div className="welcome-signal"><mark /></div>
        <div className="welcome-press">
          <button type="button" className="restart">{t('update.hold')}</button>
          {!critical && <button type="button" className="continue" onClick={() => now.current.resume()}>{t('update.continue')}</button>}
        </div>
      </div>
    </div>
  )
}

/** The warning before the screen, like the weather's. It's in the console too (game/messages.ts). */
function LostWarning() {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), CONFIG.newBuild.critical.warnSeconds * 1000)
    return () => clearTimeout(timer)
  }, [])
  return shown && (
    <div className="alerts" role="status">
      <div className="panel warning desync"><span className="warning-title">⚠ {consoleLine({ kind: 'desync' })}</span></div>
    </div>
  )
}

/** As it is when the screen opens. (Not critical: kept up to date by the drawing above.) */
function LocalTime({ time, onHold }: { time: () => number; onHold: boolean }) {
  const [text] = useState(() => {
    const reading = plain(centispins(time()))
    return onHold ? t('welcome.onHold', { time: reading }) : reading
  })
  return <span className="attention" data-text={text}>{text}</span>
}
