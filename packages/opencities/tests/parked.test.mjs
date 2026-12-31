import assert from "node:assert/strict";
import { test } from "node:test";
import { isParked, PAINTS, paintNear, parkedOf } from "../src/engine/parked-format.mjs";
import { carsIn, inRows } from "../src/builder/france-parking.mjs";
import { seedFor } from "../src/engine/fleet-kinds.ts";

test("parked cars are four whole numbers each, inside the map", () => {
  assert.ok(isParked([], 100) && isParked([10, -20, 90, 0], 100));
  for (const bad of [[1, 2, 3], [1, 2, 360, 0], [1, 2, 3, PAINTS.length], [1.5, 2, 3, 0], [2000, 0, 0, 0], "no", null]) assert.ok(!isParked(bad, 100));
  const [c] = parkedOf([10, 20, 90, 3]);
  assert.deepEqual([c.x, c.z, c.paint], [1, -2, 3]);
  // Its front points east: cars run along sin, cos of their turn.
  assert.ok(Math.abs(Math.sin(c.turn) - 1) < 1e-9 && Math.abs(Math.cos(c.turn)) < 1e-9);
});

test("a color of the photo becomes the closest paint", () => {
  assert.equal(PAINTS[paintNear([245, 245, 242])], "#f7f7f4");
  assert.equal(paintNear([45, 46, 48]) === 3 || paintNear([45, 46, 48]) === 4, true);
  assert.equal(paintNear([60, 90, 150]), 10);
  assert.equal(paintNear([170, 50, 45]), 11);
  for (let p = 0; p < PAINTS.length; p++) assert.ok(Number.isFinite(seedFor(p, 0.4)));
});

test("cars are read from a photo of a car park, and bare asphalt has none", () => {
  const W = 200, H = 120, bare = () => { const rgb = new Uint8Array(W * H * 3); for (let i = 0; i < W * H; i++) { const v = 118 + ((i * 7919) % 9); rgb.set([v, v, v], i * 3); } return rgb; };
  const paint = (rgb, x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) rgb.set(c, (j * W + i) * 3); };
  const all = new Uint8Array(W * H).fill(1), lot = bare();
  // Four white cars side by side, 1.8 by 4.4 m at 0.2 m to a pixel, with dark windows and a shadow.
  for (let i = 0; i < 4; i++) { const x = 60 + i * 13; paint(lot, x + 9, 46, 2, 22, [50, 50, 55]); paint(lot, x, 44, 9, 22, [235, 235, 232]); paint(lot, x + 1, 50, 7, 3, [40, 45, 52]); paint(lot, x + 1, 60, 7, 3, [40, 45, 52]); }
  const got = inRows(carsIn(lot, W, H, all));
  assert.ok(got.length >= 3 && got.length <= 5, `${got.length} cars`);
  for (const c of got) assert.ok(c.x > 58 && c.x < 112 && c.y > 48 && c.y < 62);
  assert.equal(inRows(carsIn(bare(), W, H, all)).length, 0);
});
