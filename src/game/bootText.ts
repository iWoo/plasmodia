// Which texts the boot console and the end-of-expedition console choose from, by name: the words themselves are in
// src/lang/en.json (see src/BootConsole.tsx and src/SignalConsole.tsx; timings are in CONFIG.bootConsole and signalConsole).

import type { TextName } from '../lang/text';
import type { BuildingType } from './config';

/** One of these greets the player when the console folds away. */
export const WELCOMES: TextName[] = ['boot.welcome.1', 'boot.welcome.2', 'boot.welcome.3', 'boot.welcome.4', 'boot.welcome.5', 'boot.welcome.6'];

/** The same, for a new player who hasn't deployed yet. */
export const FIRST_WELCOMES: TextName[] = ['boot.firstWelcome.1', 'boot.firstWelcome.2', 'boot.firstWelcome.3'];

/** What the satellite checks for each kind of building in the field station (one is picked at random). */
export const BUILDING_NOTES: Record<BuildingType, TextName[]> = {
  command: ['boot.note.command.1', 'boot.note.command.2'],
  solar: ['boot.note.solar.1', 'boot.note.solar.2'],
  mine: ['boot.note.mine.1', 'boot.note.mine.2'],
  water: ['boot.note.water.1', 'boot.note.water.2'],
  bio: ['boot.note.bio.1', 'boot.note.bio.2'],
  salvager: ['boot.note.salvager.1', 'boot.note.salvager.2'],
  lab: ['boot.note.lab.1', 'boot.note.lab.2'],
  geo: ['boot.note.geo.1', 'boot.note.geo.2'],
  climate: ['boot.note.climate.1', 'boot.note.climate.2', 'boot.note.climate.3'],
  scrubber: ['boot.note.scrubber.1', 'boot.note.scrubber.2'],
  soilRemediator: ['boot.note.soilRemediator.1', 'boot.note.soilRemediator.2'],
  lakeRestorer: ['boot.note.lakeRestorer.1', 'boot.note.lakeRestorer.2'],
  siphon: ['boot.note.siphon.1', 'boot.note.siphon.2'],
  battery: ['boot.note.battery.1', 'boot.note.battery.2'],
  depot: ['boot.note.depot.1', 'boot.note.depot.2'],
  tank: ['boot.note.tank.1', 'boot.note.tank.2'],
  silo: ['boot.note.silo.1', 'boot.note.silo.2'],
};

/**
 * The console when an expedition ends. Each line, in order: `upload` counts up from 0 to 100%, and what the
 * expedition paid comes after it. The orbiter's answer comes after a pause.
 */
export const SIGNAL_LINES: Record<'lost' | 'ended', { name: TextName; upload?: boolean }[]> = {
  lost: [
    { name: 'end.lost.breach' },
    { name: 'end.lost.reactor' },
    { name: 'end.lost.carrier' },
    { name: 'end.lost.connection' },
    { name: 'end.lost.stores' },
    { name: 'end.lost.upload', upload: true },
    { name: 'end.lost.archive' },
    { name: 'end.uplink' },
    { name: 'end.request' },
  ],
  ended: [
    { name: 'end.ended.order' },
    { name: 'end.ended.power' },
    { name: 'end.ended.connection' },
    { name: 'end.ended.stores' },
    { name: 'end.ended.upload', upload: true },
    { name: 'end.uplink' },
    { name: 'end.ended.course' },
    { name: 'end.request' },
  ],
};
