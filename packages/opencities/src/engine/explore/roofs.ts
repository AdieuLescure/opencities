import type * as THREE from "three";
import type { Solid } from "../pick.ts";

/** Below this share of its size a triangle's slope counts as a wall, which nobody stands on. */
const WALL = 0.02;
/** The corners of every triangle of a shape that isn't a wall. Taken while the shape is made, because the graphics chip gets it next and making it again takes up to a tenth of a second. */
export function roofCorners(g: THREE.BufferGeometry) {
  const at = g.getAttribute("position").array, order = g.index!.array, out = new Float32Array(order.length * 3);
  let n = 0;
  for (let i = 0; i + 2 < order.length; i += 3) {
    const a = order[i] * 3, b = order[i + 1] * 3, c = order[i + 2] * 3, ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.abs(ny) <= WALL * Math.hypot(nx, ny, nz)) continue;
    for (const k of [a, b, c]) { out[n++] = at[k]; out[n++] = at[k + 1]; out[n++] = at[k + 2]; }
  }
  return out.slice(0, n);
}

const CELL = 24;
/** Lift housings and roof tips may stand this much above a building's recorded height, in meters. */
const EXTRA = 6;

/** The roofs exactly as they are drawn, so people stand on a slope or a flat roof and never inside it. Takes lists of triangle corners: x, up, z. */
export function roofsOf(lists: ArrayLike<number>[]) {
  const cells = new Map<number, number[]>(), key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  lists.forEach((p, n) => {
    for (let k = 0; k + 8 < p.length; k += 9) {
      const ux = p[k + 3] - p[k], uy = p[k + 4] - p[k + 1], uz = p[k + 5] - p[k + 2], vx = p[k + 6] - p[k], vy = p[k + 7] - p[k + 1], vz = p[k + 8] - p[k + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      // Walls.
      if (Math.abs(ny) <= WALL * Math.hypot(nx, ny, nz)) continue;
      const i1 = Math.floor(Math.max(p[k], p[k + 3], p[k + 6]) / CELL), j1 = Math.floor(Math.max(p[k + 2], p[k + 5], p[k + 8]) / CELL);
      for (let i = Math.floor(Math.min(p[k], p[k + 3], p[k + 6]) / CELL); i <= i1; i++) for (let j = Math.floor(Math.min(p[k + 2], p[k + 5], p[k + 8]) / CELL); j <= j1; j++) {
        const at = key(i, j), l = cells.get(at);
        if (l) l.push(n, k); else cells.set(at, [n, k]);
      }
    }
  });
  /** How high a building's roof is drawn at a spot, or minus infinity where nothing is. */
  return (s: Solid, x: number, z: number) => {
    const l = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
    let up = -Infinity;
    for (let i = 0; i < l.length; i += 2) {
      const p = lists[l[i]], k = l[i + 1], ax = p[k], az = p[k + 2], bx = p[k + 3] - ax, bz = p[k + 5] - az, cx = p[k + 6] - ax, cz = p[k + 8] - az, det = bx * cz - cx * bz;
      const u = ((x - ax) * cz - cx * (z - az)) / det, v = (bx * (z - az) - (x - ax) * bz) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y = p[k + 1] + (p[k + 4] - p[k + 1]) * u + (p[k + 7] - p[k + 1]) * v;
      if (y > up && y > s.low && y <= s.high + EXTRA) up = y;
    }
    return up;
  };
}

/** A piece of the city: how far it reaches, and the triangle corners of its roofs. */
export type Piece = { x0: number; z0: number; x1: number; z1: number; corners: () => ArrayLike<number> };
/** How many pieces are remembered around a person, besides those at the spot itself. */
const KEPT = 12;

/** How high a building's roof is at a spot, or its recorded height where nothing is drawn. Only looks at the pieces around that spot, so a whole city is never held at once. */
export function roofsNear(pieces: Piece[]) {
  const made = new Map<Piece, ReturnType<typeof roofsOf>>();
  return (s: Solid, x: number, z: number) => {
    let up = -Infinity, here = 0;
    for (const p of pieces) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const roof = made.get(p) ?? roofsOf([p.corners()]);
      // The latest goes last, so the first is the one nobody has needed for longest.
      made.delete(p);
      made.set(p, roof);
      up = Math.max(up, roof(s, x, z));
      here++;
    }
    // A busy square can have more than this many on one spot. Forgetting some of those would make them all again at every step.
    while (made.size > KEPT + here) made.delete(made.keys().next().value!);
    return up === -Infinity && !s.rough ? s.high : up;
  };
}
