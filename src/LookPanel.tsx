// The Look window (Options → Look settings): sliders and colour pickers for how things look
// (the nebula, the CRT screen, the sun and lens effects, the interface), in tabs. Changes show in the game
// straight away, but only until the page is reloaded: each tab's "Copy changes" puts them on
// the clipboard as a message to paste into the chat with Claude, who then puts them into
// src/game/config.ts. (The same message as the tuning page's "Copy for Claude".)

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { CONFIG } from './game/config'
import type { Game } from './game/Game'
import configSource from './game/config.ts?raw'
import { describe } from './tuning/descriptions'
import { readDocs } from './tuning/docs'
import { applyUiLook } from './uiLook'
import { fmt, humanize, isColor, isObject, niceCeil, sliderRange, snap } from './tuning/settings'

interface Setting {
  /** Where it lives in CONFIG, e.g. "sky.nebula.gas.2". */
  path: string
  /** Its value in config.ts (when the game started). */
  prev: number | string
  label: string
  doc: string
}
interface Group {
  title: string
  doc: string
  settings: Setting[]
}
interface Tab {
  title: string
  note: string
  groups: Group[]
}

const docs = readDocs(configSource)

/** The tabs, and the parts of CONFIG each shows. */
const TABS: Tab[] = [
  {
    title: 'Nebula',
    note: 'Seen on the globe (zoom all the way out). Shape changes take a few seconds to show: the nebula is made again in the background.',
    groups: groupsUnder('sky.nebula'),
  },
  {
    title: 'CRT screen',
    note: 'The old-TV look. Switch on "CRT screen" in Options to see these.',
    groups: groupsUnder('crt'),
  },
  {
    title: 'Sun & lens',
    note: 'Seen on the globe: the sun, its glow and flares, and the lens flare and frost when the sun is near the planet\'s edge.',
    groups: groupsUnder('sun'),
  },
  {
    title: 'Slime',
    note: 'The slime\'s branching tubes and the surges of fluid along them (zoom in close to see the surges). Branch changes redraw the slime\'s tubes.',
    groups: [...groupsUnder('slime.twigs'), ...groupsUnder('slime.surge')],
  },
  {
    title: 'Ice',
    note: 'Ice and snow on the map. "Shift" warms (more) or cools (less) the whole planet: watch the ice melt back or grow, a step every few seconds (press F for 20x time). Colours repaint at once.',
    groups: groupsUnder('ice'),
  },
  {
    title: 'Thermal',
    note: 'Thermal View: click the temperature readout (under the resources) to see it. Each anchor pins a colour (1 = the coldest in the list) to a temperature; the colours in between spread out evenly. It repaints within a second.',
    groups: groupsUnder('thermal'),
  },
  {
    title: 'Interface',
    note: 'The compact resources\' bars, the statistics round the planet in far orbit, the globe\'s idle fade, the build bar along the bottom (zoom in from the globe to see it) and the tooltips. Sizes are pixels at 100% interface size.',
    groups: groupsUnder('ui'),
  },
]

/** The settings under one part of CONFIG, in groups: one per object inside it (its loose settings first). */
function groupsUnder(root: string): Group[] {
  const top: Group = { title: humanize(root.split('.').pop()!), doc: docs.get(root) ?? '', settings: [] }
  const groups: Group[] = [top]
  const walk = (key: string, path: string, value: unknown, into: Group) => {
    if (typeof value === 'number' || isColor(value)) {
      into.settings.push({ path, prev: typeof value === 'string' ? value.toLowerCase() : value, label: humanize(key), doc: docOf(path) })
    } else if (Array.isArray(value)) {
      // A list of numbers or colours: one setting each.
      value.forEach((v, i) => walk(`${humanize(key)} #${i + 1}`, `${path}.${i}`, v, into))
      const first = into.settings.find((s) => s.path === `${path}.0`)
      if (first && !first.doc) first.doc = docOf(path)
    } else if (isObject(value)) {
      const group: Group = { title: humanize(key), doc: docs.get(path) ?? '', settings: [] }
      groups.push(group)
      for (const [k, v] of Object.entries(value)) walk(k, `${path}.${k}`, v, group)
    }
    // (On/off switches and names aren't tuned here.)
  }
  for (const [k, v] of Object.entries(getAt(root) as Record<string, unknown>)) walk(k, `${root}.${k}`, v, top)
  return groups.filter((g) => g.settings.length)
}

function docOf(path: string): string {
  return docs.get(path) ?? ''
}

/** A setting's full description, for its tooltip (a list's settings share the list's). */
function descriptionOf(path: string): string {
  return describe(path) ?? (docOf(path) || docOf(path.replace(/\.\d+$/, '')))
}

/** A value in CONFIG by its path. */
function getAt(path: string): unknown {
  let o: unknown = CONFIG
  for (const k of path.split('.')) o = (o as Record<string, unknown>)[k]
  return o
}

/** Changes a value in CONFIG by its path (the game reads it from there). */
function setAt(path: string, value: number | string) {
  const keys = path.split('.')
  let o = CONFIG as unknown as Record<string, unknown>
  for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>
  o[keys[keys.length - 1]] = value
}

/** The tab's changed settings as a message to paste into the chat with Claude. */
function promptText(tab: Tab): string {
  const changed = tab.groups.flatMap((g) => g.settings).filter((s) => getAt(s.path) !== s.prev)
  return [
    `Apply these tuning changes to src/game/config.ts (from the in-game Look window, ${tab.title} tab, build v${__BUILD__}; "was" is what config.ts had):`,
    ...changed.map((s) => `- ${s.path}: ${fmt(getAt(s.path) as number | string)} (was ${fmt(s.prev)})`),
  ].join('\n')
}

export function LookPanel({ game, onClose }: { game: Game | null; onClose: () => void }) {
  const [tabIndex, setTabIndex] = useState(0)
  // (Bumped on every change, so the window shows the new values.)
  const [, setVersion] = useState(0)
  const [copied, setCopied] = useState('')
  /** When copying to the clipboard isn't allowed: the message, shown to copy by hand. */
  const [manual, setManual] = useState('')
  /** The sections unfolded (by their first setting's path). They all start folded up. */
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const tab = TABS[tabIndex]
  const settings = tab.groups.flatMap((g) => g.settings)
  const changed = settings.filter((s) => getAt(s.path) !== s.prev).length

  const change = (path: string, value: number | string) => {
    setAt(path, value)
    if (path.startsWith('ui.')) applyUiLook()
    else game?.lookChanged(path)
    setVersion((v) => v + 1)
  }
  const toggle = (key: string) => {
    const next = new Set(open)
    if (!next.delete(key)) next.add(key)
    setOpen(next)
  }
  const resetTab = () => {
    for (const s of settings) if (getAt(s.path) !== s.prev) change(s.path, s.prev)
  }
  const copy = async () => {
    if (!changed) {
      setCopied('Nothing changed')
    } else {
      const text = promptText(tab)
      try {
        await navigator.clipboard.writeText(text)
        setCopied('Copied!')
      } catch {
        setManual(text)
      }
    }
    setTimeout(() => setCopied(''), 1500)
  }

  return (
    <div className="panel look">
      <div className="look-head">
        <div className="look-tabs">
          {TABS.map((t, i) => (
            <button key={t.title} className={i === tabIndex ? 'active' : ''} onClick={() => { setTabIndex(i); setManual('') }}>
              {t.title}
            </button>
          ))}
        </div>
        <button onClick={onClose} title="Close">✕</button>
      </div>
      <div className="dim small">{tab.note} Changes last until the page is reloaded: copy them first.</div>
      <div className="look-actions">
        <button onClick={() => void copy()}>{copied || 'Copy changes'}</button>
        <button onClick={resetTab} disabled={!changed}>Reset tab</button>
        <span className="dim small">{changed ? `${changed} changed` : 'No changes'}</span>
      </div>
      {manual && (
        <div className="look-manual">
          <div className="small">Copying isn't allowed here: select this text and copy it.</div>
          <textarea readOnly value={manual} rows={6} onFocus={(e) => e.target.select()} autoFocus />
        </div>
      )}
      {tab.groups.map((g) => {
        const key = g.settings[0].path
        const edited = g.settings.some((s) => getAt(s.path) !== s.prev)
        return (
          <div key={key}>
            <h3>
              <button className={`look-section${edited ? ' changed' : ''}`} aria-expanded={open.has(key)} onClick={() => toggle(key)}>
                {g.title}
              </button>
            </h3>
            {open.has(key) && (
              <>
                {g.doc && <div className="dim small look-doc">{g.doc}</div>}
                {g.settings.map((s) => (
                  <SettingRow key={s.path} s={s} value={getAt(s.path) as number | string} change={change} />
                ))}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Where a setting's tooltip goes: beside the window if there's room, otherwise above its row (or below, near the top). */
type TipPlace = React.CSSProperties
const TIP_WIDTH = 18 // rem

function placeTip(row: HTMLElement): TipPlace {
  const r = row.getBoundingClientRect()
  const panel = (row.closest('.look') ?? row).getBoundingClientRect()
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const gap = 0.5 * rem
  const lowHalf = r.top > window.innerHeight / 2
  if (window.innerWidth - panel.right >= TIP_WIDTH * rem + gap * 2)
    return { left: panel.right + gap, ...(lowHalf ? { bottom: window.innerHeight - r.bottom } : { top: r.top }) }
  return { left: r.left, ...(lowHalf ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) }
}

/**
 * A setting's tooltip: its name, where it lives in config.ts, and what it does. Shows while the
 * mouse is over its row; on touch screens, a tap on its name shows or hides it.
 */
function useSettingTip(s: Setting) {
  const [place, setPlace] = useState<TipPlace | null>(null)
  const rowProps = {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') setPlace(placeTip(e.currentTarget))
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') setPlace(null)
    },
  }
  const labelProps = {
    // (A finger that scrolls the window instead never gets this far. tabIndex: so a tap elsewhere closes it.)
    tabIndex: -1,
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') setPlace(place ? null : placeTip(e.currentTarget.parentElement!))
    },
    onBlur: () => setPlace(null),
  }
  const description = descriptionOf(s.path)
  const tip =
    place &&
    createPortal(
      <div className="look-tip" style={{ ...place, maxWidth: `min(${TIP_WIDTH}rem, calc(100vw - 2rem))` }}>
        <b>{s.label}</b>
        <div className="look-path">{s.path}</div>
        {description && <div>{description}</div>}
      </div>,
      document.body,
    )
  return { rowProps, labelProps, tip }
}

/** A box to type a number in: what's typed is kept as it is while typing (so "0." isn't tidied away), and follows the slider otherwise. */
function NumberBox({ value, step, onChange }: { value: number; step: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <input
      type="number"
      className="look-value"
      // (Its up and down arrows move by the slider's step.)
      step={step}
      value={text ?? fmt(value)}
      onFocus={() => setText(fmt(value))}
      onBlur={() => setText(null)}
      onChange={(e) => {
        setText(e.target.value)
        const n = e.target.valueAsNumber
        if (e.target.value !== '' && isFinite(n)) onChange(n)
      }}
    />
  )
}

/** One setting: its name, a slider (or colour picker) and a box to type in, and a button back to config.ts's value. */
function SettingRow({ s, value, change }: { s: Setting; value: number | string; change: (path: string, v: number | string) => void }) {
  const differs = value !== s.prev
  const { rowProps, labelProps, tip } = useSettingTip(s)
  if (typeof s.prev === 'string') {
    return (
      <div className={`look-row${differs ? ' changed' : ''}`} {...rowProps}>
        {tip}
        <span className="look-label" {...labelProps}>{s.label}</span>
        <input type="color" value={String(value)} onChange={(e) => change(s.path, e.target.value.toLowerCase())} />
        <span className="look-value">{String(value)}</span>
        <button className="look-reset" disabled={!differs} onClick={() => change(s.path, s.prev)} title={`Back to ${s.prev}`}>↺</button>
        {s.doc && <div className="dim small look-doc">{s.doc}</div>}
      </div>
    )
  }
  const v = value as number
  const range = sliderRange({ path: s.path, prev: s.prev })
  // Let the slider reach a typed value past its end.
  const max = v > range.max ? niceCeil(v) : range.max
  const min = v < range.min ? -niceCeil(-v) : range.min
  return (
    <div className={`look-row${differs ? ' changed' : ''}`} {...rowProps}>
      {tip}
      <span className="look-label" {...labelProps}>{s.label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={range.step}
        value={v}
        onChange={(e) => change(s.path, snap(Number(e.target.value), range.step))}
      />
      <NumberBox value={v} step={range.step} onChange={(n) => change(s.path, n)} />
      <button className="look-reset" disabled={!differs} onClick={() => change(s.path, s.prev)} title={`Back to ${fmt(s.prev)}`}>↺</button>
      {s.doc && <div className="dim small look-doc">{s.doc}</div>}
    </div>
  )
}
