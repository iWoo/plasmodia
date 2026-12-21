import { useEffect, useRef, useState } from 'react'
import { Game, type Hud, type PriceLine } from './game/Game'
import { RESOURCE_NAMES } from './game/config'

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
        Drag or WASD: move · Wheel: zoom · 1-4: build · U: upgrade · Esc / right-click: cancel · M: sound{' '}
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
          <div>
            Makes:{' '}
            {sel.status === 'ok'
              ? sel.output.map((o) => `${fmt(o.amount)} ${RESOURCE_NAMES[o.resource]}/s`).join(', ')
              : 'nothing (switched off)'}
          </div>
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

      {/* Build buttons along the bottom */}
      <div className="panel build">
        {hud?.build.map((b) => (
          <button
            key={b.type}
            className={b.active ? 'active' : ''}
            onClick={() => game.current?.choose(b.type)}
          >
            <div className="title">{b.key}. {b.name}</div>
            <Price price={b.price} />
          </button>
        ))}
      </div>
    </>
  )
}

function Price({ price }: { price: PriceLine[] }) {
  return (
    <span className="price">
      {price.map((p) => (
        <span key={p.resource} className={p.enough ? '' : 'short'}>
          {fmt(p.amount)} {RESOURCE_NAMES[p.resource]}
        </span>
      ))}
    </span>
  )
}

/** Seconds as minutes:seconds, e.g. 4:05. */
function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** Short number: 12.3, 456, 7.8K, 1.2M ... */
function fmt(n: number): string {
  const units = ['', 'K', 'M', 'B', 'T']
  let i = 0
  while (Math.abs(n) >= 1000 && i < units.length - 1) {
    n /= 1000
    i++
  }
  const text = Math.abs(n) >= 100 || (i === 0 && Number.isInteger(n)) ? Math.round(n).toString() : n.toFixed(Math.abs(n) >= 10 ? 1 : 2).replace(/\.?0+$/, '')
  return text + units[i]
}
