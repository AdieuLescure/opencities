import assert from "node:assert/strict";
import { test } from "node:test";
import { alignerOf, fieldOf } from "../src/builder/france-align.mjs";
import { laid, layOnScan } from "../src/builder/france-shift.mjs";
import { laserFit } from "../src/builder/laser-fit.mjs";
import { matcher } from "../src/builder/extract.mjs";

const center = [44.505, 0.177], kx = 111320 * Math.cos((center[0] * Math.PI) / 180), at = ([x, y]) => ({ lat: center[0] + y / 111320, lon: center[1] + x / kx }), back = (q) => [(q.lon - center[1]) * kx, (q.lat - center[0]) * 111320], pair = (p) => { const q = at(p); return [q.lon, q.lat]; };
const box = (x, y, w = 10, h = 8) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], house = (id, ring, tags = { building: "yes" }) => ({ type: "way", id, tags, geometry: ring.map(at) }), street = (id, line) => ({ type: "way", id, tags: { highway: "residential" }, geometry: line.map(at) });
const near = (a, b, far = 0.06) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < far, `${a.map((v) => v.toFixed(2))} instead of ${b}`), shift = (l, dx, dy) => l.map(([x, y]) => [x + dx, y + dy]);

// A small town whose houses are 1.2 m too far east and whose streets are 2 m too far south.
const spots = Array.from({ length: 60 }, (_, i) => [(i % 10) * 40 - 200, Math.floor(i / 10) * 40 - 120]), rings = spots.map(([x, y], i) => box(x, y, 10 + (i % 4), 8)), lines = [-140, -60, 60, 140].flatMap((v) => [[[-260, v + 13], [0, v + 13], [260, v + 13]], [[v - 6, -260], [v - 6, 260]]]);
const make = () => [...rings.map((r, i) => house(i, shift(r, 1.2, 0))), ...lines.map((l, i) => street(1000 + i, shift(l, 0, -2)))];
const real = { center, houses: () => () => [-1.2, 0], roads: lines.map((l) => l.map(pair)) };

test("houses go where the scan has them, and streets to their record", () => {
  const list = make(), out = alignerOf(make(), real);
  out.move(list);
  assert.ok(out.found > 0.95);
  list.slice(0, 60).forEach((e, i) => e.geometry.forEach((q, k) => near(back(q), rings[i][k])));
  list.slice(60).forEach((e, i) => e.geometry.forEach((q, k) => near(back(q), lines[i][k], 0.3)));
});

test("a street that is off by itself goes halfway, because its record can be wrong too", () => {
  const town = () => make().map((e) => (e.id === 1000 ? { ...e, geometry: e.geometry.map((q) => at(shift([back(q)], 0, 1)[0])) } : e)), list = town(), { move } = alignerOf(town(), real);
  move(list);
  const [, y] = back(list.find((e) => e.id === 1000).geometry[1]);
  assert.ok(Math.abs(y - (lines[0][1][1] + 0.5)) < 0.3, `${y} beside ${lines[0][1][1]}`);
});

test("what stands in a house goes with it, and the rest goes with the streets", () => {
  const { move } = alignerOf(make(), real), [x, y] = spots[23], shop = { type: "node", id: 1, ...at([x + 6, y + 4]) }, tree = { type: "node", id: 2, ...at([x + 25, y + 25]) }, area = { type: "way", id: 3, center: at([x + 6, y + 4]), tags: {} };
  move([shop, tree, area]);
  near(back(shop), [x + 4.8, y + 4]);
  near(back(area.center), [x + 4.8, y + 4]);
  near(back(tree), [x + 25, y + 27], 0.4);
});

test("a row of houses keeps its shared walls, also where the shift changes along it", () => {
  const row = [box(300, 300), box(310, 300), box(320, 300)], list = row.map((r, i) => house(200 + i, r)), { move } = alignerOf(structuredClone(list), { ...real, houses: () => (x) => [x / 100, 0] });
  move(list);
  assert.deepEqual(list[0].geometry[1], list[1].geometry[0], "no gap opens between them");
  assert.deepEqual(list[1].geometry[1], list[2].geometry[0]);
});

test("the shape of a building never changes, and one answer moves the same way every time", () => {
  const { move } = alignerOf(make(), real), [a, b] = [make(), make()];
  move(a); move(b);
  assert.deepEqual(a, b);
  a.slice(0, 60).forEach((e, i) => { const [p, q, r] = e.geometry.map(back); assert.ok(Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - (10 + (i % 4))) < 0.03 && Math.abs(Math.hypot(r[0] - q[0], r[1] - q[1]) - 8) < 0.03); });
});

// A town as the scan and the photo see it: roofs, slanted streets of 5 m, and grass everywhere else. Real towns don't stand on the scan's own grid either.
const half = 300, n = half * 2, roofs = rings.map((r, i) => shift(r.slice(0, -1), (i * 0.37) % 1, (i * 0.61) % 1)), roads = [-140, -60, 60, 140].flatMap((v) => [[[-260, v + 3], [260, v + 23]], [[v - 16, -260], [v + 4, 260]]]);
const town = () => {
  const up = new Int16Array(n * n), photo = new Uint8Array(n * n * 3);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const x = c + 0.5 - half, y = half - r - 0.5, k = r * n + c, road = roads.some(([a, b]) => { const u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v), t = ((x - a[0]) * u + (y - a[1]) * v) / l; return t > 0 && t < l && Math.abs((x - a[0]) * v - (y - a[1]) * u) / l < 2.5; });
    if (roofs.some((q) => x > q[0][0] && x < q[1][0] && y > q[0][1] && y < q[2][1])) up[k] = 50;
    photo.set(road ? [120, 120, 122] : [90, 120, 80], k * 3);
  }
  return { up, photo, n, half };
};
test("the scan and the photo say how far houses and streets are off", () => {
  const fit = laserFit(town()), a = fit.houses(roofs.map((r) => shift(r, 1.2, -0.6))), b = fit.streets(roads.map((l) => [5, shift(l, -1.5, 0.8)]));
  near([a.all.dx, a.all.dy], [-1.2, 0.6], 0.2);
  near([b.all.dx, b.all.dy], [1.5, -0.8], 0.25);
  assert.ok(a.spots.length > 0 && a.spots.every((s) => Math.hypot(s.dx + 1.2, s.dy - 0.6) < 0.4));
});
test("a scan that shows nothing moves nothing", () => {
  const { up, photo } = town(), fit = laserFit({ up: up.fill(0), photo: photo.fill(100), n, half });
  assert.equal(fit.houses(rings).all, null);
  assert.deepEqual(fieldOf(fit.houses(rings))(10, 10), [0, 0]);
});
test("each of IGN's maps moves by its own shift, and none that wasn't measured", () => {
  const f = { properties: {}, geometry: { type: "LineString", coordinates: [pair([0, 0]), pair([10, 5])] } };
  layOnScan({ streets: [1.5, -0.5], building: () => () => [2, 0], land: () => [0, 0] }, center);
  const [moved] = laid("BDTOPO_V3:troncon_de_route", [f]), [lon, lat] = moved.geometry.coordinates[1];
  near(back({ lon, lat }), [11.5, 4.5]);
  assert.equal(laid("BDTOPO_V3:pylone", [f])[0], f);
  layOnScan(null);
  assert.equal(laid("BDTOPO_V3:troncon_de_route", [f])[0], f);
});

test("a downloaded map leaves out what a question excludes", () => {
  const { test: fits } = matcher('way["highway"="service"][!"service"]');
  assert.ok(fits({ highway: "service" }));
  assert.ok(!fits({ highway: "service", service: "driveway" }));
});

test("a pole on a roadway or in a house moves to the closest free spot, and never far", async () => {
  const { clearPoles } = await import("../src/builder/france-country.mjs"), poles = [[50, 1.5, 0], [50, -2.2, 0], [50, 6, 0], [150, 0.2, 0], [80, 10.5, 0], [80, 15, 0]], roads = [[5, 0, 0, 400, 0]], house = ([x, z]) => x > 70 && x < 90 && z > 10 && z < 20;
  assert.deepEqual(clearPoles(poles, roads, house), { moved: 4, stuck: 2 });
  for (const [i, z] of [[0, 2.8], [1, -2.8], [2, 6], [3, 2.2], [5, 15]]) assert.ok(Math.abs(poles[i][1] - z) < 0.15, `pole ${i} at ${poles[i][1]}`);
  // A lane between two walls has no free spot, so the pole goes to a wall.
  const lane = [[50, 1.5, 0]];
  assert.deepEqual(clearPoles(lane, roads, ([, z]) => Math.abs(z) > 2.4), { moved: 1, stuck: 1 });
  assert.ok(lane[0][1] > 1.9 && lane[0][1] < 2.4);
  assert.ok(!house(poles[4]) && Math.hypot(poles[4][0] - 80, poles[4][1] - 10.5) < 0.8);
});
