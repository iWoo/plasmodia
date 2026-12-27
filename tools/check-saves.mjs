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
  const save = JSON.parse(toSaveText(w, { camX: 0, camY: 0, zoomIndex: 0, zoomStep: 1, tileSize: 1 }, 0, 0, true));
  for (const how of ['lost', 'ended', 'update']) log.recordExpedition(w, how);
  const expeditions = log.loadExpeditions();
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
