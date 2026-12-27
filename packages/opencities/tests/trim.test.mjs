import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { solidsOf } from "../src/engine/pick.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { trimOf } from "../src/engine/explore/trim.ts";
import { STYLES } from "../src/engine/styles.ts";

const ground = () => 0;
const road = roadsOf([[6, -200, -16, 200, -16]]);
function house(height = 16, ring = [0, 0, 24, 0, 24, 20, 0, 20]) {
  const row = ["w1", height * 2, ...ring];
  const [solid] = solidsOf({ buildings: [row] }, ground, true, () => [1, ...row]);
  return solid;
}
function street(walls, small = false) {
  const scene = new THREE.Scene(), world = worldOf(walls, ground, []);
  const trim = trimOf(scene, world, road, STYLES.chicago, {}, small);
  trim.follow(6, 8, walls);
  return { trim, scene, world, mesh: scene.children[0] };
}
function bounds(mesh) {
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(i, matrix);
    return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(1, 1, 1)).applyMatrix4(matrix);
  });
}

test("trim faces the road in either winding, clears signs and rests on the actual roof deck", () => {
  for (const ring of [[0, 0, 24, 0, 24, 20, 0, 20], [0, 20, 24, 20, 24, 0, 0, 0]]) {
    const { mesh, trim, world } = street([house(16, ring)]);
    const pieces = bounds(mesh), front = pieces.filter((b) => b.max.z > 0);
    assert.equal(front.filter((b) => b.max.y < 3.6).length, 3);
    assert.equal(front.filter((b) => b.min.y > 15).length, 2);
    const vent = pieces.filter((b) => b.max.z < 0);
    assert.equal(vent.length, 2);
    assert.ok(Math.abs(Math.min(...vent.map((b) => b.min.y)) - 15) < 1e-5);
    assert.equal(world.push({ x: 6, y: 0, z: 0.3 }, 0.2, 1.8), false);
    trim.dispose();
  }
});

test("no invented entrance on a low wall, vent over a notch or trim on nonordinary walls", () => {
  const low = street([house(10)]);
  assert.ok(bounds(low.mesh).every((b) => b.min.y >= 9 - 1e-5));
  low.trim.dispose();
  const notched = street([house(16, [0, 0, 24, 0, 24, 20, 16, 20, 16, 4, 8, 4, 8, 20, 0, 20])]);
  assert.ok(bounds(notched.mesh).every((b) => b.max.z > 0));
  notched.trim.dispose();
  const plain = house();
  delete plain.flat;
  const skipped = street([plain, house(50)]);
  assert.equal(skipped.mesh.count, 0);
  skipped.trim.dispose();
});

test("one bounded batch follows movement and streamed wall replacement and leaves no mesh behind", () => {
  for (const small of [true, false]) {
    const walls = Array.from({ length: 150 }, () => house());
    const { scene, trim, mesh, world } = street(walls, small);
    assert.equal(scene.children.length, 1);
    assert.ok(mesh.count > 0 && mesh.count <= (small ? 192 : 384));
    trim.follow(300, 0, walls);
    assert.equal(mesh.count, 0);
    trim.follow(6, 8, walls);
    assert.ok(mesh.count > 0);
    world.setSolids([], () => 0);
    trim.follow(6, 8, []);
    assert.equal(mesh.count, 0);
    trim.dispose();
    assert.equal(scene.children.length, 0);
  }
});
