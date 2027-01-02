// While the game loads, the welcome screen shows already, still without its stars and signals: its line about the signal says what's
// arriving. index.html draws that line, before any of the game's code is here; this adds the words above, in the same places and styles
// as the welcome screen (WelcomeScreen.tsx), which then takes over without anything moving.

import { PLANET_NAME } from './game/config'
import { t, type TextName } from './lang/text'
import { ringRadius, wordsGap } from './welcomeRing'

const find = (what = '') => document.querySelector<HTMLElement>(`#loading ${what}`.trim())

/** The language is known: the words above, and everything where the welcome screen has it. */
export function showLoadingWords() {
  const root = find()
  if (!root) return
  const [w, h] = [root.clientWidth, root.clientHeight]
  const place = `${h / 2 + wordsGap(ringRadius(w, h), h)}px`
  root.classList.toggle('welcome-small', Math.min(w, h) < 500)
  const hail = find('.welcome-hail')!
  const row = (...kids: (Node | string)[]) => {
    const div = document.createElement('div')
    div.append(...kids)
    hail.append(div)
  }
  const make = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text })
  row(make('span', t('welcome.program')))
  for (const line of t('welcome.orbit', { planet: PLANET_NAME }).split('\n')) {
    const [before, after] = line.split(PLANET_NAME)
    row(before, ...(after === undefined ? [] : [make('em', PLANET_NAME), after]))
  }
  hail.style.bottom = place
  find('.welcome-foot')!.style.top = place
}

/** Says what's going on. */
export function sayLoading(name: TextName, values?: Record<string, string | number>) {
  const line = find('.welcome-signal')
  if (line) line.textContent = t(name, values)
}

/** Says it, and waits until it's on the screen: for work that stops the page for a moment. (A hidden page draws nothing: then it waits no longer than a moment.) */
export function sayAndShow(name: TextName): Promise<void> {
  if (!find()) return Promise.resolve()
  sayLoading(name)
  return new Promise((done) => {
    requestAnimationFrame(() => setTimeout(done))
    setTimeout(done, 100)
  })
}

/** Something else has taken its place: the welcome screen, the game, or a fault to report. */
export function endLoading() {
  find()?.remove()
}
