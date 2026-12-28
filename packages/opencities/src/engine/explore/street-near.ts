import type { Deck } from "../hills.ts";
import type { Sides } from "../road-facts.ts";

/** The spot beside the closest street, or for a car, in the lane for the way it faces. On a bridge it is on the road itself, with its height. */
export function streetNear(roads: number[][], decks: Deck[], px: number, pz: number, lane?: { left: boolean; facing: number }, walk?: number[][], sidewalk?: (i: number) => Sides | undefined) {
  let near = Infinity, best: { x: number; z: number; y?: number; along: number; far: number } | null = null;
  const look = ([width, ...l]: number[], step: 2 | 3, pedestrian = false, road = -1) => {
    for (let i = 0; i + 2 * step - 1 < l.length; i += step) {
      const ax = l[i] / 2, az = -l[i + 1] / 2, dx = l[i + step] / 2 - ax, dz = -l[i + step + 1] / 2 - az, long = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / long)), x = ax + dx * t, z = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (d >= near) continue;
      // On foot, prefer a nearby street with room to walk. Limit the detour
      // to one road width so an isolated road still gives a local arrival.
      const sides = !lane && road >= 0 ? sidewalk?.(road) : undefined;
      const rank = sides?.left === false && sides.right === false ? d + width : d;
      if (rank >= near) continue;
      near = rank;
      const side = sides?.right === false && sides.left !== false ? -1 : 1;
      // The other lane, for someone who faces the other way or drives on the left.
      const other = lane && Math.cos(Math.atan2(-dx, -dz) - lane.facing) < 0 !== lane.left ? -1 : 1, k = (pedestrian ? 0 : lane ? (other * width) / 4 : step === 2 ? side * (width / 2 + 1.6) : Math.max(0, width / 2 - 0.8)) / Math.sqrt(long);
      best = { x: x - dz * k, z: z + dx * k, y: step === 3 ? (l[i + 2] + (l[i + 5] - l[i + 2]) * t) / 2 : undefined, along: Math.atan2(-dx, -dz), far: d };
    }
  };
  for (let i = 0; i < roads.length; i++) look(roads[i], 2, false, i);
  if (!lane && walk) for (const path of walk) look(path, 2, true);
  for (const d of decks) if (d[0] >= (!lane && walk ? 2 : 4)) look(d, 3);
  return best as { x: number; z: number; y?: number; along: number; far: number } | null;
}
