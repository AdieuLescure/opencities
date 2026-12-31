import { type Moving, ticksOf } from "./ticks.ts";

/** How fast a person walks, trots and runs, in meters per second. */
export const PACES = { walk: 1.96, trot: 3.92, run: 6.3 };
/** How quickly someone gets going, speeds up from a walk, eases off to a slower pace, and stops, in meters per second, every second. */
const START = 4.8, FASTER = 3.7, EASE = 3.8, STOP = 6.4;
/** How quickly someone brakes for a sharp turn. */
const CORNER = 7;
/** How quickly that push itself builds up and fades, in meters per second, every second, every second. */
const JERK = 48;
/** Holding the key to hurry starts with a trot, and turns into a run after this many seconds. */
const WARM = 0.8;
/** How fast someone can turn around standing, walking, trotting and running, in radians per second, and how quickly a turn builds up. While a foot is down the body turns over it, so faster turns than these would twist or cross the legs. */
const TURNS = [[0, 4.6], [PACES.walk, 3.3], [PACES.trot, 2.4], [PACES.run, 1.6]] as const, TWIST = 28;
/** How high someone jumps from the ground, in meters, and the tallest thing they can climb over with their hands. */
export const HOP = 0.55, VAULT = 1.55;

export type Asked = { /** Which way, in radians as for `turn`, or null to stand still. */ way: number | null; /** How far a thumb stick is pushed, up to 1. Keys give 1. */ lean: number; /** Whether a stick asks, which chooses the pace by itself. */ stick: boolean; hurry: boolean; air: boolean; /** How much the ground rises or falls ahead, as a share of the way: 0.5 on stairs. */ steep?: number; /** Goes at just this speed, in meters per second, whatever the stick says. */ pace?: number };
/** How someone moves right now: the steps and the body follow from this. */
export type Going = { /** Meters per second, and the speed they are changing to. */ speed: number; aim: number; /** How quickly the speed changes, up or down, in meters per second, every second. */ pull: number; /** How fast they turn, in radians per second, and how far they still have to turn. */ turning: number; off: number; /** How fast the way they want to go turns by itself, as when the camera moves along. */ drift?: number; /** How steep the ground is. */ steep?: number; /** For players on a court: how far the way they go is off the way they face, in radians. */ way?: number };
/** The speed someone asks for. */
export const paceOf = ({ way, lean, stick, hurry, pace }: Asked, /** How long they have been in a hurry. */ warm: number) =>
  way === null ? 0 : pace !== undefined ? pace : stick ? (lean < 0.6 ? PACES.walk * Math.max(0.5, lean / 0.6) : lean < 0.92 ? PACES.trot : PACES.run) : hurry ? (warm < WARM ? PACES.trot : PACES.run) : PACES.walk;

const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), hold = (v: number, most: number) => Math.max(-most, Math.min(most, v));
/** How fast someone turns at a speed, at most. */
export const twistAt = (speed: number) => { for (let i = 1; i < TURNS.length; i++) if (speed < TURNS[i][0]) { const [a, x] = TURNS[i - 1], [b, y] = TURNS[i]; return x + ((y - x) * (speed - a)) / (b - a); } return TURNS[TURNS.length - 1][1]; };

/** How quickly someone turns toward where they want to go, for every radian that is left. */
export const TOWARD = 7;
/**
 * How a person on foot moves. They have weight: speed builds up and fades, a turn takes a moment, and the faster they go the wider it gets. Whoever turns right around while running brakes first.
 * They always go where they face, so their feet never have to slide. Along a wall they turn with it, and in front of one they stop. `push` moves a spot out of what it is in, and says whether it had to.
 */
export function gaitOf(push: (p: Moving) => boolean) {
  const run = ticksOf();
  let speed = 0, pull = 0, steep = 0, turning = 0, way = 0, aim = 0, off = 0, drift = 0, wanted: number | null = null, warm = 0, /** How fast they really get ahead. */ got = 0;
  /** The wall they last touched, as the way out of it, and how long they still remember it. */
  let nx = 0, nz = 0, touch = 0;
  return {
    get speed() { return Math.min(speed, got + 0.05); },
    /** Which way they move. */
    get way() { return way; },
    get going(): Going { return { speed: Math.min(speed, got + 0.05), aim, pull, turning, off, drift, steep }; },
    set(to: number, facing: number) { speed = got = to; way = facing; pull = turning = off = drift = 0; wanted = null; },
    step(at: Moving, dt: number, asked: Asked) {
      warm = asked.hurry && asked.way !== null ? warm + dt : 0;
      steep += (Math.min(0.7, Math.abs(asked.steep ?? 0)) - steep) * (1 - Math.exp(-dt * 6));
      run(at, dt, (p, t) => {
        // Stairs and steep streets are slower for everybody.
        let to = paceOf(asked, warm) / (1 + 1.7 * Math.max(0, steep - 0.1)), want = asked.way;
        touch = Math.max(0, touch - t);
        if (want !== null && touch) {
          const x = Math.sin(want), z = Math.cos(want), into = x * nx + z * nz;
          if (into < 0) { const ax = x - into * nx, az = z - into * nz, along = Math.hypot(ax, az); if (along < 0.12) { to = 0; want = null; } else { to *= Math.max(0.45, along); want = Math.atan2(ax / along - nx * 0.05, az / along - nz * 0.05); } }
        }
        off = want === null ? 0 : near(want - p.turn);
        // A camera that turns along changes the way a little at a time. Another key changes it at once, and that says nothing about later.
        const moved = want === null || wanted === null ? 0 : near(want - wanted);
        drift += ((Math.abs(moved) < 0.12 ? hold(moved / t, 4) : 0) - drift) * (1 - Math.exp(-t * 8)); wanted = want;
        // Nobody turns right around at a run. They brake, turn, and get going again.
        if (Math.abs(off) > 0.5) to = Math.min(to, Math.abs(off) > 1.9 ? 1.1 : 5 - Math.abs(off) * 1.75);
        // What holds them up slows them down.
        if (touch) to = Math.min(to, got + 0.5);
        aim = to;
        if (!asked.air) {
          const most = to > speed ? (speed < PACES.walk ? START : FASTER) : asked.way === null ? STOP : Math.abs(off) > 0.5 ? CORNER : EASE, pulls = Math.max(-most, Math.min(most, (to - speed) * 9));
          pull += hold(pulls - pull, JERK * t);
          speed = Math.max(0, speed + pull * t);
          if (to === 0 && speed < 0.04) speed = pull = 0;
        } else pull = 0;
        const twist = want === null ? 0 : hold(off * TOWARD + drift, twistAt(speed) * (asked.air ? 0.35 : 1));
        turning += hold(twist - turning, TWIST * t);
        p.turn = way = p.turn + turning * t;
        const x = p.x, z = p.z;
        p.x += Math.sin(way) * speed * t; p.z += Math.cos(way) * speed * t;
        const wx = p.x, wz = p.z;
        if (push(p)) { const far = Math.hypot(p.x - wx, p.z - wz); if (far > 1e-7) { nx = (p.x - wx) / far; nz = (p.z - wz) / far; touch = 0.25; } }
        const real = Math.hypot(p.x - x, p.z - z) / t;
        got += (real - got) * Math.min(1, t * 25);
        if (real < speed) speed = Math.max(real, speed - 30 * t);
      });
    },
  };
}
