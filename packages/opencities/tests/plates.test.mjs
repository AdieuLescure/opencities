import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { namesOf, sameStreet, streetIn } from "../src/builder/street-names.mjs";
import { groundOf } from "../src/engine/hills.ts";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { cornersOf, mount, wordsOf } from "../src/engine/explore/plates.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";

test("the street in an address", () => {
  assert.equal(streetIn("12 bis Rue des Rosiers"), "Rue des Rosiers");
  assert.equal(streetIn("4-6 Rue de l’Hôtel Saint-Paul"), "Rue de l'Hôtel Saint-Paul");
  for (const a of [undefined, "", "Voie B/4", "Simon le Franc", "12, Rue X, 75004 Paris"]) assert.equal(streetIn(a), null, a);
  assert.equal(sameStreet("Rue des Blancs-Manteaux"), sameStreet("rue des blancs manteaux"));
  assert.equal(sameStreet("Rue Jacques Cœur"), sameStreet("Rue Jacques Coeur"));
});
test("a street gets a name only when its addresses agree", () => {
  // In half meters: one street in three pieces, and one across it.
  const roads = [[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 400, 0, 600, 0], [6, 200, -300, 200, 0]], on = (street, ...xs) => xs.map((x) => ({ at: [x, 14], street }));
  const names = (list) => Object.fromEntries(namesOf(roads, list));
  assert.deepEqual(names([...on("Rue A", 60, 80, 100), ...on("Rue A", 500, 520)]), { 0: "Rue A", 1: "Rue A", 2: "Rue A" }, "the piece between has it too");
  assert.deepEqual(names(on("Rue A", 80)), {}, "one address isn't enough");
  assert.deepEqual(names([...on("Rue A", 60, 80), ...on("Rue B", 90, 100)]), {}, "they disagree");
});
test("the kind of street has its own line", () => { assert.deepEqual(wordsOf("Rue des Écouffes"), ["RUE", "DES ÉCOUFFES"]); assert.deepEqual(wordsOf("Broadway"), ["", "BROADWAY"]); });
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
