import assert from "node:assert/strict";
import { test } from "node:test";
import { lampLight, poolAt } from "../src/engine/lamps.ts";

test("lamplight is brightest under the lamp, fades out and stops", () => {
  let was = Infinity;
  for (let d = 0; d <= 40; d++) { const now = poolAt(d); assert.ok(now <= was && now >= 0); was = now; }
  assert.equal(poolAt(0), 1); assert.equal(poolAt(30), 0); assert.ok(poolAt(29.9) < 0.01);
});
test("the picture has its light where the lamp stands, and none far from any", () => {
  const size = 200, half = 100, at = (p, x, z) => p[Math.floor(z + half) * size + Math.floor(x + half)], one = lampLight([[40, 20, -30]], half, size);
  assert.ok(at(one, 40, -30) > 160); assert.ok(at(one, 50, -30) < at(one, 44, -30)); assert.equal(at(one, -40, 30), 0); assert.equal(at(one, 40, 30), 0);
  // Two lamps side by side add up, and never pass the most a byte holds.
  const two = lampLight([[40, 20, -30], [42, 20, -30], [41, 20, -30]], half, size); assert.ok(at(two, 41, -30) > at(one, 41, -30)); assert.ok(Math.max(...two) <= 255);
  // A lamp at the very edge doesn't write past it.
  assert.equal(lampLight([[99.9, 0, 99.9]], half, size).length, size * size);
});
