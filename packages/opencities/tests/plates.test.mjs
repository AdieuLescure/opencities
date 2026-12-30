import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Scene } from "three";
import { groundOf } from "../src/engine/hills.ts";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { cornersOf, mount, onPost, outsideOf, platesOf, sheetOf, stripOf } from "../src/engine/explore/plates.ts";
import { AMSTERDAM, LONDON, NEW_YORK, PARIS, PLATED } from "../src/engine/explore/plate-styles.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { roadFactsOf } from "../src/engine/road-facts.ts";
import { project } from "../src/builder/geo.mjs";
import { projectedDistricts } from "../src/engine/explore/signs/districts.js";
import * as lettering from "../src/engine/explore/signs/index.js";

test("wall plates use the same lettering and proportions as street posts", () => {
  for (const [style, blade, name] of [[PARIS, "paris", "Rue des Écouffes"], [LONDON, "london", "Albert Street"], [AMSTERDAM, "amsterdam", "Bellamydwarsstraat"]]) {
    const size = lettering.measure(blade, { name });
    const plate = sheetOf(style, name);
    assert.ok(Math.abs(plate.wide / plate.tall - size.width / size.height) < 1e-8);
    assert.ok(plate.wide <= 2.5);
  }
});
test("East 40th Street uses the SheetMetalSigns blade, with brown only in historic districts", () => {
  const { style, other } = PLATED["us/new-york"];
  const name = "East 40th Street";
  const corner = { name, post: { x: 0, z: 0, dx: 1, dz: 0 } };
  for (const [base, ink] of [[style, "#006b4d"], [other.style, "#6e3226"]]) {
    const plate = onPost({ ground: () => 0, floor: () => 0, push: () => false }, roadsOf([]), corner, base);
    const expected = lettering.measure("new-york", { name });
    assert.equal(plate.wide, expected.width);
    assert.equal(plate.tall, expected.height);
    assert.ok(lettering.toSVG(base.blade, { name }).includes(ink));
  }
  assert.deepEqual(lettering.abbreviate(style.blade, name), { name: "E 40", prefix: "", suffix: "ST" });
  assert.equal(lettering.abbreviate(style.blade, "North End Avenue").name, "NORTH END");
  assert.equal(lettering.abbreviate(style.blade, "West 155th Street (surface)").name, "W 155");
});
test("four posts at a crossing, each with both names and off both streets", () => {
  const roads = [[12, -100, 0, 0, 0, 100, 0], [8, 0, -100, 0, 0, 0, 100]], all = cornersOf(roads, (i) => ["Main Street", "Oak Street"][i], undefined, undefined, true).all();
  assert.equal(all.length, 8);
  assert.equal(new Set(all.map((c) => `${c.post.x},${c.post.z}`)).size, 4);
  for (const { post, name } of all) { assert.ok(Math.abs(post.z) > 6 && Math.abs(post.x) > 4); assert.equal(Math.abs(name === "Main Street" ? post.dx : post.dz), 1); }
});
test("a street goes on into the next piece with its name, and not around a bend or into another street", () => {
  const ends = (next, name = "Main Street") => { const c = cornersOf([[8, 0, 0, 10, 0], [8, 0, -100, 0, 0, 0, 100], [8, 10, 0, ...next]], (i) => ["Main Street", "Oak Street", name][i]).all().find((q) => q.name === "Main Street" && q.line[0].x === 0); return c.line.at(-1); };
  assert.deepEqual(ends([200, 0]), { x: 100, z: -0 });
  assert.equal(ends([10, 200]).x, 5);
  assert.equal(ends([200, 0], "Elm Street").x, 5);
});
test("no plates where nothing meets", () => {
  const names = (i) => (i < 2 ? "Rue A" : undefined);
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0]], names).all().length, 0);
  // Two ways from the crossing, on both sides of the street.
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 200, 0, 200, 300]], names).all().length, 4);
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 400, 0], [6, 200, 0, 200, 300]], names, (p) => p.x < 90).all().length, 0, "only the part of the city that has plates");
  assert.equal(cornersOf([[6, 0, 0, 200, 0], [6, 200, 0, 200, 300]], (i) => ["Pont A", undefined][i], undefined, PARIS.bare).all().length, 0, "a bridge has no houses");
});

test("plates are over the shopfronts, on one line at each building", () => {
  assert.ok(Math.abs(stripOf({ low: 20, high: 40 }, 20) - 24.1) < 1e-9);
  assert.equal(stripOf({ low: 20, high: 40 }, 20.8), stripOf({ low: 20, high: 40 }, 20), "a sloping street keeps the line");
  assert.ok(stripOf({ low: 20, high: 40 }, 23) > 25.4, "one floor up where the street is much higher");
});
test("a wall reserves the exact district plate before its font loads", (t) => {
  const ring = [[5, -5], [45, -5], [45, -45], [5, -45]].map(([x, z]) => ({ x, y: -z }));
  const world = worldOf([{ id: "", ring, low: 0, high: 20, box: { min: { x: 5, z: -45 }, max: { x: 45, z: -5 } } }], () => 0, []);
  const roads = [[12, 0, 0, 200, 0], [12, 0, 0, 0, 200]];
  const local = { ...LONDON, blade: "london-chinatown", name2: "爵祿街" };
  globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
  t.after(() => { delete globalThis.document; });
  const plates = platesOf(new Scene(), world, roads, (i) => ["Gerrard Street", "Other Street"][i], () => true,
    (_, name) => name === "Gerrard Street" ? { ...local } : LONDON, LONDON, roadsOf(roads), {}, true, "/fonts");
  t.after(() => plates.dispose());
  const plate = plates.around(0, 0).find((p) => p.name === "Gerrard Street");
  assert.deepEqual(plate.style, local);
  assert.equal(plate.wide, lettering.measure(local.blade, { name: plate.name, name2: local.name2 }).width);
  plates.follow({}, 500, 500, []);
  assert.equal(plates.around(0, 0).find((p) => p.name === plate.name), plate, "a wall refresh reuses the district face");
});
test("plates at a corner are as close to it, and as high", () => {
  // Two streets of 6 m that cross, with a house of 20 m in the corner 5 m from both, on a slope.
  const ring = [[5, -5], [45, -5], [45, -45], [5, -45]].map(([x, z]) => ({ x, y: -z })), house = { id: "", ring, low: 0, high: 20, box: { min: { x: 5, z: -45 }, max: { x: 45, z: -5 } } };
  const names = (i) => ["Rue A", "Rue B"][i], world = worldOf([house], (x) => x / 60, []);
  const [a, b] = cornersOf([[12, 0, 0, 200, 0], [12, 0, 0, 0, 200]], names).all().map((c) => mount(world, c, PARIS)).filter(Boolean);
  assert.equal(a.y, b.y);
  const off = (p) => Math.hypot(p.x - 5, p.z + 5) - p.wide / 2;
  assert.ok(off(a) > 0.34 && off(a) < 0.45 && off(b) > 0.34 && off(b) < 0.45, `${off(a)} ${off(b)}`);
});
