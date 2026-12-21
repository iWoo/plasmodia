// Connects input, rules, drawing and sound.

import { Assets } from '../engine/assets';
import { Input } from '../engine/input';
import { startLoop } from '../engine/loop';
import { clamp } from '../engine/math';
import { PixelRenderer } from '../engine/renderer';
import { Sounds } from '../engine/sound';
import { BUILDABLE, CONFIG, RESOURCES, RESOURCE_NAMES, type Amounts, type BuildingType, type Resource } from './config';
import { drawWorld, type Pointer } from './render';
import {
  buildCost, buildingAt, canAfford, canPlace, createWorld, defOf, outputOf, productionRates, tryBuild, tryUpgrade,
  updateWorld, upgradeCost, type Building,
} from './world';

/** One resource in a price, and whether the colony has enough of it. */
export interface PriceLine {
  resource: Resource;
  amount: number;
  enough: boolean;
}

/** What the React screen shows. */
export interface Hud {
  resources: { id: Resource; name: string; amount: number; rate: number }[];
  build: { type: BuildingType; name: string; key: number; price: PriceLine[]; affordable: boolean; active: boolean }[];
  selected: {
    name: string;
    tier: number;
    maxTier: number;
    hp: number;
    maxHp: number;
    status: Building['status'];
    /** Whole seconds left as overgrown or consumed. */
    statusLeft: number;
    output: { resource: Resource; amount: number }[];
    /** Null at the top tier. */
    upgrade: { price: PriceLine[]; affordable: boolean; nextOutput: { resource: Resource; amount: number }[] } | null;
  } | null;
  /** The mouse is over a slime tile (with no building on it). */
  hoverSlime: boolean;
  soundOn: boolean;
  /** Art or sound that failed to load. */
  problems: string[];
}

export class Game {
  private world = createWorld();
  private input: Input;
  private renderer: PixelRenderer;
  private canvas: HTMLCanvasElement;
  private stopLoop: () => void;
  private lastHud = '';
  private onResize = () => this.renderer.resize();
  private assets: Assets;
  private sounds: Sounds;
  private onHud: (hud: Hud) => void;

  /** Camera centre, in game pixels. Starts on the Command Module. */
  private camX = (CONFIG.map.size * CONFIG.map.tileSize) / 2;
  private camY = (CONFIG.map.size * CONFIG.map.tileSize) / 2;
  private zoomIndex = CONFIG.camera.startZoom;

  private placing: BuildingType | null = null;
  private selected: Building | null = null;
  /** Mouse is over the map itself (not over a menu or outside the window). */
  private mouseOnMap = false;
  /** The left button is held: where it went down, and whether it has moved enough to drag the map. */
  private press: { x: number; y: number; dragging: boolean } | null = null;
  /** Clicks (press and release without dragging) waiting to be handled: where they were, in CSS pixels on the canvas. */
  private clicks: { x: number; y: number }[] = [];
  private lastMouse = { x: 0, y: 0 };
  private cleanup: (() => void)[] = [];

  static async create(canvas: HTMLCanvasElement, onHud: (hud: Hud) => void) {
    const [assets, sounds] = await Promise.all([Assets.load(), Sounds.load(CONFIG.masterVolume)]);
    return new Game(canvas, assets, sounds, onHud);
  }

  private constructor(canvas: HTMLCanvasElement, assets: Assets, sounds: Sounds, onHud: (hud: Hud) => void) {
    this.canvas = canvas;
    this.assets = assets;
    this.sounds = sounds;
    this.onHud = onHud;
    this.input = new Input(canvas);
    this.renderer = new PixelRenderer(canvas);
    this.renderer.setZoom(CONFIG.camera.zoomSteps[this.zoomIndex], true);
    window.addEventListener('resize', this.onResize);
    const enter = () => (this.mouseOnMap = true);
    const leave = () => (this.mouseOnMap = false);
    canvas.addEventListener('mouseenter', enter);
    canvas.addEventListener('mousemove', enter);
    canvas.addEventListener('mouseleave', leave);
    canvas.addEventListener('mousedown', this.onDown);
    window.addEventListener('mousemove', this.onMove);
    window.addEventListener('mouseup', this.onUp);
    this.cleanup.push(() => {
      canvas.removeEventListener('mousedown', this.onDown);
      window.removeEventListener('mousemove', this.onMove);
      window.removeEventListener('mouseup', this.onUp);
      canvas.removeEventListener('mouseenter', enter);
      canvas.removeEventListener('mousemove', enter);
      canvas.removeEventListener('mouseleave', leave);
    });
    this.stopLoop = startLoop((dt) => this.update(dt), (dt) => this.render(dt));
  }

  // ---------- Called by the on-screen buttons ----------

  /** Pick a building to place (picking the same one again stops placing). */
  choose(type: BuildingType) {
    this.placing = this.placing === type ? null : type;
    if (this.placing) this.selected = null;
  }

  upgradeSelected() {
    if (this.selected) tryUpgrade(this.world, this.selected);
  }

  // ---------- Each game step ----------

  private update(dt: number) {
    const i = this.input;
    // Clicks first: they happened before any key handled in this same step.
    this.handleMouse();
    if (i.wasPressed('KeyM')) this.sounds.toggle();
    BUILDABLE.forEach((type, n) => {
      if (i.wasPressed(`Digit${n + 1}`)) this.choose(type);
    });
    if (i.wasPressed('Escape', 'MouseRight')) {
      if (this.placing) this.placing = null;
      else this.selected = null;
    }
    if (i.wasPressed('KeyU')) this.upgradeSelected();

    // Zoom with the mouse wheel, keeping the spot under the mouse in place.
    while (i.wasPressed('WheelUp')) this.zoom(1);
    while (i.wasPressed('WheelDown')) this.zoom(-1);

    // Scroll with the keyboard.
    const speed = CONFIG.camera.panSpeed * dt * this.worldPerCssPixel();
    this.camX += (Number(i.isDown('KeyD', 'ArrowRight')) - Number(i.isDown('KeyA', 'ArrowLeft'))) * speed;
    this.camY += (Number(i.isDown('KeyS', 'ArrowDown')) - Number(i.isDown('KeyW', 'ArrowUp'))) * speed;

    this.keepCameraOnMap();

    // While developing, holding F fast-forwards time (to test slow things like slime).
    const steps = import.meta.env.DEV && i.isDown('KeyF') ? CONFIG.devFastForward : 1;
    for (let n = 0; n < steps; n++) updateWorld(this.world, dt);
    // A destroyed building can't stay selected.
    if (this.selected && !this.world.buildings.includes(this.selected)) this.selected = null;
    for (const name of this.world.sounds) this.sounds.play(name);
    this.world.sounds.length = 0;
  }

  /** Dragging with the left button moves the map; a click without dragging builds or selects. */
  private handleMouse() {
    const i = this.input;
    const mouse = { x: i.mouseX, y: i.mouseY };
    if (this.press?.dragging) {
      const k = this.worldPerCssPixel();
      this.camX -= (mouse.x - this.lastMouse.x) * k;
      this.camY -= (mouse.y - this.lastMouse.y) * k;
    }
    this.lastMouse = mouse;
    for (const c of this.clicks) this.click(c);
    this.clicks.length = 0;
  }

  /** Mouse button events, noted the moment they happen (a quick click can fall between two game steps). */
  private onDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    this.press = { x: e.clientX, y: e.clientY, dragging: false };
    this.lastMouse = { x: this.input.mouseX, y: this.input.mouseY };
  };
  private onMove = (e: MouseEvent) => {
    const p = this.press;
    if (p && !p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) > CONFIG.camera.dragThreshold) p.dragging = true;
  };
  private onUp = (e: MouseEvent) => {
    if (e.button !== 0 || !this.press) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!this.press.dragging) this.clicks.push({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    this.press = null;
  };

  private click(at: { x: number; y: number }) {
    const tile = this.tileAt(at.x, at.y);
    if (!tile) return;
    if (this.placing) tryBuild(this.world, this.placing, tile.tx, tile.ty);
    else this.selected = buildingAt(this.world, tile.tx, tile.ty) ?? null;
  }

  private zoom(direction: number) {
    const steps = CONFIG.camera.zoomSteps;
    const next = clamp(this.zoomIndex + direction, 0, steps.length - 1);
    if (next === this.zoomIndex) return;
    const before = this.mouseWorld();
    this.zoomIndex = next;
    this.renderer.setZoom(steps[next], true);
    // Move the camera so the same spot stays under the mouse.
    const after = this.mouseWorld();
    this.camX += before.x - after.x;
    this.camY += before.y - after.y;
  }

  private keepCameraOnMap() {
    const size = CONFIG.map.size * CONFIG.map.tileSize;
    this.camX = clamp(this.camX, 0, size);
    this.camY = clamp(this.camY, 0, size);
  }

  /** Game pixels per CSS pixel at the current zoom. */
  private worldPerCssPixel() {
    const rect = this.canvas.getBoundingClientRect();
    return this.canvas.width / Math.max(1, rect.width) / this.renderer.scales.screen;
  }

  /** The game-pixel position at a point on the canvas (CSS pixels; by default where the mouse is). */
  private mouseWorld(cssX = this.input.mouseX, cssY = this.input.mouseY) {
    const rect = this.canvas.getBoundingClientRect();
    const k = this.worldPerCssPixel();
    return { x: this.camX + (cssX - rect.width / 2) * k, y: this.camY + (cssY - rect.height / 2) * k };
  }

  /** The tile under the mouse, or null when it's off the map or over a menu. */
  private hoveredTile() {
    return this.mouseOnMap ? this.tileAt(this.input.mouseX, this.input.mouseY) : null;
  }

  /** The tile at a point on the canvas (CSS pixels), or null when that's off the map. */
  private tileAt(cssX: number, cssY: number) {
    const m = this.mouseWorld(cssX, cssY);
    const tx = Math.floor(m.x / CONFIG.map.tileSize);
    const ty = Math.floor(m.y / CONFIG.map.tileSize);
    const size = CONFIG.map.size;
    return tx >= 0 && ty >= 0 && tx < size && ty < size ? { tx, ty } : null;
  }

  // ---------- Drawing and the on-screen text ----------

  private render(frameDt: number) {
    const w = this.world;
    this.renderer.camX = this.camX;
    this.renderer.camY = this.camY;
    const hover = this.press?.dragging ? null : this.hoveredTile();
    const pointer: Pointer = {
      hover,
      placing: this.placing,
      placeOk: !!hover && !!this.placing && canPlace(w, this.placing, hover.tx, hover.ty) && canAfford(w, buildCost(w, this.placing)),
      selected: this.selected,
    };
    drawWorld(this.renderer, this.assets, w, pointer, frameDt);

    const rates = productionRates(w);
    const price = (cost: Amounts): PriceLine[] =>
      RESOURCES.filter((r) => cost[r]).map((r) => ({ resource: r, amount: cost[r]!, enough: w.resources[r] >= cost[r]! }));
    const list = (a: Amounts) => RESOURCES.filter((r) => a[r]).map((r) => ({ resource: r, amount: round(a[r]!, 2) }));
    const s = this.selected;
    const up = s && upgradeCost(s);
    const hud: Hud = {
      // Rounded, so React only redraws when a shown number changes.
      resources: RESOURCES.map((r) => ({ id: r, name: RESOURCE_NAMES[r], amount: round(w.resources[r], 1), rate: round(rates[r], 2) })),
      build: BUILDABLE.map((type, n) => {
        const cost = buildCost(w, type);
        return { type, name: defOf(type).name, key: n + 1, price: price(cost), affordable: canAfford(w, cost), active: this.placing === type };
      }),
      selected: s && {
        name: defOf(s.type).name,
        tier: s.tier,
        maxTier: defOf(s.type).maxTier,
        hp: Math.ceil(s.hp),
        maxHp: defOf(s.type).hitPoints,
        status: s.status,
        statusLeft: Math.ceil(s.statusLeft),
        output: list(outputOf(s)),
        upgrade: up ? { price: price(up), affordable: canAfford(w, up), nextOutput: list(outputOf({ ...s, tier: s.tier + 1 })) } : null,
      },
      hoverSlime: !!hover && !!w.slime[hover.ty * CONFIG.map.size + hover.tx] && !buildingAt(w, hover.tx, hover.ty),
      soundOn: this.sounds.enabled,
      problems: [...this.assets.problems, ...this.sounds.problems],
    };
    // Only tell React when something it shows has changed.
    const key = JSON.stringify(hud);
    if (key !== this.lastHud) this.onHud(hud);
    this.lastHud = key;
  }

  destroy() {
    this.stopLoop();
    this.input.destroy();
    this.cleanup.forEach((fn) => fn());
    window.removeEventListener('resize', this.onResize);
  }
}

const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;
