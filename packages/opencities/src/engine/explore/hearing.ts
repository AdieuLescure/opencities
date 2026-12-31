/** What a place sounds like: how loud everything is for someone at a spot. Plain sums, so tests can listen. `sounds.ts` makes the noise. */

/** What feet and tires are on. */
export type Under = "asphalt" | "stone" | "gravel" | "grass";
/** What is around someone. Everything named "share" runs from 0 to 1. */
export type Around = {
  /** Buildings and trees within some 80 m, as shares. */ town: number; trees: number;
  /** Meters to the edge of the closest river and pond. */ river: number; pond: number;
  /** 1 after dark. */ night: number; /** The sine of the sun's height. */ sun: number; /** Share of rain, and of snow. */ rain: number; snow: number;
  /** Meters over the ground, and meters per second. */ high: number; speed: number;
};
const clamp = (v: number) => Math.max(0, Math.min(1, v)), ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** How loud each part of the background is, from 0 to 1. */
export function backgroundOf(a: Around) {
  const low = 1 - ease(20, 120, a.high), calm = 1 - 0.85 * clamp(a.rain + a.snow * 0.6), day = 1 - a.night;
  // Birds sing most while the sun is low, and hardly in the heat of noon.
  const birds = clamp((0.25 + 0.75 * a.trees) * (1 - 0.45 * a.town)) * day * (1 - 0.6 * ease(0.35, 0.85, a.sun)) * calm * low;
  return {
    /** Air that rushes past: a little always, more up high and at speed. */
    wind: clamp(0.10 + 0.10 * (1 - a.town) + 0.5 * ease(8, 160, a.high) + 0.9 * clamp(a.speed / 45) ** 2),
    leaves: a.trees * 0.45 * low,
    /** The far hum of a town, quieter at night. */
    town: (0.10 + 0.55 * a.town) * (1 - 0.65 * a.night) * (1 - 0.5 * ease(100, 400, a.high)),
    river: (1 - ease(0, 90, a.river)) * 0.7 * low,
    rain: clamp(a.rain) * 0.9,
    birds,
    /** Only trees in the warmest hours have cicadas. */
    cicadas: a.trees * (1 - 0.6 * a.town) * day * ease(0.5, 0.85, a.sun) * calm * low * 0.6,
    crickets: (1 - 0.8 * a.town) * a.night * calm * low * 0.7,
    frogs: (1 - ease(5, 120, Math.min(a.pond, a.river * 1.5))) * a.night * calm * low * 0.8,
  };
}

/** How something at a spot reaches someone who looks along `yaw`: how loud, and from which side, -1 to 1. `near` is where it is at its loudest, in meters. */
export function heardFrom(dx: number, dz: number, yaw: number, near: number, far: number) {
  const away = Math.hypot(dx, dz), side = away < 0.01 ? 0 : (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / away;
  // Sound falls with distance, and fades out for good at `far`.
  return { much: away >= far ? 0 : (near / Math.max(near, away)) * (1 - ease(far * 0.6, far, away)), side: side * Math.min(1, away / 3) * 0.85 };
}

/** The top speed of each gear in meters per second. */
const GEARS = [9, 17, 26, 36, 60];
/** What an engine does at a speed: its turns a minute and its gear. `gas` is from -1 to 1. */
export function engineOf(speed: number, gas: number, was = 0) {
  const v = Math.abs(speed);
  let gear = Math.max(0, Math.min(GEARS.length - 1, was));
  // It shifts down later than up, so it doesn't hunt between two.
  while (gear < GEARS.length - 1 && v > GEARS[gear] * 0.92) gear++;
  while (gear > 0 && v < GEARS[gear - 1] * 0.62) gear--;
  return { gear, turns: Math.max(820 + 380 * clamp(gas) * Number(v < 2), Math.min(6200, 5800 * (v / GEARS[gear]))) };
}

/** How many times a church strikes at a moment, and how many it still owes since the last look: the hour on the hour, one at half past. */
export function strikesBetween(from: Date, to: Date) {
  const step = 30 * 6e4, a = Math.floor(from.getTime() / step), b = Math.floor(to.getTime() / step);
  // After a pause it is silent instead of catching up.
  if (b !== a + 1 || to.getTime() - from.getTime() > 6e4) return 0;
  return to.getMinutes() < 30 ? to.getHours() % 12 || 12 : 1;
}

/** Meters from a spot to the closest edge of some outlines, or 0 inside one. Each is x and z in turn. */
export function shoreAway(rings: readonly (readonly number[])[], x: number, z: number) {
  let least = Infinity;
  for (const r of rings) {
    let inside = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
      least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
      if (r[i + 1] > z !== az > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (az - r[i + 1]) + r[i]) inside = !inside;
    }
    if (inside) return 0;
  }
  return least;
}
/** Square meters inside an outline. */
export const sizeOf = (r: readonly number[]) => { let s = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(s) / 2; };
