// The Research Lab's window: make chips (Chip Fabrication) and research technologies. Chips
// are fitted in the chips window (its button here, or select the Command Center).

import type { Game, LabHud } from './game/Game'
import { clock } from './format'
import { Price } from './Price'

export function LabWindow({ lab, game }: { lab: LabHud; game: Game | null }) {
  return (
    <div className="panel lab">
      <div className="lab-head">
        <span className="title">Research Laboratory</span>
        <button onClick={() => game?.toggleLab(false)}>
          Close<span className="key"> (L)</span>
        </button>
      </div>
      {!lab.works && <div className="problem">The lab is overgrown by slime: research has stopped.</div>}

      <h3>Chip Fabrication</h3>
      {lab.research ? (
        <div className="researching">
          <ChipIcon icon={lab.research.icon} />
          <div>
            {lab.research.tech ? 'Researching' : 'Making a'} {lab.research.name}: {clock(lab.research.left)} left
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
      <button className="chips-link" onClick={() => game?.toggleChips(true)}>
        Install or modify chips<span className="key"> (C)</span>
      </button>

      {lab.techs.length > 0 && (
        <>
          <h3>Technologies</h3>
          <div className="dim">Researched once, to unlock something new.</div>
          <div className="row">
            {lab.techs.map((t) => (
              <button
                key={t.kind}
                className="chip-button"
                disabled={!t.affordable || !!lab.research || !lab.works}
                onClick={() => game?.researchTech(t.kind)}
              >
                <ChipIcon icon={t.icon} />
                <div>
                  <div className="title">{t.name}</div>
                  <div className="dim">{t.effect}</div>
                  <div className="dim">{clock(t.time)}</div>
                  <Price price={t.price} />
                </div>
              </button>
            ))}
          </div>
        </>
      )}

    </div>
  )
}

function ChipIcon({ icon }: { icon: string }) {
  return icon ? <img className="chip-icon" src={icon} alt="" draggable={false} /> : null
}
