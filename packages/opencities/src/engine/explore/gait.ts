import { type Moving, ticksOf } from "./ticks.ts";

/** How fast a person walks, trots and runs, in meters per second. */
export const PACES = { walk: 1.5, trot: 3, run: 5.5 };
/** How quickly they get faster and slower, in meters per second, every second. In the air they hardly can. */
const FASTER = 4.5, SLOWER = 9, ALOFT = 1.2;
/** Holding the key to hurry starts with a trot, and turns into a run after this many seconds. */
const WARM = 1.1;
/** How high someone jumps from the ground, in meters, and the tallest thing they can climb over with their hands. */
export const HOP = 0.55, VAULT = 1.55;

export type Asked = { /** Which way, in radians as for `turn`, or null to stand still. */ way: number | null; /** How far a thumb stick is pushed, up to 1. Keys give 1. */ lean: number; /** Whether a stick asks, which chooses the pace by itself. */ stick: boolean; hurry: boolean; air: boolean };
/** The speed someone asks for. */
export const paceOf = ({ way, lean, stick, hurry }: Asked, /** How long they have been in a hurry. */ warm: number) =>
  way === null ? 0 : stick ? (lean < 0.6 ? PACES.walk * Math.max(0.5, lean / 0.6) : lean < 0.92 ? PACES.trot : PACES.run) : hurry ? (warm < WARM ? PACES.trot : PACES.run) : PACES.walk;

/** How a person on foot moves: they take a moment to get going and to stop, turn with their whole body, and slide along whatever they bump into. `push` moves a spot out of what it is in, and says whether it had to. */
export function gaitOf(push: (p: Moving) => boolean) {
  const run = ticksOf();
  let vx = 0, vz = 0, warm = 0;
  return {
    get speed() { return Math.hypot(vx, vz); },
    /** Which way they move, which is not always where they face. */
    get way() { return Math.atan2(vx, vz); },
    set(speed: number, way: number) { vx = Math.sin(way) * speed; vz = Math.cos(way) * speed; },
    step(at: Moving, dt: number, asked: Asked) {
      warm = asked.hurry && asked.way !== null ? warm + dt : 0;
      const to = paceOf(asked, warm), tx = asked.way === null ? 0 : Math.sin(asked.way) * to, tz = asked.way === null ? 0 : Math.cos(asked.way) * to;
      run(at, dt, (p, t) => {
        const dx = tx - vx, dz = tz - vz, off = Math.hypot(dx, dz), rate = asked.air ? ALOFT : to > Math.hypot(vx, vz) ? FASTER : SLOWER;
        // In the air nobody can stop.
        if (off > 1e-6 && !(asked.air && asked.way === null)) { const k = Math.min(1, (rate * t) / off); vx += dx * k; vz += dz * k; }
        if (asked.way !== null) p.turn += Math.atan2(Math.sin(asked.way - p.turn), Math.cos(asked.way - p.turn)) * (1 - Math.exp(-t * (asked.air ? 3 : 11)));
        const x = p.x, z = p.z;
        p.x += vx * t; p.z += vz * t;
        if (push(p)) {
          // Only what goes into the wall is lost.
          const nx = p.x - x - vx * t, nz = p.z - z - vz * t, far = Math.hypot(nx, nz), into = far > 1e-9 ? (vx * nx + vz * nz) / far : 0;
          if (into < 0) { vx -= (nx / far) * into; vz -= (nz / far) * into; }
        }
      });
    },
  };
}
