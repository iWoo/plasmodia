// The Research Lab's window: make chips, and fit them into building types' slots.

import { useState } from 'react'
import type { ChipView, Game, LabHud } from './game/Game'
import { clock } from './format'
import { Price } from './Price'

export function LabWindow({ lab, game }: { lab: LabHud; game: Game | null }) {
  // The chip picked in the store, waiting to be put in a slot.
  const [picked, setPicked] = useState<number | null>(null)
  const pickedChip = lab.store.find((c) => c.id === picked)

  return (
    <div className="panel lab">
      <div className="lab-head">
        <span className="title">Research Laboratory</span>
        <button onClick={() => game?.toggleLab(false)}>Close (L)</button>
      </div>
      {!lab.works && <div className="problem">The lab is overgrown by slime: research has stopped.</div>}

      <h3>Research</h3>
      {lab.research ? (
        <div className="researching">
          <ChipIcon icon={lab.research.icon} />
          <div>
            Making a {lab.research.name}: {clock(lab.research.left)} left
            <div className="bar">
              <div style={{ width: `${100 * (1 - lab.research.left / lab.research.total)}%` }} />
            </div>
          </div>
        </div>
      ) : (
        <div className="dim">Pick a chip to make. The lab makes one at a time.</div>
      )}
      <div className="row">
        {lab.options.map((o) => (
          <button
            key={o.kind}
            className="chip-button"
            disabled={!o.affordable || !!lab.research || !lab.works}
            onClick={() => game?.research(o.kind)}
          >
            <ChipIcon icon={o.icon} />
            <div>
              <div className="title">{o.name}</div>
              <div className="dim">{o.effect}</div>
              <div className="dim">{clock(o.time)}</div>
              <Price price={o.price} />
            </div>
          </button>
        ))}
      </div>

      <h3>Chips in store</h3>
      {lab.store.length === 0 ? (
        <div className="dim">None yet.</div>
      ) : (
        <div className="row">
          {lab.store.map((c) => (
            <button
              key={c.id}
              className={`chip-button ${c.id === picked ? 'active' : ''}`}
              onClick={() => setPicked(c.id === picked ? null : c.id)}
            >
              <ChipIcon icon={c.icon} />
              <div>
                <div className="title">{c.name}</div>
                <div className="dim">{c.effect}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      <h3>Building chip slots</h3>
      <div className="dim">
        {pickedChip
          ? `Click a slot to fit the ${pickedChip.name}. It affects every building of that type.`
          : 'Pick a chip above, then click a slot. Click a filled slot to take its chip out.'}
      </div>
      <div className="slots">
        {lab.slots.map((t) => (
          <div key={t.type} className="slot-row">
            <span className="slot-name">{t.name}</span>
            {t.slots.map((c, i) => (
              <button
                key={i}
                className="slot"
                onClick={() => {
                  if (pickedChip) {
                    game?.socket(pickedChip.id, t.type, i)
                    setPicked(null)
                  } else if (c) game?.unsocket(t.type, i)
                }}
              >
                {c ? <SlotChip chip={c} /> : <span className="dim">Empty slot</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="dim small">More slots will unlock through achievements.</div>
    </div>
  )
}

function SlotChip({ chip }: { chip: ChipView }) {
  return (
    <span className="slot-chip">
      <ChipIcon icon={chip.icon} small />
      {chip.name}: {chip.effect}
    </span>
  )
}

function ChipIcon({ icon, small = false }: { icon: string; small?: boolean }) {
  return icon ? <img className={small ? 'chip-icon small' : 'chip-icon'} src={icon} alt="" /> : null
}
