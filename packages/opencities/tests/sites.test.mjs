import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { project } from "../src/builder/geo.mjs";
import { cornersOf } from "../src/builder/models.mjs";
import { addSites, saveSites, vacant } from "../src/builder/sites.mjs";
import { groundOf } from "../src/engine/hills.ts";
import { modelGeometry } from "../src/engine/models.ts";

const place = { center: [51, 0], reach: 1000 }, p = project(place.center);
const square = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];
const way = (id, tags, r) => ({ type: "way", id, tags, geometry: [...square(r), square(r)[0]].map(p.from) });

test("an empty construction lot supersedes its nested tower, not at the planned height", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sites-")), scene = { buildings: [] };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tower = way(1, { building: "construction", height: "374" }, 20);
  saveSites(dir, place, scene, [tower, way(2, { landuse: "construction" }, 60)], () => {});
  assert.equal(addSites(dir, place, scene, groundOf), 1);
  const [model] = scene.models, corners = cornersOf(model);
  assert.equal(model.id, "w2");
  assert.ok(model.open && model.hollow);
  assert.ok(corners.every(([x, z, y]) => Math.abs(x) < 310 && Math.abs(y) < 310 && z < 600));
  assert.ok(corners.some(([, z]) => z > 300));
  const lights = model.faces.filter(([, kind]) => kind === "lit").flatMap((face) => face.slice(2));
  assert.ok(lights.length && lights.every((i) => corners[i][1] > 300));
  assert.ok(modelGeometry([model], () => 0).attributes.position.array.every(Number.isFinite));
  const next = { buildings: [] };
  saveSites(dir, place, next, [tower], () => {});
  addSites(dir, place, next, groundOf);
  assert.ok(cornersOf(next.models[0]).every(([, z]) => z < 50));
  assert.ok(!next.models[0].faces.some(([, kind]) => kind === "lit"));
  saveSites(dir, place, next, [way(1, { building: "apartments" }, 20)], () => {});
  assert.ok(!existsSync(join(dir, "sites.json")));
});

test("completed buildings, other models and streets crossing a site win over construction", () => {
  const sites = [["w1136100460", square(60)]];
  assert.deepEqual(vacant({ completed: [{ id: "w1136100460" }] }, { buildings: [] }, sites), []);
  for (const scene of [
    { buildings: [["w5", 20, ...square(10).flat()]] },
    { models: [{ id: "w9", corners: [-20, 0, -20, 40, 90, 40] }] },
    { roads: [[6, -90, 0, 90, 0]] },
    { decks: [[6, 0, -90, 12, 0, 90, 12]] },
  ]) assert.deepEqual(vacant(place, { buildings: [], ...scene }, sites), []);
});
