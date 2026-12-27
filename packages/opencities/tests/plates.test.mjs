import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { groundOf } from "../src/engine/hills.ts";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { cornersOf, mount, platedIn, stripOf, wordsOf } from "../src/engine/explore/plates.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { roadFactsOf } from "../src/engine/road-facts.ts";
import { project } from "../src/builder/geo.mjs";

test("the kind of street has its own line", () => { assert.deepEqual(wordsOf("Rue des Écouffes"), ["RUE", "DES ÉCOUFFES"]); assert.deepEqual(wordsOf("Broadway"), ["", "BROADWAY"]); });
test("a long name takes two lines", () => {
  assert.deepEqual(wordsOf("Rue des Hospitalières Saint-Gervais"), ["RUE", "DES HOSPITALIÈRES", "SAINT-GERVAIS"]);
  assert.deepEqual(wordsOf("Rue des Hospitalières-Saint-Gervais"), ["RUE", "DES HOSPITALIÈRES-", "SAINT-GERVAIS"]);
  assert.deepEqual(wordsOf("Rue Vieille du Temple"), ["RUE", "VIEILLE", "DU TEMPLE"]);
  assert.deepEqual(wordsOf("Rue Constantinopolitaine"), ["RUE", "CONSTANTINOPOLITAINE"], "one word stays whole");
});
test("no plates where nothing meets", () => {
  const names = (i) => (i < 2 ? "Rue A" : undefined);
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0]], names).length, 0);
  // Two ways from the crossing, on both sides of the street.
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 200, 0, 200, 300]], names).length, 4);
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 200, 0, 200, 300]], names, (p) => p.x < 90).length, 0, "only the part of the city that has plates");
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 200, 300]], (i) => ["Pont A", undefined][i]).length, 0, "a bridge has no houses");
});

test("plates in the Marais are on outside walls beside their own street", () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../../places/fr/paris/${f}`, import.meta.url), "utf8")), scene = read("scene.json"), place = read("place.json"), facts = roadFactsOf(read("road-facts.json"), scene), nameOf = (i) => facts.road(i)?.name, ground = groundOf(scene.hills);
  const world = worldOf(solidsOf(scene, ground, true), ground, scene.decks ?? []), [[x0, y0], [x1, y1]] = platedIn("fr/paris").map(([lat, lon]) => project(place.center).to({ lat, lon })), corners = cornersOf(scene.roads, nameOf, ({ x, z }) => x * 2 > x0 && x * 2 < x1 && -z * 2 > y0 && -z * 2 < y1), plates = corners.map((c) => mount(world, c)).filter(Boolean), net = roadsOf(scene.roads);
  assert.ok(plates.length > corners.length * 0.5, `${plates.length} of ${corners.length}`);
  let astray = 0;
  for (const p of plates) {
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-6);
    // The street is in front of the plate, and never behind it.
    const x = p.x + p.nx * 2, z = p.z + p.nz * 2;
    if (![...net.near(x, z, 14)].some((q) => nameOf(q.road) === p.name && net.away(q, x, z) < q.width / 2 + 9)) astray++;
  }
  assert.equal(astray, 0);
});
test("plates are over the shopfronts, on one line at each building", () => {
  assert.ok(Math.abs(stripOf({ low: 20, high: 40 }, 20) - 24.1) < 1e-9);
  assert.equal(stripOf({ low: 20, high: 40 }, 20.8), stripOf({ low: 20, high: 40 }, 20), "a sloping street keeps the line");
  assert.ok(stripOf({ low: 20, high: 40 }, 23) > 25.4, "one floor up where the street is much higher");
});
test("plates at a corner are as close to it, and as high", () => {
  // Two streets of 6 m that cross, with a house of 20 m in the corner 5 m from both, on a slope.
  const ring = [[5, -5], [45, -5], [45, -45], [5, -45]].map(([x, z]) => ({ x, y: -z })), house = { id: "", ring, low: 0, high: 20, box: { min: { x: 5, z: -45 }, max: { x: 45, z: -5 } } };
  const names = (i) => ["Rue A", "Rue B"][i], world = worldOf([house], (x) => x / 60, []);
  const [a, b] = cornersOf([[12, 0, 0, 200, 0], [12, 0, 0, 0, 200]], names).map((c) => mount(world, c)).filter(Boolean);
  assert.equal(a.y, b.y);
  const off = (p) => Math.hypot(p.x - 5, p.z + 5) - p.wide / 2;
  assert.ok(off(a) > 0.34 && off(a) < 0.45 && off(b) > 0.34 && off(b) < 0.45, `${off(a)} ${off(b)}`);
});
