// Checks that saves hold ids and numbers, never words a player reads: a save must open in any language
// (docs/plans/localization.md). Makes a late-game save (game/stages.ts) with an expedition log, and looks at every
// piece of text in them. Runs only the rules: no browser, and nobody's save is touched.  npm run check-saves

import { createServer } from 'vite';

// (The game's storage, in memory.)
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k), key: (n) => [...kept.keys()][n] ?? null, get length() { return kept.size; } };
globalThis.window ??= globalThis;
globalThis.location ??= new URL('http://localhost/');

const vite = await createServer({ server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, entries: [] }, appType: 'custom', logLevel: 'error' });
try {
  const load = (file) => vite.ssrLoadModule(`/src/game/${file}.ts`);
  const [{ CONFIG }, { makeTerrain }, { makeStage }, { toSaveText }, log] = [await load('config'), await load('terrain'), await load('stages'), await load('save'), await load('expeditionLog')];
  const english = (await vite.ssrLoadModule('/src/lang/en.json')).default;

  const w = makeStage({ stage: 'late', conditions: ['heat', 'slime'] }, makeTerrain());
  // One of each kind of message in the Command Center's console (game/messages.ts), and one no game knows: it must be left out.
  const whats = [
    { kind: 'deployed' }, { kind: 'slime', tiles: 4, paused: false }, { kind: 'heat', count: 3, seconds: 0 }, { kind: 'cold', count: 1, seconds: 60 }, { kind: 'solar' }, { kind: 'rain' },
    { kind: 'off', type: 'mine', count: 2, resources: ['water'] }, { kind: 'runsOut', type: 'solar', resource: 'energy', seconds: 30 }, { kind: 'recovered', part: 'air', percent: 25 },
    { kind: 'goal', goal: 'slime' }, { kind: 'lakes', clean: 3, all: 41 }, { kind: 'chip', chip: 'cluster' }, { kind: 'tech', tech: 'geothermal' }, { kind: 'slot', type: 'solar' }, { kind: 'resonance', level: 3 },
    { kind: 'tier', tier: 4 }, { kind: 'hungry' }, { kind: 'sealed' }, { kind: 'wither' }, { kind: 'rescued', type: 'mine', count: 2 }, { kind: 'stalemate', step: 1, share: 0.62 },
  ];
  w.log = [...whats, { kind: 'unknown' }].map((what, i) => ({ spin: 1, time: i, what }));
  (await load('history')).keepHistory(w, true);
  w.history.wrecks = 3;
  const save = JSON.parse(toSaveText(w, { camX: 0, camY: 0, zoomIndex: 0, zoomStep: 1, tileSize: 1 }, 0, 0, true));
  for (const how of ['lost', 'ended', 'update']) log.recordExpedition(w, how);
  const expeditions = log.loadExpeditions();
  const { fromSaveText } = await load('save');
  const read = fromSaveText(JSON.stringify(save))?.world.log ?? [];
  if (JSON.stringify(read) !== JSON.stringify(w.log.slice(0, -1))) throw new Error(`The console's messages come back from a save changed (${read.length} of ${whats.length}).`);
  // The planet's history (game/history.ts): as it was, and an older save without one begins it.
  const again = fromSaveText(JSON.stringify(save)).world;
  if (!w.history.rows.length || JSON.stringify(again.history) !== JSON.stringify(w.history)) throw new Error("The planet's history comes back from a save changed.");
  // A building cut off from the Command Center, on reserve power; and Standby, from when it had two steps.
  save.world.buildings.at(-1).cutOff = 12;
  if (fromSaveText(JSON.stringify(save)).world.buildings.at(-1).cutOff !== 12) throw new Error("A cut-off building's reserve power comes back from a save changed.");
  delete save.world.buildings.at(-1).cutOff;
  const { readOrbiter } = await load('orbiter');
  const standby = (had, standbySteps) => readOrbiter({ telemetry: 0, levels: { standby: had }, paid: { standby: 15 }, standbySteps }, [], 0);
  if ([standby(0), standby(1), standby(2), standby(2, 3)].map((o) => o.levels.standby).join() !== '0,1,3,2') throw new Error('Standby comes back from an older save with the wrong steps.');
  if (standby(1).telemetry !== 4) throw new Error("What was paid toward Standby's old second step should come back.");
  // The laser, from when its reach (Targeting) was a line of its own: all that was spent still counts.
  const laser = (had, reach, paid = 0, burned = 0) => {
    const o = readOrbiter({ telemetry: 0, levels: { laser: had, targeting: reach }, paid: { laser: paid }, resonance: { slime: burned } }, [], 0);
    return [o.levels.laser, o.paid.laser, o.telemetry].join('/');
  };
  const lasers = [laser(0, 0), laser(0, 0, 3), laser(1, 0), laser(2, 0), laser(1, 3), laser(4, 4, 0, 900), laser(4, 4, 100), laser(1, 5, 0, 900), laser(4, 5, 0, 900)].join(' ');
  if (lasers !== '0/0/0 0/3/0 1/0/0 2/2/0 3/18/0 5/39/0 5/139/0 6/0/0 6/0/0') throw new Error(`The laser comes back from an older save with the wrong upgrades: ${lasers}`);
  const now = readOrbiter({ telemetry: 7, levels: { laser: 4 }, paid: { laser: 20 }, laserSteps: 6 }, [], 0);
  if (now.levels.laser !== 4 || now.paid.laser !== 20 || now.telemetry !== 7) throw new Error("The laser's upgrades come back from a save changed.");
  // A Climate Regulator set to automatic, running for a little longer.
  const regulator = save.world.buildings.find((b) => b.type === 'climate');
  if (!regulator) throw new Error('The late stage should have a Climate Regulator.');
  Object.assign(regulator, { mode: 'auto', runLeft: 7 });
  const automatic = fromSaveText(JSON.stringify(save)).world.buildings.find((b) => b.type === 'climate');
  if (automatic.mode !== 'auto' || automatic.runLeft !== 7) throw new Error("A Climate Regulator's automatic setting comes back from a save changed.");
  if (JSON.stringify(again.stats) !== JSON.stringify(w.stats)) throw new Error("The expedition's numbers come back from a save changed.");
  const older = JSON.parse(JSON.stringify(save));
  delete older.world.history;
  for (const k of ['counts', 'countedFrom', 'recoveredFrom']) delete older.world.stats[k];
  const old = fromSaveText(JSON.stringify(older)).world;
  if (old.history.rows.length || old.stats.countedFrom !== old.time || !(old.stats.recoveredFrom >= 0)) throw new Error('An older save should begin its history now.');
  // What an income cycle made and used always adds up to how much the stored amount changed.
  const { settle, historyText, COLUMNS } = await load('history');
  for (const [before, room, made, upkeep] of [[100, 50, 30, 10], [100, 5, 30, 10], [100, 0, 30, 10], [100, 50, 10, 30], [5, 50, 10, 30], [0, 50, 0, 30], [100, 50, 0, 0]]) {
    const pending = made - upkeep;
    const change = before + pending < 0 ? -before : Math.min(room, pending);
    const s = settle(before, change, pending, upkeep);
    if (Math.abs(s.made - s.used - change) > 1e-9 || s.made < 0 || s.used < 0 || s.made > made || s.used > upkeep) throw new Error(`An income cycle doesn't add up: ${JSON.stringify({ before, room, made, upkeep, ...s })}`);
  }
  const lines = historyText(w, 'v0', expeditions).split('\n');
  const head = lines.findIndex((l) => l.startsWith('spin,'));
  if (lines[head + 1].split(',').length !== COLUMNS.length || lines.at(-1).split(',').length !== lines.find((l) => l.startsWith('build,')).split(',').length) throw new Error("The history's text has rows of the wrong length.");
  if (save.world.buildings.length < 20 || !Object.values(save.world.sockets).flat().length || expeditions.length !== 3) throw new Error('The late game was not set up as expected: this check needs updating.');

  // Words the game shows: the language file's, and the names and descriptions still in config.ts.
  const shown = new Set(Object.values(english));
  // (An id can be spelled like a word: the building `water`.)
  const ids = new Set();
  const collect = (value) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, v] of Object.entries(value)) {
      ids.add(key);
      if (typeof v === 'string' && ['name', 'title', 'description', 'about'].includes(key)) shown.add(v);
      else collect(v);
    }
  };
  collect(CONFIG);

  let looked = 0;
  const found = [];
  const look = (value, where) => {
    if (typeof value === 'string') {
      looked++;
      if (/\s/.test(value) || (shown.has(value) && !ids.has(value))) found.push(`${where}: "${value.slice(0, 80)}"`);
    } else if (value && typeof value === 'object') for (const [key, v] of Object.entries(value)) look(v, `${where}.${key}`);
  };
  look(save, 'save');
  look(expeditions, 'expedition log');
  if (found.length) {
    console.error(`Saves hold words a player reads (store an id instead):\n${found.join('\n')}`);
    process.exitCode = 1;
  } else console.log(`Saves are fine in any language: ${looked} pieces of text looked at, all ids. (${shown.size} texts known.)`);
} finally {
  await vite.close();
}
process.exit();
