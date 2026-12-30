import assert from "node:assert/strict";
import { test } from "node:test";
import { isPaving } from "../src/check.mjs";
import { clearPoles } from "../src/builder/france-country.mjs";
import { clearTrees, closedPlots, isPainted, sidewalksOf, steady, trackLine } from "../src/builder/france-paving.mjs";
import { measurePaving } from "../src/builder/france-truth.mjs";
import { layNet, overlapsOf } from "../src/builder/street-net.mjs";
import { CURB, openTile, packTile, SURFACES, surfacesOf } from "../src/engine/paving-format.mjs";

const strip = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** A street to the east that another meets from the north, both with a sidewalk of 2 m on each side. */
const roads = [{ line: [[-60, 0], [0, 0], [60, 0]], wide: 6 }, { line: [[0, 0], [0, 60]], wide: 5 }];
const sides = (r) => (r === roads[0] ? [strip(-60, 3, 60, 5), strip(-60, -5, 60, -3)] : [strip(-4.5, 0, -2.5, 60), strip(2.5, 0, 4.5, 60)]);
const net = (more = {}) => layNet({ roads, sides, half: 100, ...more });

test("a tile keeps its outlines to 2 cm", () => {
  const shapes = Object.fromEntries(SURFACES.map((k) => [k, []]));
  shapes.road = [[[-64, 64, -10.02, 64, -10.02, 100.5], [-50, 66, -48, 66, -48, 68]]];
  shapes.walk = [[[-1, 65, 0, 65, 0, 66]], [[-9, 70, -8, 70, -8, 71]]];
  const tile = { i: -1, j: 1, shapes }, packed = packTile(tile);
  assert.ok(packed.every(Number.isInteger));
  assert.deepEqual(openTile(packed), tile);
});

test("where streets meet there is one roadway, and no surface lies on another", () => {
  const { tiles } = net(), at = surfacesOf(tiles);
  assert.equal(at(0, 0), "road");
  assert.equal(at(0, 4), "road", "no sidewalk crosses the mouth of a street");
  assert.equal(at(30, 4), "walk"); assert.equal(at(30, -4), "walk"); assert.equal(at(30, 3.07), "curb");
  assert.equal(at(30, 20), null);
  // The corner is rounded, so the roadway reaches a little past both edges.
  assert.equal(at(2.8, 3.3), "road");
  for (const t of tiles) assert.deepEqual(overlapsOf(openTile(t)), {});
});

test("sidewalks stop at houses, at closed plots and at railway tracks", () => {
  const house = strip(20, 3.8, 30, 12), at = surfacesOf(net({ houses: [house], plots: [strip(-40, 4.4, -20, 20)], tracks: [[[45, -30], [45, 30]]] }).tiles);
  assert.equal(at(25, 4.5), null); assert.equal(at(25, 3.5), "walk");
  assert.equal(at(-30, 4.7), null); assert.equal(at(-30, 4), "walk");
  assert.equal(at(45, 4), null); assert.equal(at(45, 0), "road"); assert.equal(at(38, 4), "walk");
});

test("a street without a sidewalk has a verge, and a dead end can widen", () => {
  const at = surfacesOf(layNet({ roads: [{ line: [[0, 0], [50, 0]], wide: 4 }], spots: [{ at: [50, 0], r: 6 }], half: 100 }).tiles);
  assert.equal(at(20, 2.5), "verge"); assert.equal(at(20, 3.5), null); assert.equal(at(50, 5), "road");
});

test("no strip of gravel is left between a sidewalk and its roadway", () => {
  // A street of 8 m goes on with 4 m, and its sidewalk goes straight on.
  const wide = [{ line: [[-60, 0], [0, 0]], wide: 8 }, { line: [[0, 0], [60, 0]], wide: 4 }], { tiles } = layNet({ roads: wide, sides: (r) => (r === wide[0] ? [strip(-60, 4, 40, 6)] : []), half: 100 }), at = surfacesOf(tiles);
  assert.equal(at(20, 3), "walk"); assert.equal(at(20, 2.07), "curb"); assert.equal(at(20, 5), "walk");
  assert.equal(at(50, 2.5), "verge"); assert.equal(at(20, -2.5), "verge");
  for (const t of tiles) assert.deepEqual(overlapsOf(openTile(t)), {});
});

test("the same streets lay the same network", () => assert.deepEqual(net().tiles, net().tiles));

test("overlaps are found", () => {
  const shapes = Object.fromEntries(SURFACES.map((k) => [k, []]));
  shapes.road = [[[0, 0, 10, 0, 10, 10, 0, 10]]]; shapes.walk = [[[9, 0, 12, 0, 12, 10, 9, 10]]];
  const found = Object.values(overlapsOf({ shapes }));
  assert.equal(found.length, 1); assert.ok(found[0] > 9 && found[0] <= 10);
});

test("a sidewalk ends at the plot behind it, or is taken to be as wide as usual", () => {
  const street = { line: [[0, 0], [60, 0]], wide: 6, main: false }, far = [strip(0, 9, 60, 12)];
  const paved = sidewalksOf([street], { plots: [strip(-5, 4.8, 65, 30)], houses: far, leaf: () => 0 });
  assert.ok(Math.abs(paved.usual - 1.8) < 0.05); assert.ok(paved.count.measured > 50 && paved.count.estimated > 50);
  const green = sidewalksOf([street], { plots: [], houses: far, leaf: () => 60 });
  assert.equal(green.count.verge, green.count.verge + green.count.measured + green.count.estimated); assert.deepEqual(green.sides(street), []);
  // Nobody builds a sidewalk where no house stands.
  assert.ok(sidewalksOf([street], { plots: [], houses: [], leaf: () => 0 }).count.verge > 100);
});

test("a gate doesn't notch a sidewalk", () => {
  const w = (kind, n) => Array.from({ length: n }, () => ({ kind, w: kind === "narrow" ? 0 : 2, real: 2 }));
  assert.deepEqual(new Set(steady([...w("measured", 8), ...w("narrow", 2), ...w("measured", 8)], 4).map((k) => k.kind)), new Set(["measured"]));
  assert.equal(steady([...w("measured", 8), ...w("narrow", 5)], 4).at(-1).kind, "narrow");
});

test("a plot that a street runs on ends no sidewalk", () => {
  const own = strip(0, 10, 50, 40), under = strip(-10, -5, 60, 5);
  assert.deepEqual(closedPlots([own, under], [{ line: [[0, 0], [50, 0]] }]), [own]);
});

test("a crossing is painted only where the map says so", () => {
  assert.ok(isPainted({ highway: "crossing", crossing: "zebra" })); assert.ok(isPainted({ highway: "crossing", "crossing:markings": "yes" }));
  assert.ok(!isPainted({ highway: "crossing" })); assert.ok(!isPainted({ highway: "crossing", crossing: "unmarked" }));
  assert.ok(!isPainted({ highway: "crossing", crossing: "marked", "crossing:markings": "no" })); assert.ok(!isPainted({ highway: "stop" }));
});

test("a track is read in meters", () => assert.deepEqual(trackLine([0, 100, -50, 400, 10, 20, 0]), [[10, -5], [11, -3]]));

test("trees and poles leave the roadway for the closest spot beside it", () => {
  const surface = surfacesOf(net().tiles), trees = new Int16Array([60, 0, 7, 60, 10, 9, 60, 90, 5]);
  assert.equal(clearTrees(trees, surface), 1);
  assert.ok(!/road|curb/.test(surface(trees[0] / 2, trees[1] / 2) ?? "")); assert.equal(trees[2], 7); assert.deepEqual([...trees.slice(3)], [60, 10, 9, 60, 90, 5]);
  const on = (x, z) => /^(road|curb)$/.test(surface(x, -z) ?? ""), poles = [[30, 0, 0], [30, -2.9, 0], [30, 20, 0]];
  // Even walls on both sides leave no pole on the roadway.
  clearPoles(poles, [[6, -120, 0, 120, 0]], ([, z]) => Math.abs(z) > 3.4 && Math.abs(z) < 12, on);
  assert.ok(poles.every(([x, z]) => !on(x, z))); assert.deepEqual(poles[2], [30, 20, 0]);
});

test("the check counts what stands on the roadway", () => {
  const { tiles } = net(), n = measurePaving(tiles, { poles: [[30, 0], [30, 4]], trees: [[30, 1]], fences: [[[30, 9], [31, 9]], [[30, -9], [30, 0]]], low: [[30, 0.5], [30, 9]] });
  assert.equal(n["street surfaces that overlap, m²"], 0);
  assert.deepEqual([n["poles on the paved roadway"], n["trees on the paved roadway"], n["fences on the paved roadway"], n["hedges on the paved roadway, m²"]], [1, 1, 1, 1]);
  assert.ok(n["road, m²"] > 1000);
});

test("a broken network doesn't pass the check", () => {
  const { tiles } = net();
  assert.ok(isPaving(tiles)); assert.ok(!isPaving([])); assert.ok(!isPaving([tiles[0].slice(0, -1)])); assert.ok(!isPaving([[0, 0, 1.5]])); assert.ok(!isPaving([tiles[0], tiles[0]]));
  assert.ok(CURB > 0.05 && CURB < 0.3);
});
