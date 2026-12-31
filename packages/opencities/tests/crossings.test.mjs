import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { crossingsOf } from "../src/engine/crossings.ts";
import { KINDS } from "../src/engine/fleet-kinds.ts";
import { placement, spotOf } from "../src/engine/lanes.ts";
import { lanesOf, moveCars } from "../src/engine/traffic.ts";

const flat = () => 0;
/** Cars on lines given in meters, every so many meters both ways, unless a line is one-way. */
function townOf(lines, every, oneWay = new Set()) {
  const cars = [];
  lines.forEach((line, route) => {
    const points = line.map(([x, y]) => new THREE.Vector2(x, y)), lengths = points.slice(1).map((p, i) => p.distanceTo(points[i])), total = lengths.reduce((a, b) => a + b, 0);
    for (let at = 12, i = 0; at < total - 12; at += every, i++) for (const way of oneWay.has(route) ? [1] : [1, -1]) cars.push({ points, lengths, total, at, speed: way * (9 + ((i * 7) % 5)), now: 9, route, offset: 1.75, ...(oneWay.has(route) && { lane: 1 }), kind: i % 6, seed: 0, rolled: 0, brake: 0 });
  });
  return cars;
}
const overlap = (a, b) => ![[a.sin, a.cos], [a.cos, -a.sin], [b.sin, b.cos], [b.cos, -b.sin]].some(([s, c]) => {
  const r = (q) => Math.abs(q.sin * s + q.cos * c) * q.long + Math.abs(q.cos * s - q.sin * c) * q.wide;
  return Math.abs((a.x - b.x) * s + (a.z - b.z) * c) >= r(a) + r(b) - 0.02;
});
function run(cars, seconds, step, turns = true) {
  let seed = 3; const cross = crossingsOf(cars, flat); cross.seat(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const lanes = lanesOf(cars), solid = cars.map(spotOf), place = placement(cars, flat), idle = cars.map(() => 0); let hits = 0, longest = 0;
  for (let t = 0; t < seconds; t += step) {
    moveCars(cars, step, null, lanes, null, turns ? cross : null);
    cars.forEach((c, i) => { assert.ok(Number.isFinite(c.at) && c.at >= 0 && c.at < c.total + 1e-6); place(i, solid[i], step); idle[i] = c.now < 0.1 ? idle[i] + step : 0; longest = Math.max(longest, idle[i]); });
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) if (cars[i].route !== cars[j].route && overlap(solid[i], solid[j])) hits++;
  }
  return { hits, longest, cars: cars.length };
}
const cross = [[[-200, 0], [200, 0]], [[0, -200], [0, 200]]];
const town = [...cross, [[-200, 60], [200, 60]], [[70, -200], [70, 60]], [[-90, 0], [-90, 60]]];

test("cars of streets that cross never stand in one spot, also when the computer is slow", () => {
  for (const step of [1 / 60, 1 / 12]) {
    const { hits, longest, cars } = run(townOf(town, 45), 240, step);
    assert.ok(cars > 40, `${cars}`); assert.equal(hits, 0); assert.ok(longest < 60, `${longest}`);
  }
  // Without turns they do, so this test sees it.
  assert.ok(run(townOf(town, 45), 120, 1 / 30, false).hits > 0);
});
test("a roundabout never locks up", () => {
  const ring = Array.from({ length: 25 }, (_, i) => [16 * Math.cos((i * Math.PI) / 12), 16 * Math.sin((i * Math.PI) / 12)]);
  const { hits, longest } = run(townOf([ring, [[18, 0], [200, 0]], [[-200, 0], [-18, 0]], [[0, 18], [0, 200]]], 30, new Set([0])), 300, 1 / 30);
  assert.equal(hits, 0); assert.ok(longest < 60, `${longest}`);
});
test("cars slow down for a bend and not on a straight street", () => {
  const cars = townOf([[[0, 0], [150, 0], [150, 150]]], 40), cross = crossingsOf(cars, flat), c = cars[0];
  c.at = 145; assert.ok(cross.bend(c) < 7, `${cross.bend(c)}`); c.at = 20; assert.ok(cross.bend(c) > 16);
  assert.ok(KINDS[c.kind]);
});
test("bridges and the streets under them don't wait for each other", () => {
  const cars = townOf(cross, 45); for (const c of cars) if (c.route === 1) c.heights = [8, 8];
  assert.equal(crossingsOf(cars, flat).lanes.reduce((n, l) => n + l.shared.length, 0), 0);
});
