import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { namesOf } from "../src/builder/street-names.mjs";
import { groundOf } from "../src/engine/hills.ts";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { cornersOf, mount, stripOf, wordsOf } from "../src/engine/explore/plates.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";

test("a piece of street has the name of the ground it lies on", () => {
  // In half meters: one street in two pieces, one across it, and a path beside them.
  const roads = [[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 200, -300, 200, 0], [3, 0, 100, 300, 100]], box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const a = { name: "Rue A", areas: [[box(0, -12, 190, 12)], [box(210, -12, 400, 12)]] }, b = { name: "Rue B", areas: [[box(188, -300, 212, 12)]] };
  const names = (streets, within) => Object.fromEntries(namesOf(roads, streets, within));
  assert.deepEqual(names([a, b]), { 0: "Rue A", 1: "Rue A", 2: "Rue B" });
  assert.deepEqual(names([a, b], (line) => line[0][0] === 0), { 0: "Rue A" }, "only the part of the city that has plates");
  assert.deepEqual(names([{ name: "Rue C", areas: [[box(-10, -12, 60, 12)]] }]), {}, "a corner of it isn't enough");
  assert.deepEqual(names([{ name: "Place D", areas: [[box(-50, -50, 450, 50), box(-10, -20, 410, 20)]] }]), {}, "a hole isn't part of the ground");
  assert.deepEqual(names([a, { ...a, name: "Passage A" }]), {}, "two names for the same ground");
});
test("the kind of street has its own line", () => { assert.deepEqual(wordsOf("Rue des Écouffes"), ["RUE", "DES ÉCOUFFES"]); assert.deepEqual(wordsOf("Broadway"), ["", "BROADWAY"]); });
test("a long name takes two lines", () => {
  assert.deepEqual(wordsOf("Rue des Hospitalières Saint-Gervais"), ["RUE", "DES HOSPITALIÈRES", "SAINT-GERVAIS"]);
  assert.deepEqual(wordsOf("Rue Vieille du Temple"), ["RUE", "VIEILLE", "DU TEMPLE"]);
  assert.deepEqual(wordsOf("Rue Constantinopolitaine"), ["RUE", "CONSTANTINOPOLITAINE"], "one word stays whole");
});
test("no plates where nothing meets", () => {
  const names = { list: ["Rue A"], roads: [[0, 0, 0, 200, 0], [0, 200, 0, 400, 0]] };
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0]], names).length, 0);
  // Two ways from the crossing, on both sides of the street.
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 200, 0, 200, 300]], names).length, 4);
});

test("plates in the Marais are on outside walls beside their own street", () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../../places/fr/paris/${f}`, import.meta.url), "utf8")), scene = read("scene.json"), { names } = read("street.json"), ground = groundOf(scene.hills);
  const world = worldOf(solidsOf(scene, ground, true), ground, scene.decks ?? []), corners = cornersOf(scene.roads, names), plates = corners.map((c) => mount(world, c)).filter(Boolean), net = roadsOf(scene.roads);
  assert.ok(plates.length > corners.length * 0.5, `${plates.length} of ${corners.length}`);
  const own = new Map(names.roads.map(([n, ...ends]) => [ends.join(), names.list[n]]));
  let astray = 0;
  for (const p of plates) {
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-6);
    // The street is in front of the plate, and never behind it.
    const x = p.x + p.nx * 2, z = p.z + p.nz * 2;
    if (![...net.near(x, z, 14)].some((q) => own.get([scene.roads[q.road][1], scene.roads[q.road][2], scene.roads[q.road].at(-2), scene.roads[q.road].at(-1)].join()) === p.name && net.away(q, x, z) < q.width / 2 + 9)) astray++;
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
  const names = { list: ["Rue A", "Rue B"], roads: [[0, 0, 0, 200, 0], [1, 0, 0, 0, 200]] }, world = worldOf([house], (x) => x / 60, []);
  const [a, b] = cornersOf([[12, 0, 0, 200, 0], [12, 0, 0, 0, 200]], names).map((c) => mount(world, c)).filter(Boolean);
  assert.equal(a.y, b.y);
  const off = (p) => Math.hypot(p.x - 5, p.z + 5) - p.wide / 2;
  assert.ok(off(a) > 0.34 && off(a) < 0.45 && off(b) > 0.34 && off(b) < 0.45, `${off(a)} ${off(b)}`);
});
