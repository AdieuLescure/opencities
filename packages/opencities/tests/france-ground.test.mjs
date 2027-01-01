import assert from "node:assert/strict";
import test from "node:test";
import { floorOf, shapeOf } from "../src/builder/france-cover.mjs";
import { fitBridges } from "../src/builder/france-bridges.mjs";
import { gradeStreets, inTunnel } from "../src/builder/france-grade.mjs";
import { clearDoors, clearUnder, relief } from "../src/builder/france-relief.mjs";
import { clearBeds, digBeds, mouthsOf, streamsOf } from "../src/builder/france-streams.mjs";
import { FLOORS, SECTOR, packLow, STREAMS, unpackLow } from "../src/engine/country-format.mjs";
import { finerOf, packSteps, unpackSteps } from "../src/engine/fine.ts";
import { METERS } from "../src/builder/geo.mjs";

const lat = 44.5, lon = 0.2, kx = METERS * Math.cos((lat * Math.PI) / 180), half = 64, side = 65;
const grid = (f) => Float64Array.from({ length: side * side }, (_, k) => f((k % side) * 2 - half, Math.floor(k / side) * 2 - half));
const line = (spots, more = {}) => ({ geometry: { type: "LineString", coordinates: spots.map(([x, z]) => [lon + x / kx, lat - z / METERS]) }, properties: { nature: "Ecoulement naturel", persistance: "Permanent", position_par_rapport_au_sol: "0", fictif: false, classe_de_largeur: "Entre 0 et 5 m", sens_de_l_ecoulement: "Sens direct", ...more } });
/** Flat land at 10 m with a bed along x = 4, one meter deep, and a road of 6 m across it. */
const land = (x, z) => (Math.abs(x - 4) < 1.5 && Math.abs(z) > 4 ? 9 : 10);

test("a stream is moved into the bed that the laser saw, and hides under the road", () => {
  const [s, ...rest] = streamsOf([line([[0, -50], [0, 50]])], grid(land), side, half, [lat, lon]);
  assert.equal(rest.length, 0); assert.equal(s.kind, STREAMS.water);
  const open = s.spots.filter((p) => !p.shut && Math.abs(p.z) > 10);
  assert.ok(open.length > 20 && open.every((p) => Math.abs(p.x - 4) < 1.5 && p.y > 9 && p.y < 9.4), "in the bed, just above its floor");
  assert.ok(s.spots.some((p) => p.shut && Math.abs(p.z) < 5), "shut below the road");
  const mouths = mouthsOf([s], grid(land), side, half, [[12, -100, 0, 100, 0]], [[[-3, 0], [9, 0]]]);
  assert.equal(mouths.length, 2, "one on each side"); assert.ok(mouths.every((m) => m.wall && Math.abs(m.z) < 10 && m.top === 10));
  assert.equal(mouthsOf([s], grid(land), side, half, [], []).length, 0, "no wall without a road");
});

test("pipes, wide rivers and lines through ponds are left out", () => {
  const real = grid(land), spots = [[4, -50], [4, 50]];
  for (const more of [{ nature: "Conduit buse" }, { position_par_rapport_au_sol: "-1" }, { fictif: true }, { classe_de_largeur: "Plus de 50 m" }]) assert.equal(streamsOf([line(spots, more)], real, side, half, [lat, lon]).length, 0);
  assert.equal(streamsOf([line(spots, { persistance: "Intermittent" })], real, side, half, [lat, lon])[0].kind, STREAMS.damp);
  const pond = [[-10, -20], [20, -20], [20, -8], [-10, -8]];
  assert.ok(streamsOf([line(spots)], real, side, half, [lat, lon], [pond]).every((s) => s.spots.every((p) => p.z < -20 || p.z > -8)));
});

test("beds are dug below the water, and only there", () => {
  const real = grid(land), before = real.slice(), streams = streamsOf([line([[4, -50], [4, 50]])], real, side, half, [lat, lon]), squares = digBeds(streams, real, side, half, 8);
  assert.ok(squares.size > 0);
  for (const s of streams[0].spots.filter((p) => !p.shut)) assert.ok(real[Math.round((s.z + half) / 2) * side + Math.round((s.x + half) / 2)] < s.y);
  assert.ok(real.every((v, k) => v === before[k] || Math.abs((k % side) * 2 - half - 4) < 4));
});

test("a trunk in the water moves to the bank, and the others stay", () => {
  const trees = Buffer.alloc(12); trees.writeInt16LE(8, 0); trees.writeInt16LE(40, 2); trees.writeInt16LE(60, 6); trees.writeInt16LE(40, 8);
  const streams = [{ kind: 0, spots: Array.from({ length: 30 }, (_, i) => ({ x: 4, z: i * 3 - 45, y: 9, wide: 2 })) }];
  assert.equal(clearBeds(trees, streams), 1);
  assert.ok(Math.abs(trees.readInt16LE(0) / 2 - 4) >= 1.8, "on dry land"); assert.equal(trees.readInt16LE(6), 60);
  assert.equal(clearBeds(trees, streams), 0, "a second run changes nothing");
});

test("only squares that miss the real ground are cut finer", () => {
  const hills = { half, across: 9, low: 0, steps: [] }, bank = grid((x) => (x > 20 && x < 26 ? 3 : 0)), flat = relief(hills, grid(() => 5));
  assert.equal(flat.fine, undefined);
  let sum = 0; assert.ok(flat.steps.every((s) => Math.abs((sum += s) - 50) < 1));
  const cut = relief(hills, bank); assert.equal(cut.fine.squares.length, 8, "the column with the bank");
  assert.equal(unpackSteps(cut.fine.steps).length, 8 * 64);
  assert.equal(relief(hills, grid(() => 5), { must: new Set([10]) }).fine.squares.length, 1);
});

test("the land cover says which floor a yard has", () => {
  assert.equal(floorOf("CS1.1.1.2", "US3"), FLOORS.paved); assert.equal(floorOf("CS1.1.2.1", "US1.1"), FLOORS.gravel);
  assert.equal(floorOf("CS1.1.1.2", "US4.1.1"), 0, "streets have their own data"); assert.equal(floorOf("CS2.2.1", "US5"), 0, "a lawn isn't wild");
  assert.equal(floorOf("CS2.2.1", "US6.3"), FLOORS.wild);
  const b = Buffer.alloc(8 + 1 + 4 + 4 + 4 + 3 * 16); b.write("GP"); b[8] = 1; b.writeUInt32LE(3, 9); b.writeUInt32LE(1, 13); b.writeUInt32LE(3, 17); [[1, 2], [3, 4], [5, 6]].forEach(([x, y], i) => { b.writeDoubleLE(x, 21 + i * 16); b.writeDoubleLE(y, 29 + i * 16); });
  assert.deepEqual(shapeOf(b), [[[[1, 2], [3, 4], [5, 6]]]]);
  const cells = new Uint8Array(SECTOR * SECTOR); Object.values(FLOORS).forEach((f, i) => { cells[i * 9 + 4] = f; });
  assert.deepEqual(unpackLow(packLow(cells)), cells, "floors come back exactly");
});

test("streets are graded, and the ditch beside them stays", () => {
  const bump = (x, z) => (Math.abs(x) < 3.1 ? 10 + 0.12 * Math.sin(x * 3 + z * 5) : x > 4 && x < 8 ? 9 : 10), real = grid(bump), before = real.slice(), spot = (x, z) => ((z + half) / 2) * side + (x + half) / 2;
  assert.ok(gradeStreets([[6, 0, -100, 0, 100]], real, side, half).changed > 0);
  for (let z = -30; z <= 30; z += 2) { assert.ok(Math.abs(real[spot(0, z)] - 10) < 0.05, "the street is even"); assert.equal(real[spot(6, z)], 9, "the ditch isn't filled"); assert.equal(real[spot(20, z)], before[spot(20, z)]); }
});

test("finer ground keeps steps of 2 cm", () => {
  const hills = { half, across: 9, low: 0, steps: [] }, f = relief(hills, grid((x) => (x > 20 && x < 26 ? 3.14 : 0))).fine, own = [...finerOf({ across: 9, fine: f }, new Float32Array(81)).values()];
  assert.ok(own.some((g) => g.some((v) => Math.abs(v - 3.14) < 0.011)));
});

test("a hump at the foot of a house goes, and a slope or a far heap stays", () => {
  const heap = (x, z) => 10 + x * 0.1 + (Math.hypot(x, z) < 3 ? 1 : 0) + (Math.hypot(x - 40, z - 40) < 3 ? 1 : 0), real = grid(heap), house = [[3, -5], [12, -5], [12, 5], [3, 5]], spot = (x, z) => ((z + half) / 2) * side + (x + half) / 2;
  assert.ok(clearDoors([house], real, side, half) > 0);
  assert.ok(Math.abs(real[spot(0, 0)] - 10) < 0.3, "the hump by the house"); assert.ok(Math.abs(real[spot(40, 40)] - 15) < 0.01, "the one in the field"); assert.ok(Math.abs(real[spot(8, 0)] - 10.8) < 0.3, "the slope itself");
});

test("a stream slides to the foot of a high bank, and stays beside a slope that never ends", () => {
  // The bed lies 12 m from the line, below a bank that falls all the way to it.
  const bank = (x) => (Math.abs(x) < 1.5 ? 4 : Math.min(10, 4 + (Math.abs(x) - 1.5) * 0.45)), [s] = streamsOf([line([[12, -50], [12, 50]])], grid(bank), side, half, [lat, lon]);
  assert.ok(s.spots.every((p) => Math.abs(p.x) < 2 && !p.shut)); assert.ok(s.spots.every((p) => p.y < 4.4));
  const slope = streamsOf([line([[12, -50], [12, 50]])], grid((x) => 10 + x * 0.2), side, half, [lat, lon]);
  assert.ok(slope.every((t) => t.spots.every((p) => Math.abs(p.x - 12) <= 6.1)));
});

test("a stream that flows all year crosses a few meters where its bed can't be seen, and a ditch doesn't", () => {
  // For 28 m in the middle, the land beside it is hardly higher than the bed.
  const real = grid((x, z) => (Math.abs(x) < 1.5 ? 9.3 : Math.abs(z) < 14 ? 9.45 : 10)), shut = (more) => streamsOf([line([[0, -50], [0, 50]], more)], real, side, half, [lat, lon]).flatMap((s) => s.spots).filter((p) => p.shut && Math.abs(p.z) < 20).length;
  assert.equal(shut({}), 0); assert.ok(shut({ persistance: "Intermittent" }) > 0);
});

test("the ground stays below a bridge that draws its own road, and nowhere else", () => {
  const real = grid(() => 10), at = (x, z, up) => [lat - z / METERS, lon + x / kx, up], road = { width: 8, paved: true, along: [at(-20, 0, 10), at(20, 0, 10)] }, spot = (x, z) => real[((z + half) / 2) * side + (x + half) / 2];
  assert.equal(clearUnder([{}, { road: { ...road, paved: undefined } }], [lat, lon], real, side, half), 0);
  assert.ok(clearUnder([{ road }], [lat, lon], real, side, half) > 60);
  assert.ok(Math.abs(spot(0, 0) - 9.4) < 1e-6 && Math.abs(spot(-18, 4) - 9.4) < 1e-6); assert.equal(spot(0, 8), 10); assert.equal(spot(24, 0), 10);
});

test("heights packed as text come back exactly", () => {
  const steps = [0, 1, -1, 63, 64, -64, -65, 9000, -12345, 700000, 0];
  assert.deepEqual([...unpackSteps(packSteps(steps))], steps); assert.equal(unpackSteps(steps), steps, "a plain list still works");
});

test("a street has no sudden hump, and a long hill stays", () => {
  const up = (x, z) => 10 + z * 0.08 + Math.max(0, 1.2 - Math.abs(z) * 0.4), real = grid(up), spot = (z) => real[((z + half) / 2) * side + half / 2];
  gradeStreets([[6, 0, -128, 0, 128]], real, side, half);
  for (let z = -40; z < 40; z += 2) assert.ok(Math.abs(spot(z + 2) - spot(z) - 0.16) < 0.14, `the slope at ${z} is ${(spot(z + 2) - spot(z)) / 2}`);
  assert.ok(Math.abs(spot(-40) - 6.8) < 0.15 && Math.abs(spot(40) - 13.2) < 0.15, "the hill is as high as before");
});

test("a street at a level crossing meets the rails", () => {
  const up = (x, z) => 10 + Math.max(0, 0.6 - Math.abs(z) * 0.12), lay = (firm) => { const real = grid(up); gradeStreets([[6, 0, -128, 0, 128]], real, side, half, { firm }); return real[(half / 2) * side + half / 2]; };
  assert.ok(Math.abs(lay((x, z) => Math.abs(z) < 2.5) - 10.6) < Math.abs(lay(() => false) - 10.6), "closer than without them");
});

const bore = { from: [0, -10, 6], to: [0, 10, 6], width: 7, levels: [0] };
test("streets on both sides of an underpass are joined once, however often the ground is made", () => {
  const scene = { roads: [[5, 0, 120, 0, 20], [5, 0, -20, 0, -120]], decks: [] };
  for (let i = 0; i < 3; i++) fitBridges(scene, null, { tunnels: [bore] });
  assert.equal(scene.decks.length, 1); assert.deepEqual(scene.decks[0].slice(0, 4), [5, 0, 20, 12]); assert.equal(scene.roads.length, 2);
});

test("an underpass keeps the ground above it, and its ramps come down to it", () => {
  assert.ok(inTunnel([bore], 0, 0, 1)); assert.ok(!inTunnel([bore], 0, 30, 1));
  const real = grid((x, z) => (Math.abs(x) < 5 && Math.abs(z) > 10 ? 6 + Math.max(0, Math.abs(z) - 30) * 0.1 : 10)), spot = (x, z) => real[((z + half) / 2) * side + (x + half) / 2];
  gradeStreets([[5, 0, 120, 0, 20], [5, 0, -20, 0, -120]], real, side, half, { tunnels: [bore], decks: [[5, 0, 20, 12, 0, -20, 12]], fixed: new Set([0]) });
  assert.ok(Math.abs(spot(0, 0) - 10) < 0.01, "above it"); assert.ok(Math.abs(spot(0, 14) - 6) < 0.25, `${spot(0, 14)} before its mouth, ${[10, 12, 16, 20, 30, 40].map((z) => spot(0, z).toFixed(2))}`);
});
