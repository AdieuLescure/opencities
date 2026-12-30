import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { treeCards } from "../src/engine/cards.ts";
import { treeShapes } from "../src/engine/detail.ts";
import { CONE, ROUND } from "../src/engine/tree-shapes.mjs";

const setUp = () => {
  const scene = new THREE.Scene(), uNear = { value: new THREE.Vector4() }, shapes = treeShapes();
  const cards = treeCards({ scene, shapes, style: "", defines: {}, uniforms: { uNear }, near: new THREE.ShaderMaterial(), small: false, sunlit: false, shadowVertex: "", grown: { value: 1 }, shadowOf: (_, g) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); scene.add(m); return m; } });
  return { scene, cards, uNear };
};
/** A row of trees along x, one every ten meters. */
const row = (n, shape) => [new Float32Array(Array.from({ length: n }, (_, i) => [i * 10, 0, 8 + 100 * shape, 0.5]).flat()), new Float32Array(n * 3), new THREE.Sphere(new THREE.Vector3(n * 5, 0, 0), n * 5)];

test("trees nearby are real shapes, and every tree also has its painting", () => {
  const { cards, uNear } = setUp(), cell = cards.plant(...row(80, ROUND));
  cards.follow(new THREE.Vector3(0, 2, 0), 5000, 5000);
  assert.equal(cell.card.geometry.instanceCount, 80);
  assert.equal(cards.status().near, 24, "those within 240 m");
  assert.equal(uNear.value.w, 240);
  cards.follow(new THREE.Vector3(4000, 2, 0), 5000, 5000);
  assert.equal(cards.status().near, 0);
});
test("each kind of conifer has its own painting", () => {
  const { cards } = setUp();
  cards.plant(...row(5, ROUND));
  assert.equal(cards.status().kinds, 1);
  cards.plant(...row(5, CONE));
  assert.equal(cards.status().kinds, 5);
});
test("trees that leave take both forms with them", () => {
  const { scene, cards } = setUp(), cell = cards.plant(...row(10, ROUND)), eye = new THREE.Vector3(0, 2, 0);
  cards.follow(eye, 5000, 5000);
  cards.remove(cell);
  cards.follow(eye, 5000, 5000);
  assert.deepEqual([cards.status().near, cards.status().cells], [0, 0]);
  assert.equal(scene.children.filter((m) => m.visible).length, 0);
});
