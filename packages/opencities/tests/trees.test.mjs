import assert from "node:assert/strict";
import test from "node:test";
import { PALM, SPREADING, RED, shapeIn, tallOf, SHAPES, USUAL, withShape } from "../src/engine/tree-shapes.mjs";
import { shapeTrees } from "../src/builder/tree-shapes.mjs";
import { treeGeometry, treeShapes } from "../src/engine/detail.ts";

test("a tree's height and shape share one number, and a file without shapes reads as before", () => {
  for (const [tall, shape] of [[30, USUAL], [360, SPREADING], [999, RED]]) assert.deepEqual([tallOf(withShape(tall, shape)), shapeIn(withShape(tall, shape))], [tall, shape]);
  assert.equal(withShape(85), 85);
  assert.equal(withShape(85, undefined), 85);
  // Three numbers a tree are kept as whole numbers up to 32767.
  assert.ok(withShape(999, SHAPES.length - 1) < 32768);
});

test("only the shape of a tree changes, and only where a known one is close", () => {
  const rows = Int16Array.from([0, 0, 120, 100, 100, 90, -7, 4, 2085]), named = shapeTrees(rows, [[2, 1, SPREADING], [5, 1, PALM], [-7, 4, USUAL], [110, 100, PALM]]);
  assert.deepEqual([...named], [0, 0, 120 + 1000 * SPREADING, 100, 100, 90, -7, 4, 85]);
});

test("every shape has a shape one meter tall, no heavier than the usual tree", () => {
  const most = treeGeometry(true).attributes.position.count;
  for (let shape = 1; shape < SHAPES.length; shape++) {
    const g = treeGeometry(true, shape);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y > -0.02 && g.boundingBox.max.y > 0.9 && g.boundingBox.max.y < 1.1, `${SHAPES[shape]} reaches from ${g.boundingBox.min.y} to ${g.boundingBox.max.y}`);
    assert.ok(g.attributes.position.count <= most, `${SHAPES[shape]} has ${g.attributes.position.count} corners, over ${most}`);
    assert.ok([...g.attributes.normal.array].every(Number.isFinite));
  }
});

test("trees are sorted by shape, and a place without shapes is still drawn in one go", () => {
  const spots = (...tall) => Float32Array.from(tall.flatMap((t, i) => [i, i, t, 0.5])), feet = (n) => new Float32Array(n * 3);
  for (const conifers of [false, true]) {
    const [near, far] = treeShapes(conifers).sort(spots(10, 12, 9), feet(3));
    assert.deepEqual([near.length, far.length, near[0].count], [1, 1, 3]);
    assert.deepEqual([...near[0].spots.array], [...spots(10, 12, 9)]);
  }
  const [near, far] = treeShapes().sort(spots(10, 612, 109, 310), feet(4));
  // The round tree the file names joins the usual ones. From far away all four share a shape.
  assert.deepEqual([near.map((g) => g.count).sort(), far.length], [[1, 1, 2], 1]);
  assert.equal(near.find((g) => g.count === 2).spots.array[6], 9);
  assert.equal(treeShapes(true).sort(spots(10, 110), feet(2))[1].length, 2);
});
