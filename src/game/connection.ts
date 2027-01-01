// Which buildings have a route to the Command Center: from building to building, each step within build range (the longer of the two
// buildings' ranges), any way round. The wires show one such route (wireRender.ts). What being cut off does: updateConnection in world.ts.

import { buildRadius, commandOf, defOf, tilesApart, type Building, type World } from './world';

/** Whether two buildings are near enough to pass the connection on. ra, rb: their ranges (buildRadius). */
export function linked(a: Building, ra: number, b: Building, rb: number): boolean {
  const da = defOf(a.type);
  const db = defOf(b.type);
  return tilesApart(a.tx, a.ty, da.tilesWide, da.tilesHigh, b.tx, b.ty, db.tilesWide, db.tilesHigh) <= Math.max(ra, rb);
}

/**
 * The finished buildings with a route to the Command Center (null: there's none). Any that stand pass it on, overgrown or switched
 * off too: only losing one breaks a route.
 */
export function connected(w: World): Set<Building> | null {
  const command = commandOf(w);
  if (!command) return null;
  const range = new Map(w.buildings.filter((b) => b.buildLeft <= 0).map((b) => [b, buildRadius(w, b)]));
  const found = new Set([command]);
  range.delete(command);
  // (A set takes in what's added to it while it's gone through.)
  for (const a of found) {
    const ra = buildRadius(w, a);
    for (const [b, rb] of range) {
      if (!linked(a, ra, b, rb)) continue;
      found.add(b);
      range.delete(b);
    }
  }
  return found;
}
