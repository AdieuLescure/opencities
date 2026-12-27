import assert from "node:assert/strict";
import { test } from "node:test";
import { filled, plausible, smoked } from "../src/builder/kyoto.mjs";
import { buildScene } from "../src/builder/scene.mjs";

const M = 1 / 111320, box = (long, wide) => [[0, 0], [long, 0], [long, wide], [0, wide], [0, 0]].map(([x, y]) => [135.76 + (x * M) / Math.cos((35 * Math.PI) / 180), 35 + y * M]);
const built = (tags, line, id = 5) => { const clay = smoked(tags, line, id), { scene } = buildScene({ center: [35, 135.76], reach: 1000, kind: "city", map: { buildings: [{ type: "way", id, tags, clay, geometry: line.map(([lon, lat]) => ({ lon, lat })) }], parts: [], ground: [] } }); return scene.parts[0]; };

test("in Kyoto a low house gets a tiled gable, and taller or commercial buildings stay flat", () => {
  const roof = built({ building: "house", height: "7" }, box(14, 8));
  assert.equal(roof[2], 3);
  assert.equal(roof[0], 14);
  assert.match(roof[7], /^#[0-9a-f]{6}$/);
  assert.equal(built({ building: "yes", height: "8" }, box(28, 14))[2], 1);
  assert.equal(built({ building: "yes", height: "14" }, box(14, 8)), undefined);
  assert.equal(built({ building: "yes", height: "3" }, box(14, 8)), undefined);
  assert.equal(built({ building: "commercial", height: "8" }, box(14, 8)), undefined);
  // A roof whose color the map knows keeps it.
  assert.deepEqual(built({ building: "house", height: "7", "roof:colour": "red" }, box(14, 8)).slice(2, 8), [0, 0, 0, 0, "", "#9c4a3c"]);
});

test("in Kyoto the halls of temples and shrines are wood under a hipped roof", () => {
  for (const building of ["temple", "shrine"]) {
    const hall = built({ building, height: "15" }, box(24, 18));
    assert.deepEqual([hall[2], hall[3], hall[5]], [1, 13, 3]);
    assert.match(hall[6], /^#[0-9a-f]{6}$/);
    assert.match(hall[7], /^#[0-9a-f]{6}$/);
  }
  const buddhist = { building: "shrine", religion: "buddhist" };
  smoked(buddhist, box(24, 18));
  assert.equal(buddhist.building, "temple");
  // A roof that the map knows stays.
  assert.equal(built({ building: "temple", height: "15", "roof:shape": "gabled" }, box(24, 18))[2], 3);
});

test("around Kyoto's temples a small hall doesn't get the height of the trees above it", () => {
  const at = (lon, lat, m) => ({ m, ring: box(8, 5).slice(0, 4).map(([x, y]) => [x - 135.76 + lon, y - 35 + lat]) });
  const shed = at(135.7845, 34.995, 20), hall = at(135.7845, 34.995, 8), tower = at(135.7625, 35.003, 20), unknown = at(135.7845, 34.995, null);
  assert.deepEqual(plausible([shed, hall, tower, unknown]), [hall, tower, unknown]);
});

test("past the end of Kyoto's survey the world's ground carries on without a cliff", () => {
  const ground = filled((lat, lon) => (lon > 135.81 ? null : 300));
  assert.equal(ground(35.02, 135.8, 310), 300);
  assert.equal(ground(35.02, 135.82, 310), undefined);
  assert.equal(ground(35.02, 135.8095, 310), 302);
  assert.equal(ground(34.961, 135.82, -5), 11);
});
