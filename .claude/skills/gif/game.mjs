// The part of the GIF skill that knows this game. film.mjs beside it is the same for every game, and needs from here:
//   open(scene, shots)     opens a test game (nobody's save is touched) and gives back `t`: { page, ... }, for the scene's prepare(t)
//   aim(t, scene, middle)  brings that spot to the middle, and gives the part of the screen to film (undefined: the whole screen)
//   close()                closes the test browser
//
// A scene for this game can also have:
//   stage, conditions      where the test game starts (docs/testing.md); without a stage, a new game
//   zoom ('32px'), screen ('computer')
//   weather (false)        true leaves it on
// t is the test helper, tools/game-test.mjs: t.rules, t.station, t.build, t.run ...

import { finish, openGame } from '../../../tools/game-test.mjs';

export const close = finish;

export async function open(scene, shots) {
  const t = await openGame({ screen: scene.screen, stage: scene.stage ?? null, conditions: scene.conditions ?? [], name: scene.name, shots });
  if (!scene.weather) await t.rules([], ({ w }) => void Object.assign(w.weather, { events: [], storms: [], nextIn: 1e9, nextStormIn: 1e9 }));
  await t.zoom(scene.zoom ?? '32px');
  return t;
}

export async function aim(t, scene, middle) {
  if (middle) await t.goTo(middle);
  if (!scene.sectors) return undefined;
  return t.page.evaluate(([tx, ty, across, down]) => {
    const g = globalThis.__g;
    const ts = 32;
    const wide = 800 * ts;
    // (The map goes round: the copy nearest to the camera.)
    let x = (tx + 0.5) * ts;
    x += Math.round((g.camX - x) / wide) * wide;
    const y = (ty + 0.5) * ts;
    const box = g.canvas.getBoundingClientRect();
    const a = g.renderer.worldToScreen(x - (across * ts) / 2, y - (down * ts) / 2);
    const b = g.renderer.worldToScreen(x + (across * ts) / 2, y + (down * ts) / 2);
    return { x: Math.round(a.x + box.left), y: Math.round(a.y + box.top), width: Math.round(b.x - a.x), height: Math.round(b.y - a.y) };
  }, [middle.tx, middle.ty, ...scene.sectors]);
}
