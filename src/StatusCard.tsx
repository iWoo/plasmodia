// The Archive's first tab: the status card. Which picture, an optional name, and Generate, with a blueprint of the card beside them; then the card itself appears, its bars filling and
// its numbers coming clear, to save or share. The card itself: game/statusCard.ts.

import { useEffect, useRef, useState } from 'react'
import { drawBlueprint } from './blueprint'
import { giveFile } from './engine/saveFile'
import { loadSetting, saveSetting } from './engine/settings'
import type { Game } from './game/Game'
import { CONFIG } from './game/config'
import { DESIGNS, cardFileName, cardSeconds, type CardDesign } from './game/statusCard'
import { Choices } from './kit/options'
import { t } from './lang/text'

type Made = NonNullable<Awaited<ReturnType<Game['statusCard']>>>

/** `station`: there's a field station now (not between expeditions). `open`: enough expeditions are finished. */
export function StatusCard({ game, station, open }: { game: Game; station: boolean; open: boolean }) {
  const [design, setDesign] = useState<CardDesign>(() => DESIGNS.find((d) => d === loadSetting('statusCard.design')) ?? 'both')
  const [name, setName] = useState(() => loadSetting('statusCard.name') ?? '')
  const [card, setCard] = useState<'none' | 'drawing' | 'failed' | { made: Made; name: string }>('none')
  /** The finished picture (made before the click: phones only share straight from one). */
  const [file, setFile] = useState<Blob | null>(null)
  const [saved, setSaved] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const plan = useRef<HTMLCanvasElement>(null)
  const shown = typeof card === 'object' ? card : null
  const picked = station ? design : 'planet'

  /** Counts up whenever a choice changes: a picture asked for before that isn't wanted any more. */
  const asked = useRef(0)
  const reset = () => {
    asked.current++
    setCard('none')
    setFile(null)
    setSaved('')
  }
  const generate = async () => {
    reset()
    setCard('drawing')
    const mine = asked.current
    try {
      const made = await game.statusCard(design)
      if (mine === asked.current) setCard(made ? { made, name } : 'none')
    } catch (e) {
      console.error(e)
      if (mine === asked.current) setCard('failed')
    }
  }

  useEffect(() => {
    if (!shown || !canvas.current) return
    let over = false
    const { made, name } = shown
    game.drawStatusCard(made, name).toBlob((b) => !over && (b ? setFile(b) : setCard('failed')), 'image/png')
    const seconds = cardSeconds(made.data)
    let start: number | null = null
    const step = (time: number) => {
      start ??= time
      const now = (time - start) / 1000
      game.drawStatusCard(made, name, now < seconds ? now : undefined, canvas.current!)
      if (now < seconds) id = requestAnimationFrame(step)
    }
    let id = requestAnimationFrame(step)
    place.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    return () => {
      over = true
      cancelAnimationFrame(id)
    }
  }, [game, shown])

  // The blueprint, until there's a card.
  useEffect(() => {
    if (!shown && plan.current) drawBlueprint(plan.current, picked)
  }, [shown, picked, open])

  const give = async () => {
    if (!file) return
    const called = cardFileName()
    if ((await giveFile(file, called, 'image/png')) === 'downloaded') setSaved(called)
  }

  return (
    <div className="status-card">
      <div className="status-card-about">
        <h2>{t('status.title')}</h2>
        <p>{t('status.about')}</p>
        {!open ? <p className="dim">{t('status.locked', { count: CONFIG.history.cardAfter })}</p> : (
          <>
            <div className="status-card-pictures"><Choices
              choices={(station ? DESIGNS : (['planet'] as const)).map((value) => ({ value, label: t(`status.design.${value}`) }))}
              chosen={picked}
              choose={(d) => {
                setDesign(d)
                saveSetting('statusCard.design', d)
                reset()
              }}
            /></div>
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
                  reset()
                }}
              />
            </label>
            <div><button className="status-card-make" disabled={card === 'drawing'} onClick={() => void generate()}>{t('status.generate')}</button></div>
            {card === 'drawing' && <p className="dim">{t('status.drawing')}</p>}
            {card === 'failed' && <p className="dim">{t('status.failed')}</p>}
          </>
        )}
      </div>
      {open && !shown && (
        <div className="status-card-picture">
          <canvas ref={plan} className="status-card-plan" aria-hidden="true" />
        </div>
      )}
      {shown && (
        <div className="status-card-picture" ref={place}>
          <canvas ref={canvas} role="img" aria-label={t('status.title')} />
          <div className="save-line">
            <button disabled={!file} onClick={() => void give()}>{t('status.save')}</button>
            {saved && <span className="dim">{t('status.saved', { file: saved })}</span>}
          </div>
        </div>
      )}
    </div>
  )
}
