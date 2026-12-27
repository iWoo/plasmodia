// Options -> Language. Only on the dev server until French is finished (docs/plans/localization.md, step 6).

import { OptionsSection } from './kit/options'
import { changeLanguage, language } from './lang/text'

const LANGUAGES = [
  ['en', 'English'],
  ['fr', 'Français (unfinished)'],
  ['en-XA', 'Test language'],
]

export function LanguageChoice({ save }: { save: () => void }) {
  return (
    <OptionsSection
      title="Language (testing only)"
      note="Saves the game and reloads the page. The test language is longer, accented English: anything still in plain English hasn't been moved to the language files yet."
    >
      <div className="save-line">
        {LANGUAGES.map(([id, name]) => (
          <button
            key={id}
            disabled={id === language()}
            onClick={() => {
              save()
              changeLanguage(id)
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </OptionsSection>
  )
}
