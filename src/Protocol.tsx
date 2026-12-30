// The restoration protocol, where "what's next?" lives: the current stage's goals (game/goals.ts), the Command Center's advice
// in a stalemate, what the planet needs next, the scans' findings, and what the player has come across. A drawer at the top
// left, on the map and in orbit; its tab on the left edge slides it in and out.

import { useState } from 'react'
import { percent, plain } from './format'
import { PLANET_NAME } from './game/config'
import type { Game, Hud } from './game/Game'
import type { Scan } from './game/protocol'
import { DangerButton } from './kit/options'
import { t } from './lang/text'
import { goalHint, goalName } from './names'

type ProtocolHud = NonNullable<Hud['protocol']>

export function Protocol({ protocol, recovery, newBuild, game, open, setOpen }: {
  protocol: ProtocolHud
  /** What the planet needs next. */
  recovery: string
  newBuild: number | null
  game: Game | null
  open: boolean
  setOpen: (open: boolean) => void
}) {
  const { stage, goals, scans, advice, discoveries, telemetry } = protocol
  const first = stage === 'establish'
  const assessed = scans.every((s) => s.share >= 1)
  // (In the first stage the scans count one by one.)
  const done = goals.filter((g) => g.done).length + (first ? scans.filter((s) => s.share >= 1).length : 0)
  const all = goals.length + (first ? scans.length : 0)
  const next = goals.find((g) => !g.done)
  return (
    <div className={`protocol-drawer${open ? ' open' : ''}`}>
      <div className="panel protocol">
        <div className="protocol-head"><span>{t('protocol.title')}</span> <span className="dim">{done}/{all}</span></div>
        <div className="protocol-list">
          {advice && (
            <div className="protocol-advice">
              <div className="announcement-title">{advice.title}</div>
              {advice.lines.map((line) => <p key={line}>{line}</p>)}
              {advice.ends && (
                <div className="protocol-buttons">
                  <DangerButton question={t('options.endQuestion', { planet: PLANET_NAME })} onSure={() => game?.endExpedition()}>{t('options.endExpedition')}</DangerButton>
                  <button onClick={() => game?.declineAdvice()}>{t('advice.keepGoing')}</button>
                </div>
              )}
            </div>
          )}
          {telemetry > 0 && (
            <button className="protocol-telemetry" onClick={() => game?.openShip('telemetry')}>{t('protocol.telemetry', { count: telemetry })}</button>
          )}
          <div className="protocol-stage">{t(`protocol.stage.${stage}`)}</div>
          {goals.map((g) => (
            <div key={g.id} className={g.done ? 'protocol-done' : ''}>
              <div className="protocol-line">
                <i>{g.done ? '✓' : ''}</i>
                <span>{goalName(g.id)}</span>
                {!g.done && g.most > 1 && <span className="dim">{g.count}/{g.most}</span>}
                {g === next && g.share !== null && <span className="dim">{percent(plain(g.share))}</span>}
              </div>
              {g === next && <div className="protocol-note">{goalHint(g.id)}</div>}
            </div>
          ))}
          {stage === 'restore' && <div className="recovery-advice">{recovery}</div>}
          <Scans key={`${first}`} scans={scans} open={first || !assessed} />
          {discoveries.length > 0 && (
            <>
              <div className="protocol-scans">{t('protocol.observed')}</div>
              {discoveries.map((d) => <div key={d} className="protocol-found">{t(`protocol.found.${d}`)}</div>)}
            </>
          )}
        </div>
        <BuildLine newBuild={newBuild} game={game} />
      </div>
      <button
        className={`protocol-tab${newBuild || advice ? ' news' : ''}`}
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

/** The planet's assessment: four scans that run by themselves, then their findings. Its title folds it away. */
function Scans({ scans, open: startOpen }: { scans: ProtocolHud['scans']; open: boolean }) {
  const [open, setOpen] = useState(startOpen)
  /** The scan whose finding shows: the one picked ('' for none), or the last to finish. */
  const [picked, setPicked] = useState<Scan | '' | null>(null)
  const shown = picked ?? scans.filter((s) => s.share >= 1).at(-1)?.id
  return (
    <>
      <button className="protocol-scans" aria-expanded={open} onClick={() => setOpen(!open)}>{t('protocol.scans')} {open ? '▴' : '▾'}</button>
      {open && scans.map((s) => s.share < 1 ? (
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
    </>
  )
}

/** At the bottom: the build that's running, always the last line, and above it a newer one to load (after saving). */
export function BuildLine({ newBuild, game }: { newBuild: number | null; game: Game | null }) {
  const [state, setState] = useState<'' | 'saving' | 'failed'>('')
  return (
    <>
      {newBuild && (
        <button className="protocol-build new" disabled={state === 'saving'} onClick={() => setState(game?.saveAndReload() ? 'saving' : 'failed')}>
          {state === 'saving' ? t('protocol.updating') : state === 'failed' ? t('protocol.updateFailed') : t('protocol.newBuild', { build: newBuild })}
        </button>
      )}
      <div className="protocol-build">{t('protocol.build', { build: __BUILD__ })}</div>
    </>
  )
}
