// Small clickable windows that show the moment each sound belongs to: put a building down and hear it.
// Only for the sound page: simple stand-ins drawn with copies of the game's pictures (art/), not the game itself.
const W = 160, H = 96, T = 32;
const CYAN = '#4ad0e0', ORANGE = '#ffb050', RED = '#ff6060';
const art = {};
const picture = (name) => (art[name] ??= Object.assign(new Image(), { src: `./art/${name}.png` }));
const ORBITER = ['cargo', 'laser', 'relay', 'repair', 'hull'];
const BUILDINGS = ['solar-panel', 'mine', 'water-generator', 'battery-bank', 'metal-depot', 'bio-generator'];

function soil(g) {
  g.drawImage(picture('soil'), 0, 0, W, H, 0, 0, W, H);
}
const at = (g, name, x, y, size = T) => g.drawImage(picture(name), Math.round(x - size / 2), Math.round(y - size / 2), size, size);
/** The level marks above a building: cyan, and orange at the top level. */
function pips(g, x, y, n, max) {
  g.fillStyle = n >= max ? ORANGE : CYAN;
  for (let i = 0; i < n; i++)
    g.fillRect(Math.round(x - n * 2.5 + i * 5) + 1, y, 3, 3);
}
/** A clock-like slice, `share` of the way round. */
function pie(g, x, y, r, share, colour) {
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
  g.fill();
}
function bar(g, x, y, w, share) {
  g.fillStyle = '#0b0e14';
  g.fillRect(x, y, w, 4);
  g.fillStyle = CYAN;
  g.fillRect(x + 1, y + 1, Math.round((w - 2) * share), 2);
}
const outline = (g, x, y, w, h, colour) => {
  g.strokeStyle = colour;
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
};

/**
 * Each scene: what to do in it (`hint`), and a fresh start (`make`) with:
 * - `click(x, y)`: gives what happens: `after` seconds the sound plays, with `say` as the announcement (nothing: no sound).
 * - `draw(g, mouse, going)`: `going` is how far along that wait is (0 to 1), or null; `since`: seconds since the sound.
 */
const SCENES = {
  place: { hint: 'Click the ground to place a building', make() {
    const built = new Map();
    const tile = ({ x, y }) => Math.floor(y / T) * 5 + Math.floor(x / T);
    return {
      click(x, y) {
        const t = tile({ x, y });
        if (built.size === 15)
          built.clear();
        if (built.has(t))
          return null;
        built.set(t, BUILDINGS[built.size % BUILDINGS.length]);
        return { after: 0 };
      },
      draw(g, mouse, going, since) {
        soil(g);
        const last = [...built.keys()].at(-1);
        for (const [t, name] of built)
          at(g, name, (t % 5) * T + 16, Math.floor(t / 5) * T + 16);
        if (last !== undefined && since < 0.25) {
          g.globalAlpha = 1 - since * 4;
          outline(g, (last % 5) * T, Math.floor(last / 5) * T, T, T, '#ffffff');
          g.globalAlpha = 1;
        }
        if (!mouse)
          return;
        const t = tile(mouse);
        const free = !built.has(t);
        if (free) {
          g.globalAlpha = 0.55;
          at(g, BUILDINGS[built.size % BUILDINGS.length], (t % 5) * T + 16, Math.floor(t / 5) * T + 16);
          g.globalAlpha = 1;
        }
        outline(g, (t % 5) * T, Math.floor(t / 5) * T, T, T, free ? '#60e080' : RED);
      },
    };
  } },
  upgrade: { hint: 'Click a building to upgrade it', make() {
    const levels = [1, 2, 0];
    const names = ['solar-panel', 'mine', 'water-generator'];
    let last = -1;
    const over = (x) => Math.min(2, Math.floor(x / (W / 3)));
    return {
      click(x) {
        last = over(x);
        levels[last] = levels[last] === 5 ? 1 : levels[last] + 1;
        return { after: 0 };
      },
      draw(g, mouse, going, since) {
        soil(g);
        names.forEach((name, i) => {
          const x = 27 + i * 53;
          at(g, name, x, 54);
          pips(g, x, 31, levels[i], 5);
          if (mouse && over(mouse.x) === i)
            outline(g, x - 17, 37, 34, 34, CYAN);
          if (i === last && since < 0.4) {
            g.globalAlpha = 1 - since / 0.4;
            const grow = Math.round(since * 20);
            outline(g, x - 17 - grow, 37 - grow, 34 + grow * 2, 34 + grow * 2, levels[i] === 5 ? ORANGE : CYAN);
            g.globalAlpha = 1;
          }
        });
      },
    };
  } },
  research: { hint: 'Click the lab to finish its research', make: () => ({
    click: () => ({ after: 1.2, say: ['Research complete', 'Lattice storage'] }),
    draw(g, mouse, going) {
      soil(g);
      at(g, 'research-lab', W / 2, 52);
      if (going !== null)
        bar(g, W / 2 - 16, 28, 32, going);
      else if (mouse)
        outline(g, W / 2 - 17, 35, 34, 34, CYAN);
    },
  }) },
  chip: { hint: 'Click the lab to craft a chip', make() {
    let made = 0;
    return {
      click() {
        made++;
        return { after: 0.9, say: ['Chip finished', made % 2 ? 'Cluster chip' : 'Learning chip'] };
      },
      draw(g, mouse, going, since) {
        soil(g);
        at(g, 'research-lab', W / 2, 60);
        if (going !== null)
          bar(g, W / 2 - 16, 36, 32, going);
        else if (made)
          at(g, made % 2 ? 'cluster' : 'learning', W / 2, 24 + Math.max(0, 0.3 - since) * 60);
        else if (mouse)
          outline(g, W / 2 - 17, 43, 34, 34, CYAN);
      },
    };
  } },
  slot: { hint: 'Click to unlock the next chip slot', make() {
    let open = 1;
    return {
      click() {
        if (open === 3)
          open = 0;
        return { after: 0.9, say: ['Chip slot unlocked', 'Ready for a chip'], then: () => open++ };
      },
      draw(g, mouse, going, since) {
        soil(g);
        for (let i = 0; i < 3; i++) {
          const x = 32 + i * 48;
          g.fillStyle = '#141a24';
          g.fillRect(x - 18, 30, 36, 36);
          outline(g, x - 18, 30, 36, 36, i < open ? (i === open - 1 && since < 0.5 ? '#ffffff' : CYAN) : '#3a4656');
          if (i === 0 && open > 0)
            at(g, 'cluster', x, 48);
          if (i === open && going !== null)
            pie(g, x, 48, 11, going, CYAN);
          else if (i >= open) {
            g.fillStyle = '#6a7682';
            g.fillRect(x - 5, 47, 10, 8);
            outline(g, x - 3, 41, 6, 8, '#6a7682');
          }
        }
      },
    };
  } },
  orbiter: { hint: 'Click an upgrade to buy it', make() {
    const spots = [[80, 48], [38, 28], [122, 28], [38, 70], [122, 70]];
    const bought = new Set([0]);
    let last = -1;
    const over = ({ x, y }) => spots.findIndex(([a, b]) => Math.hypot(x - a, y - b) < 15);
    return {
      click(x, y) {
        const i = over({ x, y });
        if (bought.size === 5)
          bought.clear();
        if (i < 0 || bought.has(i))
          return null;
        bought.add((last = i));
        return { after: 0 };
      },
      draw(g, mouse, going, since) {
        g.fillStyle = '#05070c';
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = i % 5 ? '#3a4656' : '#a8b4c0';
          g.fillRect((i * 73) % W, (i * 41 + ((i * i) % 17)) % H, 1, 1);
        }
        const planet = g.createLinearGradient(0, 78, 0, H);
        planet.addColorStop(0, '#4a3038');
        planet.addColorStop(1, '#1a1016');
        g.fillStyle = planet;
        g.beginPath();
        g.arc(W / 2, 250, 170, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#3a4656';
        for (const [x, y] of spots.slice(1)) {
          g.beginPath();
          g.moveTo(...spots[0]);
          g.lineTo(x, y);
          g.stroke();
        }
        const near = mouse ? over(mouse) : -1;
        spots.forEach(([x, y], i) => {
          const ring = (r, colour) => {
            g.strokeStyle = colour;
            g.beginPath();
            g.arc(x, y, r, 0, Math.PI * 2);
            g.stroke();
          };
          g.fillStyle = '#141a24';
          g.beginPath();
          g.arc(x, y, 13, 0, Math.PI * 2);
          g.fill();
          ring(13, bought.has(i) ? CYAN : i === near ? '#ffffff' : '#3a4656');
          g.globalAlpha = bought.has(i) ? 1 : 0.5;
          at(g, `orbiter-${ORBITER[i]}`, x, y, 16);
          g.globalAlpha = 1;
          if (i === last && since < 0.6) {
            g.globalAlpha = 1 - since / 0.6;
            ring(13 + since * 24, CYAN);
            g.globalAlpha = 1;
          }
        });
      },
    };
  } },
  slime: { hint: 'Click to let the slime creep closer', make() {
    let from = 0.25, to = 0.25;
    return {
      click() {
        from = to >= 1 ? 0.1 : to;
        to = Math.min(1, from + 0.25);
        return { after: 0.8, say: ['Slime warning', `${Math.max(1, Math.round((1 - to) * 4))} tiles west of the Mine`], warn: true, then: () => (from = to) };
      },
      draw(g, mouse, going) {
        soil(g);
        const front = 112 * (from + (to - from) * (going ?? 0));
        // (The current slime, uncovered from its trunk outwards, a row at a time and unevenly.)
        for (let y = 0; y < H; y++) {
          const w = Math.round(front + 6 * Math.sin(y / 9) + 4 * Math.sin(y / 3.1 + 2));
          if (w > 0)
            g.drawImage(picture('slime-now'), 0, y, w, 1, 0, y, w, 1);
        }
        at(g, 'mine', 138, 48);
      },
    };
  } },
  weather: { hint: 'Click to send a heatwave or a cold snap', make() {
    let n = 0;
    return {
      click() {
        n++;
        return { after: 0.4, say: [`${n % 2 ? 'Heatwave' : 'Cold snap'} in 30s`, `2 buildings without ${n % 2 ? 'a Heat Shield' : 'insulation'}`], warn: true };
      },
      draw(g, mouse, going, since) {
        soil(g);
        ['solar-panel', 'water-generator', 'mine'].forEach((name, i) => at(g, name, 32 + i * 48, 54));
        if (n) {
          g.globalAlpha = 0.28 * (going ?? Math.max(0, 1 - Math.max(0, since - 2) / 1.5));
          g.fillStyle = n % 2 ? '#ff7020' : '#50a0ff';
          g.fillRect(0, 0, W, H);
          g.globalAlpha = 1;
        }
      },
    };
  } },
};

/** The window for one of the game's sounds. `sound()` is called at the moment the game would play it. */
export function scene(id, sound) {
  // (Some sounds have no small window: the button plays them.)
  if (!SCENES[id]) return '';
  const { hint, make } = SCENES[id];
  const state = make();
  const box = document.createElement('div');
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const toast = Object.assign(document.createElement('div'), { className: 'toast', hidden: true });
  const tip = Object.assign(document.createElement('div'), { className: 'scene-hint', textContent: hint });
  box.className = 'scene';
  canvas.setAttribute('aria-label', hint);
  box.append(canvas, toast, tip);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  let mouse = null, waiting = null, heard = -1e9, drawing = false, hide = 0;
  // Only drawn while something moves, so eight of these cost nothing while you read.
  function draw() {
    drawing = false;
    const now = performance.now();
    let going = waiting ? (now - waiting.from) / 1000 / waiting.after : null;
    if (going >= 1 && waiting) {
      finish(waiting);
      going = null;
    }
    const since = (now - heard) / 1000;
    g.clearRect(0, 0, W, H);
    state.draw(g, mouse, going, since);
    if (waiting || since < 4)
      redraw();
  }
  function redraw() {
    if (!drawing)
      requestAnimationFrame(draw);
    drawing = true;
  }
  function finish({ say, warn, then }) {
    waiting = null;
    heard = performance.now();
    then?.();
    sound();
    if (!say)
      return;
    toast.replaceChildren(Object.assign(document.createElement('strong'), { textContent: say[0] }), say[1]);
    toast.classList.toggle('warn', !!warn);
    toast.hidden = false;
    clearTimeout(hide);
    hide = setTimeout(() => (toast.hidden = true), 3500);
  }
  const spot = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: Math.min(W - 1, Math.max(0, ((e.clientX - r.left) / r.width) * W)), y: Math.min(H - 1, Math.max(0, ((e.clientY - r.top) / r.height) * H)) };
  };
  canvas.onpointermove = (e) => {
    mouse = e.pointerType === 'mouse' ? spot(e) : null;
    redraw();
  };
  canvas.onpointerleave = () => {
    mouse = null;
    redraw();
  };
  canvas.onclick = (e) => {
    if (waiting)
      return;
    const { x, y } = spot(e);
    const what = state.click(x, y);
    if (what?.after)
      waiting = { ...what, from: performance.now() };
    else if (what)
      finish(what);
    redraw();
  };
  for (const name of ['soil', 'research-lab', 'cluster', 'learning', 'slime-now', ...BUILDINGS, ...ORBITER.map((o) => `orbiter-${o}`)])
    picture(name).addEventListener('load', redraw);
  redraw();
  return box;
}
