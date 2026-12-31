import assert from "node:assert/strict";
import { test } from "node:test";
import { backgroundOf, engineOf, heardFrom, shoreAway, sizeOf, strikesBetween } from "../src/engine/explore/hearing.ts";

const here = { town: 0.4, trees: 0.6, river: 900, pond: 900, night: 0, sun: 0.4, rain: 0, snow: 0, high: 0, speed: 0 }, hear = (o) => backgroundOf({ ...here, ...o });
test("each place and hour has its own sounds", () => {
  assert.ok(hear({ town: 1 }).town > 2 * hear({ town: 0 }).town);
  assert.ok(hear({ river: 5 }).river > 0.5); assert.equal(hear({}).river, 0);
  // Birds by day, most of them early, and crickets and frogs at night.
  assert.ok(hear({ sun: 0.1 }).birds > hear({ sun: 0.9 }).birds); assert.equal(hear({ night: 1 }).birds, 0);
  assert.ok(hear({ night: 1, town: 0 }).crickets > 0.5); assert.equal(hear({}).crickets, 0);
  assert.ok(hear({ night: 1, pond: 10 }).frogs > 0.5); assert.equal(hear({ night: 1 }).frogs, 0);
  assert.ok(hear({ sun: 0.9 }).cicadas > 0.1); assert.equal(hear({ sun: 0.3 }).cicadas, 0);
  // Rain quiets the birds.
  assert.ok(hear({ rain: 1 }).birds < 0.2 * hear({}).birds);
  assert.ok(hear({ high: 300 }).wind > 2 * hear({}).wind);
  for (const o of [{}, { town: 1, trees: 1, night: 1, rain: 1, high: 900, speed: 90 }, { town: 0, trees: 1, sun: 1, river: 0, pond: 0 }]) for (const [k, v] of Object.entries(hear(o))) assert.ok(v >= 0 && v <= 1, `${k} ${v}`);
});
test("what stands to the right is heard on the right, and less from far away", () => {
  // Someone who looks along -z, as the camera does at yaw 0, has +x on the right.
  assert.ok(heardFrom(20, 0, 0, 5, 100).side > 0.8); assert.ok(heardFrom(-20, 0, 0, 5, 100).side < -0.8); assert.ok(Math.abs(heardFrom(0, -20, 0, 5, 100).side) < 1e-9);
  // Turned left by a quarter, they look along -x, and -z is on the right.
  assert.ok(heardFrom(0, -20, Math.PI / 2, 5, 100).side > 0.8);
  let was = 2; for (let d = 0; d < 110; d += 5) { const { much } = heardFrom(d, 0, 0, 5, 100); assert.ok(much <= was && much >= 0); was = much; } assert.equal(was, 0);
});
test("the engine shifts up and down once each, and never hunts", () => {
  let gear = 0, shifts = 0; for (let v = 0; v <= 40; v += 0.1) { const s = engineOf(v, 1, gear); if (s.gear !== gear) shifts++; gear = s.gear; assert.ok(s.turns >= 800 && s.turns <= 6200); } assert.equal(gear, 4); assert.equal(shifts, 4);
  for (let v = 40; v >= 0; v -= 0.1) { const s = engineOf(v, 0, gear); if (s.gear !== gear) shifts++; gear = s.gear; } assert.equal(gear, 0); assert.equal(shifts, 8);
  // At a steady speed right at a shift it stays in one gear.
  let g = engineOf(9, 1, 0).gear; for (let i = 0; i < 20; i++) { const s = engineOf(8.2 + 0.3 * (i % 2), 1, g); if (i > 1) assert.equal(s.gear, g); g = s.gear; }
});
test("bells strike the hour, once at half past, and don't catch up after a pause", () => {
  const at = (h, m, s = 0) => new Date(2026, 6, 1, h, m, s);
  assert.equal(strikesBetween(at(14, 59, 59), at(15, 0, 0)), 3); assert.equal(strikesBetween(at(23, 59, 59), new Date(2026, 6, 2, 0, 0, 0)), 12);
  assert.equal(strikesBetween(at(15, 29, 59), at(15, 30, 0)), 1); assert.equal(strikesBetween(at(15, 0, 0), at(15, 0, 1)), 0); assert.equal(strikesBetween(at(13, 10), at(15, 0, 1)), 0);
});
test("the way to the water counts from its edge", () => {
  const pond = [0, 0, 10, 0, 10, 10, 0, 10]; assert.equal(shoreAway([pond], 5, 5), 0); assert.equal(shoreAway([pond], 13, 5), 3); assert.equal(sizeOf(pond), 100); assert.equal(shoreAway([], 0, 0), Infinity);
});
