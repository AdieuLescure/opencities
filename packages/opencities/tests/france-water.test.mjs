import assert from "node:assert/strict";
import test from "node:test";
import { inside } from "../src/builder/geo.mjs";
import { levelOf, shoreOf, waterOf } from "../src/builder/france-water.mjs";

const half = 100, side = 101, grid = (land) => Float32Array.from({ length: side * side }, (_, k) => land((k % side) * 2 - half, Math.floor(k / side) * 2 - half)), box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], line = (points, wide = false) => ({ wide, points });
const size = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);

test("a water area with high banks is the plot of a stream", () => {
  // A brook 4 m wide between banks of 6 m, all of it inside one outline.
  const real = grid((x) => Math.max(0, Math.min(6, (Math.abs(x) - 2) * 0.6))), plot = box(-14, -80, 14, 80), brook = line([[0, -90], [0, 0], [0, 90]]);
  assert.deepEqual(waterOf([plot], [brook], real, side, half), { water: [], plots: [plot], shores: 0 });
  // Without a stream to draw in its place, the area stays as the map has it.
  assert.deepEqual(waterOf([plot], [line([[60, -90], [60, 90]])], real, side, half).water, [plot]);
});

test("a pond stays, also where a stream runs through it", () => {
  const real = grid((x, z) => (Math.abs(x) < 20 && Math.abs(z) < 20 ? 3 : 4)), pond = box(-20, -20, 20, 20);
  assert.deepEqual(waterOf([pond], [line([[0, -90], [0, 0], [0, 90]])], real, side, half), { water: [pond], plots: [], shores: 0 });
});

test("a river ends at its shore, and a dry bank in it is cut out", () => {
  // Water from -30 to 30, with a bank on both sides and a dry island in the middle.
  const real = grid((x, z) => (Math.hypot(x, z) < 12 ? 2 : Math.max(0, (Math.abs(x) - 30) * 0.5))), river = box(-60, -90, 60, 90), found = waterOf([river], [line([[0, -90], [0, 40], [0, 90]], true)], real, side, half);
  assert.equal(found.shores, 1); assert.equal(found.water.length, 1);
  const [shore] = found.water, wet = (x, z) => inside([x, z], shore);
  assert.ok(wet(25, 60) && wet(-25, -60) && wet(20, 0) && wet(0, 30)); assert.ok(!wet(40, 0) && !wet(-45, 50) && !wet(0, 0.5) && !wet(4, -5));
  assert.ok(Math.abs(size(shore) - 62 * 180 + Math.PI * 144) < 600);
  // Done again, nothing changes.
  assert.ok(levelOf(shore, real, side, half).share > 0.93); assert.deepEqual(waterOf([shore], [line([[0, -90], [0, 40]], true)], real, side, half), { water: [shore], plots: [], shores: 0 });
  assert.deepEqual(shoreOf(levelOf(box(-5, -5, 5, 5), real, side, half)), []);
});
