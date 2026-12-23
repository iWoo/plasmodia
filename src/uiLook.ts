// Puts CONFIG.ui (how the interface looks) into CSS variables, which index.css uses. Called
// once at start, and again whenever Look settings → Interface changes a value.

import { CONFIG } from './game/config'

/** Pixels (at 100% interface size) as rem, so they follow the interface size setting. */
const rem = (px: number) => `${px / 16}rem`

export function applyUiLook() {
  const s = document.documentElement.style
  const b = CONFIG.ui.buildBar
  const t = CONFIG.ui.tips
  s.setProperty('--build-icon', rem(b.iconSize))
  s.setProperty('--build-pad', rem(b.padding))
  s.setProperty('--build-gap', rem(b.gap))
  s.setProperty('--build-key-font', rem(b.keyFont))
  s.setProperty('--build-cost-font', rem(b.costFont))
  s.setProperty('--build-cost-gap', rem(b.costGap))
  s.setProperty('--build-poor-bg', b.unaffordableBg)
  s.setProperty('--build-poor-text', b.unaffordableText)
  s.setProperty('--tip-font', rem(t.font))
  s.setProperty('--tip-above', rem(t.aboveBar))
  const hex = Math.round(Math.min(1, Math.max(0, t.opacity)) * 255).toString(16).padStart(2, '0')
  s.setProperty('--tip-bg', t.background + hex)
}
