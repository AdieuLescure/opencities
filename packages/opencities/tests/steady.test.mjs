import assert from "node:assert/strict";
import { test } from "node:test";
import { steadyOf } from "../src/engine/steady.ts";

/** Runs it on a pretend chip: `cost` says how long a frame takes at a share of the sharpness. */
const run = (least, cost, frames) => { const s = steadyOf(least), seen = []; for (let i = 0; i < frames; i++) if (s.frame(cost(s.share, i))) seen.push(+s.share.toFixed(3)); return seen; };

test("a smooth picture stays as sharp as the screen", () => {
  assert.deepEqual(run(0.5, () => 16.7, 5000), []);
});
test("a slow chip gets fewer pixels until it is smooth, and never fewer than the least", () => {
  assert.deepEqual(run(0.5, (s) => 30 * s * s, 5000), [0.8], "19 ms is smooth enough");
  assert.deepEqual(run(0.5, (s) => 90 * s * s, 5000), [0.8, 0.64, 0.512]);
  assert.deepEqual(run(1, () => 60, 5000), [], "a screen with large pixels stays as it is");
});
test("a step that doesn't help is taken back, and it waits before the next one", () => {
  assert.deepEqual(run(0.5, () => 40, 1000), [0.8, 1]);
});
test("a hidden tab and a few pieces arriving don't count", () => {
  assert.deepEqual(run(0.5, (_, i) => (i % 40 === 0 ? 4000 : i % 15 === 0 ? 90 : 16.7), 5000), []);
});
test("sharpness comes back once the chip has room for it", () => {
  assert.deepEqual(run(0.5, (s, i) => (i < 1000 ? 45 * s * s : 10), 9000), [0.8, 0.64, 0.8, 1]);
});
test("a try that is too much is taken back, and each next one waits longer", () => {
  // Smooth at 0.8, and slow at full sharpness.
  const s = steadyOf(0.5), at = [];
  for (let i = 0; i < 12000; i++) if (s.frame(s.share > 0.9 ? 26 : 16.7)) at.push([i, +s.share.toFixed(2)]);
  const tries = at.filter(([, share]) => share === 1).map(([i]) => i), back = at.filter(([, share]) => share === 0.8).map(([i]) => i).slice(1);
  assert.ok(tries.length >= 3 && tries.length <= 5, `${tries.length} tries`);
  back.forEach((i, k) => assert.ok(i - tries[k] <= 90, "one look is enough to step back"));
  for (let k = 2; k < tries.length; k++) assert.ok(tries[k] - tries[k - 1] > (tries[k - 1] - tries[k - 2]) * 1.2);
});
