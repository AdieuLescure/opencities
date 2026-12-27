import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { project } from "../src/builder/geo.mjs";
import { cornersOf } from "../src/builder/models.mjs";
import { buildScene, parksIn } from "../src/builder/scene.mjs";
import { siteModel } from "../src/builder/site-model.mjs";
import { addSites, saveSites, vacant } from "../src/builder/sites.mjs";
import { groundOf } from "../src/engine/hills.ts";
import { modelGeometry } from "../src/engine/models.ts";

const place = { center: [51, 0], reach: 1000 }, p = project(place.center);
const square = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];
const way = (id, tags, r) => ({ type: "way", id, tags, geometry: [...square(r), square(r)[0]].map(p.from) });

test("flat ground keeps the same triangles, and dirt folds over a ridge without cracks", () => {
  const make = (ground) => siteModel("w2", square(60), ground), flat = make(() => 0);
  assert.equal(flat.faces.reduce((n, f) => n + (f.length - 2) / 3, 0), 852);
  const model = make((x) => 6 - 0.45 * Math.abs(x - 3.2)), points = cornersOf(model), edges = new Map();
  const dirt = model.faces.find(([color]) => color === "#b39a79").slice(2);
  for (let i = 0; i < dirt.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = dirt[i + j], b = dirt[i + (j + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
    edges.set(key, (edges.get(key) ?? 0) + 1);
    // Corners are in decimeters. Check the exact crossing, not just the vertices.
    const [x, h] = points[a], [u, v] = points[b];
    if (x <= 32 && u > 32) assert.ok(h + (v - h) * (32 - x) / (u - x) >= 60);
  }
  for (const [key, count] of edges) {
    const [a, b] = key.split(",").map((i) => points[i]);
    assert.equal(count, [0, 2].some((i) => a[i] === b[i] && Math.abs(a[i]) === 300) ? 1 : 2, key);
  }
});

test("an empty construction lot supersedes its nested tower, not at the planned height", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sites-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tower = way(1, { building: "construction", height: "374" }, 20);
  const map = { buildings: [tower], parts: [], ground: [way(2, { landuse: "construction" }, 60)] };
  const { scene } = buildScene({ ...place, kind: "city", map });
  assert.equal(scene.buildings.length, 0);
  assert.equal(scene.green.length, 0);
  assert.deepEqual(parksIn(map, place.center), []);
  saveSites(dir, place, scene, [...map.buildings, ...map.ground], () => {});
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

test("a busy map keeps every separated construction yard through preparation", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sites-")), scene = { buildings: [] };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const yards = Array.from({ length: 40 }, (_, i) => ({
    ...way(i + 1, { landuse: "construction" }, 20),
    geometry: [...square(20), square(20)[0]].map(([x, y]) => p.from([x + (i - 20) * 60, y])),
  }));
  saveSites(dir, place, scene, yards, () => {});
  assert.equal(addSites(dir, place, scene, groundOf), yards.length);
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
