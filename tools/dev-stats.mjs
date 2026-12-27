// Statistics on making the game, one line of totals per day: npm run stats
// Writes previews/stats/ (daily.json and index.html), which goes online with the other preview pages. So only
// counts are kept, never what was said, and nothing private may be added.
//
// From the project's history: commits, code, versions (CHANGELOG.md). Counted again every time.
// From the Claude Code chat logs: messages, words, tokens, active time. Those logs live only in the dev container and
// old ones get deleted, so a day's saved numbers are kept whenever the logs show less.

import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'previews', 'stats')
const LOGS = join(homedir(), '.claude', 'projects', ROOT.replace(/[^A-Za-z0-9]/g, '-'))
/** A longer break than this (minutes) doesn't count as active time. */
const BREAK = 15
/** English text is about this many letters per token (a word piece, how language models count). An estimate. */
const LETTERS_PER_TOKEN = 4

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 })
const pad = (n) => String(n).padStart(2, '0')
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const days = {}
const day = (date) => (days[date] ??= { commits: 0, added: 0, removed: 0, versions: [], changes: 0, messages: 0, words: 0, letters: 0, claudeTokens: 0, activeMinutes: 0 })

// ---------- The project's history ----------

let today
for (const line of git('log', '--reverse', '--no-renames', '--date=format-local:%Y-%m-%d', '--format=@%ad', '--numstat').split('\n')) {
  if (line.startsWith('@')) {
    today = day(line.slice(1))
    today.commits++
    continue
  }
  const [added, removed, file] = line.split('\t')
  if (!file || !/^src\/.*\.(ts|tsx|css)$/.test(file)) continue
  today.added += Number(added) || 0
  today.removed += Number(removed) || 0
}
let version = null
for (const line of readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8').split(/\r?\n/)) {
  const head = /^## (?:(v\d+) \((\d{4}-\d\d-\d\d)\)|)/.exec(line)
  if (head) {
    version = head[1] ? { name: head[1], date: head[2], titles: [] } : null
    if (version) day(version.date).versions.push(version)
  } else if (version && line.startsWith('- ')) {
    if (/^- No changes to the game/.test(line)) {
      version.previewsOnly = true
      continue
    }
    day(version.date).changes++
    const title = /^- \*\*(.+?):?\*\*/.exec(line)
    if (title && !version.titles.includes(title[1])) version.titles.push(title[1])
  }
}

// ---------- The chat logs ----------

/** Only what was typed: without pasted blocks, and without what's copied from the tuning, localization and preview pages. */
function typed(text) {
  let list = false
  return text
    .replace(/Apply these text changes \(from the localization page[\s\S]*?```json[\s\S]*?```/g, '')
    .replace(/<(pasted_content|ide_\w+|system-reminder)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .split('\n')
    .map((line) => {
      if (/^\s*(Apply these tuning changes to|Use these sounds from|Tune these sounds \(|Discard these unused sounds from) ?.*:\s*$/.test(line)) {
        list = true
        return ''
      }
      if (list && (/^\s*- /.test(line) || !line.trim())) return ''
      list = false
      // (A preview page's choice, on one line. Words typed after it count.)
      if (/^\s*[\w -]+\((Yours; from )?previews\/[\w-]+\):/.test(line)) return /(Looked at last: [^.]*\.|income numbers \w+\.)(.*)$/.exec(line)?.[2] ?? ''
      return line
    })
    .join('\n')
    .trim()
}

const seen = new Set()
const spoken = new Map() // Claude's answers: id -> { date, tokens }
const times = []
const files = existsSync(LOGS) ? readdirSync(LOGS, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.jsonl')) : []
for (const file of files) {
  for await (const line of createInterface({ input: createReadStream(join(LOGS, file)) })) {
    if (!line.includes('"timestamp"')) continue
    let d
    try {
      d = JSON.parse(line)
    } catch {
      continue
    }
    if ((d.type !== 'user' && d.type !== 'assistant') || !d.timestamp) continue
    const at = new Date(d.timestamp)
    times.push(at.getTime())
    if (d.type === 'assistant') {
      // (One answer is spread over several lines, each with its count so far.)
      const { id, usage } = d.message ?? {}
      const tokens = usage?.output_tokens ?? 0
      if (id && tokens > (spoken.get(id)?.tokens ?? 0)) spoken.set(id, { date: spoken.get(id)?.date ?? dayOf(at), tokens })
      continue
    }
    if (d.origin?.kind !== 'human' || d.isMeta || seen.has(d.uuid)) continue
    seen.add(d.uuid)
    const content = d.message?.content
    const text = typed(typeof content === 'string' ? content : (content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n'))
    if (!text) continue
    const t = day(dayOf(at))
    t.messages++
    t.words += text.split(/\s+/).length
    t.letters += text.length
  }
}
for (const { date, tokens } of spoken.values()) day(date).claudeTokens += tokens
times.sort((a, b) => a - b)
for (let i = 1; i < times.length; i++) {
  const minutes = (times[i] - times[i - 1]) / 60000
  if (minutes < BREAK) day(dayOf(new Date(times[i - 1]))).activeMinutes += minutes
}

// ---------- Saving ----------

const FILE = join(OUT, 'daily.json')
const before = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}
for (const [date, old] of Object.entries(before)) for (const k of ['messages', 'words', 'letters', 'claudeTokens', 'activeMinutes']) day(date)[k] = Math.max(day(date)[k], old[k] ?? 0)
// (Every day from the first to the last, quiet ones too.)
const dates = Object.keys(days).sort()
for (const d = new Date(`${dates[0]}T12:00`); dayOf(d) < dates.at(-1); d.setDate(d.getDate() + 1)) day(dayOf(d))
let lines = 0
const saved = Object.fromEntries(Object.keys(days).sort().map((date) => {
  const d = days[date]
  lines += d.added - d.removed
  return [date, { ...d, lines, activeMinutes: Math.round(d.activeMinutes), typedTokens: Math.round(d.letters / LETTERS_PER_TOKEN) }]
}))
mkdirSync(OUT, { recursive: true })
writeFileSync(FILE, JSON.stringify(saved, null, 2) + '\n')
const page = readFileSync(join(import.meta.dirname, 'dev-stats.html'), 'utf8')
writeFileSync(join(OUT, 'index.html'), page.replace('/*DATA*/ {}', () => JSON.stringify(saved).replaceAll('<', '\\u003c')))

const sum = (k) => Object.values(saved).reduce((a, d) => a + d[k], 0)
console.log(`${Object.keys(saved).length} days, ${sum('commits')} commits, ${lines} lines of code, ${sum('messages')} messages typed: ${sum('words')} words, about ${sum('typedTokens')} tokens. Claude wrote ${sum('claudeTokens')} tokens. Active: ${Math.round(sum('activeMinutes') / 60)} hours.`)
console.log('Saved in previews/stats/, which goes online with the next publish.')
