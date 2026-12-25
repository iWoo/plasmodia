// Settings remembered in this browser, for the Options menu (options.tsx).

import { useEffect, useState } from 'react'
import { saveFrameCap, startingFrameCap } from '../engine/frameRate'
import { loadSetting, saveSetting } from '../engine/settings'

/** An on/off setting. `start`: what it is until the player changes it. */
export function useSavedSwitch(name: string, start: boolean) {
  const [on, setOn] = useState(() => {
    const saved = loadSetting(name)
    return saved === null ? start : saved === '1'
  })
  useEffect(() => saveSetting(name, on ? '1' : '0'), [name, on])
  return [on, setOn] as const
}

/** The interface size (1 = normal), one of `scales`: sets the CSS variable --ui, which the page's font size is multiplied by. */
export function useUiScale(scales: number[]) {
  const [scale, setScale] = useState(() => {
    const saved = Number(loadSetting('uiScale')) || 1
    // (The nearest size on offer, if the sizes have changed.)
    return scales.reduce((best, s) => (Math.abs(s - saved) < Math.abs(best - saved) ? s : best))
  })
  useEffect(() => {
    document.documentElement.style.setProperty('--ui', String(scale))
    saveSetting('uiScale', String(scale))
  }, [scale])
  return [scale, setScale] as const
}

/** The frame rate limit (see engine/frameRate.ts startingFrameCap). */
export function useFrameCap(caps: number[], touch: number, older?: () => number) {
  const [cap, setCap] = useState(() => startingFrameCap(caps, touch, older?.()))
  const choose = (fps: number) => {
    setCap(fps)
    saveFrameCap(fps)
  }
  return [cap, choose] as const
}
