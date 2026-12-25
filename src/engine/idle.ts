// Big pictures that are only needed now and then (an effect, another view): given back to the
// browser once they haven't been used for a while, and made again the next time they're needed.
// Saves memory on phones.

const users: { last: number; free: () => void }[] = [];

/** Registers how to free something; returns the function to call each time it's used. */
export function freeWhenIdle(free: () => void): () => void {
  const u = { last: -1, free };
  users.push(u);
  return () => {
    u.last = performance.now();
  };
}

/** Frees what hasn't been used for this many seconds. Call once a frame. */
export function freeIdle(seconds: number) {
  const now = performance.now();
  const limit = seconds * 1000;
  for (const u of users)
    if (u.last >= 0 && now - u.last > limit) {
      u.last = -1;
      u.free();
    }
}
