// The words of the Command Center's messages (game/messages.ts), for its console and for the announcements on screen.

import { plain, price } from './format'
import { CONFIG } from './game/config'
import type { LogEntry, Message } from './game/messages'
import { levelsOf } from './game/orbiter'
import { ADVICE } from './game/stalemate'
import { t } from './lang/text'
import { anyOf, buildingName, chipName, goalName, resourceName, techName } from './names'

/** What it's about, and what there is to say (none: the title says it all). */
export function messageWords(m: Message): { title: string; text: string } {
  switch (m.kind) {
    case 'deployed': return { title: t('console.deployed'), text: '' }
    case 'slime': return { title: t('alert.slime.title'), text: t(m.paused ? 'alert.slime.paused' : 'alert.slime.text', { sectors: m.tiles }) }
    case 'heat': case 'cold':
      return m.seconds
        ? { title: t(`alert.${m.kind}.coming`, { seconds: m.seconds }), text: t('alert.unprotected', { count: m.count }) }
        : { title: t(`alert.${m.kind}.title`), text: t(`alert.${m.kind}.text`, { count: m.count }) }
    case 'solar': return { title: t('alert.solar.title'), text: t('alert.solar.text') }
    case 'rain': return { title: t('alert.rain.title'), text: t('alert.rain.text') }
    case 'off':
      return {
        title: t('alert.upkeep.short', { resources: anyOf(m.resources) }),
        text: m.count === 1 ? t('alert.upkeep.offOne', { building: buildingName(m.type) }) : t('alert.upkeep.offMany', { count: m.count }),
      }
    case 'runsOut': return { title: t('alert.upkeep.runsOut', { resource: resourceName(m.resource), seconds: m.seconds }), text: t('alert.upkeep.first', { building: buildingName(m.type) }) }
    case 'goal': return { title: t('console.goal'), text: goalName(m.goal) }
    case 'recovered': return { title: t(`recovery.${m.part}`), text: t('console.restored', { percent: m.percent }) }
    case 'lakes': return { title: t('notice.lake.title'), text: t('notice.lake.text', { clean: m.clean, all: m.all }) }
    case 'tier': return { title: t('notice.tier.title', { tier: m.tier }), text: t('notice.tier.text') }
    case 'chip': return { title: t('notice.chip.title'), text: chipName(m.chip) }
    case 'tech': return { title: t('notice.tech.title'), text: techName(m.tech) }
    case 'slot': return { title: t('notice.slot.title'), text: t('notice.slot.text', { building: buildingName(m.type) }) }
    case 'resonance': {
      const levels = CONFIG.resonance.levels
      const now = levels[m.level]
      const before = levels[Math.max(0, m.level - 1)]
      // (What a shot of the laser takes, as its window shows it: with its upgrades.)
      const times = levelsOf('laser')[(m.laser ?? 0) - 1]?.energy ?? 1
      const change = { before: price(Math.round(before.energy * times)), after: price(Math.round(now.energy * times)) }
      const title = t('notice.resonance.title', { level: m.level })
      // (Burning a second sector: only said when it's new.)
      if (now.doubleEvery && !before.doubleEvery) return { title, text: t('notice.resonance.double', { ...change, every: now.doubleEvery }) }
      return { title, text: t('notice.resonance.text', change) }
    }
    case 'sealed': return { title: t('notice.sealed.title'), text: t('notice.sealed.text') }
    case 'hungry': return { title: t('notice.hungry.title'), text: t('notice.hungry.text') }
    case 'wither': return { title: t('notice.wither.title'), text: t('notice.wither.text') }
    case 'rescued': return { title: t('notice.rescued.title', { count: m.count }), text: t('notice.rescued.text', { building: buildingName(m.type), more: m.count - 1 }) }
    case 'cutOff': return { title: t('notice.cutOff.title', { count: m.count }), text: t(m.seconds ? 'notice.cutOff.reserve' : 'notice.cutOff.text', { building: buildingName(m.type), more: m.count - 1, seconds: m.seconds }) }
    case 'desync': return { title: t('alert.desync.title'), text: t('alert.desync.text') }
    case 'newBuild': return { title: t('notice.newBuild.title'), text: t('notice.newBuild.text', { build: m.build }) }
    case 'resync': return { title: t('notice.resync.title'), text: t('notice.resync.text', { from: m.from, to: m.to }) }
    case 'stalemate':
      return m.step === ADVICE.observed
        ? { title: t('notice.wither.title'), text: t('notice.stalemate.observed', { share: Math.round(m.share * 100) }) }
        : { title: t('notice.stalemate.title'), text: t('notice.stalemate.text') }
  }
}

/** A message as one line of the console. */
export function consoleLine(m: Message) {
  const { title, text } = messageWords(m)
  if (!text) return title
  const upkeep = m.kind === 'off' || m.kind === 'runsOut'
  const sentences = m.kind === 'resonance' || m.kind === 'sealed' || m.kind === 'hungry' || m.kind === 'wither' || m.kind === 'rescued' || m.kind === 'cutOff' || m.kind === 'stalemate'
  return t(upkeep ? 'console.upkeepLine' : sentences ? 'console.sentences' : 'console.line', { title, text })
}

/** A spin and its time of day, short: S22 · 72.3 */
export const stamp = (spin: number, time: number) => t('console.stamp', { spin, time: plain(time.toFixed(1)) })

/** When a message came. */
export const consoleStamp = (e: LogEntry) => stamp(e.spin, e.time)
