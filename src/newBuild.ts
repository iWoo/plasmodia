// Notices when a newer build of the game has been published than the one that's running, by the small file each build puts
// beside the game (build.json: vite.config.ts). It also says from which build on the game is safe to play: an older one is
// stopped, and restarted (ConnectionLost.tsx). Never while developing: there's nothing published to compare with.

import { useEffect, useState } from 'react'
import { loadSetting, saveSetting } from './engine/settings'
import { CONFIG } from './game/config'

export interface NewBuild {
  /** The newer build's number. */
  build: number
  /** Set when the running build is too old to go on with: why, in one sentence for each language. */
  critical: { why: Record<string, string> } | null
}

/** What the published build.json says to someone running build `running`: null if there's nothing newer. */
export function readBuild(file: unknown, running: number): NewBuild | null {
  const { build, safeFrom, why } = (file ?? {}) as { build?: unknown; safeFrom?: unknown; why?: Record<string, string> }
  const latest = Number(build)
  if (!(latest > running)) return null
  // (Only if the newer build is itself safe: otherwise restarting wouldn't help.)
  const tooOld = running < Number(safeFrom ?? 0) && latest >= Number(safeFrom)
  return { build: latest, critical: tooOld ? { why: why ?? {} } : null }
}

/** Reads it now (null: nothing newer, or it can't be read, such as offline). */
async function newerBuild(): Promise<NewBuild | null> {
  try {
    // (The time makes each address new, so no copy kept along the way answers.)
    const reply = await fetch(`./build.json?${Date.now()}`, { cache: 'no-store' })
    return reply.ok ? readBuild(await reply.json(), Number(__BUILD__)) : null
  } catch {
    return null
  }
}

/** The newer build there is, looked for now and then and when the player comes back to the page (null: none). */
export function useNewBuild(): NewBuild | null {
  const [found, setFound] = useState<NewBuild | null>(null)
  useEffect(() => {
    if (!import.meta.env.PROD) return
    let last = -Infinity
    const look = async () => {
      // (Coming back over and over doesn't ask each time.)
      if (document.hidden || performance.now() - last < 60_000) return
      last = performance.now()
      const newer = await newerBuild()
      if (newer) setFound(newer)
    }
    void look()
    const timer = setInterval(look, CONFIG.newBuild.lookEveryMinutes * 60_000)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return found
}

/** The build that was played here before this one (null: the same, or not known). Only the first time it's asked. */
export function buildBefore(): number | null {
  if (!import.meta.env.PROD) return null
  const before = Number(loadSetting('build'))
  if (before === Number(__BUILD__)) return null
  saveSetting('build', __BUILD__)
  return before > 0 ? before : null
}

/** Which build this page last restarted for by itself (kept until the tab closes). */
const TRIED = 'plasmodia.restartedFor'

/** Whether this page has restarted for this build already, and still got an old one: the website can take some minutes to change over. */
export function alreadyTried(build: number): boolean {
  try {
    return sessionStorage.getItem(TRIED) === String(build)
  } catch {
    // (Nothing can be remembered: it mustn't restart by itself, or it could go on forever.)
    return true
  }
}

export function noteTried(build: number) {
  try {
    sessionStorage.setItem(TRIED, String(build))
  } catch {
    // See alreadyTried.
  }
}
