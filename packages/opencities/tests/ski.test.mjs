import assert from "node:assert/strict";
import test from "node:test";
import { skiStep, start, TOP } from "../src/engine/explore/ski.ts";

/** Ground that drops `down` meters for each meter toward +z, with a cliff at `edge` if there is one. */
const slope = (down, edge = Infinity, drop = 0) => ({ floor: (x, y, z) => -z * down - (z > edge ? drop : 0), push: () => false });
const none = { steer: 0, tuck: false, brake: false, hop: false };
/** Skis for some seconds, and tells whether they fell. */
const run = (r, world, seconds, keys = {}) => {
  let fell = false;
  for (let t = 0; t < seconds; t += 1 / 60) fell = skiStep(r, { ...none, ...keys }, world, 1 / 60) || fell;
  return fell;
};
const skier = () => start(0, 0, 0, 0);

test("they speed up downhill, and faster when tucked", () => {
  const upright = skier(), tucked = skier();
  run(upright, slope(0.3), 5);
  run(tucked, slope(0.3), 5, { tuck: true });
  assert.ok(upright.speed > 8 && tucked.speed > upright.speed && upright.meters > 20);
  assert.equal(upright.air, false);
});

test("braking and hard turns take speed away", () => {
  const straight = skier(), braking = skier(), turned = skier();
  for (const r of [straight, braking, turned]) r.speed = 20;
  run(straight, slope(0), 1);
  run(braking, slope(0), 1, { brake: true });
  run(turned, slope(0), 1, { steer: 1 });
  assert.ok(braking.speed < turned.speed && turned.speed < straight.speed);
  // Right of someone who faces +z is -x.
  assert.ok(turned.x < -1);
});

test("flat ground brings them to a stop, and uphill sooner", () => {
  const flat = skier(), climbing = skier();
  flat.speed = climbing.speed = 5;
  run(flat, slope(0), 30);
  run(climbing, slope(-0.2), 1.5);
  assert.equal(flat.speed, 0);
  assert.ok(climbing.speed < 3);
});

test("on flat ground they can push off", () => {
  const r = skier();
  run(r, slope(0), 3, { tuck: true });
  assert.ok(r.speed > 4);
});

test("standing across a slope, the skis swing to point down it", () => {
  const r = start(0, 0, 0, Math.PI / 2);
  run(r, slope(0.4), 3);
  assert.ok(Math.cos(r.heading) > 0.5 && r.z > 1);
});

test("there is a top speed", () => {
  const r = skier();
  run(r, slope(2), 30, { tuck: true });
  assert.ok(r.speed <= TOP && r.speed > 30);
});

test("a hop leaves the snow and comes back down", () => {
  const r = skier();
  r.speed = 10;
  skiStep(r, { ...none, hop: true }, slope(0), 1 / 60);
  assert.equal(r.air, true);
  assert.equal(run(r, slope(0), 2), false);
  assert.ok(!r.air && r.y === 0);
});

test("a high drop throws them down", () => {
  const r = skier();
  r.speed = 15;
  assert.equal(run(r, slope(0, 10, 30), 5), true);
  assert.ok(r.y === -30 && !r.air);
});

test("skiing into a tree fast throws them down, and slowly only stops them", () => {
  const tree = { floor: () => 0, push: (p) => (p.z > 5 ? ((p.z = 5), true) : false) };
  const fast = skier(), slow = skier();
  fast.speed = 20; slow.speed = 5;
  assert.equal(run(fast, tree, 1), true);
  assert.equal(run(slow, tree, 3), false);
  assert.ok(fast.z <= 5 && slow.z <= 5);
});
