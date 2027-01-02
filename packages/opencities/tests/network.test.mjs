import assert from "node:assert/strict";
import { test } from "node:test";
import { KINDS } from "../src/engine/fleet-kinds.ts";
import { lanesFrom, townTraffic } from "../src/engine/network.ts";
import { lightAt } from "../src/engine/traffic.ts";

const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, ground = () => 0;
// Four streets each way, 120 m apart. The outer ones are wider, one runs one way, and one ends at a wall.
const lines = [0, 120, 240, 360], ways = [
  ...lines.map((y, i) => ({ width: i % 3 ? 6 : 8, rank: i % 3 ? 6 : 11, one: i === 1, line: [0, y, 120, y, 240, y, 360, y] })),
  ...lines.map((x, i) => ({ width: i % 3 ? 6 : 8, rank: i % 3 ? 6 : 11, one: false, line: [x, 0, x, 120, x, 240, x, 360] })),
  { width: 5, rank: 6, one: false, line: [360, 240, 450, 240] },
].map((w, key) => ({ key, ...w }));
const town = (seed = 7, count = 34) => { const net = lanesFrom(ways, { reach: 2000, ground }); return { net, all: townTraffic(net, { ground, random: seeded(seed), count }) }; };
const spot = () => ({ x: 0, y: 0, z: 0, sin: 0, cos: 1, pitch: 0 });
const overlap = (a, b) => { let least = 9; for (const [x, z] of [[a.cos, -a.sin], [a.sin, a.cos], [b.cos, -b.sin], [b.sin, b.cos]]) { const r = (s) => s.wide * Math.abs(s.cos * x - s.sin * z) + s.long * Math.abs(s.sin * x + s.cos * z), gap = r(a) + r(b) - Math.abs((b.x - a.x) * x + (b.z - a.z) * z); if (gap <= 0) return 0; least = Math.min(least, gap); } return least; };

test("cars turn at crossings, never vanish, keep off each other and always get on", () => {
  const { all } = town(), at = all.cars.map((c) => ({ ...spot(), long: KINDS[c.kind].long, wide: KINDS[c.kind].wide }));
  assert.ok(all.cars.length > 20);
  all.cars.forEach((c, i) => all.place(c, at[i], 0));
  let was = at.map((s) => ({ ...s })), last = all.cars.map((c) => c.path[c.on]), left = 0, right = 0, hit = 0, stuck = 0, jump = 0; const roads = all.cars.map(() => new Set());
  for (let f = 0; f < 300 * 30; f++) {
    all.step(1 / 30, null);
    all.cars.forEach((c, i) => {
      all.place(c, at[i], 1 / 30);
      jump = Math.max(jump, Math.hypot(at[i].x - was[i].x, at[i].z - was[i].z) - c.now / 30);
      const l = c.path[c.on]; if (l !== last[i]) { if (l.turn && l.bend > 1) left++; if (l.turn && l.bend < -1) right++; last[i] = l; }
      roads[i].add(l.key); stuck = Math.max(stuck, c.stuck);
    });
    was = at.map((s) => ({ ...s }));
    if (f % 6 === 0) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) hit = Math.max(hit, overlap(at[i], at[j]));
  }
  assert.ok(left > 40 && right > 40, `${left} turns to the left and ${right} to the right`);
  assert.ok(jump < 0.5, `a car jumps ${jump} m`);
  assert.ok(hit < 0.3, `cars overlap by ${hit} m`);
  assert.ok(stuck < 90, `a car waits for ${stuck} s`);
  assert.ok(roads.filter((r) => r.size > 3).length > at.length * 0.9, "each one gets around");
});

test("nobody drives against a one-way street", () => {
  const { net } = town();
  const l = net.streets.filter((s) => s.key === 1);
  assert.ok(l.length); for (const s of l) assert.ok(s.x.at(-1) > s.x[0]);
  assert.ok(net.streets.some((s) => s.key === 2 && s.x.at(-1) < s.x[0]));
});

test("cars stop at a red light, and for people who want to cross", () => {
  const { all } = town(3, 40), roads = ways.map((w) => [w.width, ...w.line.map((v) => v * 2)]);
  const [zebra] = all.cross([{ x: 180, z: 0, dx: 1, dz: 0, width: 8 }]);
  assert.equal(zebra.at.length, 2);
  let passed = 0, open = 0; const over = () => all.cars.some((c) => zebra.at.some(({ lane, at }) => c.path[c.on] === lane && Math.abs(c.at - at) < 1.5));
  for (let f = 0; f < 60 * 30; f++) { all.step(1 / 30, null); if (over()) passed++; }
  assert.ok(passed > 0, "cars pass while nobody is there");
  zebra.busy = 1; passed = 0;
  for (let f = 0; f < 60 * 30; f++) { all.step(1 / 30, null); if (f > 240 && over()) passed++; if (f > 240 && all.clear(zebra, 7)) open++; }
  assert.equal(passed, 0); assert.ok(open > 40 * 30, `free to cross for ${open / 30} s`);
  zebra.busy = 0; passed = 0;
  for (let f = 0; f < 90 * 30; f++) { all.step(1 / 30, null); if (over()) passed++; }
  assert.ok(passed > 0, "and they drive on after that");
  // A light 60 m along the first street, for who drives east. A round starts with green for one side.
  const none = ways.map(() => []); none[0] = [{ at: 60, way: 1, first: true }];
  all.lights(roads, none);
  const lit = all.lanes.find((l) => l.lights.length), at = lit.lights[0].at, went = { green: 0, red: 0 }; let was = new Map();
  for (let f = 0; f < 240 * 30; f++) {
    const round = f / 30, air = { round }, light = lightAt(round, true); all.step(1 / 30, air);
    for (const c of all.cars) { const on = c.path[c.on] === lit, k = on ? c.at + KINDS[c.kind].long : null; if (on && was.get(c) < at && k >= at) went[light === "red" ? "red" : "green"]++; was.set(c, k ?? undefined); }
  }
  assert.ok(went.green > 0); assert.equal(went.red, 0);
});

test("parked cars that stand in a lane are left out, and those beside it stay", () => {
  const { all } = town(), list = [{ x: 60, z: -1.6, turn: Math.PI / 2 }, { x: 60, z: 9, turn: 0 }];
  assert.deepEqual(all.beside(list), [list[1]]);
});

test("an equal town goes on where the cars were", () => {
  const a = town().all, b = town().all;
  for (let f = 0; f < 600; f++) a.step(1 / 30, null);
  assert.ok(b.resume(a.cars));
  const p = spot(), q = spot(); a.cars.forEach((c, i) => { a.place(c, p, 0); b.place(b.cars[i], q, 0); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-6); });
  assert.ok(!town(8).all.resume(a.cars));
});

test("between two looks around, cars go on smoothly and never back or into each other", () => {
  const { all } = town(7, 26), at = all.cars.map((c) => ({ ...spot(), long: KINDS[c.kind].long, wide: KINDS[c.kind].wide })); let was = null, hits = 0;
  for (let f = 0; f < 60 * 40; f++) {
    all.drive(1 / 60, null); all.cars.forEach((c, i) => all.place(c, at[i], 1 / 60));
    if (was) at.forEach((s, i) => { const gone = (s.x - was[i].x) * s.sin + (s.z - was[i].z) * s.cos, should = all.cars[i].now / 60; assert.ok(gone > -0.02 && Math.abs(gone - should) < 0.12, `car ${i} went ${gone.toFixed(3)} m instead of ${should.toFixed(3)}`); });
    was = at.map((s) => ({ x: s.x, z: s.z }));
    if (f % 30 === 0) for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z) < 12 && overlap(at[i], at[j]) > 0.25) hits++;
  }
  assert.equal(hits, 0); assert.ok(all.cars.every((c) => c.stuck < 35));
});
