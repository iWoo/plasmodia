// The Options menu, in ready-made parts: the Save and Options buttons with the menu that unfolds
// under them, and sections most games need. A game puts the sections it wants in its own order,
// with its own ones between them. Nothing here knows about any one game.
// Their words are in English unless the game gives others (optionWords.ts).
// (Looks: the "Options menu" part of kit.css. Remembered settings: useSaved.ts.)

import { useContext, useRef, useState, type ReactNode } from 'react'
import { giveFile } from '../engine/saveFile'
import { OptionWords } from './optionWords'

/** How saving is going. */
export interface SaveState {
  /** Whole seconds since the last save (null: none yet). */
  savedAgo: number | null
  /** Storage refused the last save (full or blocked). */
  failed: boolean
  /** Something to tell the player about loading (e.g. a damaged save), or ''. */
  notice: string
}

/** The Save and Options buttons, and the menu. `children` gets a function that closes the menu. */
/** `inDrawer`: it's inside a drawer (Drawer.tsx), always open and without a panel or an Options button; this closes the drawer. */
export function OptionsMenu({ save, onSave, inDrawer, children }: { save: SaveState; onSave: () => void; inDrawer?: () => void; children: (close: () => void) => ReactNode }) {
  const words = useContext(OptionWords)
  const [opened, setOpen] = useState(false)
  const open = opened || !!inDrawer
  return (
    // (Closed, with nothing to report: just the buttons, without a panel round it.)
    <div className={inDrawer ? 'drawer-options' : `panel save-panel${open || save.notice || save.failed ? '' : ' closed'}`}>
      {save.notice && <div className="problem">{save.notice}</div>}
      {save.failed && <div className="problem">{words.saveFailed}</div>}
      <div className="save-line options-line">
        <button className="save-button" onClick={onSave} title={words.saveTip}>
          {save.savedAgo === null ? words.save : words.saveLast(words.ago(save.savedAgo))}
        </button>
        {!inDrawer && <button className={open ? 'active' : ''} onClick={() => setOpen(!open)}>{words.options}</button>}
      </div>
      {open && <div className="backups">{children(inDrawer ?? (() => setOpen(false)))}</div>}
    </div>
  )
}

/** A titled section: its buttons in a line, and a note under them. */
export function OptionsSection({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="options-group">
      <div className="title options-head">{title}</div>
      <div className="save-line">{children}</div>
      {note && <div className="dim small">{note}</div>}
    </section>
  )
}

/** One button for each choice, the chosen one lit. */
export function Choices<T extends string | number | boolean>({ choices, chosen, choose }: { choices: { value: T; label: ReactNode }[]; chosen: T; choose: (value: T) => void }) {
  return choices.map((c) => (
    <button key={String(c.value)} className={c.value === chosen ? 'active' : ''} onClick={() => choose(c.value)}>
      {c.label}
    </button>
  ))
}

export function Switch({ on, set, title, children }: { on: boolean; set: (on: boolean) => void; title?: string; children: ReactNode }) {
  return (
    <label className="toggle" title={title}>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          set(e.target.checked)
          // (Clicked with a mouse or finger: not left selected, as the game's keys would go to it.)
          if (!e.target.matches(':focus-visible')) e.target.blur()
        }}
      />{' '}
      {children}
    </label>
  )
}

/**
 * A volume slider, with its mute button on the left. Moving the slider unmutes it. `done`: the slider was let go
 * (to play a sound at the new volume, for example).
 */
export function Volume({ name, level, set, done }: { name: string; level: { on: boolean; volume: number }; set: (change: { on?: boolean; volume?: number }) => void; done?: () => void }) {
  const words = useContext(OptionWords)
  // (While it's being moved: its own value, as the game's arrives a moment later.)
  const [moving, setMoving] = useState<number | null>(null)
  // (Letting go can arrive twice, as the slider also loses focus: only the first counts.)
  const held = useRef(false)
  const volume = moving ?? level.volume
  const heard = level.on && volume > 0
  const release = () => {
    if (!held.current) return
    held.current = false
    setMoving(null)
    done?.()
  }
  return (
    <div className="volume">
      <button
        className={level.on ? '' : 'muted'}
        aria-pressed={!level.on}
        aria-label={words.muteOf(name)}
        title={level.on ? words.mute : words.unmute}
        onClick={() => set(level.on ? { on: false } : { on: true, volume: level.volume || 0.5 })}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M1 5h3l4-4v14l-4-4H1z" fill="currentColor" />
          <path d={heard ? 'M10.5 5v6M13.5 3v10' : 'M10.5 5.5l5 5M15.5 5.5l-5 5'} stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </button>
      <label>
        <span>{name}</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => {
            const v = Number(e.target.value)
            held.current = true
            setMoving(v)
            set({ volume: v, on: true })
          }}
          // (Not left selected: the game's keys would go to the slider.)
          onPointerUp={(e) => {
            e.currentTarget.blur()
            release()
          }}
          onKeyUp={release}
          onBlur={release}
        />
        <span className="volume-number">{level.on ? words.percent(Math.round(volume * 100)) : words.muted}</span>
      </label>
    </div>
  )
}

/** A button for something that can't simply be undone: red, and it asks `question` first. */
export function DangerButton({ question, disabled, onSure, children }: { question: string; disabled?: boolean; onSure: () => void; children: ReactNode }) {
  return (
    <button
      className="danger"
      disabled={disabled}
      onClick={() => {
        if (window.confirm(question)) onSure()
      }}
    >
      {children}
    </button>
  )
}

// ---------- Ready-made sections ----------

export function InterfaceSize({ scales, scale, setScale }: { scales: number[]; scale: number; setScale: (scale: number) => void }) {
  const words = useContext(OptionWords)
  return (
    <OptionsSection title={words.size}>
      <Choices choices={scales.map((s) => ({ value: s, label: words.percent(Math.round(s * 100)) }))} chosen={scale} choose={setScale} />
    </OptionsSection>
  )
}

/** `boost`: the frame rate a lower limit goes up to while the player is active. `children`: more switches on the same line. */
export function FrameRateLimit({ caps, cap, setCap, boost, showFps, setShowFps, children }: { caps: number[]; cap: number; setCap: (fps: number) => void; boost: number; showFps: boolean; setShowFps: (on: boolean) => void; children?: ReactNode }) {
  const words = useContext(OptionWords)
  return (
    <OptionsSection
      title={words.frameRate}
      note={words.frameRateNote(Math.min(...caps), boost)}
    >
      <Choices choices={[...caps].sort((a, b) => a - b).map((fps) => ({ value: fps, label: fps }))} chosen={cap} choose={setCap} />
      <Switch on={showFps} set={setShowFps}>{words.showFps}</Switch>
      {children}
    </OptionsSection>
  )
}

/** Only on very sharp screens (most phones), where drawing every pixel costs a lot. `lighter`: canvas pixels per screen point when it's not full. */
export function Sharpness({ lighter, full, setFull }: { lighter: number; full: boolean; setFull: (full: boolean) => void }) {
  const words = useContext(OptionWords)
  if (window.devicePixelRatio <= lighter) return null
  return (
    <OptionsSection title={words.sharpness} note={words.sharpnessNote}>
      <Choices
        choices={[
          { value: true, label: words.sharpnessFull(Math.round(window.devicePixelRatio * 10) / 10) },
          { value: false, label: words.sharpnessLighter(lighter) },
        ]}
        chosen={full}
        choose={setFull}
      />
    </OptionsSection>
  )
}

/** The controls: `keys` with a mouse and keyboard, `touch` on touch screens. Each: what to press, and what it does. */
export function Controls({ keys, touch }: { keys: [string, string][]; touch: [string, string][] }) {
  const words = useContext(OptionWords)
  const list = (rows: [string, string][], where: string) => (
    <dl className={`keys ${where}`}>
      {rows.map(([key, what]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <section className="options-group">
      <div className="title options-head">{words.controls}</div>
      {list(keys, 'help-mouse-block')}
      {list(touch, 'help-touch-block')}
    </section>
  )
}

/** An arrow turning back, in pixels. */
const LOAD = [
  '.#...####...',
  '.#.########.',
  '.####....##.',
  '.###......##',
  '.#####....##',
  '..........##',
  '..........##',
  '.##......##.',
  '.###....###.',
  '..########..',
  '....####....',
]
const LOAD_PATH = LOAD.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')
const LoadIcon = () => (
  <svg viewBox="0 0 12 11" shapeRendering="crispEdges" aria-hidden="true">
    <path d={LOAD_PATH} fill="currentColor" />
  </svg>
)

/** The backups to go back to. `minutes`: how often one is made. `line`: what to say about each (none: when it's from). */
export function Backups<B extends { n: number; savedAt: number }>({ backups, minutes, restore, line }: { backups: B[]; minutes: number; restore: (n: number) => void; line?: (backup: B) => string }) {
  const words = useContext(OptionWords)
  return (
    <section className="options-group">
      <div className="title options-head">{words.backups}</div>
      {backups.length === 0 ? (
        <div className="dim">{words.noBackups(minutes)}</div>
      ) : (
        backups.map((b) => (
          <div key={b.n} className="save-line backup-line">
            <span>{line?.(b) ?? words.backupFrom(words.dateTime(b.savedAt))}</span>
            <button
              title={words.load}
              aria-label={words.load}
              onClick={() => {
                if (window.confirm(words.loadQuestion)) restore(b.n)
              }}
            >
              <LoadIcon />
            </button>
          </div>
        ))
      )}
    </section>
  )
}

/** A file bigger than this isn't a save (bytes). */
const BIGGEST_FILE = 20_000_000

/**
 * Export and import: the game as a file, to move it to another device (engine/saveFile.ts).
 * - name: the file's name, worked out as it's exported. make: the file's text (null: not possible right now).
 * - read: looks at a file's text, changing nothing: what's wrong with it, in words, or the question to
 *   ask before playing on from it, and what then does that (false: there was no room to back up the current game).
 */
export function MoveSave({ name, make, read }: { name: () => string; make: () => string | null; read: (text: string) => string | { question: string; play: () => boolean } }) {
  const words = useContext(OptionWords)
  const picker = useRef<HTMLInputElement>(null)
  /** How the last export or import went. */
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)

  const exportFile = async () => {
    setNote(null)
    const text = make()
    if (!text) return
    const file = name()
    if ((await giveFile(text, file)) === 'downloaded') setNote({ text: words.exported(file) })
  }

  const importFile = async (file: File) => {
    setNote(null)
    let found: ReturnType<typeof read>
    try {
      // (Too big to be one: not even opened, and reported like any other wrong file.)
      found = read(file.size > BIGGEST_FILE ? '' : await file.text())
    } catch {
      found = words.cantOpen
    }
    if (typeof found === 'string') return setNote({ text: found, bad: true })
    if (!window.confirm(found.question)) return
    setNote(found.play() ? { text: words.imported } : { text: words.notImported, bad: true })
  }

  return (
    <section className="options-group">
      <div className="title options-head">{words.move}</div>
      <div className="save-line">
        <button onClick={() => void exportFile()}>{words.exportSave}</button>
        <button onClick={() => picker.current?.click()}>{words.importSave}</button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            // (Cleared, so the same file can be picked again.)
            e.target.value = ''
            if (file) void importFile(file)
          }}
        />
      </div>
      {note && <div className={note.bad ? 'problem' : 'dim'} role="status">{note.text}</div>}
      <div className="dim small">{words.moveNote}</div>
    </section>
  )
}
