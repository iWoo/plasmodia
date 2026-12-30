// The Research Lab's window: make chips (Chip Fabrication) and research technologies. Chips
// are fitted in the Cortex (its button here goes up to it).

import type { Game, LabHud } from './game/Game'
import { clock, fmt, price } from './format'
import { isTech } from './game/world'
import { t } from './lang/text'
import { chipEffect, chipName, techEffect, techName } from './names'
import { Price } from './Price'

export function LabWindow({ lab, game }: { lab: LabHud; game: Game | null }) {
  return (
    <div className="panel lab">
      <div className="lab-head">
        <span className="title">{t('lab.title')}</span>
        <button onClick={() => game?.toggleLab(false)}>
          {t('common.close')}<span className="key"> (L)</span>
        </button>
      </div>
      {!lab.works && <div className="problem">{t('lab.overgrown')}</div>}

      <h3>{t('lab.fabrication')}</h3>
      {lab.research ? (
        <div className="researching">
          <ChipIcon icon={lab.research.icon} />
          <div>
            {isTech(lab.research.kind)
              ? t('lab.researching', { tech: techName(lab.research.kind), time: clock(lab.research.left) })
              : t('lab.making', { chip: chipName(lab.research.kind), time: clock(lab.research.left) })}
            <div className="bar">
              <div style={{ width: `${100 * (1 - lab.research.left / lab.research.total)}%` }} />
            </div>
          </div>
        </div>
      ) : (
        <div className="dim">{t('lab.pick')}</div>
      )}
      <div className="row">
        {lab.options.map((o) => (
          <button
            key={o.kind}
            className="chip-button"
            disabled={!!o.needs || !o.affordable || !!lab.research || !lab.works}
            onClick={() => game?.research(o.kind)}
          >
            <ChipIcon icon={o.icon} />
            <div>
              <div className="title">{chipName(o.kind)}</div>
              <div className="cost">
                <Price price={o.price} />
                <span className="dim">{clock(o.time)}</span>
              </div>
              <div className="dim">{chipEffect(o.kind, o.strength)}</div>
              {o.needs && (
                <div className="needs">{t('chips.needs', { burned: fmt(Math.min(o.needs.burned, o.needs.ofBurned)), ofBurned: price(o.needs.ofBurned), expeditions: Math.min(o.needs.expeditions, o.needs.ofExpeditions), ofExpeditions: o.needs.ofExpeditions })}</div>
              )}
            </div>
          </button>
        ))}
      </div>
      <button className="chips-link" onClick={() => game?.openShip('cortex')}>
        {t('lab.install')}<span className="key"> (C)</span>
      </button>

      {lab.techs.length > 0 && (
        <>
          <h3>{t('lab.techs')}</h3>
          <div className="dim">{t('lab.techsNote')}</div>
          <div className="row">
            {lab.techs.map((tech) => (
              <button
                key={tech.kind}
                className="chip-button"
                disabled={!tech.affordable || !!lab.research || !lab.works}
                onClick={() => game?.researchTech(tech.kind)}
              >
                <ChipIcon icon={tech.icon} />
                <div>
                  <div className="title">{techName(tech.kind)}</div>
                  <div className="cost">
                    <Price price={tech.price} />
                    <span className="dim">{clock(tech.time)}</span>
                  </div>
                  <div className="dim">{techEffect(tech.kind)}</div>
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
