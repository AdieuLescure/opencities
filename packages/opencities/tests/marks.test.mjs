import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { flyingOf } from "../src/engine/explore/birds.ts";
import { markOf, STAYS, tracksOf } from "../src/engine/explore/marks.ts";

test("a tire marks a hard floor only while it slides, and a soft one always", () => {
  assert.equal(markOf(false, 0.5, 15), 0);
  assert.ok(markOf(false, 1, 15) > 0.4 && markOf(true, 0.1, 5) > 0.2);
  assert.equal(markOf(true, 1, 0), 0);
});

test("tracks follow the wheels, never cross the map, and never grow without end", () => {
  const all = tracksOf(new THREE.Scene(), {}, () => 0), car = (x, much) => [0, 1, 2, 3].map((i) => ({ x: x + (i < 2 ? 1.3 : -1.3), z: i % 2 ? 0.7 : -0.7, much, soft: false }));
  for (let x = 0; x < 10; x += 0.1) all.follow(car(x, 0), 0);
  assert.equal(all.count, 0);
  for (let x = 10; x < 20; x += 0.1) all.follow(car(x, 0.5), 0);
  assert.ok(all.count > 80 && all.count < 125, `${all.count}`);
  const before = all.count;
  all.follow(car(900, 0.5), 0);
  assert.equal(all.count, before);
  for (let x = 900; x < 1500; x += 0.3) all.follow(car(x, 0.5), 0);
  assert.equal(all.count, STAYS);
});

test("no birds fly at night, and few in the rain", () => {
  assert.equal(flyingOf(1, 0), 0);
  assert.ok(flyingOf(0, 1) < flyingOf(0, 0) / 3);
});
