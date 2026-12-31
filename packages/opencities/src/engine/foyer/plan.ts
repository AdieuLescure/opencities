/**
 * The round common room ("foyer") of the Lycée Val de Garonne in Marmande as numbers, apart from three.js so they can be tested.
 * Meters. The middle of the circle that its glass follows is at 0, 0. x runs along the school's own axis to the northeast, z to the southeast, and y up from the floor. So the glass and the yard are toward -z.
 *
 * It is a crescent along the glass, no deeper than 8 m, as one of its former pupils drew it over a picture of the roof. The rest of the low roof behind it covers other rooms.
 * Measured from outside, as in site/scripts/art/marmande-lycee.mjs: the glass, its panes, the doors and the red posts from a visitor's photo, and the two ends of the wall behind from IGN's laser scan of the roof.
 * No photo shows the inside. The round tables are what its pupils remember. Chairs, table tops, the ceiling and the green of the doors are those of the school's library and offices, from the photos on its website. The wall between those two ends, how the tables stand and what hangs on the walls are guesses.
 */
const D = Math.PI / 180;
export type Spot = { x: number; z: number };
/** A spot on a circle around the middle, by its angle from the northeast toward the yard. */
export const onRing = (r: number, a: number): Spot => ({ x: r * Math.cos(a), z: -r * Math.sin(a) });

/** The glass: how far from the middle, how high, and the rows of panes from the floor up. */
export const GLASS = { r: 18.2, high: 4.18, rows: [0.92, 1, 1.13, 1.13] };
/** The edge of the roof, which hangs out over the glass. */
export const EAVE = { r: 19.65, high: 4.3 };
export const CEILING = 4.2;
const PANE = 6.596 * D, FIRST = 30.15 * D;
/** Where one pane ends and the next begins. After 12 panes of 2.09 m come two pairs of doors. */
export const CUTS = [...Array.from({ length: 13 }, (_, i) => FIRST + PANE * i), 114.3 * D, 119.3 * D, 126.5 * D, 133.7 * D, 140.9 * D];
export const DOORS = [12, 13], DOOR_HIGH = 2.05;
/** The red posts, a little behind the glass. */
export const POSTS = Array.from({ length: 5 }, (_, i) => ({ ...onRing(17, FIRST + PANE * (1.75 + 3 * i)), r: 0.16 }));

/** The walls behind, from the end of the glass by the doors to its other end. */
const last = onRing(GLASS.r, CUTS[CUTS.length - 1]), first = onRing(GLASS.r, CUTS[0]);
export const WALLS: Spot[] = [last, { x: -14.39, z: -11.64 }, { x: -9.71, z: -11.64 }, { x: 6.39, z: -9.14 }, { x: first.x, z: -9.14 }];
/** The long wall between its two corners, and which way it faces: toward the glass. */
export const BACK = (() => { const [a, b] = [WALLS[2], WALLS[3]], long = Math.hypot(b.x - a.x, b.z - a.z); return { a, b, x: (b.z - a.z) / long, z: (a.x - b.x) / long }; })();
/** The whole floor, as [east, north] like in `interiors`, where north is -z. */
export const OUTLINE: [number, number][] = [...WALLS.map((w): [number, number] => [w.x, -w.z]), ...CUTS.slice(0, -1).flatMap((a, i) => [0, 1, 2].map((k): [number, number] => { const p = onRing(GLASS.r, a + ((CUTS[i + 1] - a) * k) / 3); return [p.x, -p.z]; })).slice(1)].map(([e, n]) => [Math.round(e * 100) / 100, Math.round(n * 100) / 100]);

/** Where the round tables stand, about 2.9 m apart. The space inside the doors stays free. */
const AT: [number, number][] = [[-8.9, -13.15], [-6.05, -12.85], [-3.05, -15.4], [-0.65, -13.75], [1.45, -11.8], [3.55, -13.75], [4.6, -11.05], [6.4, -13.45], [7.45, -10.75], [9.4, -12.85], [11.35, -10.75]];
/** The avatars have short backs, so their tables are a little lower than real ones, and their chairs a little higher. */
export const TABLE = { r: 0.6, high: 0.69 }, CHAIR = { from: 0.86, high: 0.47, wide: 0.42 };
/** The one table that nobody sits at, near the glass. */
export const FREE: Spot = { x: 1.45, z: -15.7 };
/** The chair that whoever plays takes: with the yard behind them and the room in front. */
export const MINE = { x: FREE.x, z: FREE.z - CHAIR.from, turn: 0 };

export type Chair = Spot & { /** Where whoever sits there faces. */ turn: number; table: number; taken: boolean };
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Every chair, with whether somebody sits on it. Always the same ones. */
export const CHAIRS: Chair[] = (() => {
  const random = chance(47), all: Chair[] = [];
  AT.forEach(([x, z], table) => {
    const seats = random() < 0.55 ? 5 : 4, gone = random() < 0.35 ? 1 : 0, begin = random() * 6.28;
    for (let i = 0; i < seats; i++) { const a = begin + (i / seats) * Math.PI * 2 + (random() - 0.5) * 0.16, taken = i >= gone, from = CHAIR.from + (taken ? (random() - 0.5) * 0.06 : (random() - 0.3) * 0.2); all.push({ x: x + Math.sin(a) * from, z: z + Math.cos(a) * from, turn: a + Math.PI + (taken ? 0 : (random() - 0.5) * 0.7), table, taken }); }
  });
  for (let i = 0; i < 4; i++) { const a = Math.PI + (i * Math.PI) / 2; all.push({ x: FREE.x + Math.sin(a) * CHAIR.from, z: FREE.z + Math.cos(a) * CHAIR.from, turn: a + Math.PI, table: -1, taken: false }); }
  return all;
})();
export const TABLES: Spot[] = [...AT.map(([x, z]) => ({ x, z })), FREE];

/** People who stand and talk: a few by the wall, and two at the end near the doors. */
export const STANDING: (Spot & { turn: number; group: number })[] = [[-3.35, -12.15, 0.95, 0], [-2.65, -11.5, -2.5, 0], [-2.35, -12.4, -1.25, 0], [-11.2, -13.35, 0.4, 1], [-10.75, -12.45, -2.75, 1]].map(([x, z, turn, group]) => ({ x, z, turn, group }));

/** What people walk around, as [east, north, radius] like in `interiors`. */
export const ROUND: [number, number, number][] = [
  ...POSTS.map((p): [number, number, number] => [p.x, -p.z, p.r]),
  ...AT.map(([x, z]): [number, number, number] => [x, -z, 1.02]),
  [FREE.x, -FREE.z, 0.95],
  ...STANDING.map((p): [number, number, number] => [p.x, -p.z, 0.24]),
].map(([e, n, r]) => [Math.round(e * 100) / 100, Math.round(n * 100) / 100, r]);

/** The doors people come in by, and which way they face then: into the room. */
const way = (CUTS[12] + CUTS[13]) / 2;
export const DOOR = onRing(GLASS.r, way), START = { ...onRing(16.7, way), turn: Math.atan2(4.6, 5.2) };
export const atWayOut = ({ x, z }: Spot) => Math.hypot(x - DOOR.x, z - DOOR.z) < 1.7;
/** Whether someone is close enough to the free table to sit down. */
export const atTable = ({ x, z }: Spot) => Math.hypot(x - FREE.x, z - FREE.z) < 1.75;

/** Whether a spot is on the floor, at least so far from the walls and the glass. */
export function within({ x, z }: Spot, off = 0) {
  if (Math.hypot(x, z) > GLASS.r - off) return false;
  if (x > BACK.b.x) return z < BACK.b.z - off;
  if (x < BACK.a.x) return z < BACK.a.z - off && Math.atan2(-z, x) < CUTS[CUTS.length - 1];
  return (x - BACK.a.x) * BACK.x + (z - BACK.a.z) * BACK.z > off;
}
/** Whether a camera can be somewhere without looking out of a wall or into somebody. */
export function open({ x, y, z }: { x: number; y: number; z: number }) {
  if (y < 0.14 || y > CEILING - 0.2 || !within({ x, z }, 0.2)) return false;
  if (POSTS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.12)) return false;
  return y > 1.5 || !TABLES.some((t) => Math.hypot(x - t.x, z - t.z) < (t === FREE ? 0.7 : 1.15) && (t !== FREE || y < TABLE.high + 0.15));
}
/** How far a camera can move back from what it looks at. `back` is one meter long. */
export function freeFar(aim: { x: number; y: number; z: number }, back: { x: number; y: number; z: number }, far: number) {
  for (let d = 0.3; ; d = Math.min(far, d + 0.08)) {
    if (!open({ x: aim.x + back.x * d, y: aim.y + back.y * d, z: aim.z + back.z * d })) return Math.max(0.3, d - 0.08);
    if (d >= far) return far;
  }
}

/** Where the picture of the yard is taken from: just outside the glass, beyond the edge of the roof. On Earth it is `LOOKOUT.at`. */
export const LOOKOUT = { ...onRing(20.6, 86 * D), y: 1.6 };
/** How far the school's axis is turned from the map's east toward north, in radians. */
export const TURN = 52.158 * D;
/** A way in the room as a way on the map: east, up, south. */
export const toMap = (x: number, z: number): [east: number, south: number] => [x * Math.cos(TURN) + z * Math.sin(TURN), -x * Math.sin(TURN) + z * Math.cos(TURN)];
