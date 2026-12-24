// The words for the boot console that types itself out while the planet loads in on the globe
// (see src/BootConsole.tsx; its timings are in CONFIG.bootConsole). Placeholder text: edit freely.

import { PLANET_NAME, type BuildingType } from './config';

/** One of these greets the commander when the console folds away. */
export const WELCOME_MESSAGES = [
  `Welcome back, Commander. ${PLANET_NAME} remembers you.`,
  'Link stable. Good to have you back on watch, Commander.',
  'Commander on deck. Recovery operations resuming.',
  'This world can still be saved, Commander.',
  "Welcome, Commander. Let's bring this world back.",
  'Uplink green. The world is waiting, Commander.',
];

/** The same, for a new player who hasn't deployed yet. */
export const FIRST_WELCOME_MESSAGES = [
  `Welcome, Commander. ${PLANET_NAME} awaits its first expedition.`,
  'Orbit reached, Commander. Deploy when ready.',
  `Welcome aboard, Commander. The restoration of ${PLANET_NAME} starts here.`,
];

/**
 * Above the orbiter until the player has earned any Telemetry: losing a field station isn't the end.
 * (Three short lines: on phones there's no room for more between the orbiter and the statistics.)
 */
export const FIRST_DEPLOY_LINES = [
  `${PLANET_NAME} is hostile. Expect to lose field stations.`,
  'Even a failed expedition sends back valuable data,',
  'so the next can better adapt to this planet.',
];

/** The boot console's surface scan when there's no field station (between expeditions). */
export const NO_STATION_SCAN = 'Surface scan: no active field station';

/** The boot console's last line: how the field station is doing (the first that's true; warnings are orange). */
export const STATUS_LINES = {
  offline: (n: number) => `Warning: ${n} structure${n === 1 ? '' : 's'} offline`,
  slime: 'Warning: xenocontamination near field station',
  well: 'All systems nominal',
  /** Between expeditions: no Command Center is down there. */
  noStation: 'Command Center drop on standby',
  /** A new player: nothing has been deployed yet. */
  first: 'First Command Center ready to deploy',
};

/** What the satellite checks for each kind of building in the field station (one is picked at random). */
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

/**
 * The console when an expedition ends (src/SignalConsole.tsx). Each line, in order: `upload` counts up from
 * 0 to 100%. The orbiter's answer comes after a pause.
 */
export const SIGNAL_LINES: Record<'lost' | 'ended', { text: string; upload?: boolean }[]> = {
  lost: [
    { text: 'Warning: Command Center hull breached' },
    { text: 'Reactor offline / life support offline' },
    { text: 'Carrier signal degrading ...' },
    { text: 'Connection to Command Center lost' },
    { text: 'Field station stores gone: all resources lost' },
    { text: 'Uploading research data', upload: true },
    { text: 'Research archive safe in orbit' },
    { text: 'Opening uplink to orbiter ... OK' },
    { text: 'Requesting new Command Center drop ...' },
  ],
  ended: [
    { text: 'Shutdown order received' },
    { text: 'Command Center powering down' },
    { text: 'Connection to Command Center closed' },
    { text: 'Field station stores abandoned: all resources lost' },
    { text: 'Uploading expedition log', upload: true },
    { text: 'Opening uplink to orbiter ... OK' },
    { text: `Setting course for a new region of ${PLANET_NAME}` },
    { text: 'Requesting new Command Center drop ...' },
  ],
};
export const SIGNAL_ANSWER = {
  ready: 'Orbiter: drop confirmed. Awaiting your order, Commander.',
  printing: 'Orbiter: confirmed. Your next Command Center is still printing.',
};
