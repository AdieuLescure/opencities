import assert from "node:assert/strict";
import test from "node:test";
import { gaitOf, PACES } from "../src/engine/explore/gait.ts";
import { mixOf, stepsOf, strideAt } from "../src/engine/explore/steps.ts";

const SHOE = { high: 0.1, heel: -0.08, toe: 0.12, toeHigh: 0.03, tip: 0.2 }, REST = [{ wide: 0.1, ahead: 0, out: 0.1 }, { wide: -0.1, ahead: 0, out: -0.1 }];
const near = (a) => Math.atan2(Math.sin(a), Math.cos(a)), flat = () => 0;
/** Moves someone through a list of [seconds, which way, hurry], and looks at both feet at every moment. */
function walk(list, { fps = 60, ground = flat, steep = () => 0 } = {}) {
  const gait = gaitOf(() => false), at = { x: 0, y: 0, z: 0, turn: 0 }, steps = stepsOf([SHOE, SHOE], REST), out = { slip: 0, reach: 0, both: 0, none: 0, frames: 0, landings: 0, low: 0, at, steps, gait };
  steps.start(REST.map((r) => ({ x: r.wide, y: SHOE.high, z: 0 })), at, ground, false);
  let was = steps.feet.map((f) => ({ ...f }));
  for (const [seconds, way, hurry = false] of list) for (let i = 0; i < Math.round(seconds * fps); i++) {
    gait.step(at, 1 / fps, { way, lean: 1, stick: false, hurry, air: false, steep: steep(at) }); at.y = ground(at.x, at.z);
    steps.step(1 / fps, at, gait.going, 0, ground);
    const feet = steps.feet;
    feet.forEach((f, k) => {
      const b = was[k], ball = (g) => [g.x + Math.sin(g.turn) * SHOE.toe, g.z + Math.cos(g.turn) * SHOE.toe], [x, z] = ball(f), [u, v] = ball(b);
      // A foot that stays down may spin on its ball, and nothing else.
      if (f.down && b.down) out.slip = Math.max(out.slip, Math.hypot(x - u, z - v));
      if (f.down && !b.down) out.landings++;
      if (f.down) { out.reach = Math.max(out.reach, Math.hypot(f.x - at.x, f.z - at.z)); for (const end of [SHOE.tip, SHOE.heel]) out.low = Math.max(out.low, ground(f.x + Math.sin(f.turn) * end, f.z + Math.cos(f.turn) * end) - f.y - Math.tan(f.slope) * end); }
      for (const n of [f.ax, f.ay, f.az, f.turn, f.pitch, f.bend]) assert.ok(Number.isFinite(n));
    });
    out.frames++; if (feet[0].down && feet[1].down) out.both++; if (!feet[0].down && !feet[1].down) out.none++;
    was = feet.map((f) => ({ ...f }));
  }
  return out;
}

const LINES = {
  "a start from rest": [[1, null], [1, 0]], "a long walk": [[20, 0]], "a long run": [[20, 0, true]], "a walk that becomes a run": [[2, 0], [4, 0, true]], "a run that becomes a walk": [[4, 0, true], [3, 0]],
  "a stop from a run": [[4, 0, true], [2, null]], "a sharp turn": [[2, 0], [2, 1.6]], "a sharp turn at a run": [[4, 0, true], [3, 1.6, true]], "a turn right around": [[4, 0, true], [3, Math.PI, true]], "a diagonal": [[1, 0], [3, Math.PI / 4]],
  "many quick changes": Array.from({ length: 24 }, (_, i) => [0.35, i % 3 === 2 ? null : (i % 4) * 0.7, i % 2 === 0]),
};
test("a foot on the ground never slides, whatever someone does and on any screen", () => {
  for (const [name, list] of Object.entries(LINES)) for (const fps of [24, 60, 144]) { const w = walk(list, { fps }); assert.ok(w.slip < 1e-9, `${name} at ${fps}: ${w.slip}`); assert.ok(w.reach < 1.1, `${name} at ${fps}: a foot stays ${w.reach} m away`); }
});
test("legs never twist, cross or stick out to the side in a turn", () => {
  const curve = (w, hurry) => [[2, 0, hurry], ...Array.from({ length: 120 }, (_, i) => [0.05, w * i * 0.05, hurry])];
  for (const [name, list] of Object.entries({ "a walk in a circle": curve(2), "a tight circle": curve(-3), "a run in a circle": curve(1.4, true), "a tight run": curve(3, true), "a corner": LINES["a sharp turn"], "a corner at a run": LINES["a sharp turn at a run"], "a turn right around": LINES["a turn right around"] })) {
    const gait = gaitOf(() => false), at = { x: 0, y: 0, z: 0, turn: 0 }, steps = stepsOf([SHOE, SHOE], REST); let bank = 0, crossed = 0, n = 0;
    steps.start(REST.map((r) => ({ x: r.wide, y: SHOE.high, z: 0 })), at, flat, false);
    for (const [seconds, way, hurry = false] of list) for (let i = 0; i < Math.round(seconds * 60); i++) {
      gait.step(at, 1 / 60, { way, lean: 1, stick: false, hurry, air: false });
      bank += (Math.sin(Math.max(-0.26, Math.min(0.26, -gait.going.speed * gait.going.turning * 0.028))) * 0.83 - bank) * (1 - Math.exp(-5 / 60));
      steps.step(1 / 60, at, gait.going, bank, flat);
      steps.feet.forEach((f, k) => {
        const x = f.ax - at.x, z = f.az - at.z, out = (k ? -1 : 1) * (x * Math.cos(at.turn) - z * Math.sin(at.turn) - bank);
        assert.ok(Math.abs(near(f.turn - at.turn)) < 0.95, `${name}: a foot points ${near(f.turn - at.turn)} away from the body`);
        assert.ok(out > -0.16 && out < 0.32, `${name}: a foot is ${out} m out to its side`); n++; if (out < -0.05) crossed++;
      });
    }
    assert.ok(crossed / n < 0.03, `${name}: the legs cross ${(100 * crossed) / n}% of the time`);
  }
});
test("a walk always has a foot on the ground, and a run leaves it", () => {
  const slow = walk([[2, 0], [6, 0]]), fast = walk([[3, 0, true], [6, 0, true]]);
  assert.equal(slow.none, 0); assert.ok(slow.both / slow.frames > 0.08, `${slow.both / slow.frames}`); assert.ok(fast.none / fast.frames > 0.15, `${fast.none / fast.frames}`);
});
test("the steps fit the speed", () => {
  for (const [pace, hurry] of [[PACES.walk, false], [PACES.run, true]]) { const w = walk([[10, 0, hurry]]), before = walk([[4, 0, hurry]]), n = (w.landings - before.landings) / 6, want = (2 * pace) / strideAt(pace); assert.ok(Math.abs(n - want) < 0.35, `${n} steps a second instead of ${want}`); }
  for (let v = 0.1; v < 5; v += 0.05) { const m = mixOf(v); assert.ok(Math.abs(m.walk + m.trot + m.run - 1) < 1e-9); assert.ok(strideAt(v + 0.05) > strideAt(v)); }
});
test("whoever stops ends up standing on both feet, under the body", () => {
  for (const [name, list] of Object.entries(LINES)) { const w = walk([...list, [3, null]]); w.steps.feet.forEach((f, k) => { const x = w.at.x + Math.cos(w.at.turn) * REST[k].wide, z = w.at.z - Math.sin(w.at.turn) * REST[k].wide; assert.ok(f.down && Math.hypot(f.x - x, f.z - z) < 0.08 && Math.abs(f.pitch) < 0.01 && Math.abs(near(f.turn - w.at.turn - REST[k].out)) < 0.35, `${name}: ${JSON.stringify(f)}`); }); }
});
test("shoes stand on slopes, curbs and stairs, and not in them", () => {
  const slope = (x, z) => z * 0.15, curb = (x, z) => (z > 1.5 ? 0.12 : 0), stairs = (x, z) => Math.max(0, Math.floor((z - 1) / 0.32)) * 0.16;
  const up = walk([[4, 0]], { ground: slope }); for (const f of up.steps.feet) if (f.down) assert.ok(Math.abs(f.y - slope(f.x, f.z)) < 0.01 && Math.abs(f.slope - Math.atan(0.15)) < 0.01);
  const down = (x, z) => -stairs(x, z);
  for (const ground of [curb, stairs, down]) { const w = walk([[5, 0]], { ground, steep: (p) => (ground !== curb && p.z > 0.8 ? 0.5 : 0) }); assert.ok(w.low < 0.02, `an end of a shoe is ${w.low} m in a stair`); assert.equal(w.slip < 1e-9, true); }
});
test("someone who goes sideways or backward and keeps facing the ball plants the feet all the same", () => {
  for (const way of [Math.PI / 2, -Math.PI / 2, Math.PI, 2.4, 0.9]) for (const speed of [0.8, 1.8, 3]) {
    const at = { x: 0, y: 0, z: 0, turn: 0.4 }, steps = stepsOf([SHOE, SHOE], REST), dt = 1 / 60; let slip = 0, reach = 0, lands = 0, crossed = 0;
    steps.start(REST.map((r) => ({ x: r.wide, y: SHOE.high, z: 0 })), at, flat, false); let was = steps.feet.map((f) => ({ ...f }));
    for (let i = 0; i < 480; i++) {
      const v = i > 380 ? 0 : Math.min(speed, i * dt * 6); at.x += Math.sin(at.turn + way) * v * dt; at.z += Math.cos(at.turn + way) * v * dt;
      steps.step(dt, at, { speed: v, aim: i > 370 ? 0 : speed, pull: 6, turning: 0, off: 0, way }, 0, flat);
      steps.feet.forEach((f, k) => {
        const b = was[k], ball = (g) => [g.x + Math.sin(g.turn) * SHOE.toe, g.z + Math.cos(g.turn) * SHOE.toe], [x, z] = ball(f), [u, w] = ball(b); if (f.down && b.down) slip = Math.max(slip, Math.hypot(x - u, z - w)); if (f.down && !b.down) lands++;
        const X = f.ax - at.x, Z = f.az - at.z; reach = Math.max(reach, Math.hypot(X, Z)); if ((k ? -1 : 1) * (X * Math.cos(at.turn) - Z * Math.sin(at.turn)) < -0.2) crossed++;
      });
      was = steps.feet.map((f) => ({ ...f }));
    }
    const name = `${way.toFixed(1)} at ${speed}`; assert.ok(slip < 1e-9, `${name}: a foot slides ${slip}`); assert.ok(reach < 1.1, `${name}: a foot is ${reach} m away`); assert.ok(lands > 8, `${name}: ${lands} steps`); assert.ok(crossed / 960 < 0.05, `${name}: the legs cross ${crossed / 9.6}%`);
  }
});
