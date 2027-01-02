// The welcome screen: a search for the real signal among weak ones (welcomeSearch.ts), which opens into two
// rings, the station's and the planet's, to bring together before the game shows.
// Drag them (they can slide past each other), or hold the button; let go while they're white and they
// snap into one, the size of the planet in far orbit, which then appears in it. Letting go is also what
// lets the browser play sound. Then the planet's name leaves the words at the top, and grows into a title
// above the planet, which fades while the startup log runs. Its look: CONFIG.ui.welcome. Tried out in previews/welcome-rings/.

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CONFIG, PLANET_NAME } from './game/config'
import { skyPixel } from './game/sky'
import { welcomeStars } from './game/welcomeStars'
import type { Signal } from './game/sounds'
import { createSearch } from './welcomeSearch'
import { plain, timeOfDay } from './format'
import { t, type TextName } from './lang/text'
import { Odometer } from './kit/Odometer'
import { endLoading } from './loading'
import { PIXEL, centispins, clamp01, clearBehind, fitRings, mix, ring, ringRadius, smooth, wordsGap } from './welcomeRing'

/** Letting go while they're white: how long the snap takes (seconds). */
const SNAP_SECONDS = 0.12
/** The found signal opening into the two rings (seconds). */
const OPEN_SECONDS = 0.9
/** The planet starts loading in this long before the white ring fades (it's black at first: globe.reveal.blackSeconds). */
const HEAD_START = 0.3
/** Connected: how long the words and clocks take to fade, as the name leaves (seconds). */
const WORDS_FADE = 0.3

/** How many signals there are to choose from, its number rolling like the game's other figures. */
function Candidates({ count }: { count: number }) {
  const text = t('welcome.signal.candidates', { count })
  const number = String(count)
  const at = text.indexOf(number)
  return <>{text.slice(0, at)}<Odometer value={count} text={number} />{text.slice(at + number.length)}</>
}

interface Props {
  /** A new player, with no expedition yet: the button takes longer to bring the rings together. */
  first: boolean
  /** The time at the field station (0 noon, 0.5 midnight). Null once connected: it keeps showing the last one. */
  time: number | null
  /** There's a base down there, on hold until the player connects. Without one, it's the time straight below the ship. */
  base: boolean
  sound: (what: Signal) => void
  /** Whether the browser lets sound play yet. */
  soundAwake: () => boolean
  /** Canvas pixels per screen point in the game's own picture, so the stars are the same size here. */
  density: () => number
  /** Every frame: how well the rings line up while they're held (0 to 1), or null. */
  modem: (aligned: number | null) => void
  /** After connecting: the planet is loading in, has loaded in, or the player has left the globe. */
  boot: 'loading' | 'loaded' | 'left'
  /** Connected: the game can start. */
  onConnect: () => void
  /** It has faded away, and the planet's name too. */
  onGone: () => void
}

export function WelcomeScreen(props: Props) {
  const now = useRef(props)
  useEffect(() => {
    now.current = props
  })
  // (As it was when it opened: only a returning player can skip it.)
  const [canSkip] = useState(!props.first)
  const [count, setCount] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current!
    const find = <E extends HTMLElement>(what: string) => root.querySelector<E>(what)!
    const canvas = find<HTMLCanvasElement>('.welcome-rings')
    const stars = find<HTMLCanvasElement>('.welcome-stars')
    const hail = find('.welcome-hail')
    const foot = find('.welcome-foot')
    const signal = find('.welcome-signal')
    const signalText = find('.welcome-signal span')
    const button = find<HTMLButtonElement>('button')
    const pad = find<HTMLLabelElement>('label')
    const times = find('.welcome-times')
    const name = find('.welcome-hail em')
    const skip = root.querySelector<HTMLButtonElement>('.welcome-skip')
    const title = titleRef.current!
    const g = canvas.getContext('2d')!
    const look = CONFIG.ui.welcome
    // (Kept as it was when it opened: connecting mustn't change it.)
    const first = now.current.first

    let d: number | null = null // how far each ring is from the middle, in points (below 0: they've passed each other)
    let holding = false // the button, or its key, is held
    let drag: { id: number; x: number; side: number; from: number; waits: boolean } | null = null // which ring it has hold of (side: -1 left, 1 right)
    let since = -1 // seconds since the rings connected (-1: not yet)
    let snapFrom = 0
    let wasNear = false
    let started = false
    let waiting = false // joined, but sound is still asleep: a plain tap wakes it
    let tapped = false
    let owed = false // the joining sound, played as soon as sound is awake
    let gone = false
    let searching = true
    let opening = -1 // seconds since the found signal began to open into the rings (-1: it isn't)
    let buzzed = false
    let time = 0
    let base = false
    let titleFor = -1 // seconds since the name began to become the title (-1: not yet)
    let titleFrom = { x: 0, y: 0, size: 1 } // where it was among the words, and its letters' size there
    let titleFits = '' // the screen its size was worked out for
    let titleSize = 1
    let titleY = 0 // the height it ends up at (its middle)
    let titleShown = 1
    let titleEnds = Infinity // when it must be gone, in seconds since the planet began to load in
    let startedAt = -1 // when that was
    let sawLoading = false
    const sky = welcomeStars()
    let starsAt = 0 // when the stars were last drawn
    let wasArriving = true // (one more drawing once they've stopped, without streaks)
    let starTime = 0 // seconds since they began to arrive (a slow moment while the game loads doesn't count: they'd jump)
    const radius = () => ringRadius(root.clientWidth, root.clientHeight)
    const rest = () => radius() * look.apart
    /** The rings can be moved. */
    const ready = () => !searching && opening < 0 && since < 0
    /** They can be taken hold of: also while they're still opening, and then it counts once they're open. */
    const canHold = () => ready() || opening >= 0
    const near = () => ready() && d !== null && Math.abs(d) <= look.snap

    /** Puts a text in place once it has changed. (data-says: its name, for the tests, which work in any language.) */
    const showing = new Map<HTMLElement, string>()
    let counted = 0 // how many signals the line says there are (0: it says something else)
    const show = (e: HTMLElement, name: TextName, percent = 0 /* (or how many) */) => {
      const what = `${name} ${percent}`
      if (showing.get(e) === what) return
      showing.set(e, what)
      e.dataset.says = name
      if (e !== signal) {
        e.textContent = t(name)
        return
      }
      // (The number of signals is React's, for its rolling digits. At once, so the line is never empty in between.)
      const count = name === 'welcome.signal.candidates' ? percent : 0
      signalText.textContent = count ? '' : t(name, { share: percent / 100 })
      if (count !== counted) flushSync(() => setCount(count))
      counted = count
    }
    /** The line about the signal, under the rings: its text, and how far along it is (percent), or how many signals there are. */
    const signalLine = (aligned: number): [TextName, number?] => {
      if (since >= 0) return ['welcome.signal.connected']
      const found = searching ? search.candidates() : 0
      if (found) return ['welcome.signal.candidates', found]
      if (searching) return [first ? 'welcome.signal.searching' : 'welcome.signal.reacquiring']
      if (near()) return ['welcome.signal.locked']
      const percent = Math.floor(aligned * 100)
      if (holding || drag) return ['welcome.signal.closing', percent]
      // (Let go too early: the rings are drifting apart again.)
      if (aligned > 0) return ['welcome.signal.slipping', percent]
      return ['welcome.signal.apart']
    }
    /** The name's flight, from its place in the words to just above the planet: drawn at full size and shrunk, so it stays sharp. */
    const drawTitle = (w: number, h: number, ms: number, dt: number) => {
      if (titleFor < 0) {
        const at = name.getBoundingClientRect()
        titleFrom = { x: at.left + at.width / 2, y: at.top + at.height / 2, size: parseFloat(getComputedStyle(name).fontSize) }
        title.style.visibility = 'visible'
        name.style.visibility = 'hidden'
        titleFor = 0
      } else titleFor += dt
      // (Its size and place: when it sets off, and again if the screen changes.)
      if (titleFits !== `${w} ${h}`) {
        titleFits = `${w} ${h}`
        title.style.fontSize = '100px'
        titleSize = (100 * look.nameWidth * Math.min(w, h)) / title.offsetWidth
        title.style.fontSize = `${titleSize}px`
        titleY = h / 2 - radius() * (1 + look.nameGap) - titleSize / 2
      }
      const t = titleFor - look.nameDelay
      const way = smooth(clamp01(t / look.nameSeconds))
      const scale = titleFrom.size / titleSize + (1 - titleFrom.size / titleSize) * way
      title.style.transform = `translate(${titleFrom.x + (w / 2 - titleFrom.x) * way}px, ${titleFrom.y + (titleY - titleFrom.y) * way}px) translate(-50%, -50%) scale(${scale})`
      if (startedAt < 0 || t < look.nameSeconds + look.nameHold) return
      // Then it fades evenly while the startup log runs, and is gone when the log starts to fold: that's
      // bootConsole.hold after the planet has loaded in. Sooner if the player leaves the globe.
      const { blackSeconds, paintSeconds, clearSeconds } = CONFIG.globe.reveal
      const at = (ms - startedAt) / 1000
      const boot = now.current.boot
      if (boot === 'loading') sawLoading = true
      else if (sawLoading) titleEnds = Math.min(titleEnds, at + (boot === 'left' ? 0.4 : CONFIG.bootConsole.hold))
      const left = Math.min(titleEnds, blackSeconds + paintSeconds + clearSeconds + CONFIG.bootConsole.hold) - at
      titleShown -= titleShown * Math.min(1, dt / Math.max(0.001, left))
      title.style.opacity = String(titleShown)
    }

    const search = createSearch(find('.welcome-search'), [...(skip ? [skip] : []), ...hail.children, signal] as HTMLElement[], (what) => now.current.sound(what), () => {
      searching = false
      opening = 0
      root.classList.remove('searching')
      button.focus({ preventScroll: true })
    })
    root.classList.add('searching')

    let id = 0
    let before = performance.now()
    const frame = (ms: number) => {
      id = requestAnimationFrame(frame)
      const dt = Math.min(0.1, (ms - before) / 1000)
      before = ms
      const w = root.clientWidth
      const h = root.clientHeight
      if (!w || !h) return
      if (gone) {
        // (Only the name is left.)
        drawTitle(w, h, ms, dt)
        if (titleShown < 0.004) {
          cancelAnimationFrame(id)
          now.current.onGone()
        }
        return
      }
      root.classList.toggle('welcome-small', Math.min(w, h) < 500)
      root.classList.toggle('welcome-short', h < 450)
      // (Every frame while they arrive. Then they turn and twinkle slowly: a few times a second is enough. Still ones are only drawn again when the screen changes size.)
      starTime += dt
      // (As big as in orbit: skyPixel() pixels of the game's picture, not this screen's own PIXEL.)
      const star = skyPixel() / now.current.density()
      const [sw, sh] = [Math.ceil(w / star), Math.ceil(h / star)]
      const resized = stars.width !== sw || stars.height !== sh
      if (resized) {
        Object.assign(stars, { width: sw, height: sh })
        Object.assign(stars.style, { width: `${sw * star}px`, height: `${sh * star}px` })
      }
      const arriving = sky.arriving(starTime)
      if (resized || arriving || wasArriving || (sky.moving && ms - starsAt >= 1000 / look.starFps - 4)) {
        wasArriving = arriving
        starsAt = ms
        sky.draw(stars.getContext('2d')!, sw, sh, radius() / star + 3, starTime)
      }
      const R = radius()
      if (opening >= 0) {
        opening += dt
        if (opening >= OPEN_SECONDS) opening = -1
      }
      const open = opening < 0 ? 1 : smooth(opening / OPEN_SECONDS)
      if (owed && now.current.soundAwake()) {
        owed = false
        now.current.sound('link')
      }
      if (since >= 0) {
        since += dt
        // (Phones may not count a long hold or a drag as a tap, which is what lets sound play: then ask for one.)
        const awake = tapped || started || now.current.soundAwake()
        if (since >= look.holdSeconds - HEAD_START && !awake) {
          since = look.holdSeconds - HEAD_START
          waiting = true
        } else if (waiting && awake) {
          waiting = false
        }
        d = snapFrom * Math.max(0, 1 - since / SNAP_SECONDS)
      } else if (opening >= 0) {
        d = rest() * open
      } else {
        d ??= rest()
        const move = (rest() / (first ? look.alignSeconds : look.returningSeconds)) * dt
        const off = Math.abs(d)
        const side = d < 0 ? -1 : 1
        if (holding) d = side * Math.max(0, off - move)
        // (Let go: back to where they waited, on whichever side they are. The two look the same.)
        else if (!drag) d = side * (off < rest() ? Math.min(rest(), off + move * look.driftBack) : Math.max(rest(), off - move * look.driftBack))
      }
      const aligned = opening >= 0 ? 0 : clamp01(1 - Math.abs(d) / rest())
      now.current.modem(holding || drag ? aligned : null)
      const white = near() || since >= 0
      if (near() && !wasNear && (holding || drag)) {
        navigator.vibrate?.(8)
        now.current.sound('white')
      }
      wasNear = near()

      const { r: whole, W, H } = fitRings(canvas, R)
      const r = whole * (0.15 + 0.85 * open)
      g.clearRect(0, 0, canvas.width, H)
      if (!searching) {
        g.fillStyle = white ? '#ffffff' : mix(look.farColor, look.nearColor, aligned)
        const s = ms / 1000
        ring(g, W - d / PIXEL, H / 2, r, s, smooth(aligned), 0)
        ring(g, W + d / PIXEL, H / 2, r, s, smooth(aligned), aligned < 1 ? 5000 : 0)
      }
      // Connected (and sound awake: no tap to wait for): the name leaves, the words above and the clocks fade.
      // (The line below says it's connected: it stays to be read, and fades with the ring.)
      if (titleFor >= 0 || (since >= 0 && !waiting && (tapped || started || now.current.soundAwake()))) drawTitle(w, h, ms, dt)
      const words = 1 - clamp01(titleFor / WORDS_FADE)
      hail.style.opacity = String(words)
      times.style.opacity = String(clamp01(open * 2 - 1) * words)
      clearBehind(g, times, W, H)

      const [station, local] = [times.children[0].lastElementChild!, times.children[2].lastElementChild!]
      station.textContent = timeOfDay(new Date())
      if (now.current.time !== null) ({ time, base } = { time: now.current.time, base: now.current.base })
      const spins = plain(centispins(time))
      show(times.children[2].firstElementChild as HTMLElement, base ? 'welcome.localTime' : 'welcome.nadirTime')
      local.textContent = base ? t('welcome.onHold', { time: spins }) : spins
      const gap = wordsGap(R, h)
      hail.style.bottom = `${h / 2 + gap}px`
      foot.style.top = `${h / 2 + gap}px`
      show(signal, ...signalLine(aligned))
      show(button, waiting ? 'welcome.start' : near() ? 'welcome.release' : 'welcome.hold')
      button.className = waiting ? 'ready' : since >= 0 ? 'gone' : near() ? 'ready' : ''
      button.style.setProperty('--held', `${aligned * 100}%`)
      pad.hidden = since >= 0 && !waiting
      root.classList.toggle('connected', since >= 0 && !waiting)
      // (After the words above are in place: the signals keep clear of them.)
      if (searching) search.step(ms, dt)
      // (Everything is in its place: it takes over from what showed while loading.)
      endLoading()

      if (since < 0) return
      if (!started && !waiting && since >= look.holdSeconds - HEAD_START) {
        started = true
        startedAt = ms
        now.current.onConnect()
      }
      root.style.opacity = String(1 - clamp01((since - look.holdSeconds) / Math.max(0.01, look.fadeSeconds)))
      if (since > look.holdSeconds + look.fadeSeconds) {
        gone = true
        root.style.visibility = 'hidden'
        // (Their memory is free again while the planet loads in.)
        for (const c of [stars, canvas]) c.width = c.height = 0
      }
    }
    id = requestAnimationFrame(frame)

    /** A short buzz. Browsers allow it once a finger has been lifted; iPhones don't have it (there, the switch under the button may tick instead). */
    const buzz = () => {
      if (!buzzed) buzzed = navigator.vibrate?.([18, 40, 30]) ?? false
    }
    /** Letting go: connects if the rings are close enough. */
    const letGo = (cancelled = false) => {
      const was = holding || drag
      holding = false
      drag = null
      root.classList.remove('dragging')
      if (!was || cancelled || !near()) return
      snapFrom = d ?? 0
      since = 0
      buzz()
      owed = true
    }
    // Dragging, anywhere: the ring on that side goes with the pointer, and the other mirrors it. The
    // button can be dragged from too: pressing it holds, and moving sideways turns that into a drag.
    root.onpointerdown = (e) => {
      if (e.button || !e.isPrimary || !canHold()) return
      root.setPointerCapture(e.pointerId)
      d = opening >= 0 ? rest() : Math.abs(d ?? rest())
      const waits = !!(e.target as HTMLElement).closest('label')
      drag = { id: e.pointerId, x: e.clientX, side: e.clientX < root.clientWidth / 2 ? -1 : 1, from: d, waits }
      holding = waits
      root.classList.toggle('dragging', !waits)
      now.current.sound('press')
    }
    root.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      if (opening >= 0) {
        drag.x = e.clientX
        return
      }
      if (drag.waits) {
        if (Math.abs(e.clientX - drag.x) < 10) return
        drag = { ...drag, waits: false, x: e.clientX, from: d ?? rest() }
        holding = false
        root.classList.add('dragging')
      }
      d = Math.max(-rest(), Math.min(rest(), drag.from + drag.side * (e.clientX - drag.x)))
    }
    root.onpointerup = () => letGo()
    root.onpointercancel = () => letGo(true)
    root.oncontextmenu = (e) => e.preventDefault()
    // (The click comes after letting go: it flips the switch, which may tick on an iPhone.)
    pad.onclick = (e) => {
      if (since < 0) e.preventDefault()
    }
    // Straight to the planet loading in, from wherever it has got to: as if the rings had joined, without showing them.
    if (skip) {
      skip.onpointerdown = (e) => e.stopPropagation()
      skip.onclick = (e) => {
        e.stopPropagation()
        if (since >= 0) return
        search.stop()
        searching = holding = false
        drag = null
        opening = -1
        snapFrom = 0
        since = look.holdSeconds - HEAD_START
        tapped = owed = true
        // (Hides the rings, the clocks and the button: index.css.)
        root.classList.add('searching')
      }
    }
    // (Anywhere will do. The sound output listens for the same tap: Sounds.wake.)
    root.onclick = () => {
      if (waiting) tapped = true
    }
    button.onkeydown = (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      if (waiting) tapped = true
      if (e.repeat || !canHold()) return
      holding = true
      now.current.sound('press')
    }
    button.onkeyup = () => letGo()
    const cancel = () => letGo(true)
    window.addEventListener('blur', cancel)
    return () => {
      cancelAnimationFrame(id)
      search.stop()
      now.current.modem(null)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  return (
    <>
    <div className="welcome" ref={rootRef}>
      <canvas className="welcome-stars" />
      <canvas className="welcome-rings" />
      <div className="welcome-hail">
        <div><span>{t('welcome.program')}</span></div>
        {t('welcome.orbit', { planet: PLANET_NAME }).split('\n').map((line) => {
          const [before, after] = line.split(PLANET_NAME)
          return <div key={line}>{before}{after !== undefined && <em>{PLANET_NAME}</em>}{after}</div>
        })}
      </div>
      <div className="welcome-times">
        <div>{t('welcome.stationTime')}<b /></div>
        {/* (Minutes of play: the game never says how long that is in the story.) */}
        <div>{t('welcome.spin')}<b>{t('welcome.dayLength', { minutes: plain(Math.round((CONFIG.day.length / 60) * 10) / 10) })}</b></div>
        {/* (Local time, or Nadir time while there's no base.) */}
        <div><span /><b /></div>
      </div>
      <div className="welcome-foot">
        <div className="welcome-signal"><span />{count > 0 && <Candidates count={count} />}</div>
        <div className="welcome-press">
          <button type="button" />
          {/* Takes the button's presses: on an iPhone, only a real tap on a switch's label gives a tick. */}
          <label aria-hidden="true"><input type="checkbox" tabIndex={-1} {...{ switch: '' }} /></label>
        </div>
      </div>
      {/* (Filled by welcomeSearch.ts.) */}
      <div className="welcome-search" />
      {canSkip && <button type="button" className="welcome-skip">{t('welcome.skip')}</button>}
    </div>
    {/* (Beside it, not in it: it stays longer, above the planet.) */}
    <div className="welcome-title" ref={titleRef} aria-hidden="true">{PLANET_NAME}</div>
    </>
  )
}
