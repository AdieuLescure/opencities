import assert from "node:assert/strict";
import test from "node:test";
import { streamsOf } from "../src/engine/streams.ts";

const skin = { defines: {}, uniforms: {} }, ribbon = (...widths) => [0, ...widths.flatMap((w, i) => [0, i * 30, 500, w])];

test("a stream is one ribbon at the height of its water, wider than its bed", () => {
  const s = streamsOf([ribbon(20, 20, 20)], skin), at = s.mesh.geometry.attributes.position;
  assert.equal(at.count, 6); assert.equal(s.mesh.geometry.index.count, 12);
  for (let i = 0; i < at.count; i++) { assert.equal(at.getY(i), 5); assert.ok(Math.abs(at.getX(i)) < 2); }
  assert.ok(Math.abs(at.getX(2)) > 1, "wider than its bed"); assert.ok(Math.abs(at.getX(0)) < 1, "and narrow at its ends");
  s.dispose();
});

test("the ribbon stops where the stream runs under a road, and starts again behind it", () => {
  const s = streamsOf([ribbon(20, 20, 0, 0, 20, 20)], skin), z = s.mesh.geometry.attributes.position, index = s.mesh.geometry.index;
  assert.equal(index.count, 12);
  for (let k = 0; k < index.count; k += 3) { const all = [0, 1, 2].map((i) => z.getZ(index.getX(k + i))); assert.ok(Math.max(...all) - Math.min(...all) <= 3.01, "nothing bridges the gap"); }
  assert.equal(streamsOf([], skin), null); assert.equal(streamsOf([ribbon(0, 0, 0)], skin), null);
});
