import assert from "node:assert/strict";
import { test } from "node:test";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { rankOf, rankStreets, sidewalkOf } from "../src/engine/road-rank.ts";
import { depthOf } from "../src/engine/sunny.ts";
import { closeSun } from "../src/engine/sunny-shaders.ts";
import { joined } from "../src/engine/traffic.ts";
import { layOut, levels } from "../src/builder/roads.mjs";

const flat = { to: ({ lat, lon }) => [lon, lat], ground: () => 0, shown: () => 0, built: () => false, wet: () => false, known: [] };
const draw = (ways) => layOut(levels(ways, flat), { wet: () => false, h: 1000, clip: (l) => [l], simplify: (l) => l });
const way = (id, highway, tags, line) => ({ type: "way", id, tags: { highway, ...tags }, geometry: line.map(([lon, lat]) => ({ lon, lat })) });

test("a street is as wide as it was measured, and keeps its kind", () => {
  const { roads, ranks, oneWay } = draw([way(1, "tertiary", { across: 4.5, measured: true, oneway: "yes" }, [[0, 0], [50, 0]]), way(2, "residential", {}, [[0, 90], [50, 90]])]);
  assert.deepEqual(roads.map((r) => r[0]), [4.5, 6]);
  assert.deepEqual(ranks.roads, [9, 6]);
  assert.deepEqual(oneWay.roads, [0], "a narrow main road still has a direction");
});

test("a map without measured widths stays as it was", () => {
  const { roads, ranks } = draw([way(1, "tertiary", { across: 4.5 }, [[0, 0], [50, 0]])]);
  assert.equal(roads[0][0], 9);
  assert.equal(ranks, undefined);
  assert.equal(rankOf(roads[0]), 9);
  assert.equal(sidewalkOf(roads[0]), 7);
});

test("importance and sidewalks follow the kind, not the width", () => {
  const roads = [[4, 0, 0, 100, 0], [4, 100, 0, 200, 0], [4, 200, 0, 300, 0], [7, 0, 50, 100, 50]];
  rankStreets({ roads, ranks: { roads: [9, 9, 6, 6], decks: [] } });
  const net = roadsOf(roads);
  assert.deepEqual(net.pieces.map((p) => [p.width, p.rank, p.walk]), [[4, 9, 2.4], [4, 9, 2.4], [4, 6, 1.6], [7, 6, 1.6]]);
  assert.equal([...net.near(75, 0, 200, true)].length, 2, "only the main street counts as one");
  const routes = joined(roads);
  assert.equal(routes.length, 3, "a street of another kind isn't the same street");
  assert.deepEqual(routes.map(rankOf), [9, 6, 6]);
});

test("nothing past the depth of the picture from the sun counts as shaded", () => {
  // Level ground at the picture's edge lies this deep under a sun this high. Lower than that, the shaders fade the picture out instead.
  for (const size of [430, 1000, 2600]) for (const up of [40, 60, 80]) assert.ok(depthOf(size) >= size / Math.tan((up * Math.PI) / 180), `${size} m at ${up} degrees`);
  assert.equal(depthOf(200), 700);
  assert.match(closeSun, /inMid[^}]*s\.z/);
});
test("a crossing gets no more traffic lights when its streets have their measured width", async () => {
  const { roadsOf } = await import("../src/engine/explore/roads.ts"), { signalsNear } = await import("../src/engine/explore/posts.ts");
  // Two main streets, with a third one so close beside the crossing that its usual width takes the room of the lights.
  const lines = [[-100, 0, 100, 0], [0, -100, 0, 100], [9, -100, 9, 100]], usual = lines.map((l) => [11, ...l]), narrow = lines.map((l) => [5, ...l]);
  rankStreets({ roads: narrow, ranks: { roads: [11, 11, 11], decks: [] } });
  const before = signalsNear(roadsOf(usual), 0, 0, 200).length, after = signalsNear(roadsOf(narrow), 0, 0, 200).length;
  assert.ok(before > 0 && after <= before, `${before} before, ${after} after`);
});
