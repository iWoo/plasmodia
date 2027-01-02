import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Game, type GlobeCamera, type Hud } from './game/Game'
import { CONFIG, type BuildingType, PLANET_NAME } from './game/config'
import { clock, fmt, roughTime } from './format'
import { LabWindow } from './LabWindow'
import { CommandWindow } from './CommandWindow'
import { Protocol } from './Protocol'
import { StorageAlert } from './StorageAlert'
import { Warning } from './Warning'
import { ShipRooms } from './ShipRooms'
import { LookDrawer, LookPanel } from './devtools/LookPanel'
import { LOOK } from './tuning/look'
import { rich } from './lang/rich'
import { amounts } from './names'
import { Price, ShortageNote, ShortLines, ShortNotes, UpgradeChanges, Upkeep } from './Price'
import { OptionsPanel } from './OptionsPanel'
import { FpsMeter } from './devtools/FpsMeter'
import { loadSetting } from './engine/settings'
import { useFrameCap, useSavedSwitch, useUiScale } from './kit/useSaved'
import { ExpeditionLog } from './ExpeditionLog'
import { BootConsole } from './BootConsole'
import { TestBadge } from './StageJump'
import { WelcomeScreen } from './WelcomeScreen'
import { endLoading, sayAndShow, sayLoading } from './loading'
import type { Signal } from './game/sounds'
import { t } from './lang/text'
import { SignalConsole } from './SignalConsole'
import { alreadyTried, buildBefore, noteTried, useNewBuild } from './newBuild'
import { ConnectionLost } from './ConnectionLost'
import { ZoomTether } from './ZoomTether'
import { Drawer } from './kit/Drawer'
import { useMedia } from './kit/useMedia'
import { Resources } from './Resources'
import { Shot } from './Shot'
import { DayClock } from './DayClock'
import { OrbitStats } from './OrbitStats'
import { Recovery } from './Recovery'
import { Temperature, LocalTemperature } from './Temperature'
import { Switch } from './kit/options'
import { UiSwitch } from './kit/UiSwitch'
import { useIdleUi } from './kit/useIdleUi'
import { applyUiLook } from './uiLook'
import { createPortal } from 'react-dom'

/** A Climate Regulator's settings: the word on its button, and the tooltip when that's what it switches to next. */
const CLIMATE_WORDS = {
  on: { mode: 'card.climate.modeOn', switch: 'card.climate.switchOn' },
  auto: { mode: 'card.climate.modeAuto', switch: 'card.climate.switchAuto' },
  off: { mode: 'card.climate.modeOff', switch: 'card.climate.switchOff' },
} as const

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  // The interface's look (CONFIG.ui, tuned live in Look settings → Interface).
  useEffect(applyUiLook, [])
  // How far the build bar's top is from the bottom of the screen (its height changes: a scroll
  // bar, the interface size), so the tips above it never sit behind it.
  const barObserver = useRef<ResizeObserver | null>(null)
  const buildBarRef = useCallback((el: HTMLDivElement | null) => {
    barObserver.current?.disconnect()
    const set = () => {
      const top = el ? el.getBoundingClientRect().top : window.innerHeight
      document.documentElement.style.setProperty('--build-clear', `${Math.max(0, window.innerHeight - top)}px`)
    }
    set()
    if (!el) return
    barObserver.current = new ResizeObserver(set)
    barObserver.current.observe(el)
  }, [])
  // The build button whose tooltip shows: pointed at with a mouse, or (on touch) the one just tapped while it's chosen.
  const [buildTip, setBuildTip] = useState<{ type: string; x: number; y: number; touch: boolean } | null>(null)
  const tipAt = (type: string, el: HTMLElement, touch: boolean) => {
    const r = el.getBoundingClientRect()
    // Above the whole bar (on phones the category tabs sit over the buttons).
    const top = el.closest('.build')?.getBoundingClientRect().top ?? r.top
    // Centred over the button, but kept on screen (the tooltip is at most 18rem wide).
    const half = Math.min(9 * parseFloat(getComputedStyle(document.documentElement).fontSize) + 6, window.innerWidth / 2)
    const x = Math.min(Math.max(r.left + r.width / 2, half), window.innerWidth - half)
    setBuildTip({ type, x, y: top, touch })
  }

  // On touch screens, a building can be dragged from the bar onto the map: up off its button (sideways
  // scrolls the bar). It shows where it would go, and letting go builds it; back over the bar cancels.
  const drag = useRef<{ id: number; type: BuildingType; x: number; y: number; moving: boolean } | null>(null)
  const dragged = useRef(false)
  const startCarry = (e: React.PointerEvent, type: BuildingType) => {
    dragged.current = false
    if (e.pointerType !== 'mouse' && !drag.current) drag.current = { id: e.pointerId, type, x: e.clientX, y: e.clientY, moving: false }
  }
  const moveCarry = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moving) {
      const up = d.y - e.clientY
      if (up < 10 || up < Math.abs(e.clientX - d.x) / 2) return
      d.moving = dragged.current = true
      setBuildTip(null)
    }
    const bar = e.currentTarget.closest('.build')?.getBoundingClientRect().top ?? window.innerHeight
    game.current?.carry(d.type, e.clientX, e.clientY, e.clientY < bar)
  }
  const endCarry = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (d.moving) game.current?.putDown(e.type === 'pointerup')
  }

  // The boot console: opens once, when the planet first loads in on the globe; closes on leaving the globe.
  const [bootOpen, setBootOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)
  const topBar = useRef(0)
  const setTopBar = useCallback((bottom: number) => {
    topBar.current = bottom
    if (game.current) game.current.topBar = bottom
  }, [])
  const bootSeen = useRef(false)
  /** The mouse wheel over a button on top of the map zooms the map. */
  const wheelOver = (e: React.WheelEvent) => game.current?.wheelOver(e.deltaY, e.clientX, e.clientY, e.ctrlKey)
  const signalDone = useCallback(() => game.current?.signalDone(), [])
  const closeBoot = useCallback(() => setBootOpen(false), [])
  // The welcome screen: up until the player connects, and fading for a moment after.
  const [welcomeFading, setWelcomeFading] = useState(false)
  const playSignal = useCallback((what: Signal) => game.current?.signal(what), [])
  const soundAwake = useCallback(() => game.current?.soundAwake ?? true, [])
  const density = useCallback(() => game.current?.density ?? (window.devicePixelRatio || 1), [])
  const tuneModem = useCallback((aligned: number | null) => game.current?.tuneModem(aligned), [])
  const connect = () => {
    setWelcomeFading(true)
    game.current?.connect()
  }
  const localTime = useCallback(() => game.current?.localTime ?? 0, [])
  const bootReport = useCallback(() => game.current?.bootReport() ?? null, [])
  // While the planet loads in and the boot console runs, the other panels are hidden (body.booting
  // in index.css, on from the start in index.html), then fade in. Only the console shows meanwhile
  // (clicking the planet skips it).
  // The same while the console tells how an expedition ended, until the view is out at the ship.
  const landing = hud?.landing ?? null
  const signalling = landing?.stage === 'signal' || landing?.stage === 'leaving'
  const booting = !hud || (!!hud.globeCamera && (hud.boot || bootOpen)) || signalling
  useEffect(() => {
    document.body.classList.toggle('booting', booting)
  }, [booting])
  // Admiring the view: on the globe, the interface fades out when nothing has been touched for a
  // while (CONFIG.ui.idleHide), or the player hides it with the switch in the corner. Leaving
  // the globe always brings it back.
  const onGlobe = !!hud?.globeCamera
  const [uiOff, setUiOff] = useState(false)
  const idle = useIdleUi(onGlobe && !booting && !uiOff && !landing && !hud?.room, () => CONFIG.ui.idleHide.seconds)
  useEffect(() => {
    // (Also between expeditions: there's something to read and a button to press.)
    if (!onGlobe || landing) setUiOff(false)
  }, [onGlobe, landing])
  const uiHidden = onGlobe && !landing && (uiOff || idle)
  useEffect(() => {
    document.body.classList.toggle('ui-hidden', uiHidden)
    if (game.current) game.current.viewOnly = uiHidden
  }, [uiHidden])
  const onHud = useCallback((h: Hud) => {
    setHud(h)
    if (h.boot && !h.welcome && !bootSeen.current) {
      bootSeen.current = true
      setBootOpen(true)
    }
    if (!h.globeCamera) setBootOpen(false)
  }, [])
  const [error, setError] = useState('')
  // The globe's camera (buttons on the globe and far orbit views). Every visit starts over the field station
  // (Geostationary): the choice isn't remembered.
  const globeCameraNow = useRef<GlobeCamera>('station')
  const chooseGlobeCamera = (mode: GlobeCamera) => {
    globeCameraNow.current = mode
    game.current?.setGlobeCamera(mode)
  }
  // Interface size (Options): 1 = normal. Remembered in this browser.
  const [uiScale, setUiScale] = useUiScale(CONFIG.uiScales)

  // Frame rate limit and the FPS meter (Options). Remembered in this browser.
  // (Older versions saved the default too, as 'frameCap': a 60 there probably wasn't chosen, so it's left out.)
  const [frameCap, setFrameCap] = useFrameCap(CONFIG.frameCaps, CONFIG.touchFrameCap, () => {
    const old = Number(loadSetting('frameCap'))
    return old < 60 ? old : 0
  })
  const frameCapNow = useRef(frameCap)
  useEffect(() => {
    frameCapNow.current = frameCap
    game.current?.setFrameCap(frameCap)
  }, [frameCap])
  const [protocolOpen, setProtocolOpen] = useSavedSwitch('protocol', true)
  // (In orbit it opens and closes on its own: on phones it starts closed there, so it doesn't cover the planet.)
  const [orbitProtocolOpen, setOrbitProtocolOpen] = useSavedSwitch('protocolOrbit', window.innerWidth > 700)
  const newBuild = useNewBuild()
  // The running build is too old to go on with: saved and held still, behind the "connection lost" screen. (Not if it can't be
  // saved: then the Protocol's line offers the update as usual, and it's tried again the next time a new build is looked for.)
  // One that's still safe is only announced; clicking that opens the same screen, with a choice (`critical` null).
  const [lost, setLost] = useState<{ critical: { why: Record<string, string>; tried: boolean } | null } | null>(null)
  const ready = !!hud
  useEffect(() => {
    if (!newBuild || !ready) return
    if (!newBuild.critical) return game.current?.announceBuild(newBuild.build)
    const { why } = newBuild.critical
    if (game.current?.holdForUpdate()) setLost((was) => (was?.critical ? was : { critical: { why, tried: alreadyTried(newBuild.build) } }))
  }, [newBuild, ready])
  // (It couldn't be saved: the line at the bottom of the Protocol offers it again, and says if it still can't.)
  const updateFailed = () => (onGlobe ? setOrbitProtocolOpen : setProtocolOpen)(true)
  const offerUpdate = () => (game.current?.offerUpdate() ? setLost({ critical: null }) : updateFailed())
  const declineUpdate = () => {
    game.current?.declineUpdate()
    setLost(null)
  }
  // The first time a build runs here after another one.
  useEffect(() => {
    const before = ready ? buildBefore() : null
    if (before) game.current?.announceResync(before, Number(__BUILD__))
  }, [ready])
  const [showFps, setShowFps] = useSavedSwitch('showFps', false)
  // The Command Center's console looks like an old tube screen (Options). (Saved as 'crt3': 'crt' and 'crt2' were a look for the
  // whole picture, off by default.)
  const [crt, setCrt] = useSavedSwitch('crt3', CONFIG.console.crt.enabled)
  // Sharpness (Options, on very sharp screens): full unless the player chose lighter.
  const [sharp, setSharp] = useSavedSwitch('sharp', true)
  const [lookOpen, setLookOpen] = useState(false)
  // On computers the Look settings are a drawer with a tab on the right edge; elsewhere a window opened from Options.
  const lookTab = useMedia('(hover: hover) and (pointer: fine) and (min-width: 701px)')
  const lookChanged = useCallback((path: string) => (/^(ui|console)\./.test(path) ? applyUiLook() : game.current?.lookChanged(path)), [])
  // (The same switch as in Options, handy for comparing before and after.)
  const lookExtras = useMemo(() => ({ Console: <Switch on={crt} set={setCrt}>CRT screen on</Switch> }), [crt, setCrt])
  const sharpNow = useRef(sharp)
  useEffect(() => {
    sharpNow.current = sharp
    game.current?.setSharpness(sharp)
  }, [sharp])

  useEffect(() => {
    let closed = false
    Game.create(canvas.current!, onHud, {
      art: (here, total) => sayLoading('loading.art', { here, total }),
      busy: () => sayAndShow('loading.station'),
    }).then(
      (g) => {
        if (closed) g.destroy()
        else {
          game.current = g
          g.topBar = topBar.current
          g.setFrameCap(frameCapNow.current)
          g.setSharpness(sharpNow.current)
          g.setGlobeCamera(globeCameraNow.current, false)
        }
      },
      (e: Error) => setError(e.message),
    )
    return () => {
      closed = true
      game.current?.destroy()
      game.current = null
    }
  }, [onHud])

  const sel = hud?.selected
  // Something to show: what's on the screen while loading goes (before the browser draws, so there's no gap). The welcome screen takes it away itself.
  const shown = !!error || (!!hud && (!hud.welcome || !!lost))
  useLayoutEffect(() => {
    if (shown) endLoading()
  }, [shown])
  // The card about what's selected has just opened: the map slides up if it covers it.
  const cardRef = useRef<HTMLDivElement>(null)
  const cardFor = sel?.key ?? hud?.salvage?.key
  useLayoutEffect(() => {
    if (cardFor && cardRef.current) game.current?.keepClearOf(cardRef.current.getBoundingClientRect())
  }, [cardFor])

  const options = hud && (
    <OptionsPanel
      save={hud.save}
      game={game.current}
      uiScale={uiScale}
      setUiScale={setUiScale}
      frameCap={frameCap}
      setFrameCap={setFrameCap}
      showFps={showFps}
      setShowFps={setShowFps}
      crt={crt}
      setCrt={setCrt}
      sharp={sharp}
      setSharp={setSharp}
      openLook={lookTab ? null : () => setLookOpen(true)}
      leave={closeMenu}
      sound={hud.sound}
      canEnd={!landing}
    />
  )
  // Things finished or earned: a stack of their own, apart from the warnings. Click one to go to its building and open its window.
  const announcements = !booting && !!hud?.announcements.length && (
    <div className="announcements" role="status">
      {hud.announcements.map((a) => (
        <button key={a.id} className="panel announcement" title={a.hint} onClick={() => { if (a.update) return offerUpdate(); if (a.protocol) (onGlobe ? setOrbitProtocolOpen : setProtocolOpen)(true); game.current?.goToAnnouncement(a.id) }} onWheel={wheelOver}>
          {a.icon && <img src={a.icon} alt="" draggable={false} />}
          <span>
            <span className="announcement-title">{a.title}</span> · {a.text}
          </span>
        </button>
      ))}
    </div>
  )

  return (
    <>
      <canvas ref={canvas} />
      {lost && newBuild && (
        <ConnectionLost
          key={lost.critical ? 'critical' : 'optional'}
          critical={lost.critical}
          time={localTime}
          modem={tuneModem}
          restart={() => {
            if (lost.critical) {
              noteTried(newBuild.build)
              window.location.reload()
            // (The game went on meanwhile, so it's saved again first.)
            } else if (!game.current?.saveAndReload()) {
              declineUpdate()
              updateFailed()
            }
          }}
          resume={declineUpdate}
        />
      )}
      {/* (Not behind the lost connection: they have the same rings.) */}
      {hud && !lost && (hud.welcome || welcomeFading) && (
        <WelcomeScreen first={!!hud.welcome?.first} time={hud.welcome?.time ?? null} base={!!hud.welcome?.base} sound={playSignal} soundAwake={soundAwake} density={density} modem={tuneModem} boot={!hud.globeCamera ? 'left' : hud.boot ? 'loading' : 'loaded'} onConnect={connect} onGone={() => setWelcomeFading(false)} />
      )}
      {onGlobe && !booting && !landing && <UiSwitch on={!uiOff} faded={idle} toggle={() => setUiOff(!uiOff)} words={{ name: t('interface.name'), hide: t('interface.hide'), show: t('interface.show') }} />}

      {import.meta.env.DEV && <TestBadge />}
      {/* Everything but the switch: hidden together (body.ui-hidden in kit/kit.css). */}
      <div className="ui">
      {/* The zoom, on the right: shown once the planet has loaded in and the boot console has closed. */}
      {hud && !hud.boot && !bootOpen && !landing && <ZoomTether zoom={hud.zoom} zoomTo={(level) => game.current?.zoomTo(level)} onWheel={wheelOver} />}
      {/* An expedition has ended: the console, then (out at the ship) the button that sends down a new Command Center. */}
      {landing?.stage === 'signal' && <SignalConsole below={game.current?.shipBelow ?? 0} how={landing.how} ready={landing.ready > 0} award={landing.award} onDone={signalDone} />}
      {landing?.stage === 'waiting' && !booting && (
        <div className="landing-panel" style={{ top: `calc(50% + ${landing.below}px + var(--landing-gap))` }}>
        {/* (With the orbiter's survey upgrade: a choice of where to land.) */}
        {landing.sites.length > 0 && (
          <div className="landing-sites">
            {landing.sites.map((s, i) => (
              <button key={i} className={s.chosen ? 'active' : ''} onClick={() => game.current?.chooseSite(i)}>
                <div className="title">{t('landing.site', { number: i + 1 })}</div>
                {s.notes.map((n) => <div key={n}>{n}</div>)}
              </button>
            ))}
          </div>
        )}
        <button className="deploy" disabled={landing.ready === 0} onClick={() => game.current?.deploy()}>
          <div className="title">{t('landing.deploy')}</div>
          <div className="deploy-note">
            {landing.ready > 0
              ? t('landing.ready', { count: landing.ready })
              : t('landing.nextIn', { time: roughTime(landing.nextIn ?? 0) })}
          </div>
        </button>
        </div>
      )}
      {/* The ship in far orbit: click it for its upgrades and Command Centers. */}
      {hud?.orbiter.ship && !booting && (
        <button
          className="ship-button"
          onWheel={(e) => game.current?.wheelOver(e.deltaY, e.clientX, e.clientY, e.ctrlKey)}
          style={{ left: hud.orbiter.ship.x, top: hud.orbiter.ship.y, width: hud.orbiter.ship.w, height: hud.orbiter.ship.h }}
          onClick={() => game.current?.openShip('telemetry')}
          title={t('orbiter.open')}
          aria-label={t('orbiter.name')}
        />
      )}
      {landing?.stage === 'waiting' && !booting && hud && (
        <div className="landing-hint" style={{ bottom: `calc(50% + ${landing.below}px + var(--landing-gap))` }}>
          {/* (Never earned any: none held, and none spent on upgrades.) */}
          {hud.orbiter.telemetry === 0 && [hud.orbiter.levels, hud.orbiter.paid].every((x) => Object.values(x).every((n) => n === 0)) ? (
            t('landing.firstHint', { planet: PLANET_NAME }).split('\n').map((line) => <div key={line}>{line}</div>)
          ) : (
            <>
              <img className="res-icon" src={hud.orbiter.icon} alt="" />
              {rich('landing.telemetry', { count: <span className="landing-count">{hud.orbiter.telemetry}</span>, telemetry: t('common.telemetry') })}
              <div>{t('landing.upgrades')}</div>
            </>
          )}
        </div>
      )}
      {hud?.room && <ShipRooms room={hud.room} hud={hud} game={game.current} />}
      {/* Far orbit: the expeditions' statistics round the planet. */}
      {hud?.orbit && !booting && !hud.room && !(landing?.sites.length && window.innerWidth <= 700) && (
        <OrbitStats
          orbit={hud.orbit}
          uiScale={uiScale}
          // (While the Deploy button is up: from the planet's middle to just under it, for upright phones.)
          clear={landing?.stage === 'waiting' ? landing.below + CONFIG.ui.landing.gap + 64 * uiScale : 0}
          stage={landing?.stage ?? null}
          ship={hud.orbiter.ship}
        />
      )}
      {bootOpen && hud?.globeCamera && <BootConsole below={game.current?.shipBelow ?? 0} report={bootReport} done={!hud.boot} onClose={closeBoot} sound={playSignal} />}

      {/* Zoomed far out: the Command Center as a clickable icon where it is. Click to zoom back in on it. */}
      {hud?.commandIcon && !booting && (
        <button
          className="cc-icon"
          onWheel={(e) => game.current?.wheelOver(e.deltaY, e.clientX, e.clientY, e.ctrlKey)}
          style={{ left: hud.commandIcon.x, top: hud.commandIcon.y }}
          onClick={() => game.current?.centerOnCommand()}
          title={t('command.zoomTo')}
        >
          <img src={hud.commandIcon.icon} alt={t('command.name')} />
        </button>
      )}

      {/* When the Command Center is off screen: an arrow at the screen edge pointing to it, with how many tiles away it is. Click to go there. */}
      {hud?.commandPointer && (
        <button
          className="cc-pointer"
          onWheel={(e) => game.current?.wheelOver(e.deltaY, e.clientX, e.clientY, e.ctrlKey)}
          style={{ left: hud.commandPointer.x, top: hud.commandPointer.y }}
          onClick={() => game.current?.centerOnCommand()}
          title={t('command.goTo')}
        >
          <svg className="cc-arrow" viewBox="0 0 16 16" style={{ transform: `rotate(${hud.commandPointer.angle}deg)` }}>
            <path d="M15 8 L5 2 L7 8 L5 14 Z" />
          </svg>
          <span className="cc-tiles">{hud.commandPointer.tiles}</span>
        </button>
      )}

      {/* Warnings out of view: red arrows toward them, which fade by themselves (the warnings themselves are the buttons). */}
      {!booting && hud?.alertArrows.map((a) => (
        <svg key={a.key} className={`alert-arrow${a.fading ? ' fading' : ''}`} viewBox="0 0 16 16" style={{ left: a.x, top: a.y, transform: `translate(-50%, -50%) rotate(${a.angle}deg)` }} aria-hidden="true">
          <path d="M15 8 L5 2 L7 8 L5 14 Z" />
        </svg>
      ))}

      {/* Along the top: the resources in one line, with the options in a drawer behind it. */}
      <Drawer
        open={menuOpen && !booting}
        setOpen={setMenuOpen}
        onBar={setTopBar}
        words={{ open: t('menu.open'), close: t('menu.close') }}
        line={hud && <Resources resources={hud.resources} pips={hud.incomePips} />}
        note={hud && (hud.save.notice || (hud.save.failed && t('save.failed')))}
      >
        {options}
      </Drawer>
      {/* Under it, at the right: the planet's Recovery Index, its temperature, and the time of day at the Command Center (zoomed in). */}
      {hud && (
        <div className="sky-corner">
          <Recovery recovery={hud.recovery} />
          <Temperature reading={hud.temperature} toggle={() => game.current?.toggleThermal()} />
          {hud.clock && <DayClock clock={hud.clock} spin={hud.spin} />}
        </div>
      )}
      {/* Top left: the FPS meter (if switched on), the fast-forward note (testing only), and the restoration protocol. (Under the announcements and warnings, which can cover it.) */}
      <div className="top-left">
        {showFps && <FpsMeter game={game.current} cap={frameCap} />}
        {hud?.fastForward && <div className="panel fast-forward">{CONFIG.devFastForward}x speed (F to stop)</div>}
        {hud?.protocol && !hud.room && (
          <Protocol
            protocol={hud.protocol}
            recovery={hud.recovery.advice}
            newBuild={newBuild?.build ?? null}
            game={game.current}
            open={onGlobe ? orbitProtocolOpen : protocolOpen}
            setOpen={onGlobe ? setOrbitProtocolOpen : setProtocolOpen}
          />
        )}
      </div>
      {announcements}

      {/* In Thermal View: the temperature around the mouse, beside it. */}
      {hud?.temperature.thermal && !uiHidden && !booting && <LocalTemperature game={game.current} />}

      {/* Problems (missing art or sound) show on every screen size. */}
      {(error || !!hud?.problems.length) && (
        <div className="problems">
          {error && <div className="problem">{error}</div>}
          {hud?.problems.map((p) => <div key={p} className="problem">{p}</div>)}
        </div>
      )}

      {/* The field station's sensors: harmful weather, slime growing near a building, and upkeep that can't be paid. Click one to go there. */}
      {!booting && (hud?.weatherAlert || hud?.solarAlert || hud?.slimeAlert || hud?.upkeepAlert || hud?.storageAlert) && (
        <div className={`alerts ${hud.orbit ? 'far' : ''}`} role="status">
          {hud.weatherAlert && <Warning {...hud.weatherAlert} calm={hud.weatherAlert.kind === 'rain'} onClick={() => game.current?.goToAlert('weather')} onWheel={wheelOver} />}
          {hud.solarAlert && <Warning kind="solar" calm title={t('alert.solar.title')} text={t('alert.solar.text')} hint={t('alert.solar.hint')} onClick={() => game.current?.seeSun()} onWheel={wheelOver} />}
          {hud.upkeepAlert && <Warning kind="upkeep" {...hud.upkeepAlert} onClick={() => game.current?.goToAlert('upkeep')} onWheel={wheelOver} />}
          {hud.storageAlert && <StorageAlert alert={hud.storageAlert} onClick={() => game.current?.goToAlert('storage')} onWheel={wheelOver} />}
          {hud.slimeAlert && <Warning kind="slime" title={t('alert.slime.title')} {...hud.slimeAlert} onClick={() => game.current?.goToAlert('slime')} onWheel={wheelOver} />}
        </div>
      )}


      {/* While placing something the field station can't afford yet: what's missing, beside the pointed tile. */}
      {/* (On touch, the build bar's tooltip is up at the same time and says the same.) */}
      {hud?.placeShort && !buildTip?.touch && (
        <div className="place-short" style={{ left: hud.placeShort.x, top: hud.placeShort.y }}>
          <ShortLines lines={hud.placeShort.lines} />
        </div>
      )}

      {/* Just above the build bar (however tall it is): tips about the pointed tile, then the card about what's selected. */}
      <div className="above-bar">
      <div className="tips">
        {hud?.hoverSlime && <div className="panel tip">{t('place.slime')}</div>}
        {/* While placing: why it can't go here, when that needs explaining (the cold). */}
        {hud?.placeWarning && <div className="panel tip problem">{t(`place.${hud.placeWarning}`)}</div>}
        {/* While placing a mine or water generator: how the ground under the mouse changes what it would make. */}
        {!hud?.placeWarning && hud?.placeTerrain && !hud.hoverSlime && (
          <div className="panel tip">
            {t('place.here', { building: hud.placeTerrain.name, notes: hud.placeTerrain.notes.join('; ') || t('place.noBonus') })}
          </div>
        )}
      </div>

      {sel && !sel.isCommand && (
        <div className="panel selected" ref={cardRef}>
          <div className="selected-info">
          <div className="title">{sel.name} {t('card.tier', { tier: sel.tier })}<span className="dim">/{sel.maxTier}</span></div>
          <div>{rich('card.hp', { hp: <span className={sel.hp < sel.maxHp ? 'hurt' : ''}>{sel.hp}</span>, most: sel.maxHp })}</div>
          {sel.buildLeft > 0 && <div className="dim">{t('card.building', { time: clock(sel.buildLeft) })}</div>}
          {sel.status === 'overgrown' && (
            <div className="problem">{t('card.overgrown', { time: clock(sel.statusLeft) })}</div>
          )}
          {sel.status === 'consumed' && (
            <div className="problem">{t('card.consumed', { time: clock(sel.statusLeft) })}</div>
          )}
          {sel.isLab && (
            <button onClick={() => game.current?.toggleLab(true)}>{t('card.openLab')}<span className="key"> (L)</span></button>
          )}
          {sel.stores.length > 0 && (
            <div>{t('card.holds', { list: amounts(sel.stores.map((o) => ({ resource: o.resource, amount: `+${fmt(o.amount)}` }))) })}</div>
          )}
          {sel.climate && (
            <>
              <div>{sel.climate.does}</div>
              <button className={`climate-mode ${sel.climate.mode}`} title={t(CLIMATE_WORDS[sel.climate.next].switch)} onClick={() => game.current?.switchClimate()}>
                {rich('card.climate.control', { mode: <span>{t(CLIMATE_WORDS[sel.climate.mode].mode)}</span> })}
              </button>
            </>
          )}
          {sel.restores?.map((line, i) => (
            <Fragment key={line}>
              <div>{line}</div>
              {i === 0 && sel.shot && <Shot shot={sel.shot} onSwitch={() => game.current?.switchShots()} />}
            </Fragment>
          ))}
          {!sel.isLab && !sel.climate && !sel.restores && sel.stores.length === 0 && <div>
            {sel.status !== 'ok'
              ? t('card.makesNothingOff')
              : sel.output.length
                ? t('card.makes', { list: amounts(sel.output.map((o) => ({ resource: o.resource, amount: fmt(o.amount) }))), seconds: sel.cycle })
                : t('card.makesNothing')}
          </div>}
          {sel.terrain.map((note) => <div key={note} className="dim">{note}</div>)}
          {sel.defend && (
            <>
              <button className={`climate-mode ${sel.defend.on ? 'defend' : 'on'}`} title={t(sel.defend.on ? 'card.defend.toSalvage' : 'card.defend.toDefend')} onClick={() => game.current?.switchDefend()}>
                {rich('card.defend.control', { mode: <span>{t(sel.defend.on ? 'card.defend.defend' : 'card.defend.salvage')}</span> })}
              </button>
              {sel.defend.does && <div className="dim">{sel.defend.does}</div>}
            </>
          )}
          {sel.salvaging && <div className="dim">{sel.salvaging}</div>}
          {sel.upkeep.length > 0 && <div className="dim">{rich('card.upkeep', { upkeep: <Upkeep lines={sel.upkeep} cycle={sel.cycle} /> })}</div>}
          {sel.cutOff !== null && (
            <div className="problem">{sel.cutOff ? t('card.cutOff.reserve', { time: clock(sel.cutOff) }) : t(sel.decays ? 'card.cutOff.decaying' : 'card.cutOff')}</div>
          )}
          {sel.unpaid && sel.cutOff !== 0 && (
            <div className="problem">{t(sel.decays ? 'card.unpaidDecaying' : 'card.unpaid')}</div>
          )}
          {sel.weather === 'hot' && <div className="problem">{t('card.hot')}</div>}
          {sel.weather === 'rain' && <div className="dim">{t('card.rain')}</div>}
          {sel.weather === 'cold' && <div className="problem">{t('card.cold', { pace: CONFIG.weather.harm.coldPace })}</div>}
          </div>
          {sel.status !== 'ok' || sel.buildLeft > 0 ? null : sel.upgrade ? (
            <div className="selected-upgrade">
              <div className="upgrade-buy">
                <button disabled={!sel.upgrade.affordable} title={t('upgrade.button')} onClick={() => game.current?.upgradeSelected()}>
                  {t('card.tier', { tier: sel.tier })} {'->'} {t('card.tier', { tier: sel.tier + 1 })}<span className="key"> (U)</span> <Price price={sel.upgrade.price} short={sel.upgrade.short} />
                </button>
                <ShortNotes lines={sel.upgrade.short} />
              </div>
              <div className="upgrade-changes">
                <UpgradeChanges changes={sel.upgrade.changes} cycle={sel.cycle} />
                <ShortageNote shortage={sel.upgrade.shortage} />
              </div>
            </div>
          ) : sel.nextTier ? (
            <div className="dim">{sel.nextTier}</div>
          ) : sel.maxTier > 1 ? (
            <div className="dim">{t('card.topTier')}</div>
          ) : null}
        </div>
      )}
      {hud?.salvage && (
        <div className="panel selected" ref={cardRef}>
          <div className="selected-info">
          <div className="title">{hud.salvage.name}</div>
          <div>{t('salvage.left', { metal: hud.salvage.metal, full: hud.salvage.full })}</div>
          <div className="dim">
            {hud.salvage.salvagers > 0
              ? t('salvage.salvagers', { count: hud.salvage.salvagers })
              : hud.salvage.command
              ? t('salvage.command')
              : t('salvage.none')}
          </div>
          {hud.salvage.recycles && <div>{hud.salvage.recycles}</div>}
          </div>
        </div>
      )}
      </div>

      {hud?.expeditionLog.open && <ExpeditionLog log={hud.expeditionLog} game={game.current} />}

      {sel?.isCommand && !hud?.lab.open && !hud?.expeditionLog.open && (
        <CommandWindow
          game={game.current}
          sel={sel}
          spin={hud?.spin ?? null}
          crt={crt}
          setCrt={setCrt}
          orbiterIcon={hud?.zoom.icons.orbiter}
        />
      )}
      {hud?.lab.open && <LabWindow lab={hud.lab} game={game.current} />}
      {lookTab ? (
        <LookDrawer open={lookOpen} setOpen={setLookOpen} title="Look settings">
          <LookPanel look={LOOK} onChange={lookChanged} extras={lookExtras} />
        </LookDrawer>
      ) : (
        lookOpen && <LookPanel look={LOOK} onChange={lookChanged} extras={lookExtras} onClose={() => setLookOpen(false)} />
      )}

      {/* Along the bottom: the build buttons, or on the globe (too far out to build) the camera choice */}
      {!hud || landing ? null : hud.globeCamera ? (
        <div className="panel build cameras" ref={buildBarRef}>
          <button
            className={`camera-button${hud.globeCamera.mode === 'station' ? ' active' : ''}`}
            title={t('camera.station.tip')}
            onClick={() => chooseGlobeCamera('station')}
          >
            <div className="title">{t('camera.station.name')}</div>
            <img className="build-icon" src={hud.globeCamera.icons.station} alt="" />
          </button>
          <button
            className={`camera-button${hud.globeCamera.mode === 'space' ? ' active' : ''}`}
            title={t('camera.space.tip')}
            onClick={() => chooseGlobeCamera('space')}
          >
            <div className="title">{t('camera.space.name')}</div>
            <img className="build-icon" src={hud.globeCamera.icons.space} alt="" />
          </button>
        </div>
      ) : (
        <div className="panel build" ref={buildBarRef}>
          <div className="build-tabs">
            <button className={hud?.buildTab === 'make' ? 'active' : ''} onClick={() => game.current?.setBuildTab('make')}>{t('build.make')}</button>
            <button className={hud?.buildTab === 'store' ? 'active' : ''} onClick={() => game.current?.setBuildTab('store')}>{t('build.store')}</button>
            {hud?.restoring && <button className={hud.buildTab === 'restore' ? 'active' : ''} onClick={() => game.current?.setBuildTab('restore')}>{t('build.restore')}</button>}
            <span className="dim build-switch-hint">{rich('build.switchHint', { key: <span className="key">Shift</span> })}</span>
          </div>
          {/* Compact buttons: the picture, its number key below (not on touch screens); the rest in a tooltip. */}
          <div className="build-row">
          {hud?.build.map((b) => (
            <button
              key={b.type}
              className={`build-button ${b.limitReached ? 'built' : b.affordable ? 'ready' : b.short.some((l) => l.overCap) ? 'poor storage' : 'poor saving'}${b.active ? ' active' : ''}`}
              style={{ '--p': b.saved } as React.CSSProperties}
              disabled={b.limitReached}
              aria-label={b.name}
              onPointerEnter={(e) => e.pointerType === 'mouse' && tipAt(b.type, e.currentTarget, false)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setBuildTip(null)}
              onPointerDown={(e) => {
                if (e.pointerType !== 'mouse') tipAt(b.type, e.currentTarget, true)
                startCarry(e, b.type)
              }}
              onPointerMove={moveCarry}
              onPointerUp={endCarry}
              onPointerCancel={endCarry}
              onClick={() => !dragged.current && game.current?.choose(b.type)}
            >
              <img className="build-icon" src={b.icon} alt="" draggable={false} />
              <span className="build-key">{b.key}</span>
              {b.limitReached && <span className="build-tick">✓</span>}
            </button>
          ))}
          </div>
        </div>
      )}

      {/* The build button's tooltip: its name, price and upkeep (and any hint). Drawn on the page, so the bar doesn't clip it. */}
      {(() => {
        const b = buildTip && !hud?.globeCamera ? hud?.build.find((x) => x.type === buildTip.type) : null
        // (On touch it shows while that building is chosen.)
        if (!b || !buildTip || (buildTip.touch && !b.active)) return null
        return createPortal(
          <div className="build-tip" style={{ left: buildTip.x, top: buildTip.y }}>
            <div className="title">
              <span className="key">{b.key}. </span>
              {b.name}
            </div>
            {b.limitReached ? <div className="dim">{t('build.most', { count: b.most })}</div> : (
              <>
                {b.price.some((p) => p.enough) && <div className="tip-costs"><Price price={b.price.filter((p) => p.enough)} /></div>}
                <ShortLines lines={b.short} />
              </>
            )}
            {b.upkeep.length > 0 && <div className="upkeep">{rich('build.uses', { upkeep: <Upkeep lines={b.upkeep} cycle={CONFIG.income.cycleSeconds} /> })}</div>}
            {b.hint && <div className="dim">{b.hint}</div>}
            <ShortageNote shortage={b.shortage} />
          </div>,
          document.body,
        )
      })()}
      </div>
    </>
  )
}
