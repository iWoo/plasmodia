// Ice glitter: a frozen lake's edge, from before the noon line comes near until it has passed.
const AHEAD = 40; // sectors
const PACE = 800 / 300; // sectors a second: the map's width, over the seconds in a day (CONFIG.day.length)

export default {
  name: 'ice-glitter-noon',
  stage: 'middle',
  zoom: '32px',
  sectors: [3, 3],
  fps: 8,
  seconds: (2 * AHEAD) / PACE,
  /** Sets everything up, and says which sector goes in the middle. */
  async prepare(t) {
    // A lake coast with much ice, then the 3 x 3 sectors there with the most lit edge.
    const near = await t.rules([], ({ w }) => {
      let best = { c: -1 };
      for (let y = 12; y < 388; y += 2)
        for (let x = 0; x < 800; x += 3) {
          let c = 0;
          for (let j = -8; j <= 8; j++)
            for (let i = -14; i <= 14; i++) {
              const k = (y + j) * 800 + ((x + i + 800) % 800);
              if (w.ice[k] && w.height[k] < 5 && [k - 800, k + 800].some((n) => !w.ice[n] && w.height[n] < 5)) c++;
            }
          if (c > best.c) best = { c, tx: x, ty: y };
        }
      return best;
    });
    await t.rules([], ({ w }, x) => void (w.dayPhase = (1 - x / 800 + 1) % 1), near.tx);
    await t.goTo(near);
    await t.page.waitForTimeout(2000);
    const at = await t.rules(['terrainRender'], ({ terrainRender, w }, near) => {
      const lit = new Map();
      for (const { edges, cx, cy } of terrainRender.edgesShown) {
        const size = terrainRender.CHUNK;
        for (const [tile, pixels] of edges) lit.set(`${(cx * size + (tile % size) + 800) % 800},${cy * size + Math.floor(tile / size)}`, pixels.length);
      }
      let best = { n: 0 };
      for (let y = near.ty - 7; y <= near.ty + 7; y++)
        for (let x = near.tx - 13; x <= near.tx + 13; x++) {
          let n = 0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!w.slime[(y + j) * 800 + ((x + i + 800) % 800)]) n += lit.get(`${(x + i + 800) % 800},${y + j}`) ?? 0;
          if (n > best.n) best = { n, tx: (x + 800) % 800, ty: y };
        }
      return best;
    }, near);
    t.need('a lit ice edge in view', at.n > 0);
    // (Noon moves west, so it starts in the east.)
    await t.rules([], ({ w }, x) => void (w.dayPhase = (1 - x / 800 + 2) % 1), at.tx + AHEAD);
    return at;
  },
  caption(s) {
    const left = Math.round(AHEAD / PACE - s);
    return left > 0 ? `noon in ${left} s` : left === 0 ? 'noon' : `${-left} s after noon`;
  },
};
