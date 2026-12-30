import { CANOPY, FENCES, LAWN } from "../country-format.mjs";
import type { CountryFile } from "../country.ts";
import type { Ground } from "../hills.ts";

/** A straight piece of something that stops people: a fence, a wall, or one side of a gate. */
type Piece = { ax: number; az: number; bx: number; bz: number; /** Half of how thick it is. */ half: number; tall: number; /** Whether nobody can see through it. */ solid: boolean };
type Spot = { x: number; y: number; z: number };
export type Barriers = ReturnType<typeof barriersOf>;

const CELL = 16;
/** A plant this many tenths of a meter tall is a hedge that stops people. Lower ones they step through. */
const HEDGE = 7;
/** The drawn outline of a hedge is rounded, so it stops people a little inside its square meters. */
const INSIDE = 0.1;
/** How far someone may be inside a hedge and still get out by themselves, in meters. */
const DEEP = 5;

/** Half as wide as a look between hedges has to be, in meters. */
const SIDE = 0.3;

/**
 * The hedges, fences, walls, gates and power poles of a place in the country, as they are drawn, for whoever walks or drives there.
 * `plants` gives how tall the plants are on a square meter, in tenths of a meter. `open` says where a street lies, which nothing here may close.
 */
export function barriersOf(file: Pick<CountryFile, "fences" | "gates" | "poles">, plants: (x: number, z: number) => number, ground: Ground, open: (x: number, z: number) => boolean = () => false) {
  const squares = new Map<number, Piece[]>(), square = (i: number, j: number) => (i + 32768) * 65536 + j + 32768;
  const put = (p: Piece) => {
    const pad = p.half + 0.01;
    for (let i = Math.floor((Math.min(p.ax, p.bx) - pad) / CELL); i <= Math.floor((Math.max(p.ax, p.bx) + pad) / CELL); i++) for (let j = Math.floor((Math.min(p.az, p.bz) - pad) / CELL); j <= Math.floor((Math.max(p.az, p.bz) + pad) / CELL); j++) {
      const k = square(i, j), l = squares.get(k);
      if (l) l.push(p); else squares.set(k, [p]);
    }
  };
  for (const [kind, h, x0, z0, x1, z1] of file.fences) {
    if (Math.hypot(x1 - x0, z1 - z0) < 4) continue;
    const wall = kind === FENCES.wall || kind === FENCES.wallGuess || kind === FENCES.railGuess;
    put({ ax: x0 / 10, az: z0 / 10, bx: x1 / 10, bz: z1 / 10, half: wall ? 0.13 : 0.03, tall: h / 10 + (kind === FENCES.railGuess ? 0.75 : 0.04), solid: wall && kind !== FENCES.railGuess });
  }
  for (const [kind, x, z, turn, w] of file.gates) {
    const t = (turn * Math.PI) / 180, dx = Math.cos(t), dz = Math.sin(t), on = (from: number, to: number, half: number, tall: number, solid: boolean) => put({ ax: x / 10 + dx * from, az: z / 10 + dz * from, bx: x / 10 + dx * to, bz: z / 10 + dz * to, half, tall, solid }), half = w / 20;
    // Two pillars with the closed gate between them, and the mailbox beside it.
    on(-half - 0.05, -half + 0.05, 0.17, 1.69, true); on(half - 0.05, half + 0.05, 0.17, 1.69, true); on(-half, half, 0.04, 1.43, kind !== 1); on(half + 0.4, half + 0.7, 0.12, 1.39, true);
  }
  for (let i = 0; i + 2 < file.poles.length; i += 3) { const x = file.poles[i] / 10, z = file.poles[i + 1] / 10; put({ ax: x, az: z, bx: x, bz: z, half: 0.15, tall: 7.6, solid: false }); }
  const hedge = (i: number, j: number) => { const v = plants(i + 0.5, j + 0.5); return v >= HEDGE && v > LAWN && v <= CANOPY && !open(i + 0.5, j + 0.5) ? v / 10 : 0; };
  /** Where a piece is nearest to a spot. */
  const near = (p: Piece, x: number, z: number) => { const dx = p.bx - p.ax, dz = p.bz - p.az, t = Math.max(0, Math.min(1, ((x - p.ax) * dx + (z - p.az) * dz) / (dx * dx + dz * dz || 1))); return [p.ax + dx * t, p.az + dz * t] as const; };
  const pieces = (x: number, z: number, r: number, each: (p: Piece) => void) => { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) squares.get(square(i, j))?.forEach(each); };

  return {
    /** Moves a round body out of anything it is in. Returns whether it touched something. */
    push(p: Spot, radius: number, tall: number) {
      let touched = false;
      for (let round = 0; round < 4; round++) {
        let moved = false;
        pieces(p.x, p.z, radius, (s) => {
          const [x, z] = near(s, p.x, p.z), dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz), room = radius + s.half;
          if (far >= room - 1e-6) return;
          const base = ground(x, z);
          if (p.y >= base + s.tall || p.y + tall < base || open(x, z)) return;
          if (far > 1e-6) { p.x = x + (dx / far) * room; p.z = z + (dz / far) * room; }
          else { const lx = s.bx - s.ax, lz = s.bz - s.az, long = Math.hypot(lx, lz); p.x = x + (long ? -lz / long : 1) * room; p.z = z + (long ? lx / long : 0) * room; }
          moved = true;
        });
        const i = Math.floor(p.x), j = Math.floor(p.z), high = (a: number, b: number) => { const h = hedge(a, b); return h && p.y < ground(a + 0.5, b + 0.5) + h ? h : 0; };
        if (high(i, j)) {
          // The nearest side without a hedge. In a thicket nobody is moved.
          let best = DEEP, bx = 0, bz = 0;
          for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let n = 1; n <= DEEP; n++) if (!high(i + sx * n, j + sz * n)) {
            const edge = sx ? (sx > 0 ? i + n - p.x : p.x - (i - n + 1)) : sz > 0 ? j + n - p.z : p.z - (j - n + 1), by = edge - INSIDE + radius;
            if (by > 0 && by < best) { best = by; bx = sx * by; bz = sz * by; }
            break;
          }
          if (bx || bz) { p.x += bx; p.z += bz; moved = true; }
        } else for (let a = Math.floor(p.x - radius); a <= Math.floor(p.x + radius); a++) for (let b = Math.floor(p.z - radius); b <= Math.floor(p.z + radius); b++) {
          if (!high(a, b)) continue;
          // Between two square meters of one hedge there is no gap.
          const x0 = a + (high(a - 1, b) ? 0 : INSIDE), x1 = a + 1 - (high(a + 1, b) ? 0 : INSIDE), z0 = b + (high(a, b - 1) ? 0 : INSIDE), z1 = b + 1 - (high(a, b + 1) ? 0 : INSIDE);
          const x = Math.max(x0, Math.min(x1, p.x)), z = Math.max(z0, Math.min(z1, p.z)), dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz);
          if (far >= radius - 1e-6 || far < 1e-6) continue;
          p.x = x + (dx / far) * radius; p.z = z + (dz / far) * radius; moved = true;
        }
        if (!moved) break;
        touched = true;
      }
      return touched;
    },
    /** How far a look goes before a hedge or a wall is in the way, in meters. */
    sight(from: Spot, way: Spot, far: number) {
      const flat = Math.hypot(way.x, way.z);
      let free = far;
      if (flat > 1e-6) pieces(from.x + (way.x * far) / 2, from.z + (way.z * far) / 2, (flat * far) / 2, (s) => {
        if (!s.solid) return;
        const ex = s.bx - s.ax, ez = s.bz - s.az, det = way.x * ez - way.z * ex;
        if (Math.abs(det) < 1e-9) return;
        const wx = s.ax - from.x, wz = s.az - from.z, k = (wx * ez - wz * ex) / det, along = (wx * way.z - wz * way.x) / det;
        if (k <= 0 || k >= free || along < 0 || along > 1) return;
        const x = from.x + way.x * k, z = from.z + way.z * k;
        if (from.y + way.y * k < ground(x, z) + s.tall && !open(x, z)) free = Math.max(0, k - s.half / flat);
      });
      for (let k = 0.2; k < free; k += 0.2) {
        // Leaves stick out of a hedge, so a look right along its edge meets them too. Beside the person themselves there is room.
        for (const side of k < 0.8 || flat < 1e-6 ? [0] : [0, -SIDE, SIDE]) {
          const x = from.x + way.x * k + (way.z / (flat || 1)) * side, z = from.z + way.z * k - (way.x / (flat || 1)) * side, h = hedge(Math.floor(x), Math.floor(z));
          if (h && from.y + way.y * k < ground(x, z) + h * 1.05) return k - 0.2;
        }
      }
      return free;
    },
    /** How tall the thing is that stands right in front of someone, in meters above their feet, or 0 for nothing. */
    ahead(p: Spot, turn: number, reach = 1.1) {
      const dx = Math.sin(turn), dz = Math.cos(turn);
      let tall = 0;
      for (let d = 0.2; d <= reach; d += 0.15) {
        const x = p.x + dx * d, z = p.z + dz * d, h = hedge(Math.floor(x), Math.floor(z));
        if (h) tall = Math.max(tall, ground(x, z) + h - p.y);
        pieces(x, z, 0.2, (s) => { const [a, b] = near(s, x, z); if (Math.hypot(a - x, b - z) < 0.2 + s.half && !open(a, b)) tall = Math.max(tall, ground(a, b) + s.tall - p.y); });
      }
      return tall;
    },
  };
}
