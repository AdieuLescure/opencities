import assert from "node:assert/strict";
import { test } from "node:test";
import { hitOf, passBy, sizeOf } from "../src/engine/explore/own.ts";

const eye = { x: 0, y: 1.6, z: 0 }, towards = (x, y, z) => { const l = Math.hypot(x - eye.x, y - eye.y, z - eye.z); return { x: (x - eye.x) / l, y: (y - eye.y) / l, z: (z - eye.z) / l }; };

test("a ride counts as pointed at only when the look goes through it", () => {
  const car = { x: 0, y: 0, z: 5, turn: Math.PI / 2 }, size = sizeOf("coupe");
  assert.ok(Math.abs(hitOf(eye, towards(0, 0.6, 5), car, size) - 4.13) < 0.15, "its near side");
  assert.equal(hitOf(eye, towards(3, 0.6, 5), car, size), Infinity, "past its nose");
  assert.equal(hitOf(eye, towards(0, 0.6, -5), car, size), Infinity, "behind them");
  assert.equal(hitOf(eye, towards(0, 4, 5), car, size), Infinity, "over it");
  // Turned a quarter, it is long the other way.
  assert.ok(hitOf(eye, towards(0, 0.6, 5), { ...car, turn: 0 }, size) < 3);
  assert.equal(hitOf(eye, towards(2.5, 0.6, 5), { ...car, turn: 0 }, size), Infinity);
  assert.ok(hitOf(eye, towards(2.5, 0.6, 5), { ...car, turn: 0 }, size, 0.7) < Infinity, "with some room it is easier");
});

test("traffic goes around what someone left in the street, without a jump", () => {
  const left = [{ x: 1.8, y: 0, z: 0, sin: 0, cos: 1, long: 2.25, wide: 0.95 }], car = (z, x = 1.8) => { const s = { x, y: 0, z, sin: 0, cos: 1, long: 2.2, wide: 0.9 }; passBy(s, left); return s; };
  let was = null;
  for (let z = -30; z <= 30; z += 0.25) {
    const s = car(z);
    if (Math.abs(z) < 4.4) assert.ok(Math.abs(s.x - 1.8) >= 1.85, `${s.x.toFixed(2)} at ${z}`);
    if (Math.abs(z) > 16) assert.equal(s.x, 1.8);
    if (was !== null) assert.ok(Math.abs(s.x - was) < 0.12, `it jumped ${(s.x - was).toFixed(2)} m`);
    assert.ok(Math.abs(Math.hypot(s.sin, s.cos) - 1) < 1e-9);
    was = s.x;
  }
  assert.equal(car(0, -1.8).x, -1.8, "the other lane has room");
});
