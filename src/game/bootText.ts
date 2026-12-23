// The words for the boot console that types itself out while the planet loads in on the globe
// (see src/BootConsole.tsx; its timings are in CONFIG.bootConsole). Placeholder text: edit freely.

import type { BuildingType } from './config';

/** One of these greets the commander when the console folds away. */
export const WELCOME_MESSAGES = [
  'Welcome back, Commander. The planet remembers you.',
  'Link stable. Good to have you back on watch, Commander.',
  'Commander on deck. Recovery operations resuming.',
  'Welcome, Commander. Every tile reclaimed counts.',
  'Uplink green. The world is waiting, Commander.',
];

/** What the satellite checks for each kind of building in the colony (one is picked at random). */
export const BUILDING_NOTES: Record<BuildingType, string[]> = {
  command: ['Syncing Command Center core logs', 'Verifying Command Center reactor seal'],
  solar: ['Calibrating solar array tracking motors', 'Measuring panel dust occlusion'],
  mine: ['Polling mine drill-head wear sensors', 'Mapping ore seam density'],
  water: ['Testing condenser membrane pressure', 'Sampling water generator purity'],
  bio: ['Checking bioreactor parameters', 'Reading bioreactor culture viability'],
  salvager: ['Indexing salvage manifests', 'Scanning wrecks for recoverable alloys'],
  lab: ['Downloading research lab journals', 'Verifying lab sample containment'],
  geo: ['Reading geothermal bore temperatures', 'Checking geothermal turbine vibration'],
  heater: ['Reading heater coil temperatures', 'Checking heater radiator fins for frost'],
  cooler: ['Testing cooler refrigerant pressure', 'Measuring cooler frost output'],
  battery: ['Balancing battery bank cell charge', 'Measuring battery bank thermal drift'],
  depot: ['Auditing metal depot inventory', 'Checking depot load-bearing frames'],
  tank: ['Inspecting water tank seals for leaks', 'Testing water tank fill sensors'],
  silo: ['Checking biomass silo humidity', 'Venting biomass silo spore pressure'],
};
