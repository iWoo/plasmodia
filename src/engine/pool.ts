// Object reuse ("pooling") for things made and thrown away many times a second, like
// projectiles, enemies and effects. Making thousands of new objects and dropping them makes
// the browser stop now and then to clean up (a visible stutter). A pool keeps finished
// objects and hands them out again instead.
//
//   const shots = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0 }), (s) => { s.vx = s.vy = 0; });
//   const s = shots.take();   // reuse a finished one, or make one if none are free
//   ...
//   shots.give(s);            // finished: back in the pool (don't use it after this)
//   for (const s of shots.active) ...   // every object in use

export class Pool<T> {
  private free: T[] = [];
  /** Every object handed out and not given back yet. */
  readonly active = new Set<T>();

  private readonly make: () => T;
  private readonly reset: (thing: T) => void;

  /** `make`: a new object. `reset`: makes a used one like new before it's handed out again. */
  constructor(make: () => T, reset: (thing: T) => void = () => {}) {
    this.make = make;
    this.reset = reset;
  }

  /** A ready object (reused if one is free). */
  take(): T {
    const thing = this.free.pop() ?? this.make();
    this.active.add(thing);
    return thing;
  }

  /** Puts a finished object back. */
  give(thing: T) {
    if (!this.active.delete(thing)) return;
    this.reset(thing);
    this.free.push(thing);
  }

  /** Puts every object back (e.g. when a battle ends). */
  giveAll() {
    for (const thing of [...this.active]) this.give(thing);
  }

  /** Makes `count` objects ahead of time, so the first busy moments don't have to. */
  prepare(count: number) {
    for (let i = 0; i < count; i++) this.free.push(this.make());
  }
}
