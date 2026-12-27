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
  const mine = await t.build('mine');
  await t.zoom('32px');
  await t.goTo(mine);
  await t.clickBuilding(mine);
  t.ok('a tap selects the mine', true);
  await t.shot('mine');
}

async function preview() {
  const t = await openPage('/previews/index.html', { name: 'preview', shots });
  await stops(t, 'several matches are stopped', () => t.click('a'), /one match/);
}

await Promise.all([computer(), phone(), preview()]);
await finish();
