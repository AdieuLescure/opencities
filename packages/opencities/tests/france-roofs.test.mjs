import assert from "node:assert/strict";
import { test } from "node:test";
import { cutRing, levelsOf, nearest, rollOf, slopesOf, vanished, wingsOf } from "../src/builder/france-roofs.mjs";
import { area } from "../src/builder/geo.mjs";
import { buildScene } from "../src/builder/scene.mjs";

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

test("a line cuts an outline with two arms into three pieces that fill it", () => {
  const ring = [[0, 0], [60, 0], [60, 60], [40, 60], [40, 20], [20, 20], [20, 60], [0, 60]], pieces = cutRing(ring, (q) => q[1], 40);
  assert.deepEqual(pieces.map((p) => [p.side, area(p.ring)]).sort((a, b) => a[1] - b[1]), [[1, 100], [1, 100], [-1, 500]]);
});

test("a tower and its low wing are two pieces, and a slope stays one", () => {
  const ring = [[0, 0], [80, 0], [80, 30], [0, 30]], spots = (h) => { const out = []; for (let x = 1; x < 80; x += 2) for (let y = 1; y < 30; y += 2) out.push([x, y, h(x, y)]); return out; };
  const two = levelsOf(ring, spots((x) => (x < 30 ? 180 : 40)));
  assert.deepEqual(two.map((p) => [Math.round(area(p.ring)), p.own[0][2]]).sort((a, b) => a[0] - b[0]), [[225, 180], [375, 40]]);
  assert.equal(levelsOf(ring, spots((x, y) => 40 + (y < 15 ? y : 30 - y) * 2)).length, 1);
});

test("an old outline on open ground is left out, and one under trees or mapped lately stays", () => {
  assert.equal(vanished(65355322, 40, 38), true);
  assert.equal(vanished(65355322, 40, 20), false);
  assert.equal(vanished(1200000000, 40, 38), false);
  assert.equal(vanished(65355322, 8, 8), false);
});
test("a long tiled house that is a little higher at one end doesn't become a ramp", () => {
  const long = [[0, 0], [130, 0], [130, 30], [0, 30]], roof = slopesOf(long, over(long, (x, y) => 85 + x * 0.2 + y * 0.1), { clay: true });
  assert.ok(roof.rise < 4, `the scan sees a rise of 3 m, not of ${roof.rise}`);
  assert.ok(Math.abs(roof.eaves + roof.rise / 2 - 10) < 1.5);
});
test("where the best cut would leave a sliver, a building is still cut at the next one", () => {
  // A tower at one end, with a corner of the outline just beside its wall.
  const ring = [[0, 0], [60, 0], [60, 20], [22, 20], [22, 20.4], [0, 20.4]], levels = levelsOf(ring, over([[0, 0], [60, 0], [60, 20], [0, 20]], (x) => (x < 20 ? 150 : 50)));
  assert.ok(levels.length > 1);
  assert.ok(Math.abs(levels.reduce((s, l) => s + area(l.ring), 0) - area(ring)) < 5);
});
test("a bent section that was cut from a building stays with it", () => {
  // Drawn toward its middle, most corners of the thin bent piece lie outside of the building.
  const at = (ring) => ring.map(([x, y]) => ({ lat: y / 111320, lon: x / 111320 })), bent = [[0, 0], [40, 0], [40, 4], [4, 4], [4, 40], [0, 40]], hut = [[4, 4], [8, 4], [8, 8], [4, 8]];
  const way = (id, ring, more) => ({ type: "way", id, geometry: at([...ring, ring[0]]), ...more }), section = (id, ring, height, of) => way(id, ring, { of, tags: { "building:part": "yes", height } });
  const rows = (of) => buildScene({ center: [0, 0], reach: 1000, kind: "city", map: { buildings: [way(1, [[0, 0], [40, 0], [40, 4], [8, 4], [8, 8], [4, 8], [4, 40], [0, 40]], { tags: { building: "yes", height: "6" } })], parts: [section(141, bent, "6", of), section(142, hut, "3", of)], ground: [] } }).scene.parts;
  assert.deepEqual(rows("w1").map((r) => r[0]).sort((a, b) => a - b), [6, 12]);
  assert.equal(rows("w2").length, 0, "and never goes to another one");
});
