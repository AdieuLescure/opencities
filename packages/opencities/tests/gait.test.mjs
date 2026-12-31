import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { SECTOR, unpackLow } from "../src/engine/country-format.mjs";
import { barriersOf } from "../src/engine/explore/barriers.ts";
import { worldOf } from "../src/engine/explore/collide.ts";
import { gaitOf, PACES } from "../src/engine/explore/gait.ts";
import { UNDER, WET, wheelsOf } from "../src/engine/explore/wheels.ts";

const none = () => false, ask = (more) => ({ way: 0, lean: 1, stick: false, hurry: false, air: false, ...more });
const go = (gait, at, seconds, more, fps = 60) => { for (let i = 0; i < seconds * fps; i++) gait.step(at, 1 / fps, ask(more)); };

test("people walk, trot and then run at real speeds, and take a moment to stop", () => {
  const gait = gaitOf(none), at = { x: 0, z: 0, turn: 0 };
  go(gait, at, 0.1); assert.ok(gait.speed < 0.6, `${gait.speed}`);
  go(gait, at, 2); assert.ok(Math.abs(gait.speed - PACES.walk) < 0.01, `${gait.speed}`);
  go(gait, at, 0.75, { hurry: true }); assert.ok(Math.abs(gait.speed - PACES.trot) < 0.05, `${gait.speed}`);
  go(gait, at, 2, { hurry: true }); assert.ok(Math.abs(gait.speed - PACES.run) < 0.01, `${gait.speed}`);
  const z = at.z; go(gait, at, 1.7, { way: null }); assert.equal(gait.speed, 0); assert.ok(at.z - z > 2 && at.z - z < 4, `${at.z - z}`);
});
test("a walk ends in the same spot on a slow and a fast screen", () => {
  const ends = [24, 60, 144].map((fps) => { const gait = gaitOf(none), at = { x: 0, z: 0, turn: 1 }; go(gait, at, 2, {}, fps); go(gait, at, 2, { way: 1.6, hurry: true }, fps); return at; });
  for (const e of ends) assert.ok(Math.hypot(e.x - ends[1].x, e.z - ends[1].z) < 0.06, JSON.stringify(ends));
});

const flat = () => 0;
/** A hedge 1 m wide along x from z 5 to 6, and a wire fence along z = -5 with a gate in the middle. */
const garden = barriersOf({ fences: [[4, 14, -200, -50, -20, -50], [4, 14, 20, -50, 200, -50]], gates: [[1, 0, -50, 0, 40]], poles: [100, 100, 0] }, (x, z) => (Math.floor(z) === 5 && Math.abs(x) < 20 ? 18 : 0), flat);
const push = (p) => { const s = { x: p.x, y: 0, z: p.z }, hit = garden.push(s, 0.35, 1.8); p.x = s.x; p.z = s.z; return hit; };

test("nobody runs through a hedge, a fence, a gate or a pole, from any side", () => {
  for (const start of [-15, -1, 0, 0.7, 12]) for (const lean of [-0.6, 0, 0.6]) {
    const gait = gaitOf(push), at = { x: start, z: 0, turn: 0 };
    go(gait, at, 6, { way: lean * 0.5, hurry: true }); if (Math.abs(at.x) < 19) assert.ok(at.z < 4.8, `hedge ${start} ${lean} ${at.z}`);
    const other = { x: start, z: 0, turn: 0 }, back = gaitOf(push);
    go(back, other, 6, { way: Math.PI + lean * 0.5, hurry: true }); if (Math.abs(other.x) < 19) assert.ok(other.z > -4.7, `fence ${start} ${lean} ${other.z}`);
  }
  const p = { x: 10.05, y: 0, z: 10 }; garden.push(p, 0.35, 1.8); assert.ok(Math.hypot(p.x - 10, p.z - 10) > 0.49);
});
test("someone slides along a hedge, and a jump goes over a fence that is low enough", () => {
  const gait = gaitOf(push), at = { x: -10, z: 4, turn: 0 };
  go(gait, at, 4, { way: 0.9 }); assert.ok(at.x > -7 && at.z < 4.8, JSON.stringify(at));
  assert.ok(Math.abs(garden.ahead({ x: -10, y: 0, z: -4.5 }, Math.PI) - 1.44) < 0.01);
  assert.equal(garden.ahead({ x: -10, y: 0, z: 0 }, Math.PI), 0);
  const over = { x: -10, y: 1.5, z: -5 }; assert.equal(garden.push(over, 0.35, 1.8), false);
});
test("the camera is stopped by a hedge and not by a wire fence", () => {
  assert.ok(Math.abs(garden.sight({ x: 0, y: 1.5, z: 2 }, { x: 0, y: 0, z: 1 }, 9) - 3) < 0.3);
  assert.equal(garden.sight({ x: -10, y: 1.2, z: 0 }, { x: 0, y: 0, z: -1 }, 9), 9);
  assert.equal(garden.sight({ x: 0, y: 3, z: 2 }, { x: 0, y: 0.1, z: 1 }, 9), 9);
  // A look right along the edge is hidden by the leaves, and one a little farther off isn't.
  assert.ok(garden.sight({ x: 0, y: 1.5, z: 4.8 }, { x: 1, y: 0, z: 0 }, 4) < 1);
  assert.equal(garden.sight({ x: 0, y: 1.5, z: 4.65 }, { x: 1, y: 0, z: 0 }, 4), 4);
});

const car = (under = UNDER.road, wet = 1) => wheelsOf(worldOf([], flat, []), () => under, () => wet);
const drive = (c, at, h, seconds, pedals, fps = 60) => { for (let i = 0; i < seconds * fps; i++) h = c.step(at, h, 1 / fps, { gas: 0, steer: 0, boost: false, air: false, ...pedals }); return h; };
const stopping = (c) => { const at = { x: 0, y: 0, z: 0 }; c.set(27.78, 0); for (let i = 0, h = 0; i < 2000 && c.along(0) > 0.3; i++) h = c.step(at, h, 1 / 60, { gas: -1, steer: 0, boost: false, air: false }); return at.z; };
test("a car needs longer to stop on wet asphalt, grass and snow", () => {
  const [dry, rain, grass, snow] = [car(), car(UNDER.road, WET.rain), car(UNDER.grass), car(UNDER.road, WET.snow)].map(stopping);
  assert.ok(dry > 36 && dry < 48, `${dry}`); assert.ok(rain > dry * 1.25 && grass > rain && snow > grass, `${[dry, rain, grass, snow]}`);
});
test("the back slides out only with the hand brake", () => {
  const turned = (hand) => { const c = car(), at = { x: 0, y: 0, z: 0 }; c.set(16, 0); let most = 0, h = 0; for (let i = 0; i < 72; i++) { h = c.step(at, h, 1 / 60, { gas: 0, steer: 1, boost: false, air: false, hand }); const way = Math.atan2(at.x - (at.ox ?? 0), at.z - (at.oz ?? 0)); if (i) most = Math.max(most, Math.abs(Math.atan2(Math.sin(way - h), Math.cos(way - h)))); at.ox = at.x; at.oz = at.z; } return most; };
  assert.ok(turned(false) < 0.2, `${turned(false)}`); assert.ok(turned(true) > 0.45, `${turned(true)}`);
});
test("a car leans out of a bend, dips when it brakes, and stands still on its own", () => {
  const c = car(), at = { x: 0, y: 0, z: 0 }; c.set(14, 0);
  let h = drive(c, at, 0, 1, { gas: 0.3, steer: 1 }); assert.ok(at.x < 0 && c.sprung.roll < -0.02, `${at.x} ${c.sprung.roll}`);
  h = drive(c, at, h, 0.4, { gas: -1 }); assert.ok(c.sprung.pitch > 0.02, `${c.sprung.pitch}`);
  c.set(3, h); drive(c, at, h, 12, {}); assert.ok(Math.abs(c.along(h)) < 0.05, `${c.along(h)}`);
});

/** Full lock at a steady speed: how wide the bend is after a second, in meters, and how far the car points away from where it goes at most, in radians. */
const bend = (under, kmh) => {
  const c = car(under), at = { x: 0, y: 0, z: 0 }; c.set(kmh / 3.6, 0); let h = 0, off = 0; const wide = [];
  for (let i = 0; i < 150; i++) { const { x, z } = at, was = h; h = c.step(at, h, 1 / 60, { gas: c.along(h) < kmh / 3.6 ? 0.6 : 0, steer: 1, boost: false, air: false }); const far = Math.hypot(at.x - x, at.z - z), way = Math.atan2(at.x - x, at.z - z) - h; off = Math.max(off, Math.abs(Math.atan2(Math.sin(way), Math.cos(way)))); if (i > 60) wide.push(far / Math.abs(h - was)); }
  return { wide: wide.reduce((a, b) => a + b, 0) / wide.length, off };
};
test("a car holds the road in a bend, and runs wide on earth and grass", () => {
  const [road, paved, gravel, earth, grass] = ["road", "paved", "gravel", "earth", "grass"].map((k) => bend(UNDER[k], 50));
  assert.ok(road.wide < 16 && road.off < 0.1, JSON.stringify(road)); assert.ok(paved.wide < 18, `${paved.wide}`);
  assert.ok(gravel.wide > road.wide * 1.8 && earth.wide > gravel.wide && grass.wide > earth.wide && grass.wide < 70, `${[road, gravel, earth, grass].map((b) => b.wide)}`);
  assert.ok(bend(UNDER.road, 90).wide < 70 && bend(UNDER.road, 90).off < 0.1);
});
test("a car never spins out on its own, and goes straight again when the wheel is let go", () => {
  for (const under of Object.values(UNDER)) { const c = car(under), at = { x: 0, y: 0, z: 0 }; c.set(20, 0); let h = drive(c, at, 0, 0.7, { gas: 0.4, steer: 1 }); h = drive(c, at, h, 1, { gas: 0.4, steer: -1 }); h = drive(c, at, h, 2, { gas: 0.4 }); const was = h; h = drive(c, at, h, 1, { gas: 0.4 }); assert.ok(Math.abs(h - was) < 0.02, `${h - was}`); }
});
test("a field keeps a car well under its speed on the road", () => {
  const top = (under) => { const c = car(under); return c.along(drive(c, { x: 0, y: 0, z: 0 }, 0, 40, { gas: 1 })) * 3.6; };
  const [road, earth, grass] = [UNDER.road, UNDER.earth, UNDER.grass].map(top); assert.ok(road > 180 && earth < 140 && grass < earth && grass > 80, `${[road, earth, grass]}`);
});

const place = new URL("../../../places/fr/marmande/", import.meta.url);
test("the closed gates of Marmande stop people", { skip: !existsSync(new URL("country.json", place)) }, () => {
  const file = JSON.parse(readFileSync(new URL("country.json", place), "utf8")), cells = new Map();
  const low = (x, z) => { const i = Math.floor((x + file.half) / SECTOR), j = Math.floor((z + file.half) / SECTOR), k = `${i}_${j}`; if (!cells.has(k)) { const f = new URL(`low/${k}.bin`, place); cells.set(k, existsSync(f) ? unpackLow(new Uint8Array(gunzipSync(readFileSync(f)))) : null); } const c = cells.get(k); return c ? c[Math.floor(z + file.half - j * SECTOR) * SECTOR + Math.floor(x + file.half - i * SECTOR)] : 0; };
  const world = barriersOf(file, low, flat);
  // Every gate stops someone who walks into it.
  let held = 0; const gates = file.gates.slice(0, 600);
  for (const [, x, z, turn] of gates) { const t = (turn * Math.PI) / 180, p = { x: x / 10 - Math.sin(t) * 0.2, y: 0, z: z / 10 + Math.cos(t) * 0.2 }; if (world.push(p, 0.35, 1.8)) held++; }
  assert.equal(held, gates.length);
});
