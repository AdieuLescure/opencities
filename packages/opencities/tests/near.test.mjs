import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import * as THREE from "three";
import { placeModel } from "../src/builder/models.mjs";
import { checkNear } from "../src/check.mjs";
import { isOut, readNear } from "../src/engine/near.ts";

const file = (f) => readFileSync(new URL(`../../../places/gb/london/near/${f}`, import.meta.url));
const buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

test("a detailed landmark unpacks to its real size", () => {
  const n = readNear(buffer(gunzipSync(file("elizabeth-tower.bin")))), box = new THREE.Box3();
  for (let i = 0; i < n.head.corners; i++) box.expandByPoint(new THREE.Vector3(...[0, 1, 2].map((j) => n.head.low[j] + n.place[i * 4 + j] * n.head.step)));
  assert.ok(Math.abs(box.max.y - 96) < 2, `${box.max.y} m tall`);
  assert.ok(n.index.every((v) => v < n.head.corners));
  assert.equal(String.fromCharCode(...n.image.slice(8, 12)), "WEBP");
});
test("a file that is cut short is refused", () => {
  const b = gunzipSync(file("elizabeth-tower-small.bin")).subarray(0, 90_000);
  assert.throws(() => readNear(buffer(b)), /cut short/);
  assert.match(checkNear(["a"], ["a.bin", "a-small.bin"], () => gzipSync(b)).join(), /cut short/);
});
test("each detailed landmark needs a full file and a small one, and nothing else", () => {
  assert.match(checkNear(["a"], ["a.bin", "b.bin"], () => file("tower-bridge.bin")).join(), /b\.bin belongs to no model.*a-small\.bin is missing/);
});
test("what is only there after dark stays away by day, and everything else is always there", () => {
  assert.deepEqual([isOut({ night: true }, false), isOut({ night: true }, true), isOut({}, false), isOut({}, true)], [false, true, true, true]);
  const m = { id: "a", building: "w1", at: [0, 0], near: true, partly: true, corners: [0, 0, 0, 1, 0, 0, 0, 1, 0], faces: [["#ffffff", "plain", 0, 1, 2]] };
  assert.equal(placeModel({ ...m, night: true }, [0, 0], () => 0).night, true);
  assert.equal("night" in placeModel(m, [0, 0], () => 0), false);
});
