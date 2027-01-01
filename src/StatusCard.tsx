// The status card's window (Options → Status card): which picture, an optional name, and saving or sharing it. The picture itself: game/statusCard.ts.

import { useEffect, useState } from 'react'
import { giveFile } from './engine/saveFile'
import { loadSetting, saveSetting } from './engine/settings'
import type { Game } from './game/Game'
import { CONFIG } from './game/config'
import { DESIGNS, cardFileName, type CardDesign } from './game/statusCard'
import { Choices } from './kit/options'
import { t } from './lang/text'

export function StatusCard({ game, station }: { game: Game; station: boolean }) {
  const [design, setDesign] = useState<CardDesign>(() => DESIGNS.find((d) => d === loadSetting('statusCard.design')) ?? 'both')
  const [name, setName] = useState(() => loadSetting('statusCard.name') ?? '')
  /** The latest finished card, and what it's of (made ahead of the click: phones only share straight from one). */
  const [card, setCard] = useState<{ file: Blob; url: string; design: CardDesign; name: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState('')
  // (Between expeditions there's no field station to draw.)
  const shown = station ? design : 'planet'

  useEffect(() => {
    let over = false
    // (A moment after the last letter typed.)
    const wait = setTimeout(async () => {
      try {
        const canvas = await game.statusPicture(shown, name)
        const file = canvas && (await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png')))
        if (over) return
        if (!file) return setFailed(true)
        setCard({ file, url: URL.createObjectURL(file), design: shown, name })
      } catch (e) {
        console.error(e)
        if (!over) setFailed(true)
      }
    }, CONFIG.ui.statusCard.typingSeconds * 1000)
    return () => {
      over = true
      clearTimeout(wait)
      setFailed(false)
      setSaved('')
    }
  }, [game, shown, name])

  // (Let go of once another has taken its place.)
  useEffect(() => () => void (card && URL.revokeObjectURL(card.url)), [card])
  const ready = card?.design === shown && card.name === name

  const give = async () => {
    if (!card || !ready) return
    const file = cardFileName()
    if ((await giveFile(card.file, file, 'image/png')) === 'downloaded') setSaved(file)
  }

  return (
    <div className="panel expedition-log status-card">
      <div className="lab-head">
        <span className="title">{t('status.title')}</span>
        <button onClick={() => game.closeStatusCard()}>{`${t('common.close')} (Esc)`}</button>
      </div>
      <div className="expedition-log-scroll">
        <div className="save-line">
          <Choices
            choices={(station ? DESIGNS : (['planet'] as const)).map((value) => ({ value, label: t(`status.design.${value}`) }))}
            chosen={shown}
            choose={(d) => {
              setDesign(d)
              saveSetting('statusCard.design', d)
            }}
          />
        </div>
        <label className="status-card-name">
          {t('status.name')}{' '}
          <input
            type="text"
            value={name}
            maxLength={CONFIG.ui.statusCard.longestName}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value)
              saveSetting('statusCard.name', e.target.value)
            }}
          />
        </label>
        <div className="status-card-picture">{card?.design === shown && !failed ? <img src={card.url} alt={t('status.title')} /> : <span className="dim">{t(failed ? 'status.failed' : 'status.drawing')}</span>}</div>
      </div>
      <div className="save-line">
        <button disabled={!ready} onClick={() => void give()}>
          {t('status.save')}
        </button>
        {saved && <span className="dim">{t('status.saved', { file: saved })}</span>}
      </div>
    </div>
  )
}
