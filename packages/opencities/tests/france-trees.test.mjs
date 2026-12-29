import assert from "node:assert/strict";
import { test } from "node:test";
import { crownsOf } from "../src/builder/france-trees.mjs";
import { widen } from "../src/builder/france-streets.mjs";

const WIDE = 60;
/** A field with round crowns, each `[east, north, radius, height in decimeters]`. */
const field = (trees) => { const up = new Uint16Array(WIDE * WIDE); for (const [x, y, r, top] of trees) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r) { const k = (y + j) * WIDE + x + i; up[k] = Math.max(up[k], Math.round(top * (1 - 0.5 * (d / r) ** 2))); } } return up; };

test("each crown is one tree, with its trunk in the middle", () => {
  const found = crownsOf(field([[15, 15, 5, 110], [40, 15, 3, 60]]), WIDE, WIDE).sort((a, b) => a[0] - b[0]);
  assert.equal(found.length, 2);
  assert.deepEqual(found.map(([x, y, h]) => [Math.round(x), Math.round(y), h]), [[15, 15, 110], [40, 15, 60]]);
});

test("a large crown with two tops is still one tree", () => {
  const up = field([[30, 30, 9, 150]]);
  up[30 * WIDE + 27] = 155; up[32 * WIDE + 33] = 154;
  assert.equal(crownsOf(up, WIDE, WIDE).length, 1);
});

test("trees in a row stay apart where their crowns touch", () => assert.equal(crownsOf(field([[12, 30, 4, 110], [19, 30, 4, 108], [26, 30, 4, 112]]), WIDE, WIDE).length, 3));

test("bushes and thin posts are no trees", () => {
  const up = field([[15, 15, 4, 20]]);
  up[40 * WIDE + 40] = 90;
  assert.equal(crownsOf(up, WIDE, WIDE).length, 0);
});

test("a street takes the width of the record beside it, and not of one that crosses it", () => {
  const at = (lon, lat) => ({ lat, lon }), ways = [{ tags: { highway: "residential" }, geometry: [at(0.17, 44.5), at(0.172, 44.5)] }, { tags: { highway: "residential" }, geometry: [at(0.17, 44.51), at(0.172, 44.51)] }, { tags: { highway: "footway" }, geometry: [at(0.17, 44.5), at(0.172, 44.5)] }];
  assert.equal(widen(ways, [{ line: [[0.17, 44.50003], [0.172, 44.50003]], wide: 4.5 }, { line: [[0.171, 44.499], [0.171, 44.511]], wide: 12 }]), 1);
  assert.deepEqual(ways.map((w) => w.tags.across), [4.5, undefined, undefined]);
});
