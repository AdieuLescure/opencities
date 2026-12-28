import assert from "node:assert/strict";
import { test } from "node:test";
import { bases, PIECE, settled, sheetOf, sizesOf, toAtlas } from "../src/builder/canada.mjs";
import { EMPTY, treesIn } from "../src/builder/scotland.mjs";

test("a spot lands where PROJ puts it on Canada's atlas grid", () => {
  for (const [spot, at] of [[[47.5668, -52.70775], [2970173.29, 865688.03]], [[49.2827, -123.1207], [-1977819.54, 475889.53]], [[62.454, -114.3718], [-954914.25, 1616319.09]]]) toAtlas(...spot).forEach((v, i) => assert.ok(Math.abs(v - at[i]) < 0.01, `${v} is not ${at[i]}`));
});

test("each square of 500 km has its own file, and the country's edges use the one beside them", () => {
  assert.equal(sheetOf(2970173, 865688), "11_4");
  assert.equal(sheetOf(-1977820, 475890), "2_3");
  assert.equal(sheetOf(-954914, 1616319), "4_6");
  assert.equal(sheetOf(3010000, 900000), "11_4");
  assert.equal(sheetOf(-200000, -20000), "5_3");
});

/** The start of a file with two sizes of the picture, written the way the survey's are. */
function header({ packing = 5 } = {}) {
  const b = Buffer.alloc(1024), long = (at, v) => b.writeBigUInt64LE(BigInt(v), at), TIE = 900;
  b.write("II", 0, "latin1"); b.writeUInt16LE(43, 2); b.writeUInt16LE(8, 4); long(8, 16);
  let at = 16;
  [[550_000, 500_000], [275_000, 250_000]].forEach(([wide, high], k) => {
    const tags = [[256, 4, wide], [257, 4, high], [258, 3, 32], [259, 3, packing], [322, 3, PIECE], [323, 3, PIECE], [324, 16, 5000 + k], [325, 16, 9000 + k], ...(k ? [] : [[33922, 12, TIE]])];
    long(at, tags.length);
    tags.forEach(([tag, type, v], i) => { const p = at + 8 + i * 20; b.writeUInt16LE(tag, p); b.writeUInt16LE(type, p + 2); long(p + 4, tag === 33922 ? 6 : 1); if (type === 3) b.writeUInt16LE(v, p + 12); else if (type === 4) b.writeUInt32LE(v, p + 12); else long(p + 12, v); });
    at += 8 + tags.length * 20;
    long(at, k ? 0 : at + 8); at += 8;
  });
  b.writeDoubleLE(2_500_000, TIE + 24); b.writeDoubleLE(1_000_000, TIE + 32);
  return b;
}

test("the start of a file says where each size of the picture keeps its pieces", () => {
  const [fine, coarse] = sizesOf(header());
  assert.deepEqual(fine, { wide: 550_000, high: 500_000, across: 1075, starts: 5000, bytes: 9000, cell: 1, west: 2_500_000, top: 1_000_000 });
  assert.deepEqual([coarse.cell, coarse.across, coarse.starts, coarse.west, coarse.top], [2, 538, 5001, 2_500_000, 1_000_000]);
  assert.throws(() => sizesOf(header({ packing: 8 })), /another form/);
});

test("a crown is a tree where the scan has one, a roof is not, and nothing stands where it has nothing", () => {
  const n = 60, up = Int16Array.from({ length: n * n }, (_, k) => {
    const x = k % n, y = Math.floor(k / n), away = Math.hypot(x - 15, y - 15);
    if (away < 5) return Math.round(90 - away * 6 + ((x * 7 + y * 13) % 5) * 9);
    return x > 35 && x < 50 && y > 35 && y < 50 ? 60 + Math.min(x - 35, 50 - x) * 6 : x > 55 ? EMPTY : 0;
  }), trees = treesIn({ up, n, half: n / 2 }, [47.5668, -52.70775]);
  assert.ok(trees.length >= 1 && trees.every((t) => t.lat > 47.5668 && t.lon < -52.70775 && t.tall > 6), JSON.stringify(trees));
});

test("outlines from other photos land on the roofs, each neighborhood by its own shift", () => {
  const half = 1500, n = half * 2, up = new Int16Array(n * n), center = [47.5, -52.7], kx = 111320 * Math.cos((center[0] * Math.PI) / 180), pieces = [];
  // Two neighborhoods of houses 5 m high. The outlines of the first lie 2.5 m too far east, those of the second 2 m too far north.
  for (const [x0, y0, east, north] of [[-1100, 100, 2.5, 0], [200, 100, 0, 2]]) for (let i = 0; i < 60; i++) {
    const x = x0 + (i % 10) * 30, y = y0 + Math.floor(i / 10) * 30;
    for (let r = half - y - 9; r < half - y; r++) up.fill(50, r * n + x + half, r * n + x + half + 13);
    pieces.push({ m: i, off: [x, y], ring: [[x, y], [x + 13, y], [x + 13, y + 9], [x, y + 9]].map(([a, b]) => [center[1] + (a + east) / kx, center[0] + (b + north) / 111320]) });
  }
  const moved = settled(pieces, { up, n, half }, center);
  assert.equal(moved.length, 120);
  for (const { m, off, ring } of moved) { const [x, y] = [(ring[0][0] - center[1]) * kx, (ring[0][1] - center[0]) * 111320]; assert.ok(m >= 0 && Math.abs(x - off[0]) <= 0.6 && Math.abs(y - off[1]) <= 0.6, `${x} and ${y} are not ${off}`); }
});

/** A square block of 60 m, 12 m high, with a tower of 100 m on 20 by 20 m of it. */
function block() {
  const half = 100, n = 200, up = new Int16Array(n * n), center = [45.5, -73.57];
  for (let r = 70; r < 130; r++) for (let c = 70; c < 130; c++) up[r * n + c] = r >= 75 && r < 95 && c >= 75 && c < 95 ? 1000 : 120;
  const kx = 111320 * Math.cos((45.5 * Math.PI) / 180), at = ([x, y]) => ({ lat: center[0] + y / 111320, lon: center[1] + x / kx });
  return { grid: { up, n, half, center }, outline: (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(at) };
}

test("a base gets its own height, and the tower on it becomes a section", () => {
  const { grid, outline } = block(), b = { type: "way", id: 7, tags: { building: "office" }, geometry: outline(-30, -30, 30, 30), official: { eaves: 95, rise: 9 } };
  const got = bases([b], [], grid);
  assert.equal(b.tags.height, "12.0");
  assert.equal(b.official, undefined);
  assert.equal(got.length, 1);
  assert.equal(got[0].tags.height, "100.0");
  assert.equal(got[0].id, 700);
});

test("a tower that a mapper already drew isn't drawn again, and its base still gets its own height", () => {
  const { grid, outline } = block(), b = { type: "way", id: 7, tags: { building: "office" }, geometry: outline(-30, -30, 30, 30), official: { eaves: 95, rise: 9 } };
  assert.deepEqual(bases([b], [], { ...grid, drawn: [{ tags: { "building:part": "yes" }, geometry: outline(-26, 4, -4, 26) }] }), []);
  assert.equal(b.tags.height, "12.0");
});

test("a building that already fits the scan, or is newer than it, stays as it is", () => {
  const { grid, outline } = block(), fits = { type: "way", id: 8, tags: { height: "12" }, geometry: outline(0, -30, 30, 0) }, newer = { type: "way", id: 9, tags: { height: "180" }, geometry: outline(-30, -30, 30, 30) };
  assert.deepEqual(bases([fits, newer], [], grid), []);
  assert.deepEqual([fits.tags.height, newer.tags.height], ["12", "180"]);
});

test("a low wing that is the smaller part of its building is split off too", () => {
  const { grid, outline } = block();
  for (let r = 70; r < 130; r++) for (let c = 70; c < 130; c++) grid.up[r * grid.n + c] = c < 112 ? 1000 : 120;
  const b = { type: "way", id: 7, tags: { building: "office" }, geometry: outline(-30, -30, 30, 30), official: { eaves: 91, rise: 9 } };
  const got = bases([b], [], grid);
  assert.equal(b.tags.height, "12.0");
  assert.equal(got[0].tags.height, "100.0");
});
