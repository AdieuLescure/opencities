import assert from "node:assert/strict";
import { test } from "node:test";
import { answersFrom, boxAround, squaresOf } from "../src/builder/osm-pack.mjs";

const at = (lat, lon) => ({ lat, lon }), ask = answersFrom({ elements: [
  { type: "node", id: 1, ...at(1, 1), tags: { amenity: "bench" } }, { type: "node", id: 2, ...at(9, 9), tags: { amenity: "bench" } },
  { type: "way", id: 3, geometry: [at(0, 0), at(2, 2)], tags: { highway: "service" } }, { type: "way", id: 4, geometry: [at(0, 0), at(2, 2)], tags: { highway: "service", service: "driveway" } },
  { type: "relation", id: 5, members: [{ type: "way", ref: 9, geometry: [at(1, 1), at(3, 3)] }], tags: { building: "yes" } } ] });
const idsOf = (list) => list.map((e) => e.id);

test("a saved map answers like the free service", () => {
  assert.deepEqual(idsOf(ask('[out:json][timeout:60];(nwr["amenity"="bench"](0,0,3,3););out body geom;')), [1]);
  assert.deepEqual(idsOf(ask('[out:json];way["highway"="service"][!"service"](0,0,3,3);out body geom;')), [3]);
  assert.deepEqual(idsOf(ask("[out:json];relation(id:5,6);out body geom;")), [5]);
  assert.deepEqual(ask('[out:json];wr["building"](0,0,3,3);out tags center;')[0].center, at(2, 2));
});
test("what a line crosses counts, even when no corner lies inside", () => assert.deepEqual(idsOf(ask('[out:json];way["highway"][!"service"](0.5,0.5,1.5,1.5);out geom;')), [3]));
test("changing an answer doesn't change the map", () => { ask("[out:json];relation(id:5);out;")[0].tags.building = "no"; assert.equal(ask("[out:json];relation(id:5);out;")[0].tags.building, "yes"); });
test("a question it can't read is an error, not an empty map", () => assert.throws(() => ask('[out:json];area["name"="x"];way(around:50);out;')));
test("the squares cover the whole box", () => { const box = boxAround({ center: [44.505, 0.177], reach: 3800 }), all = squaresOf(box, 6); assert.equal(all.length, 36); assert.ok(Math.abs(all[0][0] - box[0]) < 1e-5 && Math.abs(all[35][3] - box[3]) < 1e-5); });
