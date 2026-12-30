import assert from "node:assert/strict";
import { test } from "node:test";
import { layNet } from "../src/builder/street-net.mjs";
import { groundOf } from "../src/engine/hills.ts";
import { CURB } from "../src/engine/paving-format.mjs";
import { draper, LOOK, pavingOf, side, signalsAt } from "../src/engine/paving.ts";
import * as THREE from "three";

const strip = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const lines = [{ line: [[-60, 0], [0, 0], [60, 0]], wide: 6 }, { line: [[0, 0], [0, 60]], wide: 5 }];
const { tiles } = layNet({ roads: lines, sides: (r) => (r === lines[0] ? [strip(-60, 3, 60, 5), strip(-60, -5, 60, -3)] : [strip(-4.5, 0, -2.5, 60), strip(2.5, 0, 4.5, 60)]), half: 100 });
/** The same streets as a scene has them, in half meters. */
const roads = lines.map(({ line, wide }) => [wide, ...line.flat().map((v) => v * 2)]);
/** Ground that rises and falls, with a height every 16 m, and one square measured every 2 m. */
const across = 17, half = 128, heights = Array.from({ length: across * across }, (_, k) => Math.round(30 * Math.sin((k % across) * 1.1) + 20 * Math.cos(Math.floor(k / across) * 0.8)));
const bump = (i, j) => Math.round(50 * Math.sin(i * 0.9) * Math.cos(j * 0.7));
const fine = Array.from({ length: 64 }, (_, k) => bump(k % 8, k >> 3)), square = 8 * across + 9;
const hills = { half, across, steps: heights.map((v, k) => v - (k ? heights[k - 1] : 0)), fine: { across: 8, unit: 50, squares: [square], steps: fine.map((v, k) => v - (k ? fine[k - 1] : 0)) } };
const area = (p) => { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(s / 2); };
const made = (marks) => pavingOf({ tiles, marks, roads, hills }, groundOf(hills), { defines: {}, uniforms: {} });
const finish = (steps) => { for (const _ of steps); };
const eye = new THREE.Vector3(10, 5, 0);
const settle = (p) => { for (let i = 0; i < 500 && p.follow(eye, 50); i++); };
/** Every corner of the triangles that are drawn, with what it is. */
function* corners(p) {
  for (const m of p.group.children) {
    const g = m.geometry, at = g.getAttribute("position"), road = g.getAttribute("aRoad"), count = Math.min(g.index.count, g.drawRange.count);
    for (let k = 0; k < count; k++) { const i = g.index.array[k]; yield { x: at.getX(i) * m.scale.x + m.position.x, y: at.getY(i) * m.scale.y + m.position.y, z: at.getZ(i) * m.scale.z + m.position.z, look: road.getW(i) }; }
  }
}
const sizeOf = (p, look) => { const c = [...corners(p)]; let s = 0; for (let i = 0; i < c.length; i += 3) if (c[i].look === look) s += area([c[i].x, c[i].z, c[i + 1].x, c[i + 1].z, c[i + 2].x, c[i + 2].z]); return s; };

test("an outline is cut along a line", () => {
  assert.equal(area(side([0, 0, 10, 0, 10, 10, 0, 10], 0, 4, -1)), 40); assert.equal(area(side([0, 0, 10, 0, 10, 10, 0, 10], 1, 4, 1)), 60);
  assert.equal(side([0, 0, 10, 0, 10, 10], 0, 20, 1).length, 0);
});

test("a surface laid on the ground keeps its size and follows every bend", () => {
  const poly = [-70, -40, 60, -50, 80, 70, -60, 50], ground = groundOf(hills), bits = [];
  draper(hills, 0.03)(poly, (b) => bits.push(b));
  assert.ok(Math.abs(bits.reduce((s, b) => s + area(b), 0) - area(poly)) < 0.1);
  // The middle of each flat bit lies on the ground as closely as its corners do.
  for (const b of bits) { let [x, z, y] = [0, 0, 0]; const n = b.length / 2; for (let i = 0; i < b.length; i += 2) { x += b[i] / n; z += b[i + 1] / n; y += ground(b[i], b[i + 1]) / n; } assert.ok(Math.abs(ground(x, z) - y) < 0.07, `${ground(x, z) - y} m off at ${x}, ${z}`); }
  assert.ok(bits.length > 60);
  const loose = []; draper(hills, 2)(poly, (b) => loose.push(b)); assert.ok(loose.length < bits.length);
});

test("streets have the same outlines from afar and up close", () => {
  const p = made(); finish(p.lay());
  const far = sizeOf(p, LOOK.road), walk = sizeOf(p, LOOK.walk);
  assert.ok(far > 900);
  settle(p);
  assert.equal(p.status().near > 0, true); assert.equal(p.status().pending, 0);
  assert.ok(Math.abs(sizeOf(p, LOOK.road) - far) < far * 0.002, "the far roadway leaves where the near one is drawn");
  // Curbs only count up close.
  assert.ok(sizeOf(p, LOOK.walk) > walk);
  eye.set(0, 5000, 0); settle(p); eye.set(10, 5, 0);
  assert.equal(p.status().near, 0); assert.ok(Math.abs(sizeOf(p, LOOK.road) - far) < 0.01);
  p.dispose(); assert.equal(p.group.children.length, 0);
});

test("the roadway lies on the ground and curbs stand above it, and people walk on what they see", () => {
  const p = made(), ground = groundOf(hills); finish(p.lay()); settle(p);
  for (const c of corners(p)) { const over = c.y - ground(c.x, c.z); assert.ok(c.look === LOOK.road ? Math.abs(over) < 0.03 : over > -0.08 && over < CURB + 0.03, `${c.look} stands ${over} m over the ground`); }
  const w = p.walker(), at = (x, y) => w.floor(x, ground(x, -y), -y) - ground(x, -y);
  assert.equal(at(30, 0), 0); assert.ok(at(30, 3.4) > 0.12); assert.ok(at(30, 4.8) < at(30, 3.4)); assert.equal(at(30, 12), 0);
  assert.equal(w.floor(30, ground(30, 3.4) + 6, 3.4), ground(30, 3.4) + 6, "a bridge above is left alone");
  const spot = p.sidewalkNear(30, 0); assert.equal(p.surface(spot.x, spot.z), "walk"); assert.equal(p.sidewalkNear(0, 5000), null);
  p.dispose();
});

test("a painted crossing lies across its street, and the curb comes down to it", () => {
  const marks = { crossings: [[60, 0]], signals: [], stops: [[0, 14]], yields: [] }, p = made(marks), ground = groundOf(hills); finish(p.lay()); settle(p);
  const zebra = [...corners(p)].filter((c) => c.look === LOOK.zebra), line = [...corners(p)].filter((c) => c.look === LOOK.line);
  assert.ok(zebra.length); assert.ok(zebra.every((c) => Math.abs(c.x - 30) < 1.6 && Math.abs(c.z) < 3));
  // Whoever comes from the north waits on their right half, which is to the west.
  assert.ok(line.length); assert.ok(line.every((c) => c.x < 0 && c.x > -2.5 && Math.abs(c.z + 7) < 0.4));
  const w = p.walker(), up = (x) => w.floor(x, ground(x, -3.3), -3.3) - ground(x, -3.3);
  assert.ok(up(30) < 0.02); assert.ok(up(36) > 0.12);
  p.dispose();
});

test("lights stand where the map has them, beside the roadway, and face who arrives", () => {
  const p = made(), clear = (x, z) => !/road|curb/.test(p.surface(x, z) ?? "");
  // One mark on the crossing gives each of its three arms a light.
  const all = signalsAt([[0, 0]], roads, clear);
  assert.equal(all.length, 3); assert.ok(all.every((s) => clear(s.x, s.z)));
  assert.notEqual(all.find((s) => s.road === 0).first, all.find((s) => s.road === 1).first, "one street waits while the other goes");
  // A mark before it is for the drivers who come toward it, who keep right: from the east, that is the north side.
  const [one, ...none] = signalsAt([[30, 0]], roads, clear);
  assert.equal(none.length, 0); assert.equal(one.way, -1); assert.ok(one.z < -3 && Math.abs(one.x - 15) < 0.01);
  assert.ok(Math.sin(one.turn) > 0.99, "it shows its lamps to the east");
  assert.ok(signalsAt([[30, 0]], roads, clear, { left: true })[0].z > 3);
  assert.deepEqual(signalsAt([[30, 0]], roads, clear, { oneWay: (r) => r === 0 }).map((s) => s.way), [1]);
  assert.deepEqual(signalsAt([[900, 900]], roads, clear), []);
  p.dispose();
});
