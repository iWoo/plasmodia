// The console when an expedition ends, in the boot console's looks: how the Command Center was lost, the
// research uploading and the Telemetry it pays, the request for a new one, and (after a pause) the orbiter's answer. Then
// the view pulls out to the ship. Words: src/lang/en.json (which ones: src/game/bootText.ts). Times: CONFIG.signalConsole.

import { useEffect, useRef, useState } from 'react'
import { ConsoleView } from './BootConsole'
import { CONFIG, PLANET_NAME } from './game/config'
import { PAID_FOR, type Award } from './game/orbiter'
import { SIGNAL_LINES } from './game/bootText'
import { t as words } from './lang/text'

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
  const paid = award
    ? [
        award.total > 0 ? words('end.paid', { amount: award.total }) : words('end.paidNone'),
        ...PAID_FOR.filter((p) => award.parts[p] > 0).map((p) => `  ${words(`award.${p}`, { amount: award.parts[p] })}`),
        ...award.firsts.map((f) => `  ${words('end.paidFirst', { goal: words(`first.${f}.name`), amount: pay.firsts[f].pays })}`),
        ...(award.taught ? [words('end.taught', { amount: award.taught })] : []),
      ]
    : []
  /** One line, `share` (0 to 1) of the way through its upload if it has one. */
  type Line = { say: (share: number) => string; upload?: boolean }
  const lines = SIGNAL_LINES[how].flatMap(({ name, upload }): Line[] => [{ say: (share) => words(name, { share, planet: PLANET_NAME }), upload }, ...(upload ? paid.map((text) => ({ say: () => text })) : [])]).map((l) => {
    const line = { ...l, at }
    at += l.upload ? cfg.uploadSeconds + 0.4 : cfg.lineSeconds
    return line
  })
  at += cfg.pauseSeconds
  lines.push({ say: () => words(ready ? 'end.answer.ready' : 'end.answer.printing'), at })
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
        .map((l) => ({ key: l.at, text: l.say(Math.min(100, Math.floor(((t - l.at) / cfg.uploadSeconds) * 100)) / 100) }))}
    />
  )
}
