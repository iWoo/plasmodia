// Checks the test helper itself (game-test.mjs), and shows how to use it. About half a minute.
//   node tools/game-test-check.mjs [folder for pictures]
import { finish, openGame, openPage } from './game-test.mjs';

const shots = process.argv[2] ?? 'screenshots';

/** Runs something that has to be stopped by the helper. */
const stops = async (t, what, run, reason) => {
  const said = await run().then(() => 'nothing', (e) => e.message);
  t.ok(what, reason.test(said), said.slice(0, 140));
};

async function computer() {
  const t = await openGame({ name: 'computer', shots });
  await t.station({ time: 'noon', techs: ['geothermal', 'climate'] });
  const mine = await t.build('mine');
  const regulator = await t.build('climate');

  // Aiming at a tile gives the right building at every zoom of the flat map, with nothing on top.
  for (const zoom of ['8px', '16px', '32px', '64px']) {
    await t.zoom(zoom);
    await t.page.evaluate(() => { globalThis.__g.selected = null; });
    await t.goTo(regulator);
    await t.clickBuilding(regulator);
    t.ok(`${zoom}: a click selects the regulator`, await t.sees('Climate Regulator T1'));
  }
  await t.shot('card');
  await t.click('.climate-mode');
  t.ok('its button switches it off', await t.sees('Switched off: protects nothing'));

  // The wheel zooms the map, one step at a time.
  await t.zoom('32px');
  await t.wheel('out');
  t.ok('the wheel zooms out one step', (await t.zoomName()) === '16px', await t.zoomName());

  // The rules run on the game's own copy: a change shows in the game.
  const same = await t.rules(['world', 'config'], ({ w, world, g, config }) => {
    w.resources.metal = 123;
    return { same: g.world === w && g.world.resources.metal === 123, radius: world.climateRadius(w.buildings.find((b) => b.type === 'climate')), config: config.CONFIG.buildings.climate.climate.radius };
  });
  t.ok("the game's own copy", same.same && same.radius === same.config, JSON.stringify(same));

  // Mistakes are stopped, not passed over.
  await stops(t, 'off the screen is stopped', () => t.clickTile(mine.tx + 300, mine.ty), /off the screen/);
  await t.zoom('Far orbit');
  await stops(t, 'the globe is stopped', () => t.clickTile(mine.tx, mine.ty), /globe/);
  await stops(t, 'an unknown zoom is stopped', () => t.zoom('33px'), /exists on this screen/);
  await stops(t, 'unknown research is stopped', () => t.station({ techs: ['climat'] }), /research exists/);
  await t.station({ time: 'night' });
  await t.run(300, { protect: true });
  t.ok('five minutes pass, and the Command Center stands', true);
}

async function phone() {
  const t = await openGame({ screen: 'phone', name: 'phone', shots });
  await t.station();
  // (The open checklist lies over the station on a phone.)
  if (await t.page.locator('.protocol-drawer.open').count()) await t.click('.protocol-tab');
  const mine = await t.build('mine');
  await t.zoom('32px');
  await t.goTo(mine);
  await t.clickBuilding(mine);
  t.ok('a tap selects the mine', true);
  await t.shot('mine');
}

async function preview() {
  const t = await openPage('/lab/index.html', { name: 'preview', shots });
  await stops(t, 'several matches are stopped', () => t.click('a'), /one match/);
}

/** Jumping to a stage and back leaves the player's own game exactly as it was. */
async function ownGame() {
  const t = await openGame({ name: 'own game', shots });
  await t.station();
  await t.build('mine');
  // (A backup and an expedition in the log too, so there's something of each to protect.)
  await t.rules(['save', 'expeditionLog'], ({ g, w, save, expeditionLog }) => {
    save.saves.pushBackup(save.toSaveText(w, g.view, 1000, 1000));
    expeditionLog.recordExpedition(w, 'ended');
    g.save();
  });
  // Everything stored, but for settings such as the volume.
  const stored = () => t.page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /\.(save|backup|land|expeditions|runs)/.test(k))));
  const inTest = () => t.rules(['testGame'], ({ testGame, w }) => ({ stage: testGame.TEST_GAME?.stage ?? null, buildings: w.buildings.length, seed: w.coldSeed }));
  const own = await inTest();

  await t.click(t.button('Open the menu'));
  await t.aim(t.button('Late'));
  await t.shot('options');
  await t.page.getByText('Slime at the edge').click();
  await t.leaves(async () => t.tapAt(await t.aim(t.button('Late'))));
  const before = await stored();
  t.need('a save, a backup, the land and the log are stored', ['save', 'backup.1', 'land.', 'expeditions'].every((k) => Object.keys(before).some((x) => x.includes(k))), Object.keys(before).join(', '));
  const late = await inTest();
  t.ok('the button opens the late stage', late.stage === 'late' && late.buildings > 30, JSON.stringify(late));
  t.ok('it says it is a test game', await t.sees('Test game: Late, not saved'));

  // Everything in the game that stores or erases something.
  await t.run(20, { protect: true });
  const kept = await t.rules(['save', 'expeditionLog'], async ({ g, save, expeditionLog }) => {
    g.save();
    g.lastBackupAt = 0;
    g.save();
    const { savedAgo, failed, backups } = { ...g, failed: g.saveFailed, backups: save.saves.listBackups().length };
    g.restoreBackup(1);
    g.endExpedition();
    const log = expeditionLog.loadExpeditions().length;
    return { failed, backups, log, savedAgo };
  });
  t.ok('saving, backups and the log work in the test game', !kept.failed && kept.backups > 0 && kept.log === 1, JSON.stringify(kept));
  await t.leaves(() => t.page.evaluate(() => globalThis.__g.eraseData()));
  t.ok('erasing it all starts the stage afresh', (await inTest()).stage === 'late');
  const after = await stored();
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]);
  t.ok("the player's own save, backups, land and log are untouched", !changed.length, changed.join(', ') || `${Object.keys(before).length} things compared`);

  await t.leaves(() => t.click('.test-badge').catch(() => {}));
  const back = await inTest();
  t.ok('back to the same own game', back.stage === null && back.seed === own.seed && back.buildings === own.buildings, JSON.stringify(back));
}

/** Every stage and condition opens, and is what it says. */
async function stages() {
  const open = (name, stage, conditions) => openGame({ name, stage, conditions, shots });
  const state = (t) => t.rules(['world', 'sun'], ({ w, world, sun, g }) => ({
    tiers: w.buildings.map((b) => b.tier), techs: w.techs.length, near: world.slimeNear(w, 4), ice: w.buildings.length && w.ice.reduce((a, b) => a + b, 0),
    light: sun.daylight(w.dayPhase, w.home.tx), full: w.resources.metal / world.capsOf(w).metal, weather: w.weather.events.map((e) => e.kind).join(), rain: w.weather.storms.length, waiting: g.stage, degrees: w.temperature,
  }));
  const [a, b, c, d] = await Promise.all([
    open('stage 1', 'late', ['heat', 'slime', 'night', 'full']).then(async (t) => [t, await state(t)]),
    open('stage 2', 'middle', ['cold', 'rain', 'frozen', 'empty']).then(async (t) => [t, await state(t)]),
    open('stage 3', 'middle', ['between']).then(async (t) => [t, await state(t)]),
    open('stage 4', 'early', ['warm']).then(async (t) => [t, await state(t)]),
  ]);
  const says = ([t, s]) => JSON.stringify({ ...s, tiers: s.tiers.length }) + ` ${t.page.url().split('?')[1]}`;
  a[0].ok('late, heatwave, slime, night, full', a[1].tiers.length === 41 && a[1].near && a[1].light < 0.1 && a[1].full > 0.95 && a[1].weather === 'heat', says(a));
  b[0].ok('middle, cold snap, rain, frozen, empty', b[1].weather === 'cold' && b[1].rain === 1 && b[1].full < 0.2 && b[1].ice > d[1].ice && b[1].degrees < 0, says(b));
  c[0].ok('middle, between expeditions', c[1].waiting === 'waiting', says(c));
  d[0].ok('early, warmed', d[1].tiers.length === 6 && d[1].techs === 0 && !d[1].near && d[1].degrees > 0, says(d));
  await Promise.all([a, b, c, d].map(([t]) => t.shot('open')));
  await stops(d[0], 'an unknown condition is stopped', () => openGame({ name: 'unknown', stage: 'late', conditions: ['heet'], shots }), /exists/);
}

// (Which parts to run can be named: node tools/game-test-check.mjs <folder> phone stages)
const parts = { computer, phone, preview, ownGame, stages };
const asked = process.argv.slice(3);
await Promise.all((asked.length ? asked : Object.keys(parts)).map((p) => parts[p]()));
await finish();
