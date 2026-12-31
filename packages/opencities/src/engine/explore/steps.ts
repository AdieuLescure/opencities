import type { Going } from "./gait.ts";
import { PACES, TOWARD, twistAt } from "./gait.ts";
import { RECORDED } from "./strides-data.ts";

/** The shape of a shoe, seen from the ankle as it stands flat: how high the ankle is, and how far behind and ahead of it the heel, the joint of the toes and the tip are, in meters. */
export type Shoe = { high: number; heel: number; toe: number; toeHigh: number; tip: number };
export type Foot = {
  /** Whether it stands on the ground. Then its spot never moves. */ down: boolean;
  /** Where the ground under the ankle is, and which way the shoe points. */ x: number; y: number; z: number; turn: number;
  /** How far the ground rises toward the toes, in radians. */ slope: number;
  /** How far the toes point up from the ground, how far they bend, both in radians, and where that leaves the ankle. */ pitch: number; bend: number; ax: number; ay: number; az: number;
  /** In the air: the way it has come, from 0 to 1, how much of the whole round that takes, and how it left the ground. */ way: number; part: number; from: { x: number; y: number; z: number; pitch: number; turn: number; bend: number }; settling: boolean;
  /** Where it is heading, and where it left the ground and will land as the body sees it: to the left and ahead, in meters. */ goal: { x: number; z: number; turn: number; left: number; ahead: number } | null; left: number; ahead: number; gone: number;
  /** How far it lands ahead of where it would, to stand on one stair, in meters. */ shift: number; room: number;
  /** How much higher it is held right now to clear a stair, in meters. */ clear: number;
  /** How much higher the ground gets on the way than a straight line, in meters, as over the edge of a stair. */ over: number;
  /** How much the leg is too short to reach it, in meters. */ strain: number;
  /** How much of its time on the ground it has used, from 0 to 1. */ used: number;
};
const GAITS = ["walk", "trot", "run"] as const;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const read = (list: number[], at: number) => { const k = Math.max(0, Math.min(1, at)) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(k)); return list[i] + (list[i + 1] - list[i]) * (k - i); };

/** How much of each recorded movement someone has at a speed. Between two of them the change is quick, because nobody goes half walking and half trotting for long. */
export function mixOf(speed: number) {
  const trot = smooth(2.25, 3.35, speed), run = smooth(4.2, 6, speed);
  return { walk: 1 - trot, trot: trot * (1 - run), run };
}
/** How far two steps take someone at a speed, in meters. Someone slow makes smaller steps, and fewer. */
export function strideAt(speed: number) {
  const { walk, trot, run } = RECORDED;
  if (speed < PACES.walk) return walk.stride * Math.sqrt(speed / PACES.walk);
  if (speed < PACES.trot) return walk.stride + ((trot.stride - walk.stride) * (speed - PACES.walk)) / (PACES.trot - PACES.walk);
  if (speed < PACES.run) return trot.stride + ((run.stride - trot.stride) * (speed - PACES.trot)) / (PACES.run - PACES.trot);
  return run.stride * (speed / PACES.run) ** 0.6;
}
/** The longest that two steps may take, in seconds. */
const LONGEST = 1.35;
/** A step to stand comfortably again takes this many seconds, and starts when a foot is this far from where it wants to be, in meters or in radians. */
const SETTLE = 0.34, FAR = 0.055, TWISTED = 0.3;

/** How far a foot that is down may point away from the body before it turns along, in radians. */
const PIVOT = 0.6;
/** How far the body may turn over one foot, in radians, and the most rounds of two steps a second. Whoever turns faster takes quicker steps. */
const OVER = 0.85, QUICKEST = 2.1;
/** How far a shoe may move back or ahead to find room on a stair, in meters. */
const SHIFTS = [0, -0.04, 0.04, -0.08, 0.08, -0.12, 0.12, -0.16, 0.16, 0.2];
/** How much of the recorded swing of the legs is left. The steps here are longer than the recorded ones, and the legs aren't. */
const SWING = { walk: 0.88, trot: 0.74, run: 0.6 };
/** A shoe that bends is this much thicker under the ball of the foot, in meters. */
const THICK = 0.011;

/** Where the ankle is over a shoe that rolls: over the heel while the toes point up, and over the joint of the toes once the heel comes up. Neither point slides. */
export function ankleOver(shoe: Shoe, f: { x: number; y: number; z: number; turn: number; slope: number }, pitch: number, out: { x: number; y: number; z: number }) {
  const px = pitch > 0 ? shoe.heel : shoe.toe, py = pitch > 0 ? 0 : shoe.toeHigh, c = Math.cos(pitch), s = Math.sin(pitch), z = -px, y = shoe.high - py;
  const ahead = px + z * c - y * s, up = py + z * s + y * c + (pitch < 0 ? THICK * Math.min(1, -pitch) : 0), sc = Math.cos(f.slope), ss = Math.sin(f.slope), on = ahead * sc - up * ss;
  out.x = f.x + Math.sin(f.turn) * on; out.z = f.z + Math.cos(f.turn) * on; out.y = f.y + ahead * ss + up * sc;
  return out;
}
/** How much further out a foot may be for someone who goes sideways, in meters. */
const aside = (g: Going) => (g.way ? Math.abs(Math.sin(g.way)) * Math.min(0.34, g.speed * 0.12) : 0);
/** How far the lowest part of a shoe hangs under the ankle. */
const hangs = (s: Shoe, pitch: number, bend: number) => {
  const y = (z: number, h: number, a: number) => z * Math.sin(a) + h * Math.cos(a), toe = y(s.toe, s.toeHigh - s.high, pitch);
  return -Math.min(y(s.heel, -s.high, pitch), y(s.toe, -s.high, pitch), toe + y(s.tip + 0.012 - s.toe, -s.toeHigh, pitch + bend));
};

/**
 * Plans every step of a person. A foot that is down keeps its spot in the city, exactly, until it leaves again. A foot in the air heads for where the body will need it, which it works out from the speed, the braking and the turn. So the steps always fit the way someone really gets ahead, and there is nothing that could slide.
 * How the shoes roll, how high they lift and how they travel comes from the recordings. `ground` gives the height of the ground.
 */
export function stepsOf(shoes: [Shoe, Shoe], /** Where the feet stand when someone rests: to the side, ahead, and turned out. */ rest: { wide: number; ahead: number; out: number }[]) {
  const feet = [0, 1].map((): Foot => ({ down: true, x: 0, y: 0, z: 0, turn: 0, slope: 0, pitch: 0, bend: 0, ax: 0, ay: 0, az: 0, way: 0, part: 0.5, from: { x: 0, y: 0, z: 0, pitch: 0, turn: 0, bend: 0 }, settling: false, goal: null, left: 0, ahead: 0, gone: 0, shift: 0, room: 0, clear: 0, over: -1, strain: 0, used: 0 })) as [Foot, Foot];
  let phase = 0, moving = false, rate = 0, duty = 0.56;
  const spot = { x: 0, y: 0, z: 0, turn: 0, slope: 0 }, end = { x: 0, y: 0, z: 0 };
  type Body = { x: number; y: number; z: number; turn: number };
  /** The ground at a spot for a whole shoe. A shoe never bridges a curb or two stairs: it moves a little so that all of it stands on one, and else it stands on what is higher. */
  const lay = (k: number, x: number, z: number, turn: number, body: Body, ground: (x: number, z: number) => number, /** How much of the way to that room to take now. */ part = 1) => {
    const at = (o: number) => { const y = ground(x + Math.sin(turn) * o, z + Math.cos(turn) * o); return Math.abs(y - body.y) > 0.45 ? body.y : y; }, s = shoes[k], long = s.tip * 0.7 - s.heel * 0.8, split = (a: number, b: number) => Math.abs(b - a) > long * 0.45, f = feet[k];
    let a = at(s.heel * 0.8 + f.room), b = at(s.tip * 0.7 + f.room);
    // Neither the tip nor the heel stands in a stair or in a curb. If there is no room for all of the shoe, one end stays out over the edge.
    const blocked = (b: number, o: number) => at(s.tip + 0.015 + o) - b > 0.05 || at(s.heel - 0.025 + o) - b > 0.05;
    if ((split(a, b) || blocked(b, f.room)) && (f.down || f.way < 0.9)) {
      let least = Infinity;
      for (const o of SHIFTS) { const c = at(s.heel * 0.8 + o), d = at(s.tip * 0.7 + o), cost = (blocked(d, o) ? 2 : 0) + (split(c, d) ? 1 : 0) + Math.abs(o); if (cost < least) { least = cost; f.room = o; a = c; b = d; } }
    }
    // It moves there bit by bit, so the leg doesn't jerk.
    f.shift += (f.room - f.shift) * Math.min(1, part);
    const step = split(a, b);
    x += Math.sin(turn) * f.shift; z += Math.cos(turn) * f.shift;
    Object.assign(spot, { x, z, turn, slope: step ? 0 : Math.atan2(b - a, long), y: step ? Math.max(a, b) : a + ((b - a) * -s.heel * 0.8) / long });
  };
  const then = { x: 0, z: 0, turn: 0, speed: 0 };
  /** Where the body will be after `t` seconds, if the one who moves it keeps asking for the same. It goes along a curve while it turns. */
  const go = (from: { x: number; z: number; turn: number; speed: number }, t: number, going: Going, left: { off: number; turning: number }) => {
    const n = Math.max(1, Math.ceil(t / 0.05)), d = t / n, way = going.way ?? 0, pull = Math.max(2, Math.abs(going.pull)), drift = going.drift ?? 0;
    Object.assign(then, from);
    for (let i = 0; i < n; i++) {
      then.speed += Math.max(-pull * d, Math.min(pull * d, going.aim - then.speed));
      const most = twistAt(then.speed), want = Math.max(-most, Math.min(most, left.off * TOWARD + drift));
      left.turning += (want - left.turning) * (1 - Math.exp(-d * 18)); left.off += (drift - left.turning) * d;
      then.turn += left.turning * d; then.x += Math.sin(then.turn + way) * then.speed * d; then.z += Math.cos(then.turn + way) * then.speed * d;
    }
    return then;
  };
  /** Where a foot should come down after `t` seconds: where it is right under its own hip halfway through the time that it stands there, also in a curve. */
  const land = (k: number, t: number, body: Body, going: Going, bank: number, ground: (x: number, z: number) => number, dt: number) => {
    const f = feet[k], side = k ? -1 : 1, left = { off: going.off, turning: going.turning }, a = { ...go({ x: body.x, z: body.z, turn: body.turn, speed: going.speed }, t, going, left) }, mix = mixOf(a.speed), calm = 1 - smooth(0.05, 1, a.speed), r = rest[k];
    let mid = 0, wide = 0, out = 0;
    for (const g of GAITS) { mid += RECORDED[g].mid * mix[g]; wide += RECORDED[g].wide * mix[g]; out += RECORDED[g].out * mix[g]; }
    const half = duty / Math.max(rate, 1 / LONGEST) / 2, w = left.turning, b = go(a, half, going, left), over = (a.speed * half * half * Math.abs(w)) / 2;
    // In a curve both feet come down closer to its middle than the body is. The outer one stays out by as much as it takes not to cross the other.
    wide = side * (wide + (side * w < 0 ? over * 0.9 : -Math.min(0.03, over * 0.3))) * (1 - calm) + r.wide * calm + bank; out = side * out * (1 - calm) + r.out * calm; mid = mid * (1 - calm) + r.ahead * calm;
    const sin = Math.sin(b.turn), cos = Math.cos(b.turn), x = b.x + sin * mid + cos * wide, z = b.z + cos * mid - sin * wide, by = 1 - Math.exp(-dt * 22);
    // Another key never makes a foot in the air jump.
    if (!f.goal) f.goal = { x, z, turn: b.turn + out, left: 0, ahead: 0 };
    else { f.goal.x += (x - f.goal.x) * by; f.goal.z += (z - f.goal.z) * by; f.goal.turn += near(b.turn + out - f.goal.turn) * by; }
    // Whatever the way changes to, a foot never lands across the other leg or far out to the side.
    const c = Math.cos(a.turn), s = Math.sin(a.turn), far = ((f.goal.x - a.x) * c - (f.goal.z - a.z) * s - bank) * side, more = Math.max(-0.02, Math.min(0.24 + aside(going), far)) - far;
    if (more) { f.goal.x += c * more * side; f.goal.z -= s * more * side; }
    lay(k, f.goal.x, f.goal.z, f.goal.turn, body, ground, f.way > 0.1 ? (2 * dt) / Math.max(dt, t) : 1);
    const dx = spot.x - a.x, dz = spot.z - a.z;
    f.goal.left = dx * c - dz * s; f.goal.ahead = dx * s + dz * c;
    return Math.hypot(a.x - body.x, a.z - body.z) * Math.cos(going.way ?? 0);
  };
  const lift = (f: Foot, part: number, body: Body, settling = false) => { const x = f.ax - body.x, z = f.az - body.z; f.left = x * Math.cos(body.turn) - z * Math.sin(body.turn); f.ahead = x * Math.sin(body.turn) + z * Math.cos(body.turn); f.down = false; f.way = 0; f.part = Math.max(0.12, part); f.settling = settling; f.over = -1; f.shift = f.room = f.clear = f.gone = 0; f.goal = null; Object.assign(f.from, { x: f.ax, y: f.ay, z: f.az, pitch: f.pitch, turn: f.turn, bend: f.bend }); };
  const put = (f: Foot) => { f.down = true; f.settling = false; Object.assign(f, spot); };
  /** How far along its own round a foot is: 0 as it lands. */
  const own = (k: number) => (phase + k * 0.5) % 1;
  return {
    feet, own,
    /** Told each time a foot comes down after a step, and which one. */
    struck: null as null | ((foot: number) => void),
    /** How much lower than the body's own ground the two feet stand, or will in a moment. It is 0 on a slope, and counts curbs and stairs. */
    low(body: Body) {
      const sin = Math.sin(body.turn), cos = Math.cos(body.turn);
      return feet.reduce((n, f) => n + (body.y + Math.tan(f.slope) * ((f.x - body.x) * sin + (f.z - body.z) * cos) - f.y) * (f.down ? 1 : smooth(0.1, 0.9, f.way)), 0) / 2;
    },
    get phase() { return phase; },
    get duty() { return duty; },
    get rate() { return rate; },
    /** Starts from wherever the ankles are. `hurry` says someone is already on the move, as after a jump. */
    start(ankles: { x: number; y: number; z: number }[], body: Body, ground: (x: number, z: number) => number, hurry: boolean) {
      const sin = Math.sin(body.turn), cos = Math.cos(body.turn), ahead = ankles.map((a) => (a.x - body.x) * sin + (a.z - body.z) * cos);
      feet.forEach((f, k) => { lay(k, ankles[k].x, ankles[k].z, body.turn + rest[k].out, body, ground); put(f); f.pitch = f.bend = 0; ankleOver(shoes[k], f, 0, end); f.ax = end.x; f.ay = end.y; f.az = end.z; });
      moving = hurry;
      if (hurry) { const front = ahead[0] > ahead[1] ? 0 : 1, f = feet[1 - front]; phase = front * 0.5; Object.assign(f, { ax: ankles[1 - front].x, ay: ankles[1 - front].y, az: ankles[1 - front].z }); lift(f, 0.5, body); }
    },
    /** One moment. `bank` moves the feet out to the side, in meters, for someone who leans into a turn. */
    step(dt: number, body: Body, going: Going, bank: number, ground: (x: number, z: number) => number) {
      const { speed, aim } = going, askew = Math.min(1, Math.abs(going.way ?? 0) / (Math.PI / 2)), out_ = aside(going), roll = 1 - 0.75 * askew, mix = mixOf(speed), moves = speed > 0.06 || aim > 0;
      const sin = Math.sin(body.turn), cos = Math.cos(body.turn);
      if (moves && !moving) {
        // The foot that is further behind goes first. One that is in the air already goes on.
        const back = feet.map((f) => (f.x - body.x) * sin + (f.z - body.z) * cos), air = feet.findIndex((f) => !f.down), first = air >= 0 ? air : back[0] < back[1] - 0.02 ? 0 : 1;
        moving = true;
        phase = (duty + (air >= 0 ? feet[air].way * (1 - duty) : 0) + 1 - first * 0.5) % 1;
        if (air >= 0) Object.assign(feet[air], { settling: false, part: 1 - duty });
      }
      duty = GAITS.reduce((n, g) => n + RECORDED[g].duty * mix[g], 0) + Math.max(0, PACES.walk - speed) * 0.045;
      if (moving) {
        rate = Math.max(1 / LONGEST, speed / Math.max(0.05, strideAt(speed) * (1 - 0.42 * askew)));
        // Stairs and steep streets take short steps.
        rate *= 1 + 0.9 * Math.max(0, (going.steep ?? 0) - 0.1);
        // Whoever brakes hard takes short, quick steps.
        if (aim < speed - 0.3) rate = Math.max(rate, Math.min(1.45, 0.8 + 0.21 * -going.pull));
        // The first steps are short and quick too.
        if (aim > speed + 0.3) rate = Math.max(rate, 1.35 * Math.min(1, aim / PACES.walk));
        // Nobody turns far over one foot.
        rate = Math.max(rate, Math.min(QUICKEST, (Math.abs(going.turning) * duty) / OVER));
        // To stop, whoever has a foot in the air sets it down first.
        if (!moves && feet.every((f) => f.down)) { moving = false; rate = 0; } else phase = (phase + rate * dt) % 1;
      }
      feet.forEach((f, k) => {
        const other = feet[1 - k];
        let p = own(k);
        // A foot that came down a moment early waits for its own round.
        if (f.down && moving && f.used === 0 && p > 0.9) p = 0;
        if (moving && f.down && p >= duty) lift(f, 1 - p, body);
        else if (moving && f.down && p < duty) {
          // A foot that is left too far behind, or under the other leg, or too far out, leaves early.
          const x = f.ax - body.x, z = f.az - body.z, out = (k ? -1 : 1) * (x * cos - z * sin - bank), behind = -(x * sin + z * cos), off = (askew > 0.6 ? Math.abs(behind) : behind) > 0.52 || ((out < -0.07 - out_ || out > 0.27 + out_) && speed > 0.5);
          if ((f.strain > 0.004 && f.pitch < -1.1) || (f.strain > 0.03 && !other.down && speed > 2.2 && p > duty * 0.4) || (f.strain > 0.02 && (other.down ? p > duty * 0.4 : duty < 0.5 && p > duty * 0.8)) || (off && (other.down ? p > duty * 0.35 : speed > 2.2 && p > duty * 0.5))) lift(f, 1 - p, body);
          else {
            // Someone who turns sharply spins on the ball of the foot. That spot stays where it is.
            const twist = near(f.turn - body.turn), more = Math.abs(twist) - PIVOT;
            if (more > 0) { const toe = shoes[k].toe, x = f.x + Math.sin(f.turn) * toe, z = f.z + Math.cos(f.turn) * toe; f.turn -= Math.sign(twist) * more; f.x = x - Math.sin(f.turn) * toe; f.z = z - Math.cos(f.turn) * toe; }
          }
        } else if (!moving && f.down && other.down) {
          const r = rest[k], x = body.x + sin * r.ahead + cos * r.wide, z = body.z + cos * r.ahead - sin * r.wide, o = rest[1 - k], far = Math.hypot(f.x - x, f.z - z), twist = Math.abs(near(f.turn - body.turn - r.out));
          const theirs = Math.hypot(other.x - body.x - sin * o.ahead - cos * o.wide, other.z - body.z - cos * o.ahead + sin * o.wide);
          if ((far > FAR || twist > TWISTED) && (far >= theirs || theirs < FAR)) lift(f, 0.5, body, true);
        }
        if (!f.down) {
          // A step has to end when the foot's own round starts again.
          if (f.settling) f.way = Math.min(1, f.way + dt / SETTLE); else f.way = Math.min(1, f.way + (rate * dt) / f.part);
          const w = f.way, lasts = f.settling ? (1 - w) * SETTLE : ((1 - w) * f.part) / Math.max(rate, 1 / LONGEST);
          const ahead_ = land(k, lasts, body, going, bank, ground, dt); f.gone += speed * Math.cos(going.way ?? 0) * dt;
          // What rises on the way is looked at again and again, because the spot where it lands moves while the body turns or slows down.
          if (w < 0.8) {
            const a = ground(f.from.x, f.from.z), dx = spot.x - f.from.x, dz = spot.z - f.from.z, far = Math.max(0.2, Math.hypot(dx, dz)), tip = shoes[k].tip; let over = 0;
            for (let i = 1; i < 5; i++) { const t = i / 5, on = Math.min(t + tip / far, 1 + (tip * 0.7) / far), y = ground(f.from.x + dx * on, f.from.z + dz * on); if (Math.abs(y - body.y) < 0.5) over = Math.max(over, y - a - (spot.y - a) * (spot.y > a ? smooth(0, 0.7, t) : t) - 0.05); }
            f.over = f.over < 0 ? over : f.over + (over - f.over) * (1 - Math.exp(-dt * 14));
          }
          let along = 0, high = 0, pitch = 0, lands = 0, leaves = 0;
          const m = f.settling ? { walk: 1, trot: 0, run: 0 } : mix, small = f.settling ? 0.3 : Math.max(0.3, Math.min(1, speed / 1.2)) * roll;
          for (const g of GAITS) if (m[g]) { const r = RECORDED[g]; along += (w + (read(r.along, w) - w) * (SWING[g] + (1 - SWING[g]) * smooth(0.6, 1, w))) * m[g]; high += read(r.lift, w) * m[g] * small; pitch += read(r.air, w) * m[g] * small; lands += r.down[0] * m[g] * small; leaves += r.air[0] * m[g] * small; }
          high += f.over * Math.sin(Math.PI * w) ** 0.6;
          ankleOver(shoes[k], spot, lands, end);
          const up = end.y > f.from.y - 0.02 ? smooth(0, 0.7, w) : smooth(0.35, 1, w);
          f.pitch = pitch + (f.from.pitch - leaves) * (1 - w) ** 2; f.bend = f.from.bend * (1 - smooth(0, 0.45, w)); f.slope = spot.slope;
          // Off the ground, the leg goes along with the hips: seen from the body it swings straight past the other one, also in a turn. As it leaves and as it lands it keeps to the ground.
          const hip = smooth(0, 0.3, w) * (1 - smooth(0.7, 1, w)), all = f.gone + ahead_, on = f.ahead + w * (f.goal!.ahead - f.ahead) + (along - w) * (all + f.goal!.ahead - f.ahead), side = f.left + (f.goal!.left - f.left) * smooth(0, 0.6, w);
          f.ax = (f.from.x + (end.x - f.from.x) * along) * (1 - hip) + (body.x + sin * on + cos * side) * hip; f.az = (f.from.z + (end.z - f.from.z) * along) * (1 - hip) + (body.z + cos * on - sin * side) * hip; f.turn = f.from.turn + near(spot.turn - f.from.turn) * smooth(0, 0.9, w);
          f.ay = f.from.y + (end.y - f.from.y) * up + high;
          // Neither the sole nor the tip of the shoe goes through anything on the way.
          // What rises beyond the spot where it lands doesn't count.
          const tip = shoes[k].tip + 0.05, whole = Math.hypot(spot.x - f.from.x, spot.z - f.from.z) + shoes[k].tip * 0.7, high_ = Math.max(...[0, tip].map((o) => { const y = ground(f.ax + Math.sin(f.turn) * o, f.az + Math.cos(f.turn) * o); return y > body.y + 0.45 ? -Infinity : o && (w > 0.7 || Math.hypot(f.ax + Math.sin(f.turn) * o - f.from.x, f.az + Math.cos(f.turn) * o - f.from.z) > whole) ? Math.min(y, spot.y) : y; }));
          f.clear += (Math.max(0, high_ + hangs(shoes[k], f.pitch + f.slope, f.bend) + 0.012 * Math.sin(Math.PI * w) - f.ay) - f.clear) * (1 - Math.exp(-dt * 80));
          f.ay += f.clear;
          f.x = f.ax; f.z = f.az; f.y = spot.y;
          if (w >= 1) { put(f); f.pitch = lands; f.used = 0; if (p > 0.9) p = 0; this.struck?.(k); }
        }
        if (f.down) {
          const u = f.used = moving ? Math.max(0, Math.min(1, p / duty)) : 0, small = Math.max(0.3, Math.min(1, speed / 1.2)) * roll;
          let pitch = 0;
          if (moving) for (const g of GAITS) if (mix[g]) pitch += read(RECORDED[g].down, u) * mix[g] * small;
          // Someone who comes to rest puts the whole shoe down.
          f.pitch = moving ? pitch : f.pitch * Math.exp(-dt * 14); f.bend = Math.max(0, -f.pitch);
          ankleOver(shoes[k], f, f.pitch, end); f.ax = end.x; f.ay = end.y; f.az = end.z;
        }
      });
      return feet;
    },
  };
}
