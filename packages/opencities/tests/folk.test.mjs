import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { coarser } from "../src/engine/explore/tailor.ts";

test("a figure from farther away has fewer shapes, the same size and the same colors", () => {
  const g = new THREE.SphereGeometry(0.5, 60, 40), n = g.attributes.position.count, position = Float32Array.from(g.attributes.position.array);
  const color = new Float32Array(n * 3), bone = new Uint8Array(n * 4), weight = new Float32Array(n * 4);
  // Yellow above and blue below, each on a bone of its own.
  for (let i = 0; i < n; i++) { const up = position[i * 3 + 1] > 0; color.set(up ? [1, 0.7, 0] : [0, 0.1, 0.4], i * 3); bone[i * 4] = up ? 3 : 5; weight[i * 4] = 1; }
  const whole = { position, normal: Float32Array.from(g.attributes.normal.array), bone, weight, color, index: Uint32Array.from(g.index.array) }, few = coarser(whole, 0.12);
  assert.ok(few.index.length < whole.index.length / 4 && few.index.length > 100, `${few.index.length / 3} of ${whole.index.length / 3} triangles`);
  const corners = few.position.length / 3;
  for (const i of few.index) assert.ok(i < corners);
  for (let i = 0; i < corners; i++) {
    const [x, y, z] = few.position.slice(i * 3, i * 3 + 3), far = Math.hypot(x, y, z);
    assert.ok(far > 0.44 && far < 0.505, `${far.toFixed(3)} m from the middle`);
    assert.ok(Math.abs(Math.hypot(...few.normal.slice(i * 3, i * 3 + 3)) - 1) < 1e-5);
    if (y > 0.13) assert.ok(few.color[i * 3] > 0.99 && few.bone[i * 4] === 3);
    if (y < -0.13) assert.ok(few.color[i * 3] < 0.01 && few.bone[i * 4] === 5);
    assert.equal(few.weight[i * 4], 1);
  }
  // Every side still faces outward.
  const p = (i) => new THREE.Vector3().fromArray(few.position, i * 3);
  let wrong = 0;
  for (let i = 0; i < few.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => p(few.index[i + k])), out = b.clone().sub(a).cross(c.clone().sub(a)); if (out.dot(a.clone().add(b).add(c)) < 0) wrong++; }
  assert.ok(wrong <= few.index.length / 3 / 50, `${wrong} sides face inward`);
});
