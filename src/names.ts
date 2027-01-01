// What things are called, by their id in game/config.ts: the words themselves are in src/lang/en.json.
// (A new building, chip, technology or wreck without its texts there stops the build.)

import { fmt, percent, plain, price } from './format'
import { CONFIG, type BuildingType, type ChipKind, type Resource, type TechKind } from './game/config'
import { levelsOf, type Spoke, type Waits } from './game/orbiter'
import type { Goal } from './game/protocol'
import { defOf, type GroundNote, type Salvage, type SlotLock } from './game/world'
import { t, type TextName } from './lang/text'

export const buildingName = (type: BuildingType) => t(`building.${type}.name`)
/** A goal of the restoration protocol (game/goals.ts). */
export function goalName(goal: Goal): string {
  switch (goal) {
    case 'solar': case 'salvager': case 'depot': return t(`protocol.step.${goal}`)
    case 'quarter': case 'half': case 'most': return t('protocol.goal.mark', { percent: CONFIG.protocol.marks[goal] * 100 })
    // (Never shown as a goal.)
    case 'seal': return t('protocol.found.seal')
    default: return t(`protocol.goal.${goal}`)
  }
}

/** The line under it. */
export function goalHint(goal: Goal): string {
  switch (goal) {
    case 'solar': case 'salvager': case 'depot': return t(`protocol.why.${goal}`)
    case 'quarter': case 'half': case 'most': return t('protocol.hint.mark')
    case 'assess': case 'seal': return ''
    default: return t(`protocol.hint.${goal}`)
  }
}

export const techName = (kind: TechKind) => t(`tech.${kind}.name`)
export const techEffect = (kind: TechKind) => t(`tech.${kind}.effect`)
export const chipName = (kind: ChipKind) => t(`chip.${kind}.name`)

export const resourceName = (r: Resource) => t(`resource.${r}.name`)

/** Resources in the middle of a sentence: metal or water. */
export const anyOf = (list: Resource[]) => list.map((r) => t(`resource.${r}.inText`)).reduce((a, b) => t('common.or', { a, b }))

/** Amounts of resources, one after the other: 12 Energy, 3 Metal. */
export const amounts = (list: { resource: Resource; amount: string }[]) => list.map((o) => t('common.amountOf', { amount: o.amount, resource: resourceName(o.resource) })).join(', ')

/** One way the ground changes what a building makes. */
export function groundNote({ kind, share, count }: GroundNote): string {
  const change = `${share > 0 ? '+' : '−'}${percent(Math.round(Math.abs(share) * 100))}`
  return t(`ground.${kind}`, { change, count })
}

/** A wreck's or ruin's name, for the panels. */
export const salvageName = (s: Salvage) => (s.kind === 'ruin' ? t('wreck.ruin.name', { building: buildingName(s.ruinOf!) }) : t(`wreck.${s.kind}.name`))

/** What a chip does. `learned`: what a fitted Learning chip has learned so far (a share, in whole percents). */
export function chipEffect(kind: ChipKind, share: number, learned?: number): string {
  const { chips, upkeep } = CONFIG
  switch (kind) {
    case 'cluster': return t('chip.cluster.effect', { share, most: chips.cluster.most })
    case 'learning': {
      const minute = chips.learning.perMinute
      return learned === undefined ? t('chip.learning.effect', { share, minute, upkeep: chips.learning.moreUpkeep }) : t('chip.learning.effectSoFar', { share, minute, learned, upkeep: chips.learning.moreUpkeep })
    }
    case 'armoured': return t('chip.armoured.effect', { share, less: chips.armoured.lessOutput })
    case 'efficient': return t('chip.efficient.effect', { share, less: chips.efficient.lessOutput, most: upkeep.mostSaved })
    case 'insulated': return t('chip.insulated.effect', { share, degrees: chips.insulated.below })
    case 'heatshield': return t('chip.heatshield.effect', { share, degrees: chips.heatshield.above })
    case 'capacitor': return t('chip.capacitor.effect', { shots: share, faster: chips.capacitor.flight })
    case 'sentinel': return t('chip.sentinel.effect')
  }
}

/** A kind of upgrade of the orbiter. */
export const spokeName = (spoke: Spoke) => t(`orbiter.${spoke}.name`)

/** What the orbiter's upgrade `n` (0: the first) of a kind does. The numbers come from CONFIG.orbiter. */
export function upgradeEffect(spoke: Spoke, n: number): string {
  const { orbiter, startBuilding, rack } = CONFIG
  const command = defOf(startBuilding)
  const levels = levelsOf(spoke)
  const { value } = levels[n]
  const first = levels[0].value
  switch (spoke) {
    case 'hull': return t('orbiter.hull.effect', { hp: command.hitPoints + value })
    case 'repair': {
      const tiles = orbiter.repairRange
      if (value < 2) return t('orbiter.repair.faster', { tiles, share: value - 1 })
      return value === 2 ? t('orbiter.repair.twice', { tiles }) : t('orbiter.repair.times', { tiles, times: plain(value) })
    }
    case 'standby': return value > 0 && levels[n].reserve ? t('orbiter.standby.reserve', { seconds: levels[n].reserve }) : t(value > 0 ? 'orbiter.standby.half' : 'orbiter.standby.never')
    case 'automation': return t('orbiter.automation.effect', { hot: CONFIG.weather.harm.hotFrom, cold: CONFIG.weather.harm.coldBelow, seconds: value })
    case 'reach': return t('orbiter.reach.effect', { tiles: (command.buildRange ?? 0) + value, more: value })
    case 'relay': return t('orbiter.relay.effect', { more: value })
    case 'laser': return n ? t('orbiter.laser.faster', { seconds: plain(value) }) : t('orbiter.laser.first', { tiles: orbiter.laser.range, seconds: plain(value) })
    case 'targeting': return levels[n].seals ? t('orbiter.targeting.seals', { shots: CONFIG.resonance.sealShots }) : t('orbiter.targeting.effect', { tiles: value })
    case 'cargo': return t('orbiter.cargo.effect', { share: value })
    case 'economy': return t('orbiter.economy.effect', { share: value })
    case 'biopower': {
      const tier = orbiter.biopower.fromTier
      if (!n) return t('orbiter.biopower.first', { tier })
      return value < 2 * first ? t('orbiter.biopower.more', { tier, share: value / first - 1 }) : t('orbiter.biopower.times', { tier, times: plain(Math.round((value / first) * 10) / 10) })
    }
    case 'drone':
      if (!n) return t('orbiter.drone.first', { tiles: orbiter.droneRange })
      return value < 1 ? t('orbiter.drone.more', { share: value / first - 1 }) : t('orbiter.drone.full')
    case 'fabrication': return n ? t('orbiter.fabrication.faster', { minutes: Math.round((rack.printSeconds * value) / 60) }) : t('orbiter.fabrication.closed')
    case 'labs': return t('orbiter.labs.effect', { count: (defOf('lab').maxCount ?? 0) + value })
    case 'survey': return n ? t('orbiter.survey.sites', { count: value }) : t('orbiter.survey.warnings', { tiles: orbiter.surveyAlert })
  }
}

/** What an upgrade waits for, besides Telemetry and the ones before it on its spoke. */
export const waitText = (w: Waits) =>
  'spoke' in w ? t('orbiter.needsUpgrade', { upgrade: `${spokeName(w.spoke)} ${w.level}` }) : t('orbiter.needsBurned', { needed: price(w.of), burned: fmt(w.burned) })

/** Why a building type's chip slot isn't open yet. `made`: the resources that type has made so far, short. */
export function lockText(why: SlotLock, type: BuildingType, made: string): string {
  const { resourcesFor2nd, tierFor3rd } = CONFIG.chipSlots
  switch (why) {
    case 'tier': return t('chips.lock.tier', { building: buildingName(type), tier: tierFor3rd })
    case 'made': return t('chips.lock.made', { buildings: t(MANY[type] ?? `building.${type}.name`), needed: price(resourcesFor2nd), made })
    case 'earned': return t('chips.lock.earned')
    case 'later': return t('chips.lock.later')
  }
}
/** More than one of a building (those with chip slots: CHIP_TYPES). */
const MANY: Partial<Record<BuildingType, TextName>> = {
  solar: 'building.solar.many',
  mine: 'building.mine.many',
  water: 'building.water.many',
  bio: 'building.bio.many',
  salvager: 'building.salvager.many',
  geo: 'building.geo.many',
}
