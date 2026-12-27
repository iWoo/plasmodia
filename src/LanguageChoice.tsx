// Options -> Language. (How the languages work: docs/plans/localization.md.)

import { OptionsSection } from './kit/options'
import { changeLanguage, language, t } from './lang/text'

const LANGUAGES = [
  ['en', 'English'],
  ['fr', 'Français'],
  // (Longer, accented English: anything still in plain English hasn't been moved to the language files.)
  ...(import.meta.env.DEV ? [['en-XA', 'Test language']] : []),
]

export function LanguageChoice({ save }: { save: () => void }) {
  return (
    <OptionsSection title={t('options.language')} note={t('options.languageNote')}>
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
