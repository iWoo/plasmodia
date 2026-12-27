// Where a game's saves are kept: this browser's storage (localStorage), or, for a game that mustn't
// leave a trace (a test game), only this page's memory: gone when the page closes or reloads.

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** (Like localStorage, each thing kept is a property of its own, so Object.keys lists them.) */
const inMemory = (): Kept =>
  Object.create({
    getItem(this: Record<string, string>, name: string) {
      return Object.keys(this).includes(name) ? this[name] : null;
    },
    setItem(this: Record<string, string>, name: string, text: string) {
      this[name] = text;
    },
    removeItem(this: Record<string, string>, name: string) {
      delete this[name];
    },
  });

let memory: Kept | null = null;

/** From now on, until the page closes, nothing goes into the browser's storage, and nothing already there is seen. Call it before anything loads. */
export function keepInMemory() {
  memory ??= inMemory();
}

export const storage = (): Kept => memory ?? localStorage;
