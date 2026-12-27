import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { addSigns, cornersFrom, signStyle } from "../src/builder/signs.mjs";
import { checkSigns } from "../src/check.mjs";
import { flatten } from "../src/engine/data.ts";
import { groundOf } from "../src/engine/hills.ts";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { signalsNear } from "../src/engine/explore/posts.ts";
import { measure } from "../src/engine/explore/signs/index.js";
import { faceOf, mountSigns, streetSigns } from "../src/engine/explore/street-signs.ts";
import { thingsOf } from "../src/engine/explore/things.ts";

const sf = { center: [37.78, -122.42], reach: 1000, id: "us/san-francisco", name: "San Francisco" };
const corner = [...sf.center, 0, 90, 1, 0];
const file = { source: "OpenStreetMap contributors", license: "ODbL", read: "2026-12-27", style: "san-francisco", nodes: [2], names: [["Market Street"], ["Grant Avenue"]], corners: [corner] };
const way = (id, name, points, tags) => ({
  id, type: "way", tags: { name, highway: "residential", ...tags }, nodes: points.map(([n]) => n),
  geometry: points.map(([, x, y]) => ({ lat: sf.center[0] + y / 111320, lon: sf.center[1] + x / (111320 * Math.cos(sf.center[0] * Math.PI / 180)) })),
});

test("a divided street, split ways and a pedestrian street make one crossing with two bearings", () => {
  const a = [2, 0, -6], b = [3, 0, 6], c = [4, 0, 60];
  const ways = [
    way(1, "Market Street", [[1, -20, -6], a, [5, 20, -6]], { "name:en": "Market Street", "name:zh": "市場街" }),
    way(2, "Market Street", [[6, 20, 6], b, [7, -20, 6]]),
    way(3, "Grant Avenue", [[8, 0, -20], a], { highway: "pedestrian" }),
    way(4, "Grant Avenue", [a, b, c], { highway: "pedestrian" }),
    way(5, "Market Street", [[9, -10, 50], c, [10, 10, 70]]),
  ];
  const data = cornersFrom(ways, sf);
  assert.deepEqual(data, cornersFrom(ways.reverse(), sf));
  assert.deepEqual(data.names, [["Grant Avenue"], ["Market Street", "市場街"]]);
  assert.deepEqual(data.nodes, [2, 4]);
  assert.deepEqual(data.corners[0], [...sf.center, 0, 0, 1, 90]);
  assert.deepEqual(data.corners[1].slice(2), [0, 0, 1, 45]);
});

test("no corner for a crossing without a shared node, a single name, a ramp, a bridge or a tunnel", () => {
  const a = [1, 0, 0], b = [2, 1200, 0], c = [3, 0, 20];
  const ways = [way(1, "Market", [a, b]), way(2, "First", [[4, 0, 0], c]), way(3, "Market", [a, [5, 0, -10]]), way(4, "Outside", [b, [6, 1200, 20]])];
  for (const tags of [{ highway: "motorway" }, { highway: "motorway_link" }, { bridge: "yes" }, { tunnel: "building_passage" }, { name: "" }]) {
    assert.deepEqual(cornersFrom([...ways, way(5, "Second", [a, [7, 0, 40]], tags)], sf).corners, []);
  }
});

test("an unstyled place stops before asking the map service", async () => {
  const folder = new URL("../../../places/us/boston/", import.meta.url);
  assert.equal(signStyle(JSON.parse(readFileSync(new URL("place.json", folder)))), undefined);
  const messages = [];
  await addSigns(folder.pathname, (s) => messages.push(s));
  assert.match(messages[0], /No street sign style/);
});

test("the check rejects bad names, nodes, coordinates, indexes and bearings", () => {
  assert.deepEqual(checkSigns(file, sf), []);
  for (const bad of [{ license: "" }, { nodes: [] }, { names: [["Market Street"], [3]] }, { names: [["Market Street", null], ["Grant"]] }, { names: [["Market"], ["Market"]] }]) {
    assert.ok(checkSigns({ ...file, ...bad }, sf).length);
  }
  for (const [i, v] of [[0, NaN], [1, Infinity], [0, 37], [1, -122.5], [2, -1], [2, 1], [2, 0.1], [4, 2], [3, 360], [5, -1], [5, NaN], [6, 1]]) {
    const row = [...corner]; row[i] = v;
    assert.ok(checkSigns({ ...file, corners: [row] }, sf).length, String(row));
  }
});

const flat = () => 0, roads = roadsOf([[12, -400, 0, 400, 0], [10, 0, -400, 0, 400]]), world = worldOf([], flat, []);
const yes = () => true;
test("two real-size blades run along their streets, both readable from either side", () => {
  const { plates, post } = mountSigns(file, corner, [0, 0], world, roads, yes, yes);
  assert.ok(roads.edge(post.x, post.z) >= 0.5 && Math.abs(post.x) > 5 && Math.abs(post.z) > 6);
  assert.ok(plates[0].y - plates[0].tall / 2 >= 2.89 && plates[0].y + plates[0].tall / 2 < plates[1].y - plates[1].tall / 2);
  for (const [i, p] of plates.entries()) {
    const size = measure(file.style, { name: file.names[i][0] });
    assert.equal(p.tall, size.height);
    const front = faceOf(p, 1, false), back = faceOf(p, -1, false);
    assert.equal(front.nx, -back.nx); assert.equal(front.nz, -back.nz);
    for (const { ax, az, bx, bz, nx, nz } of [front, back]) {
      const dx = bx - ax, dz = bz - az;
      assert.ok(Math.abs(i ? dx : dz) < 1e-8);
      assert.ok(Math.abs(dx * nz - dz * nx - size.width) < 1e-8);
    }
  }
});

test("posts avoid lights, trees, walls and overhead roads and keep the other collisions", () => {
  const things = thingsOf(flat, roads), lights = signalsNear(roads, 0, 0, 100).map((s) => ({ ...s, r: 0.1, tall: 4.4 }));
  const place = (w) => mountSigns(file, corner, [0, 0], w, roads, things.clear, yes);
  const first = place(world).post;
  things.plant(new Int16Array([Math.round(first.x * 2), Math.round(-first.z * 2), 100]));
  things.stand(lights);
  const next = place(world).post;
  assert.ok([first, ...lights].every((p) => Math.hypot(next.x - p.x, next.z - p.z) >= 1.2));
  things.stand([next], true);
  const stops = (p) => things.push({ x: p.x, y: 0, z: p.z }, 0.35, 1.8);
  assert.ok(stops(next) && stops(lights[0]));
  things.stand(lights);
  assert.ok(stops(next));
  things.stand([], true);
  assert.ok(!stops(next) && stops(lights[0]));
  assert.equal(place(worldOf([], flat, [[40, -200, 0, 30, 200, 0, 30]])), null);
  const block = solidsOf({ buildings: [["w1", 20, -40, -40, 40, -40, 40, 40, -40, 40]] }, flat, true);
  assert.equal(place(worldOf(block, flat, [])), null);
});

const walls = solidsOf({ buildings: [["w1", 24, 14, 16, 60, 16, 60, 60, 14, 60]] }, flat, true);
for (const style of ["london", "paris"]) test(`${style} plates stay flush with the two street walls and give shops priority`, () => {
  const here = worldOf(walls, flat, []), place = (w, free) => mountSigns({ ...file, style }, corner, [0, 0], w, roads, yes, free);
  const { plates, post } = place(here, yes);
  assert.equal(post, undefined);
  assert.equal(plates.length, 2);
  assert.ok(plates[0].z === -8 && plates[0].nz === 1);
  assert.ok(plates[1].x === 7 && plates[1].nx === -1);
  for (const p of plates) assert.ok(p.y >= 2.5 && p.y <= 3.5 && Math.hypot(p.x, p.z) <= 12);
  assert.deepEqual(place(here, (s) => s.nz === 0).plates, [plates[1]]);
  assert.equal(place(here, () => false), null);
  assert.equal(place(world, yes), null);
});

test("only nearby signs load fonts, wait for them, and release the sheet and fonts on leaving", async (t) => {
  t.mock.method(performance, "now", () => 0);
  const fonts = new Set(), loaded = Promise.withResolvers(), copies = [];
  const pen = { canvas: {}, setTransform() {}, clearRect() {}, scale() {}, save() {}, translate() {}, setLineDash() {}, fillText() {}, fill() {}, stroke() {}, restore() {} };
  globalThis.document = { fonts, createElement: () => ({ getContext: () => pen }) };
  globalThis.location = { href: "https://example.org/" };
  globalThis.Path2D = class { roundRect() {} };
  globalThis.FontFace = class {
    constructor(family, url, { weight }) { Object.assign(this, { family, url, weight }); }
    async load() { await loaded.promise; this.status = "loaded"; return this; }
  };
  t.after(() => { delete globalThis.document; delete globalThis.location; delete globalThis.Path2D; delete globalThis.FontFace; });
  const renderer = { initTexture() {}, copyTextureToTexture(_, sheet) { copies.push(sheet); } }, scene = new THREE.Scene();
  const signs = streetSigns(scene, worldOf(walls, flat, []), roads, thingsOf(flat, roads), { ...file, style: "london" }, () => [0, 0], {}, true, "https://maps.example/places/../viewer/");
  const follow = (x) => signs.follow(renderer, x, 0, walls, null);
  follow(500);
  assert.equal(fonts.size, 0);
  follow(0);
  assert.equal(fonts.size, 1);
  assert.match([...fonts][0].url, /maps\.example\/viewer\/archivo-narrow-.*\.woff2/);
  assert.equal(copies.length, 0);
  loaded.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  follow(0);
  assert.equal(copies.length, 2);
  assert.equal(copies[0], copies[1]);
  assert.equal(scene.children[0].geometry.drawRange.count, 12);
  let released = false;
  copies[0].addEventListener("dispose", () => { released = true; });
  signs.dispose();
  assert.ok(released && !scene.children.length && !fonts.size);
});

test("San Francisco's corners fit its map and put posts on its sidewalks", () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../../places/us/san-francisco/${f}.json`, import.meta.url)));
  const place = read("place"), file = read("signs"), scene = read("scene");
  assert.deepEqual(checkSigns(file, { ...place, reach: scene.reach }), []);
  const ground = groundOf(scene.hills), project = flatten(place.center), roads = roadsOf(scene.roads);
  const world = worldOf(solidsOf(scene, ground, true), ground, scene.decks ?? []);
  let standing = 0;
  for (const c of file.corners.slice(0, 100)) {
    const [x, y] = project(c), m = mountSigns(file, c, [x / 2, -y / 2], world, roads, yes, yes);
    if (!m) continue;
    const { post } = m;
    assert.ok(roads.edge(post.x, post.z) >= 0.5);
    assert.ok(!world.push({ ...post }, post.r, post.tall));
    standing++;
  }
  assert.ok(standing > 0);
});
