// Options -> Chip pictures: which set of pictures the chips have. Each button shows a few of them.

import { useState } from 'react'
import type { Game } from './game/Game'
import { CONFIG, type ChipPictures } from './game/config'
import { OptionsSection } from './kit/options'
import { t } from './lang/text'

const SAMPLES = ['cluster', 'learning', 'armoured'] as const

export function ChipPictureChoice({ game }: { game: Game | null }) {
  const [chosen, setChosen] = useState(game?.chipPictures)
  if (!game) return null
  const choose = (set: ChipPictures) => {
    game.setChipPictures(set)
    setChosen(set)
  }
  return (
    <OptionsSection title={t('options.chipPictures')} note={t('options.chipPicturesNote')}>
      {CONFIG.chipPictures.map((set) => (
        <button key={set} className={`chip-pictures${set === (chosen ?? game.chipPictures) ? ' active' : ''}`} onClick={() => choose(set)}>
          <span>{SAMPLES.map((kind) => <img key={kind} src={game.chipPicture(kind, set)} alt="" draggable={false} />)}</span>
          {t(`options.chipPictures.${set}`)}
        </button>
      ))}
    </OptionsSection>
  )
}
