import { useEffect, useRef, useState } from 'react'
import { Game, type Hud } from './game/Game'
import { RESOURCE_NAMES } from './game/config'
import { clock, fmt } from './format'
import { LabWindow } from './LabWindow'
import { Price } from './Price'
import { OptionsPanel } from './OptionsPanel'
import { RunLog } from './RunLog'

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let closed = false
    Game.create(canvas.current!, setHud).then(
      (g) => {
        if (closed) g.destroy()
        else game.current = g
      },
      (e: Error) => setError(e.message),
    )
    return () => {
      closed = true
      game.current?.destroy()
      game.current = null
    }
  }, [])

  const sel = hud?.selected

  return (
    <>
      <canvas ref={canvas} />

      {/* Resources along the top */}
      <div className="panel resources">
        {hud?.resources.map((r) => (
          <div key={r.id} className={`res res-${r.id}`}>
            <span className="res-name">{r.name}</span> {fmt(r.amount)}{' '}
            <span className="rate">+{fmt(r.rate)}/s</span>
          </div>
        ))}
      </div>

      <div className="help">
        Drag or WASD: move · Wheel: zoom · 1-5: build · U: upgrade · L: lab · Esc / right-click: cancel · M: sound{' '}
        {hud?.soundOn === false ? '(off)' : '(on)'}
        {error && <div className="problem">{error}</div>}
        {import.meta.env.DEV && <div>Testing: hold F to speed up time</div>}
        {hud?.problems.map((p) => <div key={p} className="problem">{p}</div>)}
      </div>

      {hud?.hoverSlime && (
        <div className="panel tip">Slime mould: nothing can be built here. It slowly spreads and damages buildings it touches.</div>
      )}

      {/* The selected building */}
      {sel && (
        <div className="panel selected">
          <div className="title">{sel.name}</div>
          <div>Tier {sel.tier} / {sel.maxTier}</div>
          <div>Hit points: {sel.hp} / {sel.maxHp}</div>
          {sel.status === 'overgrown' && (
            <div className="problem">Overgrown by slime: switched off. Being consumed in {clock(sel.statusLeft)}</div>
          )}
          {sel.status === 'consumed' && (
            <div className="problem">Being consumed by slime: destroyed in {clock(sel.statusLeft)}</div>
          )}
          {sel.isLab && (
            <button onClick={() => game.current?.toggleLab(true)}>Open lab (L)</button>
          )}
          {!sel.isLab && <div>
            Makes:{' '}
            {sel.status === 'ok'
              ? sel.output.map((o) => `${fmt(o.amount)} ${RESOURCE_NAMES[o.resource]}/s`).join(', ')
              : 'nothing (switched off)'}
          </div>}
          {sel.status !== 'ok' ? null : sel.upgrade ? (
            <>
              <div className="dim">
                Tier {sel.tier + 1}: {sel.upgrade.nextOutput.map((o) => `${fmt(o.amount)} ${RESOURCE_NAMES[o.resource]}/s`).join(', ')}
              </div>
              <button disabled={!sel.upgrade.affordable} onClick={() => game.current?.upgradeSelected()}>
                Upgrade (U) <Price price={sel.upgrade.price} />
              </button>
            </>
          ) : sel.maxTier > 1 ? (
            <div className="dim">Top tier</div>
          ) : null}
        </div>
      )}

      {hud && <OptionsPanel save={hud.save} game={game.current} />}
      {hud?.runLog.open && <RunLog log={hud.runLog} game={game.current} />}

      {hud?.lab.open && <LabWindow lab={hud.lab} game={game.current} />}

      {/* Build buttons along the bottom */}
      <div className="panel build">
        {hud?.build.map((b) => (
          <button
            key={b.type}
            className={b.active ? 'active' : ''}
            disabled={b.limitReached}
            onClick={() => game.current?.choose(b.type)}
          >
            <div className="title">{b.key}. {b.name}</div>
            {b.limitReached ? <span className="price">Only one allowed</span> : <Price price={b.price} />}
          </button>
        ))}
      </div>
    </>
  )
}
