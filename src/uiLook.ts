// Puts CONFIG.ui and CONFIG.console (how the interface looks) into CSS variables, which index.css and kit/kit.css use. Called
// once at start, and again whenever Look settings → Interface changes a value.

import { CONFIG } from './game/config'

/** Pixels (at 100% interface size) as rem, so they follow the interface size setting. */
const rem = (px: number) => `${px / 16}rem`

export function applyUiLook() {
  const s = document.documentElement.style
  const b = CONFIG.ui.buildBar
  const t = CONFIG.ui.tips
  const r = CONFIG.ui.resourceBar
  s.setProperty('--build-icon', rem(b.iconSize))
  s.setProperty('--build-pad', rem(b.padding))
  s.setProperty('--build-gap', rem(b.gap))
  s.setProperty('--build-key-font', rem(b.keyFont))
  s.setProperty('--build-poor-bg', b.unaffordableBg)
  s.setProperty('--build-poor-text', b.unaffordableText)
  s.setProperty('--build-fill', b.fill)
  s.setProperty('--build-ready-edge', b.readyEdge)
  s.setProperty('--build-ready-bg', b.readyBg)
  s.setProperty('--build-storage-edge', b.storageEdge)
  s.setProperty('--tip-font', rem(t.font))
  s.setProperty('--tip-cost-font', rem(t.costFont))
  s.setProperty('--tip-cost-gap', rem(t.costGap))
  s.setProperty('--tip-above', rem(t.aboveBar))
  s.setProperty('--res-bar-height', rem(r.height))
  s.setProperty('--res-bar-bg', r.background)
  s.setProperty('--res-bar-fill', r.fill)
  s.setProperty('--res-bar-gain', r.gain)
  s.setProperty('--res-bar-loss', r.loss)
  s.setProperty('--income-pip', r.pip)
  s.setProperty('--income-pip-off', r.pipOff)
  s.setProperty('--res-glow', r.glow)
  s.setProperty('--res-pulse', `${r.pulseSeconds}s`)
  s.setProperty('--orbit-label', CONFIG.ui.orbitStats.labelColor)
  s.setProperty('--orbit-value', CONFIG.ui.orbitStats.valueColor)
  s.setProperty('--orbit-title', CONFIG.ui.orbitStats.titleColor)
  s.setProperty('--landing-gap', `${CONFIG.ui.landing.gap}px`)
  const a = CONFIG.ui.alertArrows
  s.setProperty('--alert-arrow-size', rem(a.size))
  s.setProperty('--alert-arrow-color', a.color)
  s.setProperty('--alert-arrow-fade', `${a.fadeSeconds}s`)
  s.setProperty('--drawer-height', `${CONFIG.ui.drawer.height * 100}dvh`)
  s.setProperty('--announce', CONFIG.ui.announcements.color)
  s.setProperty('--chip-clock', CONFIG.ui.chipClock.color)
  s.setProperty('--chip-clock-opacity', `${CONFIG.ui.chipClock.opacity}`)
  s.setProperty('--odo-seconds', `${CONFIG.ui.odometer.seconds}s`)
  s.setProperty('--ui-fade', `${CONFIG.ui.idleHide.fadeSeconds}s`)
  const c = CONFIG.console
  s.setProperty('--console-width', rem(c.width))
  s.setProperty('--console-lines', `${c.lines}`)
  s.setProperty('--console-slide', `${c.slideSeconds}s`)
  s.setProperty('--console-font', rem(c.font))
  s.setProperty('--console-solid', `${c.solid}`)
  s.setProperty('--console-color', c.color)
  s.setProperty('--console-warn', c.warnColor)
  s.setProperty('--crt-scan', `${c.crt.scanlines}`)
  s.setProperty('--crt-stripes', `${c.crt.stripes}`)
  s.setProperty('--crt-glow', rem(c.crt.glow))
  s.setProperty('--crt-fringe', `${c.crt.fringe}px`)
  s.setProperty('--crt-corners', `${c.crt.corners}`)
  s.setProperty('--crt-band', `${c.crt.band}`)
  const hex = Math.round(Math.min(1, Math.max(0, t.opacity)) * 255).toString(16).padStart(2, '0')
  s.setProperty('--tip-bg', t.background + hex)
}
