// The Look window: sliders and colour pickers for how a game looks, in tabs. Changes show in the
// game straight away, but only until the page is reloaded: each tab's "Copy changes" puts them on
// the clipboard as a message to paste into the chat with Claude, who then puts them into the
// game's config file. (The same message as the tuning page's "Copy for Claude".) What's in it comes
// from the game (look.ts lookSettings).

import { memo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Look, Setting } from './look'
import { fmt, getAt as valueAt, niceCeil, setAt, sliderRange, snap, type SliderHints } from './settings'

/**
 * A drawer on the right edge of the screen, with a tab halfway up that opens and closes it. Clicking
 * anywhere else leaves it open, so the game can be moved and zoomed to look at a change.
 */
export function LookDrawer({ open, setOpen, title, children }: { open: boolean; setOpen: (open: boolean) => void; title: string; children: ReactNode }) {
  // (Kept once it has been opened, so it opens again as it was left.)
  const [used, setUsed] = useState(open)
  return (
    <div className={`look-drawer${open ? ' open' : ''}`}>
      <button
        className="look-tab"
        aria-expanded={open}
        title={open ? `Close ${title.toLowerCase()}` : `Open ${title.toLowerCase()}`}
        onClick={(e) => {
          setUsed(true)
          setOpen(!open)
          // (Not left selected: the space bar would press it again.)
          e.currentTarget.blur()
        }}
      >
        {title}
      </button>
      <div className="look-drawer-inside">{used && children}</div>
    </div>
  )
}

/**
 * `onChange`: a setting was changed (its new value is in the config already), so the game can show it.
 * `onClose`: for a close button (none in a LookDrawer: its tab closes it).
 * `extras`: something to add at the top of a tab, by the tab's title (e.g. a switch for the effect it's about).
 * (memo: the game's page is drawn again many times a second, this only when something in it changes.)
 */
export const LookPanel = memo(function LookPanel({ look, onChange, onClose, extras }: { look: Look; onChange: (path: string) => void; onClose?: () => void; extras?: Record<string, ReactNode> }) {
  const tabs = look.tabs
  const getAt = (path: string) => valueAt(look.config, path)
  const [tabIndex, setTabIndex] = useState(0)
  // (Bumped on every change, so the window shows the new values.)
  const [, setVersion] = useState(0)
  const [copied, setCopied] = useState('')
  /** When copying to the clipboard isn't allowed: the message, shown to copy by hand. */
  const [manual, setManual] = useState('')
  /** The sections unfolded (by their first setting's path). They all start folded up. */
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const tab = tabs[tabIndex]
  const settings = tab.groups.flatMap((g) => g.settings)
  const differs = (s: Setting) => getAt(s.path) !== s.prev
  const changed = settings.filter(differs).length

  const change = (path: string, value: number | string) => {
    setAt(look.config, path, value)
    onChange(path)
    setVersion((v) => v + 1)
  }
  const toggle = (key: string) => {
    const next = new Set(open)
    if (!next.delete(key)) next.add(key)
    setOpen(next)
  }
  const resetTab = () => {
    for (const s of settings) if (differs(s)) change(s.path, s.prev)
  }
  const copy = async () => {
    if (!changed) {
      setCopied('Nothing changed')
    } else {
      const text = look.promptText(tab)
      try {
        if (text) await navigator.clipboard.writeText(text)
        setCopied(text ? 'Copied!' : 'Only previews changed')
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
          {tabs.map((t, i) => (
            <button key={t.title} className={`${i === tabIndex ? 'active' : ''}${t.groups.some((g) => g.settings.some(differs)) ? ' changed' : ''}`} onClick={() => { setTabIndex(i); setManual('') }}>
              {t.title}
            </button>
          ))}
        </div>
        {onClose && <button onClick={onClose} title="Close">✕</button>}
      </div>
      <div className="dim small">{tab.note} Changes last until the page is reloaded: copy them first.</div>
      {extras?.[tab.title] && <div className="look-extra">{extras[tab.title]}</div>}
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
        const edited = g.settings.some(differs)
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
                  <SettingRow key={s.path} s={s} hints={look.hints} description={look.descriptionOf(s.path)} previewOnly={look.isPreviewOnly(s.path)} value={getAt(s.path) as number | string} change={change} />
                ))}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
})

/** Where a setting's tooltip goes: beside the window (right or left) if there's room, otherwise above its row (or below, near the top). */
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
  // (In the drawer: clear of its tab too.)
  const left = row.closest('.look-drawer')?.querySelector('.look-tab')?.getBoundingClientRect().left ?? panel.left
  if (left >= TIP_WIDTH * rem + gap * 2)
    return { right: window.innerWidth - left + gap, ...(lowHalf ? { bottom: window.innerHeight - r.bottom } : { top: r.top }) }
  return { left: r.left, ...(lowHalf ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) }
}

/**
 * A setting's tooltip: its name, where it lives in the config, and what it does. Shows while the
 * mouse is over its row; on touch screens, a tap on its name shows or hides it.
 */
function useSettingTip(s: Setting, description: string) {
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
function SettingRow({ s, hints, description, previewOnly, value, change }: { s: Setting; hints: SliderHints; description: string; previewOnly: boolean; value: number | string; change: (path: string, v: number | string) => void }) {
  const differs = value !== s.prev
  const { rowProps, labelProps, tip } = useSettingTip(s, description)
  const note = previewOnly && <div className="look-doc look-preview">Preview only: never copied</div>
  if (typeof s.prev === 'string') {
    return (
      <div className={`look-row${differs ? ' changed' : ''}`} {...rowProps}>
        {tip}
        <span className="look-label" {...labelProps}>{s.label}</span>
        <input type="color" value={String(value)} onChange={(e) => change(s.path, e.target.value.toLowerCase())} />
        <span className="look-value">{String(value)}</span>
        <button className="look-reset" disabled={!differs} onClick={() => change(s.path, s.prev)} title={`Back to ${s.prev}`}>↺</button>
        {note}
      </div>
    )
  }
  const v = value as number
  const range = sliderRange({ path: s.path, prev: s.prev }, hints)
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
        // (Not left selected: the game's keys would go to the slider.)
        onPointerUp={(e) => e.currentTarget.blur()}
      />
      <NumberBox value={v} step={range.step} onChange={(n) => change(s.path, n)} />
      <button className="look-reset" disabled={!differs} onClick={() => change(s.path, s.prev)} title={`Back to ${fmt(s.prev)}`}>↺</button>
      {note}
    </div>
  )
}
