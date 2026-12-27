// What things are called, by their id in game/config.ts: the words themselves are in src/lang/en.json.
// (A new building, chip, technology or wreck without its texts there stops the build.)

import { price } from './format'
import { CONFIG, type BuildingType, type ChipKind, type TechKind } from './game/config'
import type { Salvage, SlotLock } from './game/world'
import { t, type TextName } from './lang/text'

export const buildingName = (type: BuildingType) => t(`building.${type}.name`)
export const techName = (kind: TechKind) => t(`tech.${kind}.name`)
export const techEffect = (kind: TechKind) => t(`tech.${kind}.effect`)
export const chipName = (kind: ChipKind) => t(`chip.${kind}.name`)

/** A wreck's or ruin's name, for the panels. */
export const salvageName = (s: Salvage) => (s.kind === 'ruin' ? t('wreck.ruin.name', { building: buildingName(s.ruinOf!) }) : t(`wreck.${s.kind}.name`))

/** What a chip does. `learned`: what a fitted Learning chip has learned so far (a share, in whole percents). */
export function chipEffect(kind: ChipKind, share: number, learned?: number): string {
  const { chips, weather } = CONFIG
  switch (kind) {
    case 'cluster': return t('chip.cluster.effect', { share, most: chips.cluster.most })
    case 'learning': {
      const minute = chips.learning.perMinute
      return learned === undefined ? t('chip.learning.effect', { share, minute }) : t('chip.learning.effectSoFar', { share, minute, learned })
    }
    case 'armoured': return t('chip.armoured.effect', { share, less: chips.armoured.lessOutput })
    case 'efficient': return t('chip.efficient.effect', { share, less: chips.efficient.lessOutput })
    case 'insulated': return t('chip.insulated.effect', { share, degrees: weather.harm.coldBelow })
    case 'heatshield': return t('chip.heatshield.effect', { share, degrees: weather.harm.hotFrom })
  }
}

/** Why a building type's chip slot isn't open yet. `made`: the resources that type has made so far, short. */
export function lockText(why: SlotLock, type: BuildingType, made: string): string {
  const { tierFor2nd, resourcesFor3rd } = CONFIG.chipSlots
  switch (why) {
    case 'tier': return t('chips.lock.tier', { building: buildingName(type), tier: tierFor2nd })
    case 'made': return t('chips.lock.made', { buildings: t(MANY[type] ?? `building.${type}.name`), needed: price(resourcesFor3rd), made })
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
