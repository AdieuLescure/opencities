import assert from "node:assert/strict";
import { test } from "node:test";
import { nearest, rollOf, slopesOf, wingsOf } from "../src/builder/france-roofs.mjs";
import { area } from "../src/builder/geo.mjs";

// Outlines are in half meters, so this one is 20 by 10 meters.
const house = [[0, 0], [40, 0], [40, 20], [0, 20]], over = (ring, height) => { const out = []; const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]); for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2) for (let y = Math.min(...ys) + 1; y < Math.max(...ys); y += 2) out.push([x, y, height(x, y)]); return out; };

test("a low tiled roof keeps its two gentle slopes, with the ridge where the scan saw it", () => {
  const roof = slopesOf(house, over(house, (x, y) => 60 + 18 * (1 - Math.abs(y - 10) / 10)), { clay: true });
  assert.equal(roof.shape, 3); assert.equal(roof.across, 0);
  assert.ok(Math.abs(roof.rise - 1.8) < 0.05 && Math.abs(roof.eaves - 6) < 0.05, JSON.stringify(roof));
  assert.equal(slopesOf(house, over(house, (x) => 60 + 30 * (1 - Math.abs(x - 20) / 20)), { clay: true }).across, 1);
});
test("one slope falls in the direction the scan saw", () => {
  const south = slopesOf(house, over(house, (x, y) => 40 + y), { clay: true }), west = slopesOf(house, over(house, (x) => 40 + x * 0.6), { clay: true });
  assert.deepEqual([south.shape, south.across], [4, 180]); assert.deepEqual([west.shape, west.across], [4, 270]);
  assert.ok(Math.abs(south.rise - 2) < 0.05 && Math.abs(south.eaves - 4) < 0.05);
});
test("a level roof stays level, unless it has tiles", () => {
  const flat = over(house, () => 50);
  assert.equal(slopesOf(house, flat, { clay: false }), null);
  const tiled = slopesOf(house, flat, { clay: true });
  assert.ok(tiled.shape === 3 && tiled.rise > 1 && tiled.rise < 2.3 && Math.abs(tiled.eaves + tiled.rise / 2 - 5) < 0.01);
});
test("a house with a wing is cut in two, and a plain or small one stays whole", () => {
  const bent = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60]], wings = wingsOf(bent);
  assert.equal(wings.length, 2);
  assert.ok(Math.abs(wings.reduce((s, w) => s + area(w), 0) - area(bent)) < 0.01);
  assert.deepEqual(wingsOf(house), [house]);
  const small = bent.map((q) => q.map((v) => v / 5));
  assert.deepEqual(wingsOf(small), [small]);
});
test("a building gets the same colors every time", () => {
  assert.equal(rollOf(12, " wall"), rollOf(12, " wall"));
  assert.ok(rollOf(12, " wall") !== rollOf(13, " wall"));
  assert.equal(nearest(["#8d6650", "#787b7d"], [130, 100, 85]), "#8d6650");
});
