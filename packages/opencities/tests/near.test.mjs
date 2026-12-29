import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import * as THREE from "three";
import { checkNear } from "../src/check.mjs";
import { nearby, readNear } from "../src/engine/near.ts";

const file = (f) => readFileSync(new URL(`../../../places/gb/london/near/${f}`, import.meta.url));
const buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

test("a landmark keeps its detail through a quick turn but yields when the view settles", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const camera = new THREE.PerspectiveCamera(55, 1.5, 0.3, 2000), shown = new Set(), requests = [];
  const spot = (index, x, z, width, height) => {
    const at = new THREE.Vector3(x, 0, z), box = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(width, height, 10));
    return { index, at, box, sections: { triangles: 80_000, get: async () => { requests.push(index); return []; } } };
  };
  const small = spot(1, 0, -100, 10, 10), palace = spot(2, 0, -300, 280, 100), behind = spot(3, 0, 50, 60, 40);
  // A large facade barely peeking in at the right edge must not count at its full size.
  const edge = spot(4, 180, -100, 200, 120);
  const loader = nearby([small, palace, behind, edge], "", {
    small: true, skin: { uniforms: { uSun: { value: new THREE.Vector3() } } },
    sections(index) { shown.add(index); return () => shown.delete(index); },
  }, () => {});
  const step = async () => { loader.step(null, camera); await Promise.resolve(); };
  await step();
  await step();
  assert.deepEqual(requests, [palace.index]);
  assert.deepEqual([...shown], [palace.index]);
  for (let i = 1; i <= 24; i++) {
    camera.rotation.y = i * Math.PI / 6;
    await step();
    t.mock.timers.tick(100);
  }
  assert.deepEqual(requests, [palace.index]);
  camera.rotation.y = Math.PI;
  await step();
  t.mock.timers.tick(400);
  await step();
  assert.deepEqual(requests, [palace.index, behind.index]);
  assert.deepEqual([...shown], [behind.index]);
  camera.rotation.y = 0;
  await step();
  t.mock.timers.tick(400);
  await step();
  assert.deepEqual([...shown], [palace.index]);
  loader.dispose();
});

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
