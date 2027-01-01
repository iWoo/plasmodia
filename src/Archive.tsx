// The Archive, a room of the orbiter (ShipRooms.tsx): the status card (StatusCard.tsx), what the station made and used, every
// expedition, and how the planet has recovered. What it shows: game/archive.ts. Its graphs: archiveGraph.ts. Picked on previews/archive/.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { drawBars, drawRing, drawStripes, sheet, type Sheet, type XOf } from './archiveGraph'
import { Drawing } from './Drawing'
import { fmt, percent, plain } from './format'
import type { ArchiveData, ArchiveExpedition, ArchiveRow } from './game/archive'
import { CONFIG, RESOURCES, type Resource } from './game/config'
import type { Game } from './game/Game'
import { USES } from './game/history'
import { RECOVERY_PARTS } from './game/recovery'
import { rich } from './lang/rich'
import { t } from './lang/text'
import { resourceName } from './names'
import { StatusCard } from './StatusCard'

const TABS = ['status', 'resources', 'expeditions', 'recovery'] as const
/** (Biomass has nothing to show until life can return.) */
const PARTS = RECOVERY_PARTS.filter((p) => p !== 'life')
const share = (v: number) => percent(plain((v * 100).toFixed(1)))

export function Archive({ game }: { game: Game | null }) {
  const [data, setData] = useState<ArchiveData | null>(() => game?.archive() ?? null)
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0])
  const [resource, setResource] = useState<Resource>('energy')
  const [lately, setLately] = useState(false)
  const [asTable, setAsTable] = useState(false)
  // (Something new comes once a spin: looking whether there is costs next to nothing.)
  useEffect(() => {
    const id = setInterval(() => setData((old) => (game && old?.stamp !== game.archiveStamp() ? game.archive() : old)), 1000)
    return () => clearInterval(id)
  }, [game])
  if (!data || !game) return null
  const gathering = tab !== 'status' && data.finished < CONFIG.history.opensAfter

  // (Resources count whole spins: the one under way would look like a poor one.)
  const all = tab === 'recovery' && data.now ? [...data.rows, data.now] : data.rows
  const last = all[all.length - 1]?.spin ?? 0
  const rows = lately ? all.filter((r) => r.spin >= last - CONFIG.ui.archive.lately) : all
  const props = { rows, asTable }
  return (
    <div className="archive">
      <div className="archive-screen">
        <div className="ship-tabs archive-tabs">
          {TABS.map((id) => <button key={id} aria-pressed={id === tab} onClick={() => setTab(id)}>{t(`archive.tab.${id}`)}</button>)}
          <span className="archive-gap" />
          {tab !== 'status' && tab !== 'expeditions' && !gathering && (
            <>
              <button aria-pressed={!lately} onClick={() => setLately(false)}>{t('archive.all')}</button>
              <button aria-pressed={lately} onClick={() => setLately(true)}>{t('archive.lately', { count: CONFIG.ui.archive.lately })}</button>
              <button aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{t('archive.table')}</button>
            </>
          )}
        </div>
        <div className="archive-body">
          {tab === 'status' ? <StatusCard game={game} station={!!data.now} open={data.finished >= CONFIG.history.cardAfter} />
            : gathering ? <Gathering finished={data.finished} />
            : tab === 'expeditions' ? <Expeditions list={data.expeditions} />
            : tab === 'recovery' ? <Recovered {...props} />
              : <Resources {...props} data={data} resource={resource} choose={setResource} icons={game.resourceIcons()} />}
        </div>
      </div>
    </div>
  )
}

/** Before there's enough to show: a part of the circle for each expedition finished. */
function Gathering({ finished }: { finished: number }) {
  const of = CONFIG.history.opensAfter
  const draw = useCallback((canvas: HTMLCanvasElement) => drawRing(canvas, finished, of), [finished, of])
  const { size } = CONFIG.ui.archive.ring
  return (
    <div className="archive-gathering">
        <b>{t('archive.gathering')}</b>
        <div className="archive-ring" style={{ width: size * 2, height: size * 2 }}>
          <Drawing draw={draw} />
          <span>{t('archive.gathering.count', { finished, of })}</span>
        </div>
        <p className="dim">{t('archive.gathering.about', { of })}</p>
    </div>
  )
}

const TooFew = () => <p className="dim">{t('archive.tooFew')}</p>

function Recovered({ rows, asTable }: { rows: ArchiveRow[]; asTable: boolean }) {
  if (rows.length < 2) return <TooFew />
  const series = [
    { name: t('recovery.title'), value: (r: ArchiveRow) => r.index },
    ...PARTS.map((p) => ({ name: t(`recovery.${p}`), value: (r: ArchiveRow) => r.parts[p] })),
  ]
  if (asTable) return <Table heads={[t('archive.spin'), t('archive.number'), ...series.map((s) => s.name)]} rows={[...rows].reverse().map((r) => [Math.floor(r.spin), r.expedition, ...series.map((s) => share(s.value(r)))])} />
  const now = rows[rows.length - 1]
  const drawn = series.map((s) => ({ name: s.name, values: rows.map(s.value), now: share(s.value(now)) }))
  return (
    <>
      <Graph rows={rows} label={t('archive.recovery.about')} draw={(s, picked) => drawStripes(s, rows, drawn, [percent(0), percent(100)], picked)}
        read={(r) => series.map((s) => <span key={s.name}>{s.name} <b>{share(s.value(r))}</b></span>)} />
      <p className="dim">{t('archive.recovery.life')}</p>
    </>
  )
}

function Resources({ rows, asTable, data, resource, choose, icons }: { rows: ArchiveRow[]; asTable: boolean; data: ArchiveData; resource: Resource; choose: (r: Resource) => void; icons?: Record<Resource, string> }) {
  const look = CONFIG.ui.archive
  const used = USES.map((u) => ({ use: u, amount: data.uses[u][resource] })).filter((u) => u.amount > 0).sort((a, b) => b.amount - a.amount)
  const total = used.reduce((sum, u) => sum + u.amount, 0)
  return (
    <>
      <div className="ship-tabs archive-tabs">
        {RESOURCES.map((r) => (
          <button key={r} aria-pressed={r === resource} onClick={() => choose(r)}>{icons && <img className="res-icon" src={icons[r]} alt="" />}{resourceName(r)}</button>
        ))}
      </div>
      {rows.length < 2 ? <TooFew /> : asTable ? (
        <Table heads={[t('archive.spin'), t('archive.number'), t('archive.made'), t('archive.used'), t('archive.buildings')]}
          rows={[...rows].reverse().map((r) => [Math.floor(r.spin), r.expedition, fmt(r.made[resource]), fmt(r.used[resource]), r.buildings])} />
      ) : (
        <Graph rows={rows} label={t('archive.resources.about')} draw={(s, picked) => drawBars(s, rows, rows.map((r) => r.made[resource]), rows.map((r) => r.used[resource]), picked)}
          read={(r) => [
            <span key="made"><i style={{ background: look.made }} />{t('archive.made')} <b>{fmt(r.made[resource])}</b></span>,
            <span key="used"><i style={{ background: look.used }} />{t('archive.used')} <b>{fmt(r.used[resource])}</b></span>,
            <span key="buildings">{t('archive.buildings')} <b>{r.buildings}</b></span>,
          ]} />
      )}
      {!asTable && total > 0 && (
        <>
          <p className="dim">{t('archive.usedFor')}</p>
          <div className="archive-uses">
            {used.map((u) => (
              <div key={u.use}>
                <span>{t(`archive.use.${u.use}`)}</span>
                <span><i style={{ width: `${(u.amount / used[0].amount) * 100}%`, background: look.used }} /></span>
                <b>{fmt(u.amount)} · {percent(Math.round((u.amount / total) * 100))}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

const howText = (how: ArchiveExpedition['how']) => (how === 'now' ? t('archive.how.now') : how === 'lost' ? t('archive.how.lost') : t(`log.ended.${how}`))

const Expeditions = ({ list }: { list: ArchiveExpedition[] }) =>
  list.length ? (
    <Table heads={[t('archive.number'), t('archive.status'), t('archive.spins'), t('archive.built'), t('archive.lost'), t('archive.burned')]}
      rows={list.map((e) => [e.number ?? '–', howText(e.how), plain(e.spins.toFixed(1)), e.built, e.lost, e.burned === null ? '–' : fmt(e.burned)])} />
  ) : <p className="dim">{t('log.none')}</p>

const Table = ({ heads, rows }: { heads: string[]; rows: (string | number)[][] }) => (
  <div className="archive-table">
    <table>
      <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
)

/** A graph, with what it says at the spin pointed at (or the last one) above it. draw: gives where each spin is. */
function Graph({ rows, label, draw, read }: { rows: ArchiveRow[]; label: string; draw: (s: Sheet, picked: number | null) => XOf; read: (r: ArchiveRow) => ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const xOf = useRef<XOf | null>(null)
  const [pointed, setPointed] = useState<number | null>(null)
  const picked = pointed === null ? null : Math.min(pointed, rows.length - 1)
  const paint = useRef(() => {})
  // (Drawn again whenever this is: only when something was clicked or pointed at, or a spin has gone by.)
  useEffect(() => {
    paint.current = () => {
      if (canvas.current?.clientWidth) xOf.current = draw(sheet(canvas.current), picked)
    }
    paint.current()
  })
  useEffect(() => {
    const size = new ResizeObserver(() => paint.current())
    size.observe(canvas.current!)
    return () => size.disconnect()
  }, [])
  const point = (e: React.PointerEvent) => {
    const x = xOf.current
    if (!x) return
    const at = e.clientX - canvas.current!.getBoundingClientRect().left
    setPointed(rows.reduce((best, r, i) => (Math.abs(x(r.spin) - at) < Math.abs(x(rows[best].spin) - at) ? i : best), 0))
  }
  const r = rows[picked ?? rows.length - 1]
  return (
    <>
      <div className="archive-reading">
        <span>{rich('archive.at', { spin: <b>{Math.floor(r.spin)}</b>, number: r.expedition })}</span>
        {read(r)}
      </div>
      <div className="archive-graph" tabIndex={0} role="img" aria-label={label} onPointerMove={point} onPointerDown={point}
        // (After a touch it stays, or it couldn't be read.)
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPointed(null)}
        onKeyDown={(e) => {
          const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          if (!by) return
          e.preventDefault()
          e.stopPropagation()
          setPointed(Math.max(0, Math.min(rows.length - 1, (picked ?? rows.length - 1) + by)))
        }}>
        <canvas ref={canvas} />
      </div>
    </>
  )
}
