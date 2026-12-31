import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { cattleOf, herdIn, herdOf, hoofAt, hoofIn, pasturesOf } from "../src/engine/explore/cattle.ts";

const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const square = (x, z, w) => [[x, z], [x + w, z], [x + w, z + w], [x, z + w]];
const around = (x, z, w) => square(x, z, w).map(([a, b], i, l) => [a, b, ...l[(i + 1) % 4]]);
const land = { ground: (x) => x * 0.05, free: (x, z) => Math.hypot(x - 50, z - 50) > 6 }, day = { night: 0, rain: 0, snow: 0 };

test("only a large meadow with a fence is a pasture", () => {
  const f = [[0, 0, 100], [300, 0, 100], [600, 0, 40]].map(([x, z, w]) => ({ rings: [square(x, z, w)] })), got = pasturesOf(f, [...around(0, 0, 100), ...around(600, 0, 40), [300, 0, 400, 0]]);
  assert.equal(got.length, 1);
  assert.equal(got[0].area, 10000);
});

test("herds fit their pasture, and some stay empty", () => {
  assert.equal(herdOf(50000, 0.9), 0);
  for (const a of [4000, 20000, 200000]) { const n = herdOf(a, 0.5); assert.ok(n >= 3 && n <= 14); }
  assert.ok(herdOf(60000, 0.5) > herdOf(10000, 0.5));
});

test("cows stay in their pasture, out of trees and out of each other, for ten minutes", () => {
  const home = { ring: square(0, 0, 100), area: 60000 }; let random = seeded(5);
  while (herdIn(home, land, random).length < 6);
  const scene = new THREE.Scene(), all = cattleOf(scene, {}, () => [home], land, random = seeded(11)), held = new Map(); let slid = 0, walked = 0, spun = 0; const did = new Set();
  for (let i = 0; i < 600 * 30; i++) {
    all.follow(50, 160, 1 / 30, day);
    all.cows.forEach((c, k) => {
      did.add(c.doing);
      assert.ok(c.x > 1 && c.x < 99 && c.z > 1 && c.z < 99 && land.free(c.x, c.z));
      for (const o of all.cows.slice(k + 1)) assert.ok(Math.hypot(o.x - c.x, o.z - c.z) > 1.3);
      const was = held.get(c) ?? {};
      if (was.x !== undefined) { const d = Math.hypot(c.x - was.x, c.z - was.z); walked += d; if (d === 0) spun = Math.max(spun, Math.abs(c.turn - was.turn)); }
      // A hoof on the ground stays where it is, however the cow goes on.
      const feet = [0.25, 0.75, 0, 0.5].map((late, n) => { const f = hoofAt(c.gone / 1.3 + late), hip = [n % 2 ? -0.19 : 0.19, n < 2 ? 0.56 : -0.66], g = hoofIn(f.ahead, c.bend, ...hip), along = (hip[1] + g.z) * c.size, a = (hip[0] + g.x) * c.size; return f.up ? null : [c.x + Math.sin(c.turn) * along + Math.cos(c.turn) * a, c.z + Math.cos(c.turn) * along - Math.sin(c.turn) * a]; });
      if (was.feet) feet.forEach((f, n) => { if (f && was.feet[n]) slid = Math.max(slid, Math.hypot(f[0] - was.feet[n][0], f[1] - was.feet[n][1]) * 30); });
      held.set(c, { x: c.x, z: c.z, turn: c.turn, feet });
    });
  }
  assert.ok(all.cows.length > 2, "there is a herd");
  assert.ok(walked > 5, `they walk, ${walked} m`);
  assert.equal(spun, 0);
  assert.ok(did.has("graze") && did.has("walk") && did.has("look") && did.has("lie"), [...did].join());
  assert.ok(slid < 0.2, `a hoof slides at ${slid} m/s`);
  const me = { x: all.cows[0].x + 0.1, z: all.cows[0].z }; assert.ok(all.push(me, 0.3)); assert.ok(Math.hypot(me.x - all.cows[0].x, me.z - all.cows[0].z) > 0.3);
  all.dispose(); assert.equal(scene.children.length, 0);
});

test("most lie down at night, and a grazing cow looks up at whoever comes close", () => {
  const home = { ring: square(0, 0, 200), area: 90000 }, all = cattleOf(new THREE.Scene(), {}, () => [home], { ground: () => 0, free: () => true }, seeded(3));
  for (let i = 0; i < 400 * 10; i++) all.follow(100, 300, 0.1, { night: 1, rain: 0, snow: 0 });
  assert.ok(all.cows.filter((c) => c.doing === "lie").length > all.cows.length / 2);
  const c = all.cows[0]; Object.assign(c, { doing: "graze", left: 20 });
  all.follow(c.x + 4, c.z, 0.1, day);
  assert.equal(c.doing, "look");
});
