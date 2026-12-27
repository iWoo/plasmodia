// The words a player reads, in the chosen language: t('welcome.hold'). They're kept in en.json (the English,
// with a note for the translator) and fr.json; how it all works is in docs/plans/localization.md.
// Changing language reloads the page. Ask for a text when it's shown, never while a file is first being
// read (a constant at its top): the language may not have loaded yet, and it would stay English.

import { createIntl, createIntlCache, type IntlShape } from '@formatjs/intl'
import { loadSetting, saveSetting } from '../engine/settings'
// (The notes for translators are taken out on the way in: see vite.config.ts.)
import source from './en.json'

/** Every text's name: a mistyped one stops the build. */
export type TextName = keyof typeof source

type Messages = Record<string, string>

const ENGLISH = source as unknown as Messages
const SETTING = 'language'

/**
 * The other languages, each loaded only when it's chosen.
 * en-XA (on the dev server only) is a made-up test language: longer, accented English, to find what doesn't fit or hasn't been moved here.
 */
const OTHERS: Record<string, () => Promise<{ default: unknown }>> = {
  fr: () => import('./fr.json'),
  ...(import.meta.env.DEV && { 'en-XA': () => import('virtual:test-language') }),
}

/** For a player who hasn't chosen: the first language their browser asks for that the game has. */
const browserLanguage = () => navigator.languages.map((l) => l.split('-')[0]).find((l) => l === 'en' || l in OTHERS) ?? 'en'

const make = (locale: string, messages: Messages): IntlShape<string> =>
  createIntl(
    {
      locale,
      defaultLocale: 'en',
      messages,
      // (A text missing from a language shows in English: that isn't a mistake, a new one may not be translated yet.)
      onError: (e) => {
        if (e.code !== 'MISSING_TRANSLATION') console.error(e)
      },
    },
    createIntlCache(),
  )

let intl = make('en', ENGLISH)

/** The language in use. */
export const language = () => intl.locale

/** Loads the language chosen before (the browser's if none; English if it can't be loaded). Finish this before showing anything. */
export async function loadLanguage() {
  const chosen = loadSetting(SETTING) ?? browserLanguage()
  if (!Object.keys(OTHERS).includes(chosen)) return
  try {
    intl = make(chosen, (await OTHERS[chosen]()).default as Messages)
    document.documentElement.lang = chosen
  } catch (e) {
    console.error(`The language ${chosen} could not be loaded`, e)
  }
}

/** Remembers a language and reopens the page in it. (Save the game first.) */
export function changeLanguage(to: string) {
  saveSetting(SETTING, to)
  window.location.reload()
}

/** Like t, for values that aren't words (see rich.ts): the text in pieces, with those values between them. */
export function pieces<T>(name: TextName, values: Record<string, string | number | T>): (string | T)[] {
  const format = intl.formatMessage as (text: { id: string; defaultMessage: string }, values: Record<string, unknown>) => unknown
  const out = format({ id: name, defaultMessage: ENGLISH[name] }, values)
  return (Array.isArray(out) ? out : [out]) as (string | T)[]
}

/** A text in the chosen language, with its values filled in: t('scan.structures', { count: 3 }). */
export function t(name: TextName, values?: Record<string, string | number>): string {
  return intl.formatMessage({ id: name, defaultMessage: ENGLISH[name] }, values)
}
