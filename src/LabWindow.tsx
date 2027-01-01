// The Research Lab's window: what the labs are making, then three tabs: make chips, research technologies, and what's
// been learned. Chips are fitted in the Cortex (its button here goes up to it).

import { useState } from 'react'
import type { Game, LabHud } from './game/Game'
import { clock, fmt, price } from './format'
import { isTech } from './game/world'
import { t } from './lang/text'
import { chipEffect, chipName, techEffect, techName } from './names'
import { Price } from './Price'

const TABS = ['chips', 'techs', 'learned'] as const
/** What it says when no lab works, by the reason. */
const STOPPED = { unpaid: 'lab.unpaid', cutOff: 'lab.cutOff', overgrown: 'lab.overgrown', building: 'lab.building', mixed: 'lab.stopped' } as const
/** The tab it opens at: the last one looked at. */
let lastTab: (typeof TABS)[number] = 'chips'

export function LabWindow({ lab, game }: { lab: LabHud; game: Game | null }) {
  const [tab, setTab] = useState(lastTab)
  const open = (next: typeof tab) => {
    lastTab = next
    setTab(next)
  }
  return (
    <div className="panel lab">
      <div className="lab-head">
        <span className="title">{t('lab.title')}</span>
        <button onClick={() => game?.toggleLab(false)}>
          {t('common.close')}<span className="key"> (L)</span>
        </button>
      </div>
      {lab.stopped && <div className="problem">{t(STOPPED[lab.stopped], { labs: lab.labs })}</div>}

      {lab.research.map((p) => (
        <div className="researching" key={p.line}>
          <ChipIcon icon={p.icon} />
          <div>
            {isTech(p.kind)
              ? t('lab.researching', { tech: techName(p.kind), time: clock(p.left) })
              : t('lab.making', { chip: chipName(p.kind), time: clock(p.left) })}
            <div className="bar">
              <div style={{ width: `${100 * (1 - p.left / p.total)}%` }} />
            </div>
            {p.waits && lab.works > 0 && <div className="problem">{t('lab.waits')}</div>}
          </div>
        </div>
      ))}
      {lab.labs > 1 && lab.free && <div className="dim">{t('lab.free', { free: lab.works - lab.research.length, labs: lab.labs })}</div>}

      <div className="lab-tabs" role="tablist">
        {TABS.map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => open(id)}>
            {t(`lab.tab.${id}`)}
          </button>
        ))}
      </div>

      {tab === 'chips' && (
        <>
          <div className="dim">{t('lab.pick')}</div>
          <div className="row">
            {lab.options.map((o) => (
              <button
                key={o.kind}
                className="chip-button"
                disabled={!!o.needs || !o.affordable || !lab.free}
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
        </>
      )}

      {tab === 'techs' && (
        <>
          <div className="dim">{t(lab.techs.length ? 'lab.techsNote' : 'lab.techsNone')}</div>
          <div className="row">
            {lab.techs.map((tech) => (
              <button
                key={tech.kind}
                className="chip-button"
                disabled={!tech.affordable || !lab.free}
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

      {tab === 'learned' && (
        <>
          <div className="dim">{t(lab.learned.length ? 'lab.learnedNote' : 'lab.learnedNone')}</div>
          <div className="row">
            {lab.learned.map((l) => (
              <div key={l.kind} className="chip-button learned">
                <ChipIcon icon={l.icon} />
                <div>
                  <div className="title">{isTech(l.kind) ? techName(l.kind) : chipName(l.kind)}</div>
                  <div className="dim">{isTech(l.kind) ? techEffect(l.kind) : chipEffect(l.kind, l.strength)}</div>
                </div>
              </div>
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
