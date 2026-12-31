import type { World } from "./collide.ts";
import { driveOf, type Pedals } from "./drive.ts";
import { ticksOf } from "./ticks.ts";

/**
 * What a wheel stands on: how well it holds, where dry asphalt is 1, and how much it slows a car down, as a part of its weight.
 * `side` is how much better it holds in a bend than when it brakes. On asphalt that is far more than a real tire does, so the car goes where a player steers it. Loose ground gets none of that help.
 * `rough` is what bumps add to the drag for each meter per second.
 */
export type Under = { grip: number; drag: number; side: number; rough: number };
export const UNDER = {
  road: { grip: 1, drag: 0.012, side: 1.7, rough: 0 }, paved: { grip: 0.92, drag: 0.014, side: 1.7, rough: 0 },
  gravel: { grip: 0.62, drag: 0.03, side: 1.2, rough: 0.001 }, earth: { grip: 0.52, drag: 0.05, side: 1.1, rough: 0.004 }, grass: { grip: 0.5, drag: 0.06, side: 1.05, rough: 0.006 },
} satisfies Record<string, Under>;
/** What the weather leaves of the grip. */
export const WET = { rain: 0.72, snow: 0.38 };

const G = 9.81, MASS = 1300, SPIN = 2000;
/** From the middle of the weight to the front and the back wheels, and to each side, and its height, in meters. */
const FRONT = 1.4, BACK = 1.36, ASIDE = 0.795, HIGH = 0.5, BASE = FRONT + BACK;
/** The motor, in watts, and what it pushes with at most, in newtons. `AIR` is the resistance of the air. */
const POWER = 105_000, PUSH = 6200, AIR = 0.42, BRAKE = 1.05, BACKWARD = 8;
/** How far the front wheels turn at most, in radians. */
const LOCK = 0.6;
/** The wheels in the order that the car has them: front right, front left, back right, back left. The left is where x grows when the car faces south. */
export const WHEELS = [[FRONT, -ASIDE], [FRONT, ASIDE], [-BACK, -ASIDE], [-BACK, ASIDE]] as const;

/** How the body sits on its springs: up or down in meters, and its lean in radians. `wheels` is how far each wheel is above the middle of the ground under the car. */
export type Sprung = { pitch: number; roll: number; wheels: [number, number, number, number] };

/**
 * A car with four wheels that each hold on to what is under them. Weight moves forward when it brakes and outward in a bend, a wheel that gives all its grip to braking has none left to steer, and the hand brake lets the back slide.
 * It moves in fixed steps, and meets walls, posts and the sides of bridges the way every ride does.
 */
export function wheelsOf(world: World, under: (x: number, z: number) => Under = () => UNDER.road, /** What the weather leaves of the grip, up to 1. */ sky: () => number = () => 1) {
  const ride = driveOf(world), run = ticksOf(1 / 120);
  let r = 0, wheel = 0, pull = 0, lean = 0, slide = 0, pitch = 0, roll = 0, pitching = 0, rolling = 0;
  const wheels: Sprung["wheels"] = [0, 0, 0, 0], holds = [1, 1, 1, 1], sides = [1, 1, 1, 1], drags = [0.012, 0.012, 0.012, 0.012];
  /** From 0 on loose ground to 1 on dry asphalt: how much the car helps to keep its line. */
  let firm = 1;
  /** One small step of the four wheels. It changes only the speed and the spin. */
  const grip = (heading: number, dt: number, gas: number, hand: boolean, hill: number) => {
    const sin = Math.sin(heading), cos = Math.cos(heading), [vx, vz] = ride.speed;
    let u = vx * sin + vz * cos, w = vx * cos - vz * sin;
    const braking = u * gas < 0 && Math.abs(u) > 0.4, wanted = braking || !gas ? 0 : gas > 0 ? Math.min(PUSH, POWER / Math.max(1, Math.abs(u))) * gas : u > -BACKWARD ? PUSH * 0.6 * gas : 0;
    // The weight on each wheel, from how the car sped up and turned a moment ago.
    const along = (MASS * pull * HIGH) / (2 * BASE), aside = (MASS * lean * HIGH) / (4 * ASIDE);
    let fu = 0, fw = 0, turn = 0, most = 0, used = 0;
    WHEELS.forEach(([a, b], i) => {
      const front = i < 2, load = Math.max(0, (MASS * G * (front ? BACK : FRONT)) / (2 * BASE) + (front ? -along : along) + (b > 0 ? -aside : aside)), hold = holds[i] * load;
      const angle = front ? wheel : 0, cs = Math.cos(angle), sn = Math.sin(angle), pu = u - r * b, pw = w + r * a, on = pu * cs + pw * sn, off = -pu * sn + pw * cs;
      const locked = hand && !front;
      let ahead = wanted * (front ? 0.3 : 0.2) - Math.sign(on) * Math.min(1, Math.abs(on) * 2) * ((braking ? MASS * G * BRAKE * Math.abs(gas) * (front ? 0.32 : 0.18) : gas ? 0 : MASS * 0.18) + drags[i] * load);
      if (locked) ahead = -Math.sign(on) * Math.min(1, Math.abs(on)) * hold * 0.8;
      // The brakes never lock the wheels by themselves, so it still steers.
      ahead = Math.max(-0.92 * hold, Math.min(0.92 * hold, ahead));
      const left = Math.sqrt(Math.max(0, hold * hold - ahead * ahead)) * (locked ? 0.45 : sides[i]), side = -left * Math.sin(1.35 * Math.atan(9 * Math.atan2(off, Math.max(1.5, Math.abs(on)))));
      const x = ahead * cs - side * sn, y = ahead * sn + side * cs;
      fu += x; fw += y; turn += a * y - b * x;
      most += hold; used += Math.hypot(ahead, side / sides[i]);
    });
    fu -= AIR * u * Math.abs(u) + MASS * G * Math.sin(hill);
    pull += (fu / MASS - pull) * Math.min(1, dt * 12); lean += (fw / MASS - lean) * Math.min(1, dt * 12);
    u += (fu / MASS) * dt; w += (fw / MASS) * dt; r += (turn / SPIN) * dt;
    // The helper that every new car has: it calms a spin that nobody asked for, unless the hand brake is on.
    if (!hand) r += (Math.max(-2.2, Math.min(2.2, (u * Math.tan(wheel)) / BASE)) - r) * Math.min(1, dt * (1.5 + 6.5 * firm));
    // It stands still when nothing pushes it, on a slope too.
    if (!gas && Math.abs(u) < 0.6 && Math.abs(w) < 0.6) { const k = Math.exp(-dt * 14); u *= k; w *= k; r *= k; }
    slide = most ? used / most : 0;
    ride.speed = [u * sin + w * cos, u * cos - w * sin];
  };
  return {
    settle: ride.settle, cycling: false, ends: ride.ends, radius: ride.radius, half: ride.half, along: ride.along, floor: ride.floor,
    set(speed: number, heading: number) { ride.set(speed, heading); r = 0; if (!speed) pull = lean = 0; },
    get wheel() { return wheel; },
    /** From 0 to 1, how much of the grip is used up. Near 1 the car slides. */
    get slide() { return slide; },
    get sprung(): Sprung { return { pitch, roll, wheels }; },
    step(at: { x: number; y: number; z: number }, heading: number, dt: number, { gas, steer, air, hand = false }: Pedals) {
      const sin = Math.sin(heading), cos = Math.cos(heading), spots = WHEELS.map(([a, b]) => ({ x: at.x + sin * a + cos * b, z: at.z + cos * a - sin * b })), high = spots.map(({ x, z }) => world.floor(x, at.y, z)), wet = sky();
      let bumps = 0;
      spots.forEach(({ x, z }, i) => { const on = under(x, z); bumps = Math.max(bumps, on.rough); holds[i] = on.grip * wet * 1.02; sides[i] = on.side; drags[i] = on.drag + on.rough * Math.hypot(...ride.speed); });
      const bite = (holds[0] * sides[0] + holds[1] * sides[1]) / 2;
      firm = Math.max(0, Math.min(1, (Math.min(...holds.map((h, i) => h * sides[i])) - 0.6) / 0.6));
      const front = (high[0] + high[1]) / 2, back = (high[2] + high[3]) / 2, left = (high[1] + high[3]) / 2, right = (high[0] + high[2]) / 2, rise = front - back, tilt = left - right, hill = Math.abs(rise) > 1.6 ? 0 : Math.atan(rise / BASE), mid = (front + back) / 2;
      const bank = Math.abs(tilt) > 0.8 ? 0 : Math.atan(tilt / (2 * ASIDE));
      WHEELS.forEach(([a, b], i) => { const off = high[i] - mid - (rise * a) / BASE - (tilt * b) / (2 * ASIDE); wheels[i] += ((air ? -0.08 : Math.max(-0.09, Math.min(0.09, off))) - wheels[i]) * Math.min(1, dt * 18); });
      const place = { x: at.x, z: at.z, turn: heading };
      run(place, dt, (p, t) => {
        const [vx, vz] = ride.speed, u = vx * Math.sin(p.turn) + vz * Math.cos(p.turn), w = vx * Math.cos(p.turn) - vz * Math.sin(p.turn), fast = Math.hypot(u, w);
        // Fast, the wheels turn only as far as the tires can hold, and into a slide by themselves, as a driver would.
        // On loose ground a full turn of the wheel asks for more than there is, so the car runs wide and slides a little.
        const limit = Math.min(LOCK, Math.atan((BASE * bite * (1.05 - 0.27 * firm) * G) / Math.max(1, fast * fast)) + 0.05 - 0.035 * firm), drift = u > 4 && Math.abs(w) > 0.8 ? Math.atan2(w, u) * 0.7 : 0, to = Math.max(-LOCK, Math.min(LOCK, -steer * limit + drift));
        wheel += (to - wheel) * Math.min(1, t * (7 + 5 * firm));
        if (air) p.turn += r * t;
        else { for (let i = 0; i < 2; i++) grip(p.turn, t / 2, gas, hand, hill); p.turn += r * t; }
        const now = ride.speed, spot = { x: p.x, y: at.y, z: p.z }, before = Math.hypot(...now), was = p.turn - r * t;
        p.turn = ride.move(spot, was, p.turn, t, air, ride.along(p.turn));
        p.x = spot.x; p.z = spot.z;
        // Whatever it hits takes the spin out of it.
        if (Math.hypot(...ride.speed) < before - 0.5) r *= 0.4;
      });
      at.x = place.x; at.z = place.z;
      // Springs with some bounce left in them.
      const pushes = air ? [0, 0] : [Math.max(-0.05, Math.min(0.05, -pull * 0.0055)), Math.max(-0.06, Math.min(0.06, lean * 0.0062))];
      // Loose ground shakes the body, more so the faster it goes.
      if (!air) { const shake = Math.min(0.03, bumps * Math.hypot(...ride.speed) * 0.35); pushes[0] += shake * Math.sin(at.x * 0.9 + at.z * 0.6); pushes[1] += shake * Math.sin(at.x * 0.5 - at.z * 0.8); }
      for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
        const t = Math.min(left, 1 / 120);
        pitching += ((pushes[0] - pitch) * 130 - pitching * 10) * t; pitch += pitching * t;
        rolling += ((pushes[1] + (air ? 0 : bank) - roll) * 130 - rolling * 11) * t; roll += rolling * t;
      }
      return place.turn;
    },
  };
}
