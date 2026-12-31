import assert from "node:assert/strict";
import { test } from "node:test";
import { heightOn, layingOf, sheetOf } from "../src/engine/laid.ts";

const slab = (y, half = 5) => [[-half, y, -half], [-half, y, half], [half, y, half], [half, y, -half]], order = [0, 1, 2, 0, 2, 3];

test("a square just over the ground carries people", () => {
  const spots = slab(0.13), sheet = sheetOf(order, (i) => spots[i], () => 0);
  assert.ok(Math.abs(heightOn(sheet, 1, 2) - 0.13) < 1e-9);
  assert.equal(heightOn(sheet, 6, 0), -Infinity);
});

test("roofs, benches, undersides and buried shapes don't", () => {
  for (const [y, list] of [[3, order], [0.5, order], [-0.2, order], [0.2, [2, 1, 0]]]) { const spots = slab(y); assert.equal(sheetOf(list, (i) => spots[i], () => 0).size, 0); }
});

test("the detailed shape stands in for the plain one while it is there", () => {
  const laying = layingOf(() => 0), at = slab(1).flatMap(([x, y, z]) => [x * 10, y, -z * 10]), corners = at.map((v, i) => v - (i > 2 ? at[i - 3] : 0)), fine = slab(0.13);
  laying.plain(4, { corners, faces: [["#aaa", "plain", ...order]] });
  assert.ok(Math.abs(laying.at(0, 0) - 0.1) < 1e-9);
  laying.fine(4, sheetOf(order, (i) => fine[i], () => 0));
  assert.ok(Math.abs(laying.at(0, 0) - 0.13) < 1e-9);
  laying.fine(4, null);
  assert.ok(Math.abs(laying.at(0, 0) - 0.1) < 1e-9);
});

test("a landmark tells its lawn from its paving, also after its detail has gone", () => {
  const laying = layingOf(() => 0), at = slab(1).flatMap(([x, y, z]) => [x * 10, y, -z * 10]), corners = at.map((v, i) => v - (i > 2 ? at[i - 3] : 0)), spots = slab(0.13), [x, , z] = [0, 1, 2].map((k) => (spots[0][k] + spots[1][k] + spots[2][k]) / 3);
  laying.plain(4, { corners, faces: [["#aaa", "plain", ...order]] });
  assert.equal(laying.kind(x, z), "hard"); assert.equal(laying.kind(900, 900), null);
  const fine = sheetOf(order, (i) => spots[i], () => 0);
  laying.fine(4, fine, fine); assert.equal(laying.kind(x, z), "lawn");
  laying.fine(4, null); assert.equal(laying.kind(x, z), "lawn");
});
