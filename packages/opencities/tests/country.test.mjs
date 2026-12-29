import assert from "node:assert/strict";
import test from "node:test";
import { canopyOf, networkOf, rowsOf, vergesOf } from "../src/builder/france-country.mjs";
import { fencesOf } from "../src/builder/france-fences.mjs";
import { checkCountry } from "../src/check.mjs";
import { FENCES, KINDS, LAWN, packLow, SECTOR, unpackLow } from "../src/engine/country-format.mjs";

test("plants come back from their file to 20 cm", () => {
  const cells = new Uint8Array(SECTOR * SECTOR);
  for (let k = 300; k < 700; k++) cells[k] = 6 + (k % 26);
  cells[SECTOR * SECTOR - 1] = 32; cells[0] = LAWN;
  const back = unpackLow(packLow(cells));
  assert.equal(back.length, cells.length);
  assert.ok(cells.every((v, k) => (v === 0) === (back[k] === 0) && Math.abs(v - back[k]) <= 1));
  assert.equal(back[0], LAWN, "grass keeps its own value");
});

test("the rows of a vineyard are found from its plants", () => {
  const spots = [], turn = (35 * Math.PI) / 180;
  for (let row = 0; row < 12; row++) for (let t = 0; t < 60; t += 1) spots.push([-Math.sin(turn) * row * 2.5 + Math.cos(turn) * t, Math.cos(turn) * row * 2.5 + Math.sin(turn) * t]);
  const found = rowsOf(spots);
  assert.ok(Math.abs(found.turn - 35) <= 1 && Math.abs(found.gap - 2.5) < 0.1, JSON.stringify(found));
  assert.equal(rowsOf(spots.slice(0, 20)), null, "a few plants say nothing");
});

test("a wire goes from pole to pole, and its bends aren't walls", () => {
  const net = networkOf({ poles: [[0, 0], [80, 0]], middle: [], low: [[[0, 0], [40, 0.4], [80, 0]]], stations: [] }, { built: () => false, wall: () => 99 });
  assert.equal(net.spans.length, 1);
  assert.deepEqual(net.spans[0].slice(1), [0, 1]);
  assert.ok(net.poles.every((p) => !(p[2] & KINDS.guess)));
});

test("grass beside a street is told from a sidewalk on each side", () => {
  const half = 50, n = 100, leaf = new Int8Array(n * n), up = new Uint8Array(n * n);
  // A street 6 m wide runs east through the middle, with grass to its north.
  for (let r = 0; r < 47; r++) leaf.fill(30, r * n, (r + 1) * n);
  assert.deepEqual(vergesOf([6, -80, 0, 80, 0], leaf, up, half), [1, 0]);
  assert.deepEqual(vergesOf([6, 80, 0, -80, 0], leaf, up, half), [0, 1], "the other way round");
  up.fill(255);
  assert.deepEqual(vergesOf([6, -80, 0, 80, 0], leaf, up, half), [-1, -1], "trees hide the ground");
});

const fill = (rings, half, each) => { const [xs, zs] = [0, 1].map((k) => rings[0].map((q) => q[k])); for (let r = Math.min(...zs); r < Math.max(...zs); r++) for (let c = Math.min(...xs); c < Math.max(...xs); c++) each(c + half, r + half); };
test("fences stand on the limits of a home's plot, and never in its hedge or its house", () => {
  const half = 60, n = 120, grid = () => new Uint8Array(n * n), up = grid(), solid = grid(), built = grid(), street = grid();
  const ring = [[0, 0], [30, 0], [30, 25], [0, 25]], house = [[10, 8], [20, 8], [20, 16], [10, 16]];
  fill([house], half, (c, r) => { built[r * n + c] = 1; });
  // A hedge along the west side.
  for (let r = 0; r < 25; r++) up[(r + half) * n + half] = 15;
  const input = { plots: [{ ring, area: 750 }], houses: [house], half, fill, up, solid, built, street }, { fences, gates } = fencesOf(input);
  assert.ok(fences.length > 0 && fences.every((f) => f[0] !== FENCES.wall), "nobody saw a wall here, so all are guesses");
  for (const [, , x0, z0, x1, z1] of fences) assert.ok(!(x0 < 0.5 && x1 < 0.5 && Math.abs(z1 - z0) > 3), "no fence in the hedge");
  assert.ok(gates.length <= 1);
  assert.deepEqual(fencesOf(input), { fences, gates }, "a rebuild changes nothing");
  assert.equal(fencesOf({ ...input, houses: [] }).fences.length, 0, "a plot without a house gets none");
});

test("a wood without its trees gets a canopy, and a lone tree doesn't", () => {
  const half = 60, n = 120, crowns = new Uint8Array(n * n), at = (x, z) => (z + half) * n + x + half;
  for (let z = -50; z < 0; z++) for (let x = -50; x < 0; x++) crowns[at(x, z)] = 120;
  for (let z = 38; z < 44; z++) for (let x = 38; x < 44; x++) crowns[at(x, z)] = 90;
  const canopy = canopyOf(crowns, [], half);
  assert.ok(canopy[at(-25, -25)] >= 100 && canopy[at(-25, -25)] <= 120);
  assert.equal(canopy[at(41, 41)], 0);
  const trees = []; for (let z = -50; z < 0; z += 7) for (let x = -50; x < 0; x += 7) trees.push([x, z]);
  assert.equal(canopyOf(crowns, trees, half)[at(-25, -25)], 0, "where every crown has its tree, the trees are enough");
});

test("country.json is checked", () => {
  const good = { read: "2026-07-01", half: 100, fields: [[0, 30, 0, 0, [0, 0, 50, 0, 0, 50]]], poles: [0, 0, 0, 100, 0, 1], spans: [[0, 0, 1], [0, 1, -1, 50, 50]], boxes: [], towers: [], high: [], verges: [0, 3], tracks: [[1, 28, 0, 0, 100, 0]], ditches: [], fences: [[4, 14, 0, 0, 50, 0]], gates: [[1, 0, 0, 0, 36]], sectors: ["0_0"] };
  assert.deepEqual(checkCountry(good, { streets: 2 }), []);
  for (const [change, word] of [[{ half: 0 }, /half/], [{ spans: [[0, 0, 7]] }, /span/], [{ fields: [[99, 0, 0, 0, [0, 0, 1, 0, 0, 1]]] }, /field/], [{ fences: [[9, 14, 0, 0, 50, 0]] }, /fence/], [{ tracks: [[1, 28, 0, 0, 99999, 0]] }, /track/], [{ gates: [[1, 0]] }, /gate/]]) assert.match(checkCountry({ ...good, ...change }, { streets: 2 }).join(), word);
  assert.match(checkCountry(good, { streets: 3 }).join(), /verges/);
  assert.match(checkCountry(good, { streets: 2, has: () => false }).join(), /low/);
});
