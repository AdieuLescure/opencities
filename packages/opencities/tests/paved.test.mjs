import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { streetPaths } from "../src/builder/copenhagen-streets.mjs";
import { betweenWalls, isPaved, leavesStreets, outsideOf, pavedPaths, pavingOf, withHoles } from "../src/builder/paved.mjs";
import { pavedWalks, pavesWalks } from "../src/builder/records.mjs";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { hang, shopStreets } from "../src/engine/explore/shops.ts";

const CHICAGO = [41.8789, -87.6359];
const way = (id, tags, geometry = [[0, 0], [40, 0]]) => ({ type: "way", id, tags, geometry: geometry.map(([lon, lat]) => ({ lat, lon })) });
// The test's map is already in half meters.
const paths = (found) => pavedPaths(found, (ways) => streetPaths(ways, { to: ({ lat, lon }) => [lon, lat] }, 1000));
const box = (x, y, size) => [x, y, x + size, y, x + size, y + size, x, y + size];
/** The area that the viewer fills, which cuts an outline into triangles the same way. */
function filled(flat) {
  const ring = []; for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i], flat[i + 1]));
  return THREE.ShapeUtils.triangulateShape(ring, []).reduce((sum, [a, b, c]) => sum + Math.abs((ring[b].x - ring[a].x) * (ring[c].y - ring[a].y) - (ring[c].x - ring[a].x) * (ring[b].y - ring[a].y)) / 2, 0);
}

test("only a walking street that the map says is paved with stones counts as paved, with small setts or with slabs", () => {
  assert.equal(pavingOf({ highway: "pedestrian", surface: "sett" }), "setts");
  assert.equal(pavingOf({ highway: "pedestrian", surface: "cobblestone" }), "setts");
  assert.equal(pavingOf({ highway: "pedestrian", surface: "paving_stones:30" }), "slabs");
  assert.equal(pavingOf({ highway: "pedestrian", surface: "bricks" }), "slabs");
  assert.equal(isPaved({ highway: "pedestrian", surface: "asphalt" }), false);
  assert.equal(isPaved({ highway: "pedestrian", surface: "paved" }), false);
  assert.equal(isPaved({ highway: "pedestrian" }), false);
  assert.equal(isPaved({ highway: "living_street", surface: "sett" }), false);
});

test("a paved walking street leaves the streets for cars, and a bridge, a square and asphalt stay", () => {
  const sett = { highway: "pedestrian", surface: "sett" };
  const streets = [way(1, sett), way(2, { ...sett, bridge: "yes" }), way(3, { highway: "pedestrian", surface: "asphalt" }), way(4, { highway: "residential", surface: "sett" }), way(5, { ...sett, area: "yes" })];
  assert.deepEqual(streets.filter((w) => !leavesStreets(w.tags)).map((w) => w.id), [2, 3, 4, 5]);
  assert.equal(leavesStreets({ ...sett, bridge: "no" }), true);
  // A city that doesn't ask for it keeps every street.
  assert.equal(pavesWalks(CHICAGO), false);
  pavedWalks(CHICAGO, streets);
  assert.equal(streets.length, 5);
});

test("street.json gets the paved streets and squares alone, the small setts first, also under a building, and no cycle tracks", () => {
  const square = [[0, 100], [20, 100], [20, 120], [0, 120], [0, 100]];
  const made = paths([
    way(1, { highway: "pedestrian", surface: "paving_stones" }, [[0, 200], [40, 200]]),
    way(2, { highway: "pedestrian", surface: "sett", name: "Rue du Gros-Horloge" }),
    way(3, { highway: "pedestrian", surface: "sett", tunnel: "building_passage" }, [[40, 0], [60, 0]]),
    way(4, { highway: "pedestrian", surface: "asphalt" }, [[0, 30], [40, 30]]),
    way(5, { highway: "pedestrian", surface: "paving_stones", area: "yes" }, square),
    way(6, { highway: "pedestrian", surface: "sett", tunnel: "yes" }, [[0, 60], [40, 60]]),
    way(7, { highway: "cycleway" }, [[0, 90], [40, 90]]),
  ]);
  assert.deepEqual(made.walk, [[7, 0, 0, 40, 0], [4, 40, 0, 60, 0], [4, 0, 200, 40, 200]]);
  assert.equal(made.plazas.length, 1);
  assert.deepEqual(made.setts, [2, 0]);
  assert.deepEqual([made.cycles, made.blue], [[], []]);
});

test("a square with lawns in it is paved around them, also when another lawn lies between one and the nearest corner", () => {
  const outer = box(0, 0, 100), far = box(40, 40, 20), near = box(10, 10, 20);
  // The nearest corner of the edge to the far lawn is behind the near one, so its cut starts from the near lawn.
  for (const holes of [[far, near], [near, far]]) {
    const ring = withHoles(outer, holes);
    assert.equal(ring.length / 2, 4 + 2 * 6);
    assert.equal(filled(ring), 100 * 100 - 2 * 20 * 20);
  }
  // The same from the map, where the square is a relation of an edge and a lawn.
  const ring = (flat, role) => ({ type: "way", role, geometry: [...Array(flat.length / 2 + 1).keys()].map((i) => ({ lon: flat[(i * 2) % flat.length], lat: flat[(i * 2 + 1) % flat.length] })) });
  const made = paths([{ type: "relation", id: 1, tags: { type: "multipolygon", highway: "pedestrian", surface: "sett" }, members: [ring(outer, "outer"), ring(near, "inner")] }]);
  assert.deepEqual(made.setts, [0, 1]);
  assert.equal(filled(made.plazas[0]), 100 * 100 - 20 * 20);
});

test("a walking street stops at the edge of a paved square, whose own paving counts inside it", () => {
  const square = box(0, 0, 20);
  assert.deepEqual(outsideOf([[7, -10, 10, 30, 10]], [square]), [[7, -10, 10, 0, 10], [7, 20, 10, 30, 10]]);
  assert.deepEqual(outsideOf([[7, 5, 5, 15, 15]], [square]), []);
  assert.deepEqual(outsideOf([[7, 40, 0, 60, 0]], [square]), [[7, 40, 0, 60, 0]]);
});

test("between houses the paving runs from wall to wall, and an open side stays as it is", () => {
  // Houses 4.7 m north of the middle line and 2.7 m south of it, along a street that the map gives 7 m.
  const north = [0, 9.4, 100, 9.4, 100, 40, 0, 40], south = [0, -5.4, 100, -5.4, 100, -40, 0, -40], street = [7, 0, 0, 100, 0];
  // It moves 1 m north and becomes 8 m wide: from 0.3 m inside one wall to 0.3 m inside the other.
  assert.deepEqual(betweenWalls([street], [north, south]), [[8, 0, 2, 100, 2]]);
  // With houses on the north side alone, the south side keeps its 3.5 m.
  assert.deepEqual(betweenWalls([street], [north]), [[8.5, 0, 2, 100, 2]]);
  // Walls far away, or along less than half of it, change nothing.
  assert.deepEqual(betweenWalls([street], [[0, 30, 100, 30, 100, 40, 0, 40]]), [street]);
  assert.deepEqual(betweenWalls([street], [[0, 9.4, 30, 9.4, 30, 40, 0, 40]]), [street]);
  assert.deepEqual(betweenWalls([street], []), [street]);
});

test("a shop keeps its sign on a walking street or a paved square, though cars drive past another wall", () => {
  // A block of 20 m, in half meters. Cars drive along its east wall, and people walk along its south wall. The shop is just inside the south wall.
  const ground = () => 0, world = worldOf(solidsOf({ buildings: [["w1", 20, 0, 0, 40, 0, 40, 40, 0, 40]] }, ground, true), ground, []);
  const cars = [[6, 52, -200, 52, 200]], shop = { id: "n1", kind: "cafe", name: "Cafe", at: [0, 0] }, none = { walk: [], plazas: [], cycles: [], blue: [] };
  const faces = (roads) => { const s = hang(world, roads, shop, [4, -1], new Map()); return [Math.round(s.nx) + 0, Math.round(s.nz) + 0]; };
  // With the streets for cars alone, it would turn to them.
  assert.deepEqual(faces(roadsOf(cars)), [1, 0]);
  // A walking street 8 m wide from wall to wall, and then a square whose edge runs half a meter from the wall.
  const street = shopStreets(cars, { ...none, walk: [[8, -40, -8, 80, -8]] });
  assert.deepEqual(faces(street), [0, 1]);
  assert.deepEqual(faces(shopStreets(cars, { ...none, plazas: [[-40, -60, 80, -60, 80, -1, -40, -1]] })), [0, 1]);
  // The street has no width for them, so an awning 1.1 m deep still fits over it.
  assert.ok(street.edge(4, 1.1) > 0.35);
});
