import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { groundTiles, pieceOf } from "../src/engine/ground-tiles.ts";
import { groundOf, heightsOf } from "../src/engine/hills.ts";
import { terrainGrid } from "../src/engine/terrain.ts";

/** A bowl with a steep bank, on a map a kilometer wide. */
const across = 65, half = 512;
const heights = Array.from({ length: across * across }, (_, k) => { const x = (k % across) * 16 - half, z = Math.floor(k / across) * 16 - half; return Math.round((Math.hypot(x, z) / 40 + (x > 100 ? 12 : 0) + 3 * Math.sin(z / 60)) * 10); });
const hills = { half, across, steps: heights.map((h, i) => h - (i ? heights[i - 1] : 0)) };
const real = groundOf(hills);
const tilesOf = () => groundTiles(hills, terrainGrid(hills, heightsOf(hills)), real, new THREE.ShaderMaterial());

/** Area of a piece seen from above, without its apron, and how high it lies over the real ground at the middle of each triangle. */
function look(g) {
  const p = g.attributes.position, ix = g.index;
  let area = 0, over = -Infinity, up = true;
  for (let k = 0; k < ix.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map((o) => new THREE.Vector3().fromBufferAttribute(p, ix.getX(k + o))), n = b.clone().sub(a).cross(c.clone().sub(a));
    if (Math.abs(n.y) < 1e-3) continue;
    if (n.y < 0) up = false;
    area += Math.abs(n.y) / 2;
    over = Math.max(over, (a.y + b.y + c.y) / 3 - real((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3));
  }
  return { area, over, up };
}

test("this test's own ground is not flat", () => {
  assert.ok(Math.abs(real(400, 0) - real(0, 0)) > 15);
});
test("a piece needs few triangles, faces up and stays below what stands on it", () => {
  for (const loose of [0.08, 0.5, 2]) {
    const p = pieceOf(real, -256, 0, 512, loose, half), g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p.positions, 3)).setIndex(new THREE.BufferAttribute(p.index, 1)), { area, over, up } = look(g);
    assert.ok(up);
    assert.ok(Math.abs(area - 512 * 512) < 1, `it covers ${area}`);
    assert.ok(over <= loose * 1.01, `${over} m too high for ${loose}`);
    assert.ok(p.off <= loose);
  }
  const count = (loose) => pieceOf(real, -256, 0, 512, loose, half).index.length;
  assert.ok(count(2) < count(0.5) && count(0.5) < count(0.08));
  assert.equal(pieceOf(() => 7, 0, 0, 512, 0.1, half).index.length, 6 + 4 * 6, "flat ground is two triangles and an apron");
});
test("the pieces always cover the whole map once, exactly under the eye and simpler farther away", () => {
  const tiles = tilesOf();
  for (const _ of tiles.lay());
  const whole = () => tiles.shown().reduce((sum, { geometry }) => sum + look(geometry).area, 0);
  assert.ok(Math.abs(whole() - 1024 * 1024) < 5, "from the start");
  for (const eye of [{ x: 0, z: 0 }, { x: 300, z: -200 }, { x: 511, z: 511 }, { x: -300, y: 900, z: 40 }]) {
    tiles.settle(eye);
    assert.ok(Math.abs(whole() - 1024 * 1024) < 5, `${whole()} from ${eye.x}, ${eye.z}`);
    const under = tiles.shown().find((n) => eye.x >= n.x && eye.x <= n.x + n.wide && eye.z >= n.z && eye.z <= n.z + n.wide);
    assert.equal(under.loose === 0, eye.y === undefined);
  }
  tiles.dispose();
  assert.equal(tiles.mesh.children.length, 0);
});
test("walking on shows no hole, even while pieces are still being made", () => {
  const tiles = tilesOf();
  for (const _ of tiles.lay());
  for (let x = -500; x < 500; x += 37) {
    tiles.follow(new THREE.Vector3(x, real(x, 20) + 2, 20));
    const covered = tiles.shown().reduce((sum, { geometry }) => sum + look(geometry).area, 0);
    assert.ok(Math.abs(covered - 1024 * 1024) < 5, `${covered} at ${x}`);
  }
});
