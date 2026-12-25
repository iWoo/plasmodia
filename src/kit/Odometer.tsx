// A number whose digits roll like an odometer's wheels when it goes up. Going down is instant.
// Only CSS moves them (kit.css, .odo), so it's light. Speed: the CSS variable --odo-seconds.

import { useState } from 'react'

export function Odometer({ value, text }: { value: number; text: string }) {
  // What it showed before the latest change (null: that wasn't an increase), and how many changes there have been.
  const [shown, setShown] = useState<{ value: number; text: string; before: string | null; changes: number }>({ value, text, before: null, changes: 0 })
  if (shown.text !== text) setShown({ value, text, before: value > shown.value ? shown.text : null, changes: shown.changes + 1 })

  const { before, changes } = shown
  return [...text].map((letter, i) => {
    // (Counted from the right, so 999 -> 1,000 lines up its ones with its ones.)
    const place = text.length - 1 - i
    const old = before === null ? letter : (before[before.length - 1 - place] ?? '0')
    if (!/\d/.test(letter) || !/\d/.test(old) || old === letter) return <span key={place}>{letter}</span>
    // Every digit from the old one up to the new one, passing 9 to 0 if it has to.
    const steps = (Number(letter) - Number(old) + 10) % 10
    const wheel = Array.from({ length: steps + 1 }, (_, n) => (Number(old) + n) % 10)
    return (
      <span className="odo" key={`${place}-${changes}`}>
        <span className="odo-space">{letter}</span>
        <span className="odo-window" aria-hidden="true">
          <span className="odo-wheel" style={{ ['--odo-end' as string]: `${(-100 * steps) / (steps + 1)}%` }}>
            {wheel.map((d, n) => (
              <span key={n}>{d}</span>
            ))}
          </span>
        </span>
      </span>
    )
  })
}
