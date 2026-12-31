/** The court, the ball and chance, as numbers. Meters and seconds, with the middle of the court at 0, 0: x along it and z across it. The hall's own z is `COURT.middle` more. */
import { COURT, HALF, STAND_FRONT, STANDS } from "../plan.ts";

export const X = COURT.x, Z = COURT.z, GOAL = COURT.goal, HIGH = COURT.high, AREA = COURT.area, NINE = COURT.free, SEVEN = COURT.seven;
/** A men's handball is 58 to 60 cm around. */
export const BALL = 0.095, G = 9.81;
/** How deep the net is, and what is left of the ball's speed after the floor. */
const NET = 0.85, BOUNCE = 0.72, GRIP = 0.88;
export type Spot = { x: number; z: number };
export type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number };

/** How far a spot is from the mouth of the goal on side 1 or -1. The goal area ends where this is 6. */
export const reach = (p: Spot, side: number) => Math.hypot(p.x - side * X, Math.max(0, Math.abs(p.z) - GOAL));
export const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
export const hold = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A spot at a distance from the goal mouth, along the line from the goal through `p`. */
export function at(p: Spot, side: number, r: number): Spot {
  const gz = hold(p.z, -GOAL, GOAL), gx = side * X, dx = p.x - gx || -side * 1e-3, dz = p.z - gz, d = Math.hypot(dx, dz) || 1;
  return { x: gx + (dx / d) * r, z: gz + (dz / d) * r };
}
/** How far a spot is from the line between two others, and how far along it, from 0 to 1. */
export function beside(p: Spot, a: Spot, b: Spot) { const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1e-6, t = hold(((p.x - a.x) * dx + (p.z - a.z) * dz) / l); return { d: Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t), t }; }

/** The same numbers for the same seed, so a match can be played again. */
export function chance(seed: number) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(next, { /** Mostly between -1 and 1, seldom beyond 2. */ bell: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) });
}
export type Chance = ReturnType<typeof chance>;

/** The speed that takes the ball from one place to another at about `v` meters a second. */
export function toss(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, v: number) {
  const d = Math.hypot(to.x - from.x, to.z - from.z), t = Math.max(0.05, Math.hypot(d, to.y - from.y) / v);
  return { vx: (to.x - from.x) / t, vz: (to.z - from.z) / t, vy: (to.y - from.y) / t + (G * t) / 2, t };
}

export type Hit = "floor" | "post" | "net" | "wall" | "goal" | "out";
/** Moves a flying ball for a moment and says what it met. It never skips anything, because it goes at most 4 cm at a time. `goal` and `out` are told once, as the whole ball crosses a line. */
export function fly(b: Ball, dt: number, met: (hit: Hit, side: number, hard: number) => void, /** Looked at on the way. True stops the ball's flight here. */ each?: () => boolean) {
  const n = Math.max(1, Math.min(24, Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / 0.04))), h = dt / n;
  for (let i = 0; i < n; i++) {
    const px = b.x, pz = b.z, py = b.y, v = Math.hypot(b.vx, b.vy, b.vz), slow = 1 - 0.012 * v * h;
    b.vy -= G * h; b.vx *= slow; b.vy *= slow; b.vz *= slow;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    if (b.y < BALL) {
      const hard = -b.vy; b.y = BALL;
      if (hard > 0.6) { b.vy = hard * BOUNCE; b.vx *= GRIP; b.vz *= GRIP; met("floor", 0, hard); } else { b.vy = 0; const roll = Math.exp(-h * 0.55); b.vx *= roll; b.vz *= roll; }
    }
    const side = Math.sign(b.x) || 1, line = side * X, bar = 0.04 + BALL;
    // The posts and the bar are round here, because a ball leaves the square ones in every direction too.
    for (const e of [-1, 1]) { const dx = b.x - line, dz = b.z - e * (GOAL + 0.04), d = Math.hypot(dx, dz); if (d < bar && b.y < HIGH + 0.08) bump(b, dx / (d || 1), 0, dz / (d || 1), bar - d, 0.62, (s) => met("post", side, s)); }
    if (Math.abs(b.z) < GOAL + 0.08) { const dx = b.x - line, dy = b.y - HIGH - 0.04, d = Math.hypot(dx, dy); if (d < bar) bump(b, dx / (d || 1), dy / (d || 1), 0, bar - d, 0.62, (s) => met("post", side, s)); }
    const over = side * b.x - X - BALL, was = side * px - X - BALL, inside = (y: number, z: number) => Math.abs(z) < GOAL && y < HIGH;
    if (over >= 0 && was < 0) met(inside(b.y, b.z) ? "goal" : "out", side, v);
    else if (Math.abs(b.z) >= Z + BALL && Math.abs(pz) < Z + BALL && Math.abs(b.x) < X + BALL) met("out", 0, v);
    // The net: from within it catches the ball, and from outside it gives way a little.
    if (side * b.x > X + 0.02) {
      const deep = X + NET - BALL, was = side * px < X + 0.05 || (inside(py, pz) && side * px < deep + 0.02), now = side * b.x < X + NET + BALL && Math.abs(b.z) < GOAL + BALL && b.y < HIGH + BALL;
      if (was && inside(py, pz)) {
        let hit = 0;
        if (side * b.x > deep) { hit = Math.abs(b.vx); b.x = side * deep; b.vx = -side * Math.min(0.35, Math.abs(b.vx) * 0.08); b.vz *= 0.35; b.vy *= 0.4; }
        if (Math.abs(b.z) > GOAL - BALL * 0.6) { hit = Math.max(hit, Math.abs(b.vz)); b.z = Math.sign(b.z) * (GOAL - BALL * 0.6); b.vz *= -0.1; b.vx *= 0.4; }
        if (b.y > HIGH - BALL * 0.6 && side * b.x > X + 0.15) { hit = Math.max(hit, b.vy); b.y = HIGH - BALL * 0.6; b.vy *= -0.1; b.vx *= 0.5; }
        if (hit > 1.5) met("net", side, hit);
      } else if (now) { b.x = px; b.z = pz; b.y = Math.max(BALL, py); met("net", side, v); if (py > HIGH) b.vy = Math.abs(b.vy) * 0.3; else if (Math.abs(pz) > GOAL) b.vz = Math.sign(pz) * Math.abs(b.vz) * 0.3; else b.vx = side * Math.abs(b.vx) * 0.3; b.vx *= 0.5; }
    }
    // The walls of the hall, and the front of the stands.
    const wx = HALF.x - BALL, z0 = -HALF.z - COURT.middle + BALL, z1 = HALF.z - COURT.middle - BALL;
    if (Math.abs(b.x) > wx) { met("wall", 0, Math.abs(b.vx)); b.x = Math.sign(b.x) * wx; b.vx *= -0.45; }
    if (b.z < z0) { met("wall", 0, Math.abs(b.vz)); b.z = z0; b.vz *= -0.45; } else if (b.z > z1) { met("wall", 0, Math.abs(b.vz)); b.z = z1; b.vz *= -0.45; }
    const front = STAND_FRONT - COURT.middle + BALL;
    if (b.z < front && b.y < 1.9 && STANDS.some((s) => b.x > s.from - 0.1 && b.x < s.to + 0.1)) { met("wall", 0, Math.abs(b.vz)); b.z = front; b.vz = Math.abs(b.vz) * 0.4; }
    if (each?.()) return;
  }
}
function bump(b: Ball, nx: number, ny: number, nz: number, deep: number, keeps: number, met: (hard: number) => void) {
  b.x += nx * deep; b.y += ny * deep; b.z += nz * deep;
  const into = b.vx * nx + b.vy * ny + b.vz * nz;
  if (into >= 0) return;
  b.vx -= (1 + keeps) * into * nx; b.vy -= (1 + keeps) * into * ny; b.vz -= (1 + keeps) * into * nz; met(-into);
}
