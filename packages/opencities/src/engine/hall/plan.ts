/**
 * The inside of the Jacques Ladévèze sports hall in Marmande as numbers, apart from three.js so they can be tested.
 * Meters, with x along the hall toward the entrance (northeast), z toward the garden (southeast), and y up from the parquet. The middle of the hall is at 0, 0.
 *
 * Measured from outside in IGN's laser scan, as in site/scripts/art/marmande-ladeveze.mjs: its length, width and slope, 16 bays, the windows and the fire exits.
 * Read from photos of the inside: trusses, lamps, the duct, both end walls, colors, and where the court lies between the walls. The stands are a guess: the national register counts 120 seats,
 * no photo shows them, and three rows of 40 fit the wide side exactly.
 */
export const BAY = 2.765, HALF = { x: 8 * BAY, z: 12.35 }, RIDGE = 10.8, SLOPE = 0.338;
/** The line between two bays, from 0 at the end toward Rue du Stade to 16 at the entrance. */
export const axis = (j: number) => -HALF.x + BAY * j;
export const middleOf = (bay: number) => axis(bay) + BAY / 2;
export const ceilingOver = (z: number) => RIDGE - SLOPE * Math.abs(z);
/** The windows, in every bay but the first. */
export const WINDOW = { first: 1, last: 15, pier: 0.7, sill: 2.27, head: 5.65, deep: 0.22 };
/** Bays with a white fire exit, on each side. */
export const EXITS = { alley: [6, 12], garden: [6, 12] }, EXIT = { half: 0.58, high: 2.12 };
/** The lines between bays with a truss over them, how high its lowest bar is, and how far it reaches. */
export const TRUSSES = [2, 4, 6, 8, 10, 12, 14], CHORD = 6.6, CHORD_END = 10.6;
/** Rows of lamps under the ceiling, and the round duct under each end of it. */
export const LAMPS = [-8.2, -3, 3, 8.2], DUCT = { y: 7.55, r: 0.29, from: -9.3, to: 10.3, off: 0.62 };

/** A handball court by the rules: 40 by 20 m. It lies closer to the garden. */
export const COURT = { x: 20, z: 10, middle: 1.1, goal: 1.5, post: 0.08, high: 2, area: 6, free: 9, seven: 7, four: 4, change: 4.5 };
/** What is behind the entrance wall: the way in from the lobby, and the store. Both are pairs of blue doors that stand open. */
export const WAYS = { lobby: { from: -11.9, to: -8.55, high: 2.44 }, store: { from: 9.4, to: 12.15, high: 2.44 } }, LOBBY = 3.4;

/** Three rows of 40 seats along the alley, with a gap at the fire exit. */
export const ROWS = 3, SEAT = 0.5, ROW = { deep: 0.75, high: 0.4, back: 0.06 };
export const STANDS = [{ from: -13.35, seats: 16 }, { from: -2.95, seats: 24 }].map((b) => ({ ...b, to: b.from + b.seats * SEAT }));
export const STAND_FRONT = -HALF.z + ROW.back + ROWS * ROW.deep;
/** Where people sit: the seat's middle, which row it is in from the front, and how high it is. */
export const seats = () => STANDS.flatMap((b, block) => Array.from({ length: ROWS * b.seats }, (_, i) => { const row = Math.floor(i / b.seats); return { block, row, x: b.from + SEAT * ((i % b.seats) + 0.5), z: STAND_FRONT - ROW.deep * row - 0.5, y: ROW.high * (row + 1) }; }));

/** Benches of the two teams and the table between them, on the narrow side. */
export const BENCHES = [{ from: -9.4, to: -5.6 }, { from: 5.6, to: 9.4 }, { from: -17.8, to: -14.6 }], BENCH = { z: HALF.z - 0.32, deep: 0.34, high: 0.45 }, TABLE = { from: -1.1, to: 1.1, z: HALF.z - 0.55, deep: 0.5, high: 0.74 };

/** Something solid on the floor, seen from above. */
type Block = { x0: number; x1: number; z0: number; z1: number; high: number };
export const blocks = (): Block[] => [
  ...STANDS.map((b) => ({ x0: b.from - 0.08, x1: b.to + 0.08, z0: -HALF.z - 1, z1: STAND_FRONT + 0.08, high: 2 })),
  ...BENCHES.map((b) => ({ x0: b.from, x1: b.to, z0: BENCH.z - BENCH.deep / 2, z1: HALF.z + 1, high: BENCH.high })),
  { x0: TABLE.from, x1: TABLE.to, z0: TABLE.z - TABLE.deep / 2, z1: HALF.z + 1, high: TABLE.high },
  // The posts of the goals. Their nets give way.
  ...[-1, 1].flatMap((e) => [-1, 1].map((s) => { const x = e * (COURT.x + 0.0), z = COURT.middle + s * (COURT.goal + COURT.post / 2); return { x0: x - 0.04, x1: x + 0.04, z0: z - 0.04, z1: z + 0.04, high: 2 }; })),
];
const SOLID = blocks();

/** Moves someone of a given radius out of the walls and of what stands on the floor, so they slide along. Says whether it had to. Only the way to the lobby leads out. */
export function keepIn(p: { x: number; z: number }, radius: number) {
  let moved = false;
  const put = (x: number, z: number) => { if (Math.abs(p.x - x) + Math.abs(p.z - z) > 1e-9) moved = true; p.x = x; p.z = z; };
  for (let round = 0; round < 3; round++) {
    const { lobby } = WAYS, out = p.x > HALF.x - radius && p.z > lobby.from - 0.2 && p.z < lobby.to + 0.2;
    if (out) put(Math.min(p.x, HALF.x + LOBBY - radius), Math.max(lobby.from + 0.25 + radius, Math.min(lobby.to - 0.25 - radius, p.z)));
    else put(Math.max(-HALF.x + radius, Math.min(HALF.x - radius, p.x)), Math.max(-HALF.z + radius, Math.min(HALF.z - radius, p.z)));
    for (const b of SOLID) {
      const nx = Math.max(b.x0, Math.min(b.x1, p.x)), nz = Math.max(b.z0, Math.min(b.z1, p.z)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d > 1e-6) { put(nx + (dx / d) * radius, nz + (dz / d) * radius); continue; }
      // In the middle of it: out by the nearest side that isn't a wall.
      const ways: [number, number, number][] = [[p.x - b.x0, b.x0 - radius, p.z], [b.x1 - p.x, b.x1 + radius, p.z], [p.z - b.z0, p.x, b.z0 - radius], [b.z1 - p.z, p.x, b.z1 + radius]];
      const [, x, z] = ways.filter(([, , z]) => Math.abs(z) < HALF.z).sort((q, r) => q[0] - r[0])[0];
      put(x, z);
    }
  }
  return moved;
}

/** Where people arrive, in the doorway, and which way they face: into the hall. */
export const START = { x: HALF.x + 1.1, z: (WAYS.lobby.from + WAYS.lobby.to) / 2, turn: -Math.PI / 2 };
/** Whether someone stands at the doors that lead out. */
export const atWayOut = ({ x, z }: { x: number; z: number }) => x > HALF.x - 1.6 && z > WAYS.lobby.from - 0.6 && z < WAYS.lobby.to + 0.6;

/** Whether a camera can be somewhere without looking out of a wall, the ceiling or a stand. */
export function open({ x, y, z }: { x: number; y: number; z: number }) {
  const off = 0.16, { lobby } = WAYS;
  if (y < 0.14) return false;
  if (x > HALF.x - off) return x < HALF.x + LOBBY + 1.2 && z > lobby.from + (x < HALF.x + 0.3 ? 0.3 : -0.9) && z < lobby.to - (x < HALF.x + 0.3 ? 0.3 : -0.9) && y < (x < HALF.x + 0.3 ? lobby.high - 0.2 : 2.7);
  if (x < -HALF.x + off || Math.abs(z) > HALF.z - off || y > ceilingOver(z) - 0.25) return false;
  // Over the rows of the stands there is room again.
  return !STANDS.some((b) => x > b.from - 0.1 && x < b.to + 0.1 && z < STAND_FRONT + 0.1 && y < ROW.high * (Math.floor((STAND_FRONT - z) / ROW.deep) + 1) + 0.95);
}
/** How far a camera can move back from what it looks at. `back` is one meter long. */
export function freeFar(aim: { x: number; y: number; z: number }, back: { x: number; y: number; z: number }, far: number) {
  const step = 0.08;
  for (let d = 0.3; ; d = Math.min(far, d + step)) {
    if (!open({ x: aim.x + back.x * d, y: aim.y + back.y * d, z: aim.z + back.z * d })) return Math.max(0.3, d - step);
    if (d >= far) return far;
  }
}
