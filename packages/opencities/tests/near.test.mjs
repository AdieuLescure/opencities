import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import * as THREE from "three";
import { checkNear } from "../src/check.mjs";
import { nearby, readNear, ROOM } from "../src/engine/near.ts";
import { lawn, patches } from "../src/engine/lawn.ts";

test("the phone patch stays bounded even on a park-sized triangle, and never grows on a planting bed", () => {
  const place = new Uint16Array([0, 0, 0, 14, 50000, 0, 0, 14, 0, 0, 50000, 14]);
  const normal = new Int8Array(12).fill(124);
  const make = () => lawn(new Uint32Array([0, 1, 2]), place, normal, new Uint8Array(12), new THREE.Vector3(), 0.01, patches.small, { uSnow: { value: 0 } });
  const grass = make();
  grass.follow(new THREE.Vector3(100, 0, 100), 0.016);
  const g = grass.mesh.geometry;
  assert.ok(g.instanceCount > 0 && g.instanceCount * g.index.count / 3 < 26000);
  assert.ok(g.instanceCount <= g.getAttribute("root").count);
  assert.equal(g.getAttribute("root").count * g.index.count / 3, patches.small.cost.triangles);
  grass.follow(new THREE.Vector3(300, 0, 300), 0.016);
  assert.equal(grass.mesh.visible, false);
  grass.dispose();
  place[3] = place[7] = place[11] = 15;
  assert.equal(make(), undefined);
  place[3] = place[7] = place[11] = 14;
  normal.fill(0);
  assert.equal(make(), undefined);
});

test("walking over a sloping lawn keeps roots fixed and leaves the raised path clear", () => {
  const place = new Uint16Array([
    0, 0, 0, 14, 400, 40, 0, 14, 0, 0, 400, 14,
    0, 3, 0, 1, 100, 13, 0, 1, 0, 3, 100, 1,
  ]);
  const index = new Uint32Array([0, 1, 2, 3, 4, 5]), normal = new Int8Array(24).fill(124);
  const snow = { value: 0 }, at = new THREE.Vector3();
  const grass = lawn(index, place, normal, new Uint8Array(24), at.clone(), 0.01, patches.large, { uSnow: snow });
  const { geometry, material } = grass.mesh, roots = geometry.getAttribute("root");
  grass.follow(at, 0.016);
  assert.ok(geometry.instanceCount > 700);
  for (let i = 0; i < geometry.instanceCount; i++) {
    const x = roots.getX(i), z = roots.getZ(i);
    assert.ok(x >= 0 && z >= 0 && x + z >= 0.99999 && x + z <= 4.00001);
    assert.ok(Math.abs(roots.getY(i) - x * 0.1) < 1e-6);
    assert.ok(Math.abs(geometry.getAttribute("slope").getX(i) - 0.1) < 1 / 127);
    assert.equal(geometry.getAttribute("slope").getY(i), 0);
  }
  const first = roots.array.slice(0, geometry.instanceCount * 4);
  assert.ok(grass.hasBlades());
  grass.follow(new THREE.Vector3(0, 5, 0), 0.016);
  assert.ok(geometry.instanceCount > 0 && !grass.hasBlades());
  grass.follow(at, 0);
  grass.follow(at.set(1, 0, 0), 0.016);
  assert.deepEqual(roots.array.slice(0, geometry.instanceCount * 4), first);
  const trail = material.uniforms.uTrail.value;
  assert.ok(trail.x > 0 && trail.x < 1);
  grass.follow(at.set(1.2, 0, 0), 0);
  assert.deepEqual(trail, at);
  grass.follow(at.set(1, 0, 0), 0.016);
  grass.follow(at, 1);
  assert.ok(Math.abs(trail.x - 1) < 0.01);
  grass.follow(undefined, 0);
  assert.equal(grass.mesh.visible, false);
  snow.value = 1;
  grass.follow(at, 0.1);
  assert.equal(grass.mesh.visible, false);
  grass.dispose();
});

test("a phone lawn survives jumps, cancels on drop and yields to neighboring detail", async (t) => {
  const data = readFileSync(new URL("../../../places/pl/warsaw/near/saxon-garden-small.bin", import.meta.url));
  t.mock.method(globalThis, "fetch", async () => new Response(data));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), at = new THREE.Vector3();
  const box = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(10, 10, 10));
  const spots = [{ index: 0, name: "garden", at, box }];
  const pending = Promise.withResolvers(), patches = [], taught = new Set(), untaught = [];
  const renderer = { info: {}, async compileAsync(mesh) {
    if (!taught.has(mesh)) untaught.push(mesh);
    if (mesh.material.defines.BLADES) { patches.push(mesh); await pending.promise; }
  } };
  let loaded = Promise.withResolvers();
  const remove = t.mock.fn();
  const close = nearby(spots, "/near", {
    scene, small: true, skin: { defines: {}, uniforms: { uSun: { value: at }, uSnow: { value: 0 } } },
    swap() {}, sections: () => remove,
  }, () => loaded.resolve(), (mesh) => taught.add(mesh));
  t.after(() => close.dispose());
  close.step(renderer, camera);
  await loaded.promise;
  const feet = new THREE.Vector3(0, 0, 11.8);
  close.step(renderer, camera, feet);
  assert.equal(patches.length, 1);
  assert.equal(patches[0].parent, null);
  const disposed = t.mock.fn();
  patches[0].material.addEventListener("dispose", disposed);
  camera.position.x = 2000;
  close.step(renderer, camera, feet);
  pending.resolve();
  await new Promise(setImmediate);
  assert.equal(disposed.mock.callCount(), 1);
  assert.equal(patches[0].parent, null);
  loaded = Promise.withResolvers();
  camera.position.x = 0;
  close.step(renderer, camera);
  await loaded.promise;
  close.step(renderer, camera, feet);
  await new Promise(setImmediate);
  assert.equal(patches[1].parent, scene);
  close.step(renderer, camera, feet.clone().setY(15));
  assert.equal(patches[1].parent, scene);
  close.step(renderer, camera, feet);
  assert.equal(patches.length, 2);
  assert.equal(patches[1].visible, true);
  const get = t.mock.fn(async () => []);
  spots.push({ index: 1, name: "neighbor", at, box: box.clone().translate(new THREE.Vector3(200, 0, 0)), sections: { triangles: 52000, known: 0, get } });
  close.step(renderer, camera, feet);
  await new Promise(setImmediate);
  close.step(renderer, camera, feet);
  assert.equal(patches[1].parent, null);
  close.step(renderer, camera, feet);
  assert.equal(patches.length, 2);
  assert.equal(remove.mock.callCount(), 0);
  assert.equal(get.mock.callCount(), 1);
  assert.equal(untaught.length, 0);
});

test("Warsaw keeps blades beside loaded landmarks with little room to spare", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => new Response(readFileSync(new URL(`../../../places/pl/warsaw${url}`, import.meta.url))));
  const renderer = { info: {}, async compileAsync() {} };
  for (const [name, feet, spare] of [
    ["saxon-garden", new THREE.Vector3(0, 0.13, 11.8), 662],
    ["lazienki-chopin", new THREE.Vector3(-79, 11.5, 23), 106622],
  ]) for (const small of [false, true]) {
    const scene = new THREE.Scene(), at = new THREE.Vector3(), camera = new THREE.PerspectiveCamera();
    const box = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(500, 60, 500));
    const spots = [{ index: 0, name, at, box }];
    const ready = Promise.withResolvers(), remove = t.mock.fn();
    const close = nearby(spots, "/near", {
      scene, small, skin: { defines: {}, uniforms: { uSun: { value: at }, uSnow: { value: 0 } } },
      swap() {}, sections: () => remove,
    }, ready.resolve);
    close.step(renderer, camera);
    await ready.promise;
    const landmark = scene.children[0], room = ROOM[small ? "small" : "large"];
    const left = small ? 662 : spare;
    const triangles = room.triangles - landmark.geometry.index.count / 3 - left;
    const get = t.mock.fn(async () => []);
    spots.push({ index: 1, name: "neighbor", at, box, sections: { triangles, known: 0, get } });
    for (let i = 0; i < 3; i++) {
      close.step(renderer, camera, feet);
      await new Promise(setImmediate);
    }
    assert.equal(landmark.parent, scene);
    assert.equal(get.mock.callCount(), 1);
    assert.equal(remove.mock.callCount(), 0);
    const mesh = scene.children.find((m) => m.material.defines.BLADES);
    assert.ok(mesh?.visible, `${name}, small=${small}`);
    const g = mesh.geometry, roots = g.getAttribute("root");
    assert.ok(roots.count * g.index.count / 3 <= left);
    if (left === 106622) assert.equal(roots.count, patches.large.capacity);
    assert.ok(g.instanceCount > 0 && g.instanceCount <= roots.count);
    assert.ok(Array.from({ length: g.instanceCount }, (_, i) => new THREE.Vector3().fromBufferAttribute(roots, i))
      .some((p) => p.distanceTo(feet) < mesh.material.uniforms.uRadius.value));
    close.dispose();
  }
});

test("overlapping Saxon lawns share a patch through jumps and small steps in either order", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => new Response(readFileSync(new URL(`../../../places/pl/warsaw${url}`, import.meta.url))));
  const feet = new THREE.Vector3(-281.6, 39.86, -166.7), camera = new THREE.PerspectiveCamera();
  camera.position.copy(feet);
  const box = new THREE.Box3().setFromCenterAndSize(feet, new THREE.Vector3(500, 60, 500));
  const models = [
    { index: 0, name: "wodozbior-saxon-garden", at: new THREE.Vector3(-253.6, 40.1, -138.7), box },
    { index: 1, name: "saxon-garden", at: new THREE.Vector3(-52.6, 40.2, -88.2), box },
  ];
  for (const spare of [662, 106622, 6000]) for (const spots of [[...models], [...models].reverse()]) {
    const small = spare === 6000, scene = new THREE.Scene(), compiled = [];
    const renderer = { info: {}, async compileAsync(mesh) { if (mesh.material.defines.BLADES) compiled.push(mesh); } };
    let ready;
    const close = nearby(spots, "/near", {
      scene, small, skin: { defines: {}, uniforms: { uSun: { value: new THREE.Vector3() }, uSnow: { value: 0 } } },
      swap() {}, sections: () => () => {},
    }, () => ready.resolve());
    for (let i = 0; i < 3; i++) {
      if (i === 2) {
        const used = scene.children.reduce((sum, m) => sum + m.geometry.index.count / 3, 0);
        const triangles = ROOM[small ? "small" : "large"].triangles - used - spare;
        spots.push({ index: 2, name: "neighbor", at: feet, box, sections: { triangles, known: 0, get: async () => [] } });
      }
      ready = Promise.withResolvers();
      close.step(renderer, camera);
      await ready.promise;
    }
    close.step(renderer, camera, feet, 0.016);
    await new Promise(setImmediate);
    for (let i = 0; i < 20; i++) {
      close.step(renderer, camera, feet, 0.016);
      await new Promise(setImmediate);
      assert.equal(compiled.length, 1);
      const [mesh] = compiled;
      assert.equal(mesh.parent, scene);
      assert.ok(mesh.visible && mesh.geometry.instanceCount > 0);
      assert.ok(mesh.geometry.getAttribute("root").count * mesh.geometry.index.count / 3 <= spare);
    }
    for (const height of [3.5, 15]) {
      const jump = feet.clone();
      for (let i = 0; i <= 60; i++) {
        close.step(renderer, camera, jump.setY(feet.y + height * (1 - (i / 30 - 1) ** 2)), 0.016);
      }
      close.step(renderer, camera, feet, 0.016);
      assert.equal(compiled.length, 1);
      assert.ok(compiled[0].visible);
    }
    const edge = new THREE.Vector3(-224.6, 39.86, -157.9);
    for (let i = 0; i < 10; i++) {
      close.step(renderer, camera, edge.setX(-224.6 + (i % 2 ? 0.3 : -0.3)), 0.016);
      await new Promise(setImmediate);
    }
    assert.ok(compiled.length <= 2);
    const mound = new THREE.Vector3(-242.6, 44.65, -138.7);
    close.step(renderer, camera, mound, 0.016);
    await new Promise(setImmediate);
    const active = scene.children.filter((m) => m.material.defines.BLADES && m.visible);
    assert.equal(active.length, 1);
    assert.ok(active[0] !== compiled[0], `mound handoff at ${spare} spare`);
    close.dispose();
  }
});

test("one phone patch follows the walker across Mesa's two lawns in either loading order", async (t) => {
  const names = ["grounds", "north-gardens"];
  t.mock.method(globalThis, "fetch", async (url) => new Response(readFileSync(new URL(`../../../places/us/mesa/near/mesa-arizona-temple-${url.split("/").at(-1)}`, import.meta.url))));
  const at = new THREE.Vector3(), camera = new THREE.PerspectiveCamera();
  const renderer = { info: {}, async compileAsync() {} };
  for (const order of [names, [...names].reverse()]) {
    const scene = new THREE.Scene(), box = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(500, 10, 500));
    const spots = order.map((name, index) => ({ name, index, at, box }));
    let loaded = Promise.withResolvers();
    const close = nearby(spots, "/near", {
      scene, small: true, skin: { defines: {}, uniforms: { uSun: { value: at }, uSnow: { value: 0 } } },
      swap() {},
    }, () => loaded.resolve());
    for (let i = 0; i < spots.length; i++) {
      loaded = Promise.withResolvers();
      close.step(renderer, camera);
      await loaded.promise;
    }
    const faces = scene.children.reduce((n, m) => n + m.geometry.index.count / 3, 0);
    assert.ok(faces + patches.small.cost.triangles <= ROOM.small.triangles && faces + 2 * patches.small.cost.triangles > ROOM.small.triangles);
    for (const z of [-58, -72, -80, -58]) {
      const feet = new THREE.Vector3(-20, -1, z);
      close.step(renderer, camera, feet);
      await new Promise(setImmediate);
      close.step(renderer, camera, feet);
      const visible = scene.children.filter((m) => m.material.defines.BLADES && m.visible && m.geometry.instanceCount > 0);
      assert.equal(visible.length, 1, `${order[0]} first, z=${z}`);
      assert.equal(scene.children.length, 3);
    }
    const current = scene.children.find((m) => m.material.defines.BLADES);
    for (let i = 0; i < 20; i++) {
      close.step(renderer, camera, new THREE.Vector3(-20, -1, i % 2 ? -64 : -65.2));
      assert.equal(current.parent, scene);
      assert.ok(current.visible && current.geometry.instanceCount > 0);
    }
    close.dispose();
  }
});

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
