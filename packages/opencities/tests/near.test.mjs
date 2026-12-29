import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import * as THREE from "three";
import { checkNear } from "../src/check.mjs";
import { nearby, readNear } from "../src/engine/near.ts";

const file = (f) => readFileSync(new URL(`../../../places/gb/london/near/${f}`, import.meta.url));
const buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

function phone(t, boxes) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const camera = new THREE.PerspectiveCamera(55, 1.5, 0.3, 2000), shown = new Set(), requests = [];
  const spots = boxes.map(([index, x, z, width, height, depth = 10]) => {
    const at = new THREE.Vector3(x, 0, z), box = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(width, height, depth));
    return { index, at, box, sections: { triangles: 80_000, get: async () => { requests.push(index); return []; } } };
  });
  const renderer = { compileAsync: async () => {}, info: { programs: [] } };
  let wake;
  const loader = nearby(spots, "", {
    small: true, scene: new THREE.Scene(), skin: { defines: {}, uniforms: { uSun: { value: new THREE.Vector3() } } },
    swap(index, detailed) { if (detailed) shown.add(index); else shown.delete(index); },
    sections(index) { shown.add(index); return () => shown.delete(index); },
  }, () => wake?.());
  t.after(() => loader.dispose());
  const step = async (ms = 0) => { t.mock.timers.tick(ms); loader.step(renderer, camera); await Promise.resolve(); };
  const awakened = () => new Promise((resolve) => { wake = resolve; });
  return { camera, shown, requests, spots, step, awakened };
}

const palace = [2, 0, -300, 280, 100], behind = [3, 0, 50, 60, 40], edge = [4, 180, -100, 200, 120];
test("a landmark keeps its detail through a quick turn but yields when the view settles", async (t) => {
  const { camera, shown, requests, step } = phone(t, [[1, 0, -100, 10, 10], palace, behind, edge]);
  await step();
  await step();
  assert.deepEqual(requests, [2]);
  assert.deepEqual([...shown], [2]);
  for (let i = 1; i <= 24; i++) {
    camera.rotation.y = i * Math.PI / 6;
    await step(100);
  }
  assert.deepEqual(requests, [2]);
  camera.rotation.y = Math.PI;
  await step();
  await step(400);
  assert.deepEqual(requests, [2, 3]);
  assert.deepEqual([...shown], [3]);
  camera.rotation.y = 0;
  await step();
  await step(400);
  assert.deepEqual([...shown], [2]);
});

test("a steady five-degree-per-second pan can replace detail without stopping", async (t) => {
  const { camera, shown, step } = phone(t, [palace, behind]);
  await step();
  for (let i = 1; i <= 360; i++) {
    camera.rotation.y = i * Math.PI / 360;
    await step(100);
  }
  assert.deepEqual([...shown], [3]);
});

test("a lighter landmark can use spare room while the leading replacement waits", async (t) => {
  const { camera, shown, step, spots } = phone(t, [palace, behind, [9, 0, 150, 10, 10]]);
  spots[2].sections.triangles = 40_000;
  await step();
  camera.rotation.y = Math.PI;
  await step();
  assert.deepEqual([...shown], [2, 9]);
  await step(400);
  assert.deepEqual([...shown].sort(), [3, 9]);
});

test("a model that only seemed to fit waits before eviction without downloading twice", async (t) => {
  const { shown, step, spots, awakened } = phone(t, [palace]);
  spots[0].sections.triangles = 90_000;
  await step();
  const at = new THREE.Vector3(0, 0, -50);
  spots.push({ index: 10, name: "county-hall", at, box: new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(80, 60, 10)) });
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(file("county-hall-small.bin")));
  const decoded = awakened();
  await step();
  await decoded;
  assert.deepEqual([...shown], [2]);
  await step(100);
  assert.deepEqual([...shown], [2]);
  t.mock.timers.tick(400);
  const mounted = awakened();
  await step();
  await mounted;
  assert.deepEqual([...shown], [10]);
  assert.equal(fetch.mock.callCount(), 1);
});

test("a sliver crossing the edge of the screen repeatedly doesn't displace steady detail", async (t) => {
  const { camera, requests, step } = phone(t, [edge, [5, 0, -500, 10, 10]]);
  for (let i = 0; i < 12; i++) {
    camera.position.x = i % 2 ? -1.95 : -2.05;
    await step(100);
  }
  assert.deepEqual(requests, [5]);
});

test("looking down the length of an enclosing landmark counts more than its distant end", async (t) => {
  const { requests, step } = phone(t, [palace, [6, 0, -49.5, 2, 4, 101]]);
  await step();
  assert.deepEqual(requests, [6]);
});

test("looking out from the edge of a loose box still favors the palace across the river", async (t) => {
  const { requests, step } = phone(t, [palace, [7, 0, 65, 240, 58, 135]]);
  await step();
  assert.deepEqual(requests, [2]);
});

test("a long wall beside the camera fills the right side even when its near end is behind us", async (t) => {
  const { requests, step } = phone(t, [palace, [8, 6, -45, 10, 12, 110]]);
  await step();
  assert.deepEqual(requests, [8]);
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
