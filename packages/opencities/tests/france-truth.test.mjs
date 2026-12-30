import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS, measureTruth } from "../src/builder/france-truth.mjs";

const box = (x, y, w = 10, h = 8) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], flat = (ring) => ring.flat().map((v) => v * 2), part = (id, ring) => [12, 0, 0, 0, 0, 0, 0, 0, 1, id, ...flat(ring)];
const rings = Array.from({ length: 30 }, (_, i) => box((i % 6) * 30, Math.floor(i / 6) * 30)), truth = { streets: [{ line: [[-50, -10], [250, -10]], wide: 4 }], buildings: rings.map((ring) => ({ ring, light: false, size: 80, x: ring[0][0] + 5, y: ring[0][1] + 4 })) };
const scene = (shift, wide, drop = 0) => ({ reach: 500, roads: [[wide, -100, -20 + shift * 2, 500, -20 + shift * 2]], parts: rings.slice(drop).map((r, i) => part(`w${i}`, r.map(([x, y]) => [x + shift, y]))) });

test("a map that lies on IGN's passes", () => {
  const { numbers } = measureTruth({ scene: scene(0, 4), country: { poles: [0, 300, 0] }, trees: [[20, 20]] }, truth);
  for (const [k, most] of Object.entries(LIMITS)) if (k in numbers) assert.ok(numbers[k] <= most, `${k} ${numbers[k]}`);
});
test("each defect shows in its own number", () => {
  const { numbers, missing } = measureTruth({ scene: scene(1.5, 9, 3), country: { poles: [0, 90, 0, 40, -20, 0] }, trees: [[100, -9], [97, 5]] }, truth);
  assert.equal(numbers["houses beside IGN's, median m"], 1.5);
  assert.equal(numbers["houses beside IGN's east, median m"], 1.5);
  assert.equal(numbers["streets beside IGN's, median m"], 1.5);
  assert.equal(numbers["street width off, median m"], 5);
  assert.equal(numbers["street more than 1 m too wide, %"], 100);
  assert.equal(numbers["poles on a roadway, %"], 50);
  assert.equal(numbers["trees on a roadway, %"], 50);
  assert.equal(numbers["trees in a building, %"], 50);
  assert.equal(missing.length, 3);
});
test("a building around a yard isn't missing", () => {
  const ring = [[0, 0], [30, 0], [30, 30], [0, 30]], u = [[0, 0], [30, 0], [30, 30], [22, 30], [22, 8], [8, 8], [8, 30], [0, 30]];
  assert.equal(measureTruth({ scene: { reach: 500, roads: [[4, 0, 900, 100, 900]], parts: [part("w1", u)] } }, { streets: truth.streets, buildings: [{ ring, light: false, size: 900, x: 15, y: 15 }] }).missing.length, 0);
});
