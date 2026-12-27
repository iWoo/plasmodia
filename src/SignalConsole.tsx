// The console when an expedition ends, in the boot console's looks: how the Command Center was lost, the
// research uploading and the Telemetry it pays, the request for a new one, and (after a pause) the orbiter's answer. Then
// the view pulls out to the ship. Words: src/game/bootText.ts. Times: CONFIG.signalConsole.

import { useEffect, useRef, useState } from 'react'
import { ConsoleView } from './BootConsole'
import { CONFIG } from './game/config'
import type { Award } from './game/orbiter'
import { SIGNAL_ANSWER, SIGNAL_LINES } from './game/bootText'

export function SignalConsole({ below, how, ready, award, onDone }: { below: number; how: 'lost' | 'ended'; ready: boolean; award: Award | null; onDone: () => void }) {
  const cfg = CONFIG.signalConsole
  const [t, setT] = useState(0)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])

  // When each line starts (seconds from the first).
  let at = 0
  const pay = CONFIG.orbiter
  const paid: { text: string; upload?: boolean }[] = award
    ? [
        { text: award.total > 0 ? `${pay.currency} received: +${award.total}` : `${pay.currency} received: none, the expedition was too short` },
        ...award.firsts.map((f) => ({ text: `  Including ${pay.firsts[f].name}: +${pay.firsts[f].pays}` })),
      ]
    : []
  const lines = SIGNAL_LINES[how].flatMap((l) => (l.upload ? [l, ...paid] : [l])).map((l) => {
    const line = { ...l, at }
    at += l.upload ? cfg.uploadSeconds + 0.4 : cfg.lineSeconds
    return line
  })
  at += cfg.pauseSeconds
  lines.push({ text: ready ? SIGNAL_ANSWER.ready : SIGNAL_ANSWER.printing, at })
  const end = at + cfg.holdSeconds

  useEffect(() => {
    const start = performance.now()
    const id = setInterval(() => {
      const now = (performance.now() - start) / 1000
      setT(now)
      if (now < end) return
      clearInterval(id)
      done.current()
    }, 50)
    return () => clearInterval(id)
  }, [end])

  return (
    <ConsoleView
      below={below}
      folded={null}
      fading={t > end - 0.4}
      lines={lines
        .filter((l) => l.at <= t)
        .map((l) => ({ key: l.at, text: l.upload ? `${l.text} ${Math.min(100, Math.floor(((t - l.at) / cfg.uploadSeconds) * 100))}%` : l.text }))}
    />
  )
}
