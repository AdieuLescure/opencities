import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { gateOf, once } from "../src/engine/gate.ts";
import { pieceOf, pieceSteps } from "../src/engine/ground-tiles.ts";
import { roofCorners, roofsOf } from "../src/engine/explore/roofs.ts";
import { lampOf } from "../src/engine/explore/lamp.ts";
import { buildLight } from "../src/engine/light.ts";
import { turnsOf } from "../src/engine/sunny.ts";

/** A graphics chip whose programs are done when a test says so. */
const chip = () => {
  const own = new Map(), made = [];
  return { made, properties: { get: (m) => own.get(m) ?? {} }, compile(what) { what.traverse((o) => { const p = { done: false, questions: 0, isReady: () => p.done, getUniforms: () => { p.questions++; } }; made.push(p); own.set(o.material, { currentProgram: p }); }); } };
};
const box = () => new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3)), new THREE.MeshBasicMaterial());

test("what the graphics chip isn't ready for stays out of the picture, and nothing else does", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), renderer = chip(), a = box(), b = box(), child = box();
  child.material = b.material; a.add(child); scene.add(a, b);
  const gate = gateOf(renderer, scene);
  gate.hold(camera);
  assert.equal(renderer.made.length, 2, "two things that share a material ask once");
  assert.deepEqual([a, b, child].map((o) => o.layers.test(camera.layers)), [false, false, false]);
  gate.release();
  assert.deepEqual([a, b, child].map((o) => o.layers.mask), [1, 1, 1], "everything gets its layers back");
  renderer.made[1].done = true;
  gate.hold(camera);
  const ready = [a, b, child].map((o) => o.layers.test(camera.layers));
  assert.equal(ready.filter(Boolean).length, renderer.made.indexOf(renderer.properties.get(b.material).currentProgram) === 1 ? 2 : 1);
  gate.release();
  for (const p of renderer.made) p.done = true;
  gate.hold(camera);
  assert.equal(gate.waiting, 0);
  assert.deepEqual(renderer.made.map((p) => p.questions), [1, 1]);
  assert.equal(renderer.made.length, 2, "nothing is asked twice");
});

test("something that was already drawn never disappears for a new material", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), renderer = chip(), a = box(), gate = gateOf(renderer, scene);
  scene.add(a);
  gate.hold(camera); gate.release(); renderer.made[0].done = true; gate.hold(camera); gate.release();
  a.material = new THREE.MeshBasicMaterial();
  gate.hold(camera);
  assert.ok(a.layers.test(camera.layers));
  assert.equal(gate.waiting, 0);
});

test("shapes that share a program are prepared once", () => {
  const all = new THREE.Group(), a = box(), b = box(), many = new THREE.InstancedMesh(a.geometry, a.material, 3), seen = [];
  b.material = a.material; all.add(a, b, many);
  once(all).traverse((o) => seen.push(o));
  assert.deepEqual(seen, [a, many]);
});

test("lights that are already in the scene are not counted a second time", () => {
  const scene = new THREE.Scene(), town = new THREE.Group(), apart = new THREE.Group(), lights = (what) => { let n = 0; const count = (o) => { if (o.isLight) n++; }; once(what, scene).traverseVisible(count); scene.traverseVisible(count); return n; };
  town.add(new THREE.DirectionalLight()); scene.add(town); apart.add(new THREE.DirectionalLight());
  assert.equal(lights(scene), 1);
  assert.equal(lights(town), 1);
  assert.equal(lights(apart), 2, "but what comes later brings its own");
});

test("a shape that is still empty is not prepared", () => {
  const all = new THREE.Group(), a = box(), none = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), seen = [];
  all.add(none, a);
  once(all).traverse((o) => seen.push(o));
  assert.deepEqual(seen, [a]);
});

test("the light on people is there before anyone walks, and shines on nothing", () => {
  const lamp = lampOf(buildLight().uniforms), lights = [];
  lamp.group.traverse((o) => { if (o.isLight) lights.push(o); });
  assert.deepEqual(lights.map((l) => l.intensity), [0, 0]);
  lamp.step(false);
  assert.ok(lights.every((l) => l.intensity > 0));
  lamp.rest();
  assert.deepEqual(lights.map((l) => l.intensity), [0, 0]);
});

test("a shadow picture is shared out over a few frames, with everything in it once", () => {
  const weights = Array.from({ length: 95 }, (_, i) => (i * 7919) % 30_000), turns = turnsOf(weights, 220_000, 8);
  assert.deepEqual(turns.flat(), weights.map((_, i) => i));
  assert.ok(turns.length > 3 && turns.length <= 8);
  for (const turn of turns) assert.ok(turn.reduce((s, i) => s + weights[i], 0) <= 250_000);
  assert.ok(turnsOf(Array(500).fill(20_000), 220_000, 8).length <= 8, "a huge one still ends");
  assert.deepEqual(turnsOf([]), []);
  assert.deepEqual(turnsOf([0, 0, 900_000, 5], 100, 8).flat(), [0, 1, 2, 3]);
});

test("a piece of ground made in steps is the very same piece", () => {
  const ground = (x, z) => 12 * Math.sin(x / 40) + 7 * Math.cos(z / 23) + 0.02 * x, all = pieceOf(ground, -100, 20, 512, 0.08, 4000), steps = pieceSteps(ground, -100, 20, 512, 0.08, 4000);
  let n = 0, step = steps.next();
  while (!step.done) { n++; step = steps.next(); }
  assert.ok(n > 20, `${n} steps`);
  assert.deepEqual(step.value, all);
});

test("a roof is as high from its kept corners as from all of a building", () => {
  const g = new THREE.BoxGeometry(10, 6, 8), order = g.index.array, at = g.attributes.position.array, all = [...order].flatMap((i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]), kept = roofCorners(g), s = { low: -10, high: 3 };
  assert.equal(kept.length, 4 * 9, "the top and the bottom, without the walls");
  for (const [x, z] of [[0, 0], [4.9, -3.9], [6, 0]]) assert.equal(roofsOf([kept])(s, x, z), roofsOf([all])(s, x, z));
});
