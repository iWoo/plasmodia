// The restoration protocol (game/protocol.ts): a checklist of a new player's first buildings, and the planet's first
// scans, in a drawer at the top left while the map shows. Its tab on the left edge slides it in and out.

import { useState } from 'react'
import type { Game, Hud } from './game/Game'
import type { Scan } from './game/protocol'
import { t } from './lang/text'
import { useNewBuild } from './newBuild'

export function Protocol({ protocol, game, open, setOpen }: { protocol: NonNullable<Hud['protocol']>; game: Game | null; open: boolean; setOpen: (open: boolean) => void }) {
  const { steps, scans } = protocol
  /** The scan whose result shows: the one picked ('' for none), or the last to finish. */
  const [picked, setPicked] = useState<Scan | '' | null>(null)
  const done = steps.filter((s) => s.done).length + scans.filter((s) => s.share >= 1).length
  const all = steps.length + scans.length
  const newBuild = useNewBuild()
  const next = steps.find((s) => !s.done)
  const shown = picked ?? scans.filter((s) => s.share >= 1).at(-1)?.id
  return (
    <div className={`protocol-drawer${open ? ' open' : ''}`}>
      <div className="panel protocol">
        <div className="protocol-head"><span>{t('protocol.title')}</span> <span className="dim">{done}/{all}</span></div>
        <div className="protocol-list">
          {steps.map((s) => (
            <div key={s.id} className={s.done ? 'protocol-done' : ''}>
              <div className="protocol-line">
                <i>{s.done ? '✓' : ''}</i>
                <span>{t(`protocol.step.${s.id}`)}</span>
                {!s.done && s.most > 1 && <span className="dim">{s.count}/{s.most}</span>}
              </div>
              {s === next && <div className="protocol-note">{t(`protocol.why.${s.id}`)}</div>}
            </div>
          ))}
          <div className="protocol-scans">{t('protocol.scans')}</div>
          {scans.map((s) => s.share < 1 ? (
            <div key={s.id} className="protocol-line">
              <i />
              <span>{t(`protocol.scan.${s.id}`)}</span>
              <span className="protocol-bar"><span style={{ width: `${s.share * 100}%` }} /></span>
            </div>
          ) : (
            <div key={s.id}>
              <button className="protocol-line" aria-expanded={shown === s.id} onClick={() => setPicked(shown === s.id ? '' : s.id)}>
                <i>✓</i>
                <span>{t(`protocol.scan.${s.id}`)}</span>
                <span className={s.id === 'bio' ? 'protocol-flag' : 'dim'}>{t(s.id === 'bio' ? 'protocol.flagged' : 'protocol.poor')} {shown === s.id ? '▴' : '▾'}</span>
              </button>
              {shown === s.id && <div className="protocol-note">{t(`protocol.result.${s.id}`)}</div>}
            </div>
          ))}
        </div>
        <BuildLine newBuild={newBuild} game={game} />
      </div>
      <button
        className={`protocol-tab${newBuild ? ' new-build' : ''}`}
        aria-expanded={open}
        title={t('protocol.title')}
        onClick={(e) => {
          setOpen(!open)
          // (Not left selected: the space bar would press it again.)
          e.currentTarget.blur()
        }}
      >
        {t('protocol.tab')}{done < all && <span className="dim"> {done}/{all}</span>}
      </button>
    </div>
  )
}

/** At the bottom: the build that's running, or a newer one to load (after saving). */
export function BuildLine({ newBuild, game }: { newBuild: number | null; game: Game | null }) {
  const [state, setState] = useState<'' | 'saving' | 'failed'>('')
  if (!newBuild) return <div className="protocol-build">{t('protocol.build', { build: __BUILD__ })}</div>
  return (
    <button className="protocol-build new" disabled={state === 'saving'} onClick={() => setState(game?.saveAndReload() ? 'saving' : 'failed')}>
      {state === 'saving' ? t('protocol.updating') : state === 'failed' ? t('protocol.updateFailed') : t('protocol.newBuild', { build: newBuild })}
    </button>
  )
}
