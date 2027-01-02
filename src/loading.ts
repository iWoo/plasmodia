// The first thing on the screen, while the game loads: the name, a moving line and what's going on. It's drawn by index.html
// itself, before any of the game's code arrives; this only changes its words, and takes it away.

import { t, type TextName } from './lang/text'

/** Says what's going on. */
export function sayLoading(name: TextName, values?: Record<string, string | number>) {
  const line = document.querySelector('#loading p')
  if (line) line.textContent = t(name, values)
}

/** Says it, and waits until it's on the screen: for work that stops the page for a moment. (A hidden page draws nothing: then it waits no longer than a moment.) */
export function sayAndShow(name: TextName): Promise<void> {
  if (!document.querySelector('#loading')) return Promise.resolve()
  sayLoading(name)
  return new Promise((done) => {
    requestAnimationFrame(() => setTimeout(done))
    setTimeout(done, 100)
  })
}

/** The game has something to show (or a fault to report). */
export function endLoading() {
  document.querySelector('#loading')?.remove()
}
