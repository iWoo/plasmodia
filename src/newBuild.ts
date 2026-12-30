// Notices when a newer build of the game has been published than the one that's running, by the small file each build puts
// beside the game (build.json: vite.config.ts). Never while developing: there's nothing published to compare with.

import { useEffect, useState } from 'react'
import { CONFIG } from './game/config'

/** The number in the published build.json if it's newer than `running`, or null (also when it can't be read, such as offline). */
export async function newerBuild(running: string): Promise<number | null> {
  try {
    // (The time makes each address new, so no copy kept along the way answers.)
    const reply = await fetch(`./build.json?${Date.now()}`, { cache: 'no-store' })
    const latest = reply.ok ? Number((await reply.json()).build) : NaN
    return latest > Number(running) ? latest : null
  } catch {
    return null
  }
}

/** The newer build there is, looked for now and then and when the player comes back to the page (null: none). */
export function useNewBuild(): number | null {
  const [found, setFound] = useState<number | null>(null)
  useEffect(() => {
    if (!import.meta.env.PROD) return
    let last = -Infinity
    const look = async () => {
      // (Coming back over and over doesn't ask each time.)
      if (document.hidden || performance.now() - last < 60_000) return
      last = performance.now()
      const newer = await newerBuild(__BUILD__)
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
