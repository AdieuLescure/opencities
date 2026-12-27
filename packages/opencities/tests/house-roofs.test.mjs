import assert from "node:assert/strict";
import test from "node:test";
import { compact } from "../src/engine/corners.ts";
import { CLAY } from "../src/engine/house-roofs.ts";
import { partGeometry, pitched, ROOF } from "../src/engine/parts.ts";
import { cut } from "../src/engine/squares.ts";
import { STYLES } from "../src/engine/styles.ts";

const look = STYLES["sao-paulo"];
const houses = Array.from({ length: 256 }, (_, i) => {
  const x = i % 16 * 38, y = (i >> 4) * 37, width = i % 3 ? 12 : 22;
  return ["w" + (73415 + i), 8, x, y, x + 27, y, x + 27, y + width, x, y + width];
});
const geometry = (rows) => partGeometry(rows, () => 0, () => 0, look.glass);

test("only eligible small houses receive the clay profile, with the original footprint and eave height", () => {
  const bigger = houses.map(([id, , ...ring]) => [id, 18, ...ring]);
  assert.deepEqual(pitched(bigger, look.tiles), pitched(bigger, look.tiles.colors));
  const basic = pitched(houses, look.tiles.colors), actual = pitched(houses, look.tiles);
  assert.deepEqual(actual.flat, basic.flat);
  assert.deepEqual(actual.tiled.map((p) => p.slice(8)), basic.tiled.map((p) => p.slice(8)));
  assert.ok(actual.tiled.every((p) => p[0] - p[3] === 8 && p[5] === CLAY));
  assert.deepEqual(new Set(actual.tiled.map((p) => p[2])), new Set([ROOF.point, ROOF.gable, ROOF.slope]));
  assert.deepEqual(new Set(actual.tiled.map((p) => p[7])), new Set(look.tiles.clay));
  assert.ok(actual.tiled.every((p) => p[4] >= 0 && p[4] < 360));
  assert.ok(pitched(houses, STYLES.rio.tiles).tiled.every((p) => p[2] === ROOF.point && p[5] === 0));
});

test("the same local and streamed houses use the same roof planes and slope coordinates, without extra attributes", () => {
  const data = { buildings: houses, reach: 2000 }, center = [-23.906, -46.705];
  const parts = (style, stream) => [...cut(data, center, style.tiles, () => 0, stream).rows.values()].flatMap((q) => q.t).sort((a, b) => a[8] - b[8]);
  const local = parts(look, false), remote = JSON.parse(JSON.stringify(parts(JSON.parse(JSON.stringify(look)), true)));
  assert.deepEqual(local, remote);
  const a = geometry(local), b = geometry(remote);
  assert.deepEqual(a.index.array, b.index.array);
  for (const [name, attr] of Object.entries(a.attributes)) assert.deepEqual(attr.array, b.attributes[name].array);
  const { aWall, normal } = a.attributes;
  for (let i = 0; i < aWall.count; i++) {
    assert.ok(Number.isFinite(aWall.getX(i)));
    if (normal.getY(i) > 0.5) assert.ok(aWall.getY(i) <= -2);
    else assert.ok(aWall.getY(i) >= 0);
  }
  const before = compact(geometry(pitched(houses, look.tiles.colors).tiled)), after = compact(a);
  const weight = (g) => [g.index, ...Object.values(g.attributes)].reduce((sum, attr) => sum + attr.array.byteLength, 0);
  assert.deepEqual(Object.keys(after.attributes), Object.keys(before.attributes));
  assert.ok(weight(after) <= weight(before));
});
